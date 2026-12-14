// src/routes/platform.js
require('dotenv').config();

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prisma } = require('../prisma-client');
const { createDefaultRolePermissions } = require('../permission-templates');
const { createDefaultHospitalData } = require('../hospital-templates');
const { createDefaultRoleCapabilities } = require('../capability-templates');
const { sendWelcomeEmail } = require('../services/mailer');


const multer = require('multer');
const storage = require('../storage');
const upload = multer({ 
  storage: multer.memoryStorage(), 
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// ============================================================
// JWT SECRET
// ============================================================
//
// This file is loaded AFTER server.js (via require), so server.js
// has already validated that JWT_SECRET exists in production.
// We still do a defensive check here in case platform.js is ever
// loaded in isolation (e.g. by a test runner).
//
const DEV_FALLBACK_SECRET = 'dev-only-secret-not-for-production-use-0000';

let JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    // server.js already exits in this case, so we shouldn't get here.
    // But if we do (e.g. loaded standalone), fail loudly.
    throw new Error('JWT_SECRET is required in production');
  }
  console.warn('⚠️  [platform] JWT_SECRET not set — using dev fallback.');
  JWT_SECRET = DEV_FALLBACK_SECRET;
}

const SALT_ROUNDS = 10;
const EFFECTIVE_JWT_SECRET = JWT_SECRET;

// ============================================================
// AUTH MIDDLEWARE
// ============================================================
const authenticatePlatform = (req, res, next) => {
  try {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token' });
    }
    const token = auth.slice(7);
    const payload = jwt.verify(token, EFFECTIVE_JWT_SECRET);

    if (payload.scope !== 'platform') {
      return res.status(403).json({ error: 'Platform access required' });
    }

    req.platformUser = payload;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Admin-only guard (for user management + backfill + settings)
const requirePlatformAdmin = (req, res, next) => {
  if (req.platformUser?.role !== 'PlatformAdmin') {
    return res.status(403).json({ error: 'Only PlatformAdmin can perform this action' });
  }
  next();
};

// ============================================================
// POST /api/platform/login
// ============================================================
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email and password required' });
    }

    const isEmail = identifier.includes('@');
    const user = await prisma.platformUser.findUnique({
      where: isEmail ? { email: identifier } : { username: identifier.toLowerCase() },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await prisma.platformUser.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        scope: 'platform',
      },
      EFFECTIVE_JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Platform login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// ============================================================
// GET /api/platform/me
// ============================================================
router.get('/me', authenticatePlatform, async (req, res) => {
  try {
    const user = await prisma.platformUser.findUnique({
      where: { id: req.platformUser.id },
      select: {
        id: true, username: true, email: true,
        firstName: true, lastName: true, role: true,
        lastLogin: true,
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    console.error('Platform /me error:', err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// ============================================================
// GET /api/platform/hospitals
// ============================================================
router.get('/hospitals', authenticatePlatform, async (req, res) => {
  try {
    const hospitals = await prisma.hospital.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        Settings: {
          select: {
            autoAdvanceBillingAfterMinutes: true,
          },
        },
        _count: {
          select: {
            Staff: true,
            Patient: true,
            Clinic: true,
            Ward: true,
            Department: true,
            ServicePricing: true,
          },
        },
      },
    });
    res.json(hospitals);
  } catch (err) {
    console.error('❌ Platform /hospitals error:', err);
    res.status(500).json({
      error: 'Failed to load hospitals',
      details: err.message,
    });
  }
});

// ============================================================
// POST /api/platform/hospitals — create a new hospital
// (mirrors /api/super-admin/hospitals but usable from platform token)
// ============================================================
router.post('/hospitals', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const { name, slug, code, email, phone, address, city, state, plan } = req.body;

    if (!name || !slug || !code) {
      return res.status(400).json({ error: 'name, slug, code are required' });
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1) Create hospital
      const hospital = await tx.hospital.create({
        data: {
          name,
          slug,
          code,
          email,
          phone,
          address,
          city,
          state,
          plan: plan || 'trial',
          status: 'active',
          isActive: true,
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // 2) Default hospital settings
      await tx.hospitalSettings.create({
        data: { tenantId: hospital.id, hospitalId: hospital.id },
          }, { timeout: 120000 });

      // 3) Full 20-role permission matrix
      const rolesCreated = await createDefaultRolePermissions(tx, hospital.id);

      // 4) ✅ Default clinics, wards, departments, services, configs
      const starterData = await createDefaultHospitalData(tx, hospital.id);

      return { hospital, rolesCreated, starterData };
    });

    res.status(201).json({
      ...result.hospital,
      _meta: {
        rolesCreated: result.rolesCreated,
        ...result.starterData, // clinics, wards, departments, services, configs
      },
    });
  } catch (err) {
    console.error('Platform create hospital error:', err);
    if (err.code === 'P2002') {
      return res.status(400).json({ error: 'Slug or code already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// GET /api/platform/stats
// ============================================================
router.get('/stats', authenticatePlatform, async (req, res) => {
  try {
    const [totalHospitals, activeHospitals, totalStaff, totalPatients] = await Promise.all([
      prisma.hospital.count(),
      prisma.hospital.count({ where: { isActive: true } }),
      prisma.staff.count(),
      prisma.patient.count(),
    ]);
    res.json({ totalHospitals, activeHospitals, totalStaff, totalPatients });
  } catch (err) {
    console.error('❌ Platform /stats error:', err);
    res.status(500).json({ error: 'Failed to load stats', details: err.message });
  }
});

// ============================================================
// PATCH /api/platform/hospitals/:id/suspend
// ============================================================
router.patch('/hospitals/:id/suspend', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    await prisma.hospital.update({
      where: { id: req.params.id },
      data: { isActive: false, status: 'suspended' },
    });
    res.json({ success: true });
  } catch (err) {
    console.error('❌ Platform suspend error:', err);
    res.status(500).json({ error: 'Failed to suspend hospital' });
  }
});

// ============================================================
// PATCH /api/platform/hospitals/:id/reactivate
// ============================================================
router.patch('/hospitals/:id/reactivate', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    await prisma.hospital.update({
      where: { id: req.params.id },
      data: { isActive: true, status: 'active' },
    });
    res.json({ success: true });
  } catch (err) {
    console.error('❌ Platform reactivate error:', err);
    res.status(500).json({ error: 'Failed to reactivate hospital' });
  }
});

// ============================================================
// PATCH /api/platform/hospitals/:id
// Edit hospital details (name, slug, code, contact, plan).
// ============================================================
router.patch(
  '/hospitals/:id',
  authenticatePlatform,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const { id } = req.params;
      const {
        name, slug, code, email, phone,
        address, city, state, plan,
        usernamePrefix,
      } = req.body;

      const existing = await prisma.hospital.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ error: 'Hospital not found' });
      }

      // Uniqueness guards (slug, code, usernamePrefix)
      const conflicts = await prisma.hospital.findMany({
        where: {
          NOT: { id },
          OR: [
            slug           ? { slug }           : {},
            code           ? { code }           : {},
            usernamePrefix ? { usernamePrefix } : {},
          ].filter((w) => Object.keys(w).length > 0),
        },
        select: { slug: true, code: true, usernamePrefix: true },
      });

      if (conflicts.length > 0) {
        const c = conflicts[0];
        if (slug && c.slug === slug) {
          return res.status(409).json({ error: `Slug "${slug}" is already taken` });
        }
        if (code && c.code === code) {
          return res.status(409).json({ error: `Code "${code}" is already taken` });
        }
        if (usernamePrefix && c.usernamePrefix === usernamePrefix) {
          return res.status(409).json({ error: `Prefix "${usernamePrefix}" is already taken` });
        }
      }

      if (usernamePrefix && !/^[a-z0-9]+$/.test(usernamePrefix)) {
        return res.status(400).json({ error: 'Username prefix must be lowercase letters and numbers only' });
      }

      const updated = await prisma.hospital.update({
        where: { id },
        data: {
          ...(name           !== undefined && { name }),
          ...(slug           !== undefined && { slug: slug.toLowerCase() }),
          ...(code           !== undefined && { code: code.toUpperCase() }),
          ...(email          !== undefined && { email: email || null }),
          ...(phone          !== undefined && { phone: phone || null }),
          ...(address        !== undefined && { address: address || null }),
          ...(city           !== undefined && { city: city || null }),
          ...(state          !== undefined && { state: state || null }),
          ...(plan           !== undefined && { plan }),
          ...(usernamePrefix !== undefined && { usernamePrefix }),
          updatedAt: new Date(),
        },
      });

      res.json(updated);
    } catch (err) {
      console.error('Platform edit hospital error:', err);
      if (err.code === 'P2002') {
        return res.status(409).json({ error: 'Slug, code, or prefix already exists' });
      }
      res.status(500).json({ error: err.message });
    }
  }
);

// ============================================================
// PATCH /api/platform/hospitals/:id/settings
// Update per-hospital settings (currently only the auto-advance
// timeout; extend as more settings become configurable).
// ============================================================
router.patch(
  '/hospitals/:id/settings',
  authenticatePlatform,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const { autoAdvanceBillingAfterMinutes } = req.body;

      // Validate: undefined (leave unchanged) OR null (disable) OR positive int (1–1440)
      let normalizedValue = undefined;
      if (autoAdvanceBillingAfterMinutes !== undefined) {
        if (autoAdvanceBillingAfterMinutes === null || autoAdvanceBillingAfterMinutes === '') {
          normalizedValue = null;
        } else {
          const n = parseInt(autoAdvanceBillingAfterMinutes, 10);
          if (isNaN(n) || n < 1 || n > 1440) {
            return res.status(400).json({
              error: 'autoAdvanceBillingAfterMinutes must be null (disabled) or 1–1440 (minutes)',
            });
          }
          normalizedValue = n;
        }
      }

      const updated = await prisma.hospitalSettings.update({
        where: { tenantId: req.params.id },
        data: {
          autoAdvanceBillingAfterMinutes: normalizedValue,
          updatedAt: new Date(),
        },
      });

      res.json(updated);
    } catch (err) {
      if (err.code === 'P2025') {
        return res.status(404).json({ error: 'Hospital settings not found' });
      }
      console.error('❌ Update hospital settings error:', err);
      res.status(500).json({
        error: 'Failed to update settings',
        details: err.message,
      });
    }
  }
);

// ============================================================
// POST /api/platform/backfill-permissions
// Recreates the canonical 20-role permission matrix for every hospital.
// ============================================================
router.post('/backfill-permissions', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const hospitals = await prisma.hospital.findMany({
      select: { id: true, name: true },
    });

    const results = [];

    for (const h of hospitals) {
      await prisma.rolePermission.deleteMany({ where: { tenantId: h.id } });
      await prisma.roleCapability.deleteMany({ where: { tenantId: h.id } }); 

            const created = await prisma.$transaction(
        async (tx) => {
          const roles = await createDefaultRolePermissions(tx, h.id);
          const caps  = await createDefaultRoleCapabilities(tx, h.id);         
          return { roles, caps };
        },
        { timeout: 120000 }
      );

        results.push({
        hospital: h.name,
        tenantId: h.id,
        rolesCreated: created.roles,
        capsCreated: created.caps,
      });
    }

    res.json({ success: true, results });
  } catch (err) {
    console.error('❌ Backfill permissions error:', err);
    res.status(500).json({
      error: 'Failed to backfill permissions',
      details: err.message,
    });
  }
});

// ============================================================
// POST /api/platform/backfill-starter-data
// Recreates clinics/wards/departments/services/configs for every hospital.
// ============================================================
router.post('/backfill-starter-data', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const hospitals = await prisma.hospital.findMany({
      select: { id: true, name: true },
    });

    const results = [];

    for (const h of hospitals) {
      await prisma.clinic.deleteMany({ where: { tenantId: h.id } });
      await prisma.ward.deleteMany({ where: { tenantId: h.id } });
      await prisma.department.deleteMany({ where: { tenantId: h.id } });
      await prisma.servicePricing.deleteMany({ where: { tenantId: h.id } });
      await prisma.serviceConfiguration.deleteMany({ where: { tenantId: h.id } });

            const created = await prisma.$transaction(
        async (tx) => {
          return await createDefaultHospitalData(tx, h.id); 
        },
        { timeout: 120000 }
      );

      results.push({
        hospital: h.name,
        tenantId: h.id,
        ...created,
      });
    }

    res.json({ success: true, results });
  } catch (err) {
    console.error('❌ Backfill starter data error:', err);
    res.status(500).json({
      error: 'Failed to backfill starter data',
      details: err.message,
    });
  }
});

// ============================================================
// GET /api/platform/users
// ============================================================
router.get('/users', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const users = await prisma.platformUser.findMany({
      select: {
        id: true, username: true, email: true,
        firstName: true, lastName: true, role: true,
        isActive: true, lastLogin: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(users);
  } catch (err) {
    console.error('❌ List platform users error:', err);
    res.status(500).json({ error: 'Failed to load platform users' });
  }
});

// ============================================================
// POST /api/platform/users
// ============================================================
router.post('/users', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const { username, email, password, firstName, lastName, role } = req.body;

    if (!username || !email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const allowedRoles = ['PlatformAdmin', 'PlatformSupport', 'PlatformBilling'];
    if (role && !allowedRoles.includes(role)) {
      return res.status(400).json({
        error: `Role must be one of: ${allowedRoles.join(', ')}`,
      });
    }

    const existing = await prisma.platformUser.findFirst({
      where: {
        OR: [
          { username: username.toLowerCase() },
          { email: email.toLowerCase() },
        ],
      },
    });
    if (existing) {
      return res.status(409).json({ error: 'Username or email already exists' });
    }

    const hashed = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await prisma.platformUser.create({
      data: {
        username: username.toLowerCase(),
        email: email.toLowerCase(),
        password: hashed,
        firstName,
        lastName,
        role: role || 'PlatformSupport',
        isActive: true,
      },
      select: {
        id: true, username: true, email: true,
        firstName: true, lastName: true, role: true,
        isActive: true, createdAt: true,
      },
    });

    res.status(201).json(user);
  } catch (err) {
    console.error('❌ Create platform user error:', err);
    res.status(500).json({ error: 'Failed to create platform user' });
  }
});

// ============================================================
// PATCH /api/platform/users/:id
// ============================================================
router.patch('/users/:id', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const { firstName, lastName, role, isActive } = req.body;

    // Prevent self-demotion or self-deactivation
    if (req.params.id === req.platformUser.id) {
      if (role && role !== 'PlatformAdmin') {
        return res.status(400).json({ error: 'You cannot change your own role' });
      }
      if (isActive === false) {
        return res.status(400).json({ error: 'You cannot deactivate yourself' });
      }
    }

    // If a role is being changed, validate it
    if (role !== undefined) {
      const allowedRoles = ['PlatformAdmin', 'PlatformSupport', 'PlatformBilling'];
      if (!allowedRoles.includes(role)) {
        return res.status(400).json({
          error: `Role must be one of: ${allowedRoles.join(', ')}`,
        });
      }
    }

    const user = await prisma.platformUser.update({
      where: { id: req.params.id },
      data: {
        firstName: firstName !== undefined ? firstName : undefined,
        lastName: lastName !== undefined ? lastName : undefined,
        role: role !== undefined ? role : undefined,
        isActive: isActive !== undefined ? isActive : undefined,
      },
      select: {
        id: true, username: true, email: true,
        firstName: true, lastName: true, role: true, isActive: true,
      },
    });

    res.json(user);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Platform user not found' });
    }
    console.error('❌ Update platform user error:', err);
    res.status(500).json({ error: 'Failed to update platform user' });
  }
});

// PATCH /api/platform/hospitals/:id/soft-delete
router.patch('/hospitals/:id/soft-delete', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    const hospital = await prisma.hospital.update({
      where: { id: req.params.id },
      data: {
        deletedAt: new Date(),
        deletedBy: req.platformUser.id,
        deleteReason: reason || 'Manually deleted via platform dashboard',
        isActive: false,
        status: 'deleted',
      },
    });
    res.json({
      success: true,
      hospital: { id: hospital.id, name: hospital.name, deletedAt: hospital.deletedAt },
    });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Hospital not found' });
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/platform/hospitals/:id/restore
router.patch('/hospitals/:id/restore', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const hospital = await prisma.hospital.update({
      where: { id: req.params.id },
      data: {
        deletedAt: null,
        deletedBy: null,
        deleteReason: null,
        isActive: true,
        status: 'active',
      },
    });
    res.json({ success: true, hospital: { id: hospital.id, name: hospital.name } });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Hospital not found' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/platform/hospitals/:id/hard-delete
router.delete('/hospitals/:id/hard-delete', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const { slug, deletePhrase } = req.body;

    if (deletePhrase !== 'DELETE') {
      return res.status(400).json({
        error: 'Type DELETE in the confirmation field to proceed',
        code: 'CONFIRMATION_REQUIRED',
      });
    }

    const hospital = await prisma.hospital.findUnique({
      where: { id: req.params.id },
      select: { id: true, slug: true, name: true, deletedAt: true },
    });

    if (!hospital) return res.status(404).json({ error: 'Hospital not found' });

    if (hospital.slug !== slug) {
      return res.status(400).json({
        error: `Slug does not match. Type "${hospital.slug}" to confirm.`,
        code: 'SLUG_MISMATCH',
      });
    }

    if (!hospital.deletedAt) {
      return res.status(400).json({
        error: 'Hospital must be soft-deleted first. Use soft-delete before hard delete.',
        code: 'NOT_SOFT_DELETED',
      });
    }

    await prisma.hospital.delete({ where: { id: hospital.id } });

    res.json({
      success: true,
      message: `Hospital "${hospital.name}" permanently deleted`,
      _warning: 'All associated data (patients, staff, bills) has been removed.',
    });
  } catch (error) {
    console.error('Hard delete error:', error);
    res.status(500).json({ error: error.message });
  }
});


// ============================================================
// POST /api/platform/users/:id/reset-password
// ============================================================
router.post('/users/:id/reset-password', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const hashed = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await prisma.platformUser.update({
      where: { id: req.params.id },
      data: { password: hashed },
    });

    res.json({ success: true, message: 'Password reset successfully' });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Platform user not found' });
    }
    console.error('❌ Reset platform password error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// ============================================================
// DELETE /api/platform/users/:id
// ============================================================
router.delete('/users/:id', authenticatePlatform, requirePlatformAdmin, async (req, res) => {
  try {
    if (req.params.id === req.platformUser.id) {
      return res.status(400).json({ error: 'You cannot delete yourself' });
    }

    await prisma.platformUser.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Platform user deleted' });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Platform user not found' });
    }
    console.error('❌ Delete platform user error:', err);
    res.status(500).json({ error: 'Failed to delete platform user' });
  }
});

// ============================================================
// POST /api/platform/hospitals/:id/resend-welcome-email
//
// Re-sends the onboarding email to the hospital's Admin user.
//
// Response on success: { success, sentTo, accepted, messageId }
// Response on failure: { error, code, details? }
//
// Error codes:
//   HOSPITAL_NOT_FOUND    → 404
//   NO_EMAIL_ON_FILE      → 400 (hospital and Admin both lack an email)
//   SMTP_REJECTED         → 502 (SMTP accepted the connection but rejected the address)
//   SMTP_AUTH_FAILED      → 502 (SMTP_USER / SMTP_PASS wrong)
//   SMTP_SEND_FAILED      → 502 (anything else from Nodemailer)
// ============================================================
router.post(
  '/hospitals/:id/resend-welcome-email',
  authenticatePlatform,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const { id } = req.params;

      // Load hospital + its primary Admin (fallback: any active staff)
      const hospital = await prisma.hospital.findUnique({
        where: { id },
        include: {
          Staff: {
            where: { isActive: true, role: { in: ['Admin', 'ITAdmin'] } },
            take: 1,
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
            },
          },
        },
      });

      if (!hospital) {
        return res.status(404).json({
          error: 'Hospital not found',
          code: 'HOSPITAL_NOT_FOUND',
        });
      }

      const admin = hospital.Staff?.[0];
      const recipient = admin?.email || hospital.email;

      if (!recipient) {
        return res.status(400).json({
          error:
            'No email address on file. Set an email on the hospital or its Admin, then retry.',
          code: 'NO_EMAIL_ON_FILE',
          hospitalId: hospital.id,
          adminId: admin?.id || null,
        });
      }

      // Send. sendWelcomeEmail returns the Nodemailer info object.
      let info;
      try {
        info = await sendWelcomeEmail({
          to: recipient,
          adminName: admin?.firstName || hospital.name,
          hospitalName: hospital.name,
          hospitalSlug: hospital.slug,
          adminUsername: admin?.username || '(see hospital admin)',
        });
      } catch (smtpErr) {
        const code = smtpErr.code || '';
        console.error(
          `❌ [resend-welcome] SMTP failure for ${hospital.name} (${recipient}):`,
          smtpErr.message
        );

        if (code === 'EAUTH' || /auth/i.test(smtpErr.message || '')) {
          return res.status(502).json({
            error:
              'SMTP authentication failed. Check SMTP_USER / SMTP_PASS on the server.',
            code: 'SMTP_AUTH_FAILED',
            details: smtpErr.message,
          });
        }

        if (code === 'EENVELOPE' || /recipient/i.test(smtpErr.message || '')) {
          return res.status(502).json({
            error: `SMTP server rejected the recipient address: ${recipient}`,
            code: 'SMTP_REJECTED',
            details: smtpErr.message,
          });
        }

        return res.status(502).json({
          error: 'Failed to send email through SMTP.',
          code: 'SMTP_SEND_FAILED',
          details: smtpErr.message,
        });
      }

      // Nodemailer returns `accepted` and `rejected` — verify delivery was queued
      if (!info.accepted || info.accepted.length === 0) {
        return res.status(502).json({
          error: `SMTP server did not accept ${recipient}.`,
          code: 'SMTP_REJECTED',
          rejected: info.rejected || [],
          response: info.response,
        });
      }

      console.log(
        `📧 [resend-welcome] ${hospital.name} → ${recipient} | accepted=${JSON.stringify(info.accepted)} | messageId=${info.messageId}`
      );

      return res.json({
        success: true,
        sentTo: recipient,
        accepted: info.accepted,
        messageId: info.messageId,
      });
    } catch (err) {
      console.error('❌ [resend-welcome] Unexpected error:', err);
      return res.status(500).json({
        error: 'Unexpected error while resending welcome email.',
        code: 'INTERNAL_ERROR',
        details: err.message,
      });
    }
  }
);

// ============================================================
// POST /api/platform/hospitals/:id/onboarding-link
//
// Builds a ready-to-share onboarding URL + a pre-filled message
// for the hospital's Admin. Nothing is sent — the superadmin
// copies the link and delivers it manually.
//
// Response:
//   {
//     url:              "https://app.example.com/h/lagos-general/login",
//     patientPortalUrl: "https://app.example.com/patient-login?h=lagos-general",
//     hospitalName:     "Lagos General Hospital",
//     adminName:        "Mary Bello",
//     adminUsername:    "lagos-general-4821",
//     adminEmail:       "admin@lagosgeneral.com",
//     message:          "Hi Mary, here is your NexGen EMR ... (full text)"
//   }
// ============================================================
router.post(
  '/hospitals/:id/onboarding-link',
  authenticatePlatform,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const { id } = req.params;

      const hospital = await prisma.hospital.findUnique({
        where: { id },
        include: {
          Staff: {
            where: { isActive: true, role: { in: ['Admin', 'ITAdmin'] } },
            take: 1,
            select: {
              username: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      });

      if (!hospital) {
        return res.status(404).json({
          error: 'Hospital not found',
          code: 'HOSPITAL_NOT_FOUND',
        });
      }

      const admin = hospital.Staff?.[0];

      const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173')
        .split(',')[0]   // FRONTEND_URL may be a comma-separated list
        .trim()
        .replace(/\/+$/, '');

      const staffLoginUrl = `${frontendUrl}/h/${hospital.slug}/login`;
      const patientPortalUrl = `${frontendUrl}/patient-login?h=${hospital.slug}`;

      const adminName = admin
        ? `${admin.firstName} ${admin.lastName}`
        : 'Admin';

      const adminUsername = admin?.username || '(set by your hospital)';
      const adminEmail = admin?.email || hospital.email || null;

      // Pre-written message the superadmin can copy verbatim
      const message = [
        `Hello ${adminName},`,
        ``,
        `Your hospital ${hospital.name} is now active on NexGen EMR.`,
        ``,
        `STAFF LOGIN`,
        `  URL:      ${staffLoginUrl}`,
        `  Username: ${adminUsername}`,
        `  Password: the one you chose during registration`,
        ``,
        `PATIENT PORTAL (share with your patients)`,
        `  URL: ${patientPortalUrl}`,
        ``,
        `If you have any trouble logging in, reply to this message.`,
        ``,
        `— NexGen EMR`,
      ].join('\n');

      // Log the action to the audit trail
      await prisma.auditLog.create({
        data: {
          tenantId: hospital.id,
          staffId: null,
          action: 'ONBOARDING_LINK_GENERATED',
          module: 'Platform',
          details: `Onboarding link generated for ${hospital.name} (${hospital.slug}) — target: ${adminEmail || 'no email on file'}`,
        },
      }).catch(() => {}); // audit failure must never block the response

      return res.json({
        url: staffLoginUrl,
        patientPortalUrl,
        hospitalName: hospital.name,
        adminName,
        adminUsername,
        adminEmail,
        message,
      });
    } catch (err) {
      console.error('❌ [onboarding-link] Unexpected error:', err);
      return res.status(500).json({
        error: 'Failed to generate onboarding link.',
        code: 'INTERNAL_ERROR',
        details: err.message,
      });
    }
  }
);

// ============================================================
// PATCH /api/platform/hospitals/:id/logo
// ============================================================
router.patch(
  '/hospitals/:id/logo',
  authenticatePlatform,
  requirePlatformAdmin,
  upload.single('logo'),
  async (req, res) => {
    try {
      const { id } = req.params;
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      // ✅ FIX: Pass originalName + mimetype instead of a fake path
      const originalName = req.file.originalname || `logo-${id}.png`;

      // 1. Upload to Cloudinary using your storage helper
      const uploadResult = await storage.uploadFile(
        req.file.buffer, 
        originalName,
        req.file.mimetype
      );

      // 2. Save the Cloudinary URL to the Hospital record
      const hospital = await prisma.hospital.update({
        where: { id },
        data: { logoUrl: uploadResult.url }
      });

      res.json({ success: true, logoUrl: hospital.logoUrl });
    } catch (error) {
      console.error('Logo upload error:', error);
      res.status(500).json({ error: 'Failed to upload logo' });
    }
  }
);

// ============================================================
// PATCH /api/platform/hospitals/:id/trial
//
// Set, extend, or clear a hospital's trial end date.
//
// Request body:
//   { trialEndsAt: "2026-12-31T23:59:59.000Z" }  → set/extend
//   { trialEndsAt: null }                        → clear (no trial enforcement)
//   {}                                           → 400 (field required)
// ============================================================
router.patch(
  '/hospitals/:id/trial',
  authenticatePlatform,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { trialEndsAt } = req.body;

      console.log(`📅 [TRIAL] PATCH received for hospital ${id} → ${trialEndsAt}`);

      // undefined = field omitted = bad request.
      // null / '' = explicit clear = valid.
      if (trialEndsAt === undefined) {
        return res.status(400).json({
          error: 'trialEndsAt is required (send null to clear the trial date)',
        });
      }

      let parsed = null;
      if (trialEndsAt !== null && trialEndsAt !== '') {
        parsed = new Date(trialEndsAt);
        if (isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Invalid date format' });
        }
      }

      const hospital = await prisma.hospital.update({
        where: { id },
        data: { trialEndsAt: parsed },
        select: { id: true, name: true, trialEndsAt: true },
      });

      console.log(
        `📅 [TRIAL] ✅ Updated ${hospital.name} → ${hospital.trialEndsAt ?? '(cleared)'}`
      );

      return res.json({
        success: true,
        hospitalId: hospital.id,
        trialEndsAt: hospital.trialEndsAt,
      });
    } catch (err) {
      console.error('❌ [TRIAL] Error:', err);
      if (err.code === 'P2025') {
        return res.status(404).json({ error: 'Hospital not found' });
      }
      return res.status(500).json({ error: err.message });
    }
  }
);

// ============================================================
// POST /api/platform/hospitals/:id/reset-admin-password
//
// Platform admin resets the password of the primary Admin of a
// hospital. This is the "break glass" path when the hospital
// admin has lost their credentials and no one inside the hospital
// can log in to fix it.
//
// Accepts { newPassword } in the body. If omitted, generates a
// strong temporary password and returns it in the response so the
// platform admin can copy it and hand it to the hospital admin.
//
// Also sets mustChangePassword=true on the staff record (the
// column already exists in your schema) so the admin is forced
// to change it on next login — but note: your current login
// flow does not enforce that flag, so this is informational only
// until you add enforcement. That's fine for now.
// ============================================================
router.post(
  '/hospitals/:id/reset-admin-password',
  authenticatePlatform,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { newPassword: providedPassword } = req.body || {};

      // Load hospital + its primary admin
      const hospital = await prisma.hospital.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          slug: true,
          Staff: {
            where: { role: { in: ['Admin', 'ITAdmin'] }, isActive: true },
            orderBy: { createdAt: 'asc' },   // earliest admin = the primary one
            take: 1,
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              username: true,
              employeeId: true,
              role: true,
            },
          },
        },
      });

      if (!hospital) {
        return res.status(404).json({ error: 'Hospital not found' });
      }
      const admin = hospital.Staff?.[0];
      if (!admin) {
        return res.status(404).json({
          error: 'No active Admin or ITAdmin found for this hospital. '
            + 'Create one via Staff Management first (requires hospital login).',
          code: 'NO_ADMIN_ON_FILE',
        });
      }

      // Validate provided password, or generate one
      let password;
      let generated = false;
      if (providedPassword) {
        if (typeof providedPassword !== 'string' || providedPassword.length < 8) {
          return res.status(400).json({
            error: 'newPassword must be at least 8 characters',
          });
        }
        password = providedPassword;
      } else {
        // 12-char password: mixed case + digits + symbol, no ambiguous chars
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
        const symbols = '!@#$%&*';
        let out = '';
        for (let i = 0; i < 10; i++) {
          out += alphabet[Math.floor(Math.random() * alphabet.length)];
        }
        out += symbols[Math.floor(Math.random() * symbols.length)];
        out += Math.floor(Math.random() * 10);
        password = out;
        generated = true;
      }

      const hashed = await bcrypt.hash(password, SALT_ROUNDS);

      await prisma.$transaction(async (tx) => {
        await tx.staff.update({
          where: { id: admin.id },
          data: {
            password: hashed,
            mustChangePassword: true,
            // Clear any lockout state
            isActive: true,
          },
        });

        // Audit at platform level (tenantId set to the hospital so
        // its own audit log shows the platform intervention too)
        await tx.auditLog.create({
          data: {
            tenantId: hospital.id,
            staffId: null,   // platform action — no staffId
            action: 'PLATFORM_RESET_ADMIN_PASSWORD',
            module: 'Auth',
            details:
              `Platform admin reset password for hospital Admin `
              + `${admin.firstName} ${admin.lastName} (${admin.email}). `
              + `Generated: ${generated ? 'yes' : 'no'}.`,
          },
        }).catch(() => {}); // audit failure must not block the reset
      });

      console.log(
        `🔑 [PLATFORM] Password reset for ${hospital.name} — admin ${admin.email}`
      );

      return res.json({
        success: true,
        hospitalName: hospital.name,
        admin: {
          id: admin.id,
          name: `${admin.firstName} ${admin.lastName}`,
          email: admin.email,
          username: admin.username,
          employeeId: admin.employeeId,
          role: admin.role,
        },
        // Return the plaintext password ONLY on this response so
        // the platform admin can copy it. Never stored.
        newPassword: password,
        generated,
        loginUrl: `${(process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].replace(/\/+$/, '')}/h/${hospital.slug}/login`,
      });
    } catch (err) {
      console.error('❌ [PLATFORM] reset-admin-password error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);

module.exports = router;
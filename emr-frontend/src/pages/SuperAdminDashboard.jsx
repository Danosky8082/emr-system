// src/pages/SuperAdminDashboard.jsx
// ============================================================
// Trial enforcement is LIVE. Expired trials return 402
// TRIAL_EXPIRED from all tenant-scoped API routes. Platform
// admins can extend or clear trial dates from this dashboard.
// ============================================================

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { usePlatformAuth } from '../context/PlatformAuthContext';
import api from '../api/client';
import Modal from '../components/Modal';
import './Dashboard.css';
import { clearAllSessions } from '../utils/clearAllSessions';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';

// ============================================================
// INLINE QR CODE
// ============================================================
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const res = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let i = 0; i < ecCount; i++) res[i] ^= gfMul(gen[i + 1], factor);
  }
  return res;
}

const EC_CODEWORDS = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};

const TOTAL_CODEWORDS = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];

const ALIGNMENT_POSITIONS = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

function buildMatrix(version, dataBytes, ecLevel) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () =>
    new Array(size).fill(false)
  );
  const isFunction = Array.from({ length: size }, () =>
    new Array(size).fill(false)
  );

  const setFunc = (r, c, v) => {
    modules[r][c] = v;
    isFunction[r][c] = true;
  };

  const drawFinder = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const isBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (!isBorder) setFunc(rr, cc, isOuter || isInner);
        else setFunc(rr, cc, false);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  const alignPos = ALIGNMENT_POSITIONS[version - 1];
  for (const r of alignPos) {
    for (const c of alignPos) {
      if (isFunction[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
          const isCenter = dr === 0 && dc === 0;
          setFunc(r + dr, c + dc, isEdge || isCenter);
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    if (!isFunction[8][i]) setFunc(8, i, false);
    if (!isFunction[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunction[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
    if (!isFunction[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
  }
  setFunc(8, size - 8, true);
  setFunc(size - 8, 8, true);

  const totalCodewords = TOTAL_CODEWORDS[version - 1];
  const ecCount = EC_CODEWORDS[ecLevel][version - 1];
  const dataCount = totalCodewords - ecCount;

  const data = [...dataBytes];
  while (data.length < dataCount) {
    data.push(0xec);
    if (data.length < dataCount) data.push(0x11);
  }
  const dataArr = data.slice(0, dataCount);

  const ec = rsEncode(dataArr, ecCount);
  const allCodewords = [...dataArr, ...ec];

  const bits = [];
  for (const byte of allCodewords) {
    for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);
  }

  let bitIndex = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (isFunction[row][c]) continue;
        if (bitIndex < bits.length) {
          modules[row][c] = bits[bitIndex] === 1;
          bitIndex++;
        }
      }
    }
    upward = !upward;
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFunction[r][c]) continue;
      if ((r + c) % 2 === 0) modules[r][c] = !modules[r][c];
    }
  }

  const ecBits = { L: 1, M: 0, Q: 3, H: 2 }[ecLevel];
  const formatData = (ecBits << 3) | 0;
  let formatBits = formatData << 10;
  for (let i = 14; i >= 10; i--) {
    if ((formatBits >> i) & 1) formatBits ^= 0x537 << (i - 10);
  }
  formatBits = ((formatData << 10) | formatBits) ^ 0x5412;

  const setFormatBit = (r, c, bit) => {
    modules[r][c] = bit === 1;
    isFunction[r][c] = true;
  };

  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> i) & 1;
    if (i < 6) setFormatBit(8, i, bit);
    else if (i < 8) setFormatBit(8, i + 1, bit);
    else if (i < 9) setFormatBit(7, i - 8 + 8, bit);
    else setFormatBit(14 - i, 8, bit);

    if (i < 8) setFormatBit(size - 1 - i, 8, bit);
    else if (i < 9) setFormatBit(8, size - 15 + i, bit);
    else setFormatBit(8, size - 15 + i, bit);
  }
  setFormatBit(size - 8, 8, true);

  return modules;
}

function encodeQR(text, ecLevel = 'M') {
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }

  for (let v = 1; v <= 10; v++) {
    const totalCodewords = TOTAL_CODEWORDS[v - 1];
    const ecCount = EC_CODEWORDS[ecLevel][v - 1];
    const dataCount = totalCodewords - ecCount;
    const maxBytes = dataCount - 2;

    if (bytes.length <= maxBytes) {
      const stream = [0x4, bytes.length, ...bytes];
      return buildMatrix(v, stream, ecLevel);
    }
  }

  const v = 10;
  const stream = [0x4, bytes.length, ...bytes.slice(0, 200)];
  return buildMatrix(v, stream, ecLevel);
}

function InlineQRCode({ value, size = 220, fg = '#000000', bg = '#ffffff' }) {
  const matrix = useMemo(() => {
    try {
      return encodeQR(value, 'M');
    } catch (err) {
      console.error('QR encode failed:', err);
      return null;
    }
  }, [value]);

  if (!matrix) {
    return (
      <div
        style={{
          width: size, height: size,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: '#f3f4f6', border: '1px solid #d1d5db',
          borderRadius: '8px', fontSize: '12px', color: '#6b7280',
        }}
      >
        QR unavailable
      </div>
    );
  }

  const n = matrix.length;
  const cell = size / n;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(
          <rect key={`${r}-${c}`} x={c * cell} y={r * cell} width={cell} height={cell} fill={fg} />
        );
      }
    }
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', background: bg }}>
      {rects}
    </svg>
  );
}

// ============================================================
// CHART COLOR PALETTE (module-level constant)
// ============================================================
const CHART_COLORS = {
  plans: ['#0f3460', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'],
  status: {
    'Active': '#10b981',
    'Trial (active)': '#3b82f6',
    'Trial (expired)': '#ef4444',
    'Suspended': '#f59e0b',
  },
};

// ============================================================
// MAIN COMPONENT
// ============================================================
const SuperAdminDashboard = () => {
  const navigate = useNavigate();
  const { token, user, logout } = usePlatformAuth();

  const [activeTab, setActiveTab] = useState('hospitals');

  const [hospitals, setHospitals] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDeleted, setShowDeleted] = useState(false);

  // Quick add
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    name: '', slug: '', code: '', email: '', phone: '',
    address: '', city: '', state: '', plan: 'trial',
  });

  // Edit
  const [editingHospital, setEditingHospital] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '', slug: '', code: '', usernamePrefix: '',
    email: '', phone: '', address: '', city: '', state: '', plan: 'trial',
    trialEndsAt: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Credentials
  const [credentialsFor, setCredentialsFor] = useState(null);
  const [credentialsData, setCredentialsData] = useState(null);
  const [credentialsLoading, setCredentialsLoading] = useState(false);

  // Deletion
  const [deletingId, setDeletingId] = useState(null);

  // Onboarding
  const [onboardingLinkFor, setOnboardingLinkFor] = useState(null);
  const [onboardingData, setOnboardingData] = useState(null);
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardingView, setOnboardingView] = useState('link');

  // Platform users
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '', email: '', password: '',
    firstName: '', lastName: '', role: 'PlatformSupport',
  });

  // Logo management
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [showLogoModal, setShowLogoModal] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef(null);

  // Reset admin password
  const [resetPwFor, setResetPwFor] = useState(null);
  const [resetPwResult, setResetPwResult] = useState(null);
  const [resetPwLoading, setResetPwLoading] = useState(false);
  const [resetPwCustom, setResetPwCustom] = useState('');

  const apiClient = api;

  // ═══════════════════════════════════════════════════════
  // DATA FETCH
  // ═══════════════════════════════════════════════════════
  const fetchData = async () => {
    setLoading(true);
    try {
      const [hospitalsRes, statsRes] = await Promise.all([
        apiClient.get('/platform/hospitals'),
        apiClient.get('/platform/stats'),
      ]);
      setHospitals(hospitalsRes.data);
      setStats(statsRes.data);
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        toast.error('Session expired. Please log in again.');
        logout();
        navigate('/platform/login');
      } else {
        toast.error('Failed to load hospitals');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await apiClient.get('/platform/users');
      setUsers(res.data);
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        toast.error('Session expired. Please log in again.');
        logout();
        navigate('/platform/login');
      } else {
        toast.error('Failed to load platform users');
      }
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchData();
      fetchUsers();
    } else {
      navigate('/platform/login');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // ═══════════════════════════════════════════════════════
  // DERIVED / CHART DATA (hooks must be inside the component)
  // ═══════════════════════════════════════════════════════
  const planDistribution = useMemo(() => {
    const active = hospitals.filter((h) => !h.deletedAt);
    const counts = {};
    active.forEach((h) => {
      const plan = (h.plan || 'trial').toLowerCase();
      counts[plan] = (counts[plan] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value,
    }));
  }, [hospitals]);

  const statusDistribution = useMemo(() => {
    const active = hospitals.filter((h) => !h.deletedAt);
    const now = Date.now();
    const buckets = {
      Active: 0,
      'Trial (active)': 0,
      'Trial (expired)': 0,
      Suspended: 0,
    };
    active.forEach((h) => {
      if (!h.isActive) { buckets.Suspended++; return; }
      const isTrial = h.plan === 'trial';
      const expired = isTrial && h.trialEndsAt && new Date(h.trialEndsAt).getTime() < now;
      if (expired) buckets['Trial (expired)']++;
      else if (isTrial) buckets['Trial (active)']++;
      else buckets.Active++;
    });
    return Object.entries(buckets)
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({ name, value }));
  }, [hospitals]);

  const topHospitalsByStaff = useMemo(() => {
    return [...hospitals]
      .filter((h) => !h.deletedAt)
      .sort((a, b) => (b._count?.Staff || 0) - (a._count?.Staff || 0))
      .slice(0, 8)
      .map((h) => ({
        name: h.name.length > 18 ? h.name.slice(0, 17) + '…' : h.name,
        Staff: h._count?.Staff || 0,
        Patients: h._count?.Patient || 0,
      }));
  }, [hospitals]);

  const visibleHospitals = useMemo(() => {
    return showDeleted ? hospitals : hospitals.filter((h) => !h.deletedAt);
  }, [hospitals, showDeleted]);

  const deletedCount = hospitals.filter((h) => !!h.deletedAt).length;
  const activeCount = hospitals.filter((h) => !h.deletedAt).length;

  const expiredTrialCount = hospitals.filter(
    (h) =>
      !h.deletedAt &&
      h.plan === 'trial' &&
      h.trialEndsAt &&
      new Date(h.trialEndsAt).getTime() < Date.now()
  ).length;

  // ═══════════════════════════════════════════════════════
  // QUICK ADD
  // ═══════════════════════════════════════════════════════
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/platform/hospitals', formData);
      toast.success(
        `Hospital created with ${res.data?._meta?.rolesCreated ?? 20} role permissions!`
      );
      setShowModal(false);
      setFormData({
        name: '', slug: '', code: '', email: '', phone: '',
        address: '', city: '', state: '', plan: 'trial',
      });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to create hospital');
    }
  };

  // ═══════════════════════════════════════════════════════
  // SUSPEND / REACTIVATE
  // ═══════════════════════════════════════════════════════
  const handleSuspend = async (id) => {
    if (!window.confirm('Suspend this hospital? Staff will be unable to log in.')) return;
    try {
      await apiClient.patch(`/platform/hospitals/${id}/suspend`);
      toast.success('Hospital suspended');
      fetchData();
    } catch {
      toast.error('Failed to suspend');
    }
  };

  const handleReactivate = async (id) => {
    try {
      await apiClient.patch(`/platform/hospitals/${id}/reactivate`);
      toast.success('Hospital reactivated');
      fetchData();
    } catch {
      toast.error('Failed to reactivate');
    }
  };

  // ═══════════════════════════════════════════════════════
  // EDIT
  // ═══════════════════════════════════════════════════════
  const handleOpenEdit = (h) => {
    setEditingHospital(h);
    setEditForm({
      name: h.name || '',
      slug: h.slug || '',
      code: h.code || '',
      usernamePrefix: h.usernamePrefix || '',
      email: h.email || '',
      phone: h.phone || '',
      address: h.address || '',
      city: h.city || '',
      state: h.state || '',
      plan: h.plan || 'trial',
      trialEndsAt: h.trialEndsAt || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingHospital) return;
    setSavingEdit(true);
    try {
      const { trialEndsAt, ...baseFields } = editForm;
      await apiClient.patch(
        `/platform/hospitals/${editingHospital.id}`,
        baseFields
      );
      if (trialEndsAt !== undefined) {
        await apiClient.patch(
          `/platform/hospitals/${editingHospital.id}/trial`,
          { trialEndsAt: trialEndsAt || null }
        );
      }
      toast.success('Hospital details updated');
      setEditingHospital(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to save changes');
    } finally {
      setSavingEdit(false);
    }
  };

  // ═══════════════════════════════════════════════════════
  // SOFT DELETE / RESTORE / HARD DELETE
  // ═══════════════════════════════════════════════════════
  const handleSoftDelete = async (h) => {
    const ok = window.confirm(
      `⚠️ Soft-delete "${h.name}"?\n\n` +
      `• Staff cannot log in\n` +
      `• Existing data is preserved\n` +
      `• You can restore it later\n\n` +
      `Click OK to continue.`
    );
    if (!ok) return;

    setDeletingId(h.id);
    try {
      await apiClient.patch(`/platform/hospitals/${h.id}/soft-delete`, {
        reason: 'Deleted from platform dashboard',
      });
      toast.success(`"${h.name}" marked as deleted`);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Soft-delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestore = async (h) => {
    const ok = window.confirm(
      `Restore "${h.name}"?\n\nThis will reactivate the hospital and its staff.`
    );
    if (!ok) return;

    setDeletingId(h.id);
    try {
      await apiClient.patch(`/platform/hospitals/${h.id}/restore`);
      toast.success(`"${h.name}" restored`);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Restore failed');
    } finally {
      setDeletingId(null);
    }
  };

  const handleHardDelete = async (h) => {
    const typedSlug = window.prompt(
      `🔥 PERMANENT DELETE of "${h.name}"\n\n` +
      `This erases ALL data for this hospital:\n` +
      `  • Staff accounts\n` +
      `  • Patient records\n` +
      `  • Bills, prescriptions, lab orders\n` +
      `  • Audit logs\n\n` +
      `THIS CANNOT BE UNDONE.\n\n` +
      `Type the slug "${h.slug}" to confirm:`
    );
    if (typedSlug !== h.slug) {
      toast.error('Slug did not match — aborted');
      return;
    }

    const phrase = window.prompt(`Type DELETE (all caps) to permanently delete "${h.name}":`);
    if (phrase !== 'DELETE') {
      toast.error('Confirmation phrase did not match — aborted');
      return;
    }

    setDeletingId(h.id);
    try {
      await apiClient.delete(`/platform/hospitals/${h.id}/hard-delete`, {
        data: { slug: h.slug, deletePhrase: 'DELETE' },
      });
      toast.success(`"${h.name}" permanently deleted`);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Permanent delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  // ═══════════════════════════════════════════════════════
  // CREDENTIALS
  // ═══════════════════════════════════════════════════════
  const handleShowCredentials = async (h) => {
    setCredentialsFor(h);
    setCredentialsData(null);
    setCredentialsLoading(true);
    try {
      const res = await apiClient.post(`/platform/hospitals/${h.id}/onboarding-link`);
      setCredentialsData(res.data);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to load credentials');
      setCredentialsFor(null);
    } finally {
      setCredentialsLoading(false);
    }
  };

  // ═══════════════════════════════════════════════════════
  // RESET ADMIN PASSWORD
  // ═══════════════════════════════════════════════════════
  const handleResetAdminPassword = (hospital) => {
    setResetPwFor(hospital);
    setResetPwResult(null);
    setResetPwCustom('');
  };

  const confirmResetAdminPassword = async () => {
    if (!resetPwFor) return;
    if (!window.confirm(
      `⚠️ Reset the Admin password for "${resetPwFor.name}"?\n\n`
      + `This will IMMEDIATELY change the password. The current Admin `
      + `will be locked out with their old password.\n\n`
      + `Click OK to proceed.`
    )) return;

    setResetPwLoading(true);
    try {
      const body = resetPwCustom.trim()
        ? { newPassword: resetPwCustom.trim() }
        : {};
      const res = await apiClient.post(
        `/platform/hospitals/${resetPwFor.id}/reset-admin-password`,
        body
      );
      setResetPwResult(res.data);
      toast.success(`Password reset for ${res.data.admin.email}`);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to reset admin password');
    } finally {
      setResetPwLoading(false);
    }
  };

  // ═══════════════════════════════════════════════════════
  // ONBOARDING
  // ═══════════════════════════════════════════════════════
  const handleGetOnboardingLink = async (hospital) => {
    setOnboardingLinkFor(hospital);
    setOnboardingData(null);
    setOnboardingView('link');
    setOnboardingLoading(true);

    try {
      const res = await apiClient.post(
        `/platform/hospitals/${hospital.id}/onboarding-link`
      );
      setOnboardingData(res.data);
    } catch (error) {
      const msg =
        (typeof error.response?.data === 'object' && error.response?.data?.error) ||
        error.message ||
        'Failed to generate onboarding link';
      toast.error(msg);
      setOnboardingLinkFor(null);
    } finally {
      setOnboardingLoading(false);
    }
  };

  // ═══════════════════════════════════════════════════════
  // AUTO-ADVANCE
  // ═══════════════════════════════════════════════════════
  const handleAutoAdvanceChange = async (hospitalId, value) => {
    const normalized = value === '' ? null : parseInt(value, 10);

    if (normalized !== null && (isNaN(normalized) || normalized < 1 || normalized > 1440)) {
      toast.error('Must be between 1 and 1440 minutes');
      return;
    }

    try {
      await apiClient.patch(`/platform/hospitals/${hospitalId}/settings`, {
        autoAdvanceBillingAfterMinutes: normalized,
      });
      toast.success(
        normalized
          ? `Auto-advance set to ${normalized} minute(s)`
          : 'Auto-advance disabled (manual click required)'
      );
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update setting');
    }
  };

  // ═══════════════════════════════════════════════════════
  // BACKFILLS
  // ═══════════════════════════════════════════════════════
  const handleBackfillPermissions = async () => {
    if (!window.confirm(
      'Recreate role permissions for ALL hospitals?\n\n' +
      'This will DELETE and recreate every RolePermission row for every hospital ' +
      'using the canonical 20-role template.\n\n' +
      'Use this only if permissions look broken.'
    )) return;

    try {
      const res = await apiClient.post('/platform/backfill-permissions');
      const total = res.data.results.reduce((sum, r) => sum + r.rolesCreated, 0);
      toast.success(`Fixed permissions for ${res.data.results.length} hospitals (${total} roles recreated)`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Backfill failed');
    }
  };

  const handleBackfillStarterData = async () => {
    if (!window.confirm(
      'Recreate clinics, wards, departments, services, and configs for ALL hospitals?\n\n' +
      'This will DELETE and recreate all starter data using the canonical templates.\n\n' +
      'Use this only if a hospital is missing starter data.'
    )) return;

    try {
      const res = await apiClient.post('/platform/backfill-starter-data');
      toast.success(`Fixed starter data for ${res.data.results.length} hospitals`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Backfill failed');
    }
  };

  // ═══════════════════════════════════════════════════════
  // PLATFORM USERS
  // ═══════════════════════════════════════════════════════
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!userForm.username || !userForm.email || !userForm.password || !userForm.firstName || !userForm.lastName) {
      toast.error('All fields are required');
      return;
    }
    if (userForm.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    try {
      await apiClient.post('/platform/users', userForm);
      toast.success(`✅ Platform user "${userForm.username}" created!`);
      setShowUserModal(false);
      setUserForm({ username: '', email: '', password: '', firstName: '', lastName: '', role: 'PlatformSupport' });
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to create platform user');
    }
  };

  const handleToggleActive = async (u) => {
    if (u.id === user?.id) { toast.error('You cannot deactivate yourself'); return; }
    if (!window.confirm(`${u.isActive ? 'Deactivate' : 'Activate'} ${u.username}?`)) return;
    try {
      await apiClient.patch(`/platform/users/${u.id}`, { isActive: !u.isActive });
      toast.success(`User ${u.isActive ? 'deactivated' : 'activated'}`);
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update user');
    }
  };

  const handleChangeRole = async (u, newRole) => {
    if (u.id === user?.id && newRole !== 'PlatformAdmin') {
      toast.error('You cannot change your own role');
      return;
    }
    try {
      await apiClient.patch(`/platform/users/${u.id}`, { role: newRole });
      toast.success(`Role updated to ${newRole}`);
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update role');
    }
  };

  const handleResetUserPassword = async (u) => {
    const newPassword = prompt(`Enter new password for ${u.username} (minimum 8 characters):`);
    if (!newPassword) return;
    if (newPassword.length < 8) { toast.error('Password must be at least 8 characters'); return; }
    try {
      await apiClient.post(`/platform/users/${u.id}/reset-password`, { newPassword });
      toast.success(`Password reset for ${u.username}`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to reset password');
    }
  };

  const handleLogout = () => {
    clearAllSessions();
    logout();
    navigate('/platform/login');
  };

  // ═══════════════════════════════════════════════════════
  // LOGO UPLOAD
  // ═══════════════════════════════════════════════════════
  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedHospital) return;

    const formData = new FormData();
    formData.append('logo', file);

    setUploadingLogo(true);
    const toastId = toast.loading('Uploading logo...');

    try {
      const res = await apiClient.patch(
        `/platform/hospitals/${selectedHospital.id}/logo`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      toast.success('Logo updated successfully!', { id: toastId });

      setHospitals((prev) =>
        prev.map((h) =>
          h.id === selectedHospital.id ? { ...h, logoUrl: res.data.logoUrl } : h
        )
      );
      setSelectedHospital((prev) => ({ ...prev, logoUrl: res.data.logoUrl }));
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to upload logo', { id: toastId });
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    if (!selectedHospital) return;
    if (!window.confirm("Remove this hospital's custom logo?")) return;

    try {
      await apiClient.patch(`/platform/hospitals/${selectedHospital.id}/logo`, {
        logoUrl: null,
      });
      toast.success('Logo removed');

      setHospitals((prev) =>
        prev.map((h) =>
          h.id === selectedHospital.id ? { ...h, logoUrl: null } : h
        )
      );
      setSelectedHospital((prev) => ({ ...prev, logoUrl: null }));
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to remove logo');
    }
  };

  // ═══════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════
  const formatDate = (date) => {
    if (!date) return 'Never';
    return new Date(date).toLocaleString('en-NG', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };

  const getTrialStatus = (h) => {
    if (h.plan !== 'trial' || !h.trialEndsAt) {
      return { label: h.plan, color: '#6b7280', bg: '#f3f4f6' };
    }
    const daysLeft = Math.ceil(
      (new Date(h.trialEndsAt) - new Date()) / (1000 * 60 * 60 * 24)
    );
    if (daysLeft < 0) return { label: 'Trial expired', color: '#991b1b', bg: '#fee2e2' };
    if (daysLeft <= 3) return { label: `${daysLeft}d left`, color: '#92400e', bg: '#fef3c7' };
    return { label: `${daysLeft}d left`, color: '#065f46', bg: '#d1fae5' };
  };

  const getRoleBadgeColor = (role) => {
    const colors = {
      PlatformAdmin: { bg: '#fee2e2', color: '#991b1b' },
      PlatformSupport: { bg: '#dbeafe', color: '#1e40af' },
      PlatformBilling: { bg: '#fef3c7', color: '#92400e' },
    };
    return colors[role] || { bg: '#f3f4f6', color: '#374151' };
  };

  // ═══════════════════════════════════════════════════════
  // RESET PASSWORD MESSAGE BUILDER
  // ═══════════════════════════════════════════════════════
  const buildResetPasswordMessage = (r) => {
    if (!r) return '';
    const adminName = r.admin?.name || 'Admin';
    const username = r.admin?.username || r.admin?.employeeId || '(see admin)';
    return [
      `Hi ${adminName},`,
      ``,
      `Your NexGen EMR password for ${r.hospitalName} has been reset.`,
      ``,
      `Username: ${username}`,
      `New password: ${r.newPassword}`,
      `Login: ${r.loginUrl}`,
      ``,
      `Please log in and change your password immediately.`,
      ``,
      `— NexGen EMR Platform`,
    ].join('\n');
  };

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      {/* ═══════════════════════════════════════════════════
          HERO HEADER — professional platform overview
          ═══════════════════════════════════════════════════ */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f3460 0%, #1a4a7a 50%, #2563eb 100%)',
          borderRadius: '20px',
          padding: '32px 36px',
          marginBottom: '24px',
          color: 'white',
          position: 'relative',
          overflow: 'hidden',
          boxShadow: '0 10px 30px rgba(15, 52, 96, 0.25)',
        }}
      >
        <div
          style={{
            position: 'absolute', top: '-60px', right: '-60px',
            width: '200px', height: '200px', borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.08)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute', bottom: '-80px', right: '100px',
            width: '160px', height: '160px', borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.06)',
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
            flexWrap: 'wrap', gap: '16px', position: 'relative', zIndex: 1,
          }}
        >
          <div>
            <div
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                background: 'rgba(255, 255, 255, 0.15)',
                padding: '6px 14px', borderRadius: '20px',
                fontSize: '11px', fontWeight: '700', letterSpacing: '0.5px',
                marginBottom: '12px',
              }}
            >
              <span
                style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: '#10b981', boxShadow: '0 0 8px #10b981',
                }}
              />
              LIVE PLATFORM
            </div>
            <h1
              style={{
                margin: 0, fontSize: '32px', fontWeight: '800',
                letterSpacing: '-0.5px', lineHeight: 1.1,
              }}
            >
              NexGen EMR
            </h1>
            <p
              style={{
                margin: '8px 0 0 0', fontSize: '15px',
                color: 'rgba(255, 255, 255, 0.85)', fontWeight: '500',
              }}
            >
              Multi-tenant Hospital Management Platform
            </p>
            {user && (
              <p
                style={{
                  margin: '16px 0 0 0', fontSize: '13px',
                  color: 'rgba(255, 255, 255, 0.75)',
                }}
              >
                Signed in as{' '}
                <strong style={{ color: 'white' }}>
                  {user.firstName} {user.lastName}
                </strong>{' '}
                · <span style={{ opacity: 0.85 }}>{user.role}</span>
              </p>
            )}
          </div>

          <div
            className="platform-actions"
            style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
          >
            {activeTab === 'hospitals' && (
              <>
                <button
                  className="btn btn-primary"
                  onClick={() => navigate('/register-hospital')}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    background: 'white', color: '#0f3460', border: 'none',
                    padding: '10px 20px', borderRadius: '10px',
                    fontWeight: '700', cursor: 'pointer', fontSize: '14px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                  }}
                >
                  🚀 Register Hospital
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowModal(true)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    background: 'rgba(255, 255, 255, 0.15)', color: 'white',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    padding: '10px 20px', borderRadius: '10px',
                    fontWeight: '700', cursor: 'pointer', fontSize: '14px',
                    backdropFilter: 'blur(10px)',
                  }}
                >
                  ➕ Quick Add
                </button>
              </>
            )}
            {activeTab === 'users' && (
              <button
                className="btn btn-primary"
                onClick={() => setShowUserModal(true)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  background: 'white', color: '#0f3460', border: 'none',
                  padding: '10px 20px', borderRadius: '10px',
                  fontWeight: '700', cursor: 'pointer', fontSize: '14px',
                }}
              >
                ➕ Add Platform User
              </button>
            )}
            <button
              onClick={handleLogout}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                background: 'rgba(239, 68, 68, 0.9)', color: 'white',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                padding: '10px 20px', borderRadius: '10px',
                fontWeight: '700', cursor: 'pointer', fontSize: '14px',
              }}
            >
              🚪 Logout
            </button>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          TABS
          ═══════════════════════════════════════════════════ */}
      <div
        style={{
          display: 'flex', gap: '4px', marginBottom: '20px', padding: '6px',
          background: 'white', borderRadius: '12px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.06)', maxWidth: '500px',
        }}
      >
        <button
          onClick={() => setActiveTab('hospitals')}
          style={{
            flex: 1, padding: '10px 20px', border: 'none', borderRadius: '8px',
            background: activeTab === 'hospitals' ? '#0f3460' : 'transparent',
            color: activeTab === 'hospitals' ? 'white' : '#6b7280',
            fontWeight: 600, fontSize: '14px', cursor: 'pointer', transition: 'all 0.2s',
          }}
        >
          🏥 Hospitals ({activeCount})
        </button>
        <button
          onClick={() => setActiveTab('users')}
          style={{
            flex: 1, padding: '10px 20px', border: 'none', borderRadius: '8px',
            background: activeTab === 'users' ? '#0f3460' : 'transparent',
            color: activeTab === 'users' ? 'white' : '#6b7280',
            fontWeight: 600, fontSize: '14px', cursor: 'pointer', transition: 'all 0.2s',
          }}
        >
          👥 Platform Users ({users.length})
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════
          HOSPITALS TAB
          ═══════════════════════════════════════════════════ */}
      {activeTab === 'hospitals' && (
        <>
          {/* ═══ STAT CARDS ═══ */}
          {stats && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '16px',
                marginBottom: '24px',
              }}
            >
              <div
                style={{
                  background: 'white', padding: '22px 24px', borderRadius: '16px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                  borderLeft: '5px solid #0f3460',
                  display: 'flex', alignItems: 'center', gap: '16px',
                }}
              >
                <div
                  style={{
                    width: '52px', height: '52px', borderRadius: '12px',
                    background: 'linear-gradient(135deg, #0f3460, #1a4a7a)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '26px',
                  }}
                >🏥</div>
                <div>
                  <div style={{ fontSize: '30px', fontWeight: '800', color: '#0f3460', lineHeight: 1 }}>
                    {stats.totalHospitals}
                  </div>
                  <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '600', marginTop: '4px' }}>
                    Total Hospitals
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: 'white', padding: '22px 24px', borderRadius: '16px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                  borderLeft: '5px solid #10b981',
                  display: 'flex', alignItems: 'center', gap: '16px',
                }}
              >
                <div
                  style={{
                    width: '52px', height: '52px', borderRadius: '12px',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '26px',
                  }}
                >✅</div>
                <div>
                  <div style={{ fontSize: '30px', fontWeight: '800', color: '#10b981', lineHeight: 1 }}>
                    {stats.activeHospitals}
                  </div>
                  <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '600', marginTop: '4px' }}>
                    Active Hospitals
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: 'white', padding: '22px 24px', borderRadius: '16px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                  borderLeft: '5px solid #3b82f6',
                  display: 'flex', alignItems: 'center', gap: '16px',
                }}
              >
                <div
                  style={{
                    width: '52px', height: '52px', borderRadius: '12px',
                    background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '26px',
                  }}
                >👥</div>
                <div>
                  <div style={{ fontSize: '30px', fontWeight: '800', color: '#3b82f6', lineHeight: 1 }}>
                    {stats.totalStaff}
                  </div>
                  <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '600', marginTop: '4px' }}>
                    Total Staff
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: 'white', padding: '22px 24px', borderRadius: '16px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                  borderLeft: '5px solid #8b5cf6',
                  display: 'flex', alignItems: 'center', gap: '16px',
                }}
              >
                <div
                  style={{
                    width: '52px', height: '52px', borderRadius: '12px',
                    background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '26px',
                  }}
                >👤</div>
                <div>
                  <div style={{ fontSize: '30px', fontWeight: '800', color: '#8b5cf6', lineHeight: 1 }}>
                    {stats.totalPatients}
                  </div>
                  <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '600', marginTop: '4px' }}>
                    Total Patients
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══ ANALYTICS CHARTS ═══ */}
          {stats && hospitals.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
                gap: '20px',
                marginBottom: '24px',
              }}
            >
              {/* Plan distribution pie */}
              <div
                style={{
                  background: 'white', borderRadius: '16px', padding: '24px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                }}
              >
                <div style={{ marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#0f3460' }}>
                    📊 Plan Distribution
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#6b7280' }}>
                    Active hospitals by subscription plan
                  </p>
                </div>
                {planDistribution.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', color: '#9ca3af' }}>
                    No data yet
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={planDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        innerRadius={50}
                        paddingAngle={3}
                        label={({ name, value }) => `${name}: ${value}`}
                        labelLine={false}
                        fontSize={12}
                      >
                        {planDistribution.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={CHART_COLORS.plans[index % CHART_COLORS.plans.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px', border: '1px solid #e5e7eb',
                          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                        }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        iconType="circle"
                        wrapperStyle={{ fontSize: '12px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Status distribution pie */}
              <div
                style={{
                  background: 'white', borderRadius: '16px', padding: '24px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                }}
              >
                <div style={{ marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#0f3460' }}>
                    🎯 Hospital Status
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#6b7280' }}>
                    Active · Trial · Suspended breakdown
                  </p>
                </div>
                {statusDistribution.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', color: '#9ca3af' }}>
                    No data yet
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={statusDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        innerRadius={50}
                        paddingAngle={3}
                        label={({ name, value }) => `${name}: ${value}`}
                        labelLine={false}
                        fontSize={12}
                      >
                        {statusDistribution.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={
                              CHART_COLORS.status[entry.name] ||
                              CHART_COLORS.plans[index % CHART_COLORS.plans.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px', border: '1px solid #e5e7eb',
                          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                        }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        iconType="circle"
                        wrapperStyle={{ fontSize: '12px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* ═══ TOP HOSPITALS BAR ═══ */}
          {stats && topHospitalsByStaff.length > 0 && (
            <div
              style={{
                background: 'white', borderRadius: '16px', padding: '24px',
                marginBottom: '24px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
              }}
            >
              <div
                style={{
                  display: 'flex', justifyContent: 'space-between',
                  alignItems: 'center', flexWrap: 'wrap', gap: '8px',
                  marginBottom: '16px',
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#0f3460' }}>
                    📈 Top Hospitals by Activity
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#6b7280' }}>
                    Staff and patient counts — top 8 hospitals
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: '#374151' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{
                      width: '12px', height: '12px', borderRadius: '3px',
                      background: '#0f3460', display: 'inline-block',
                    }} />
                    Staff
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{
                      width: '12px', height: '12px', borderRadius: '3px',
                      background: '#10b981', display: 'inline-block',
                    }} />
                    Patients
                  </span>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={340}>
                <BarChart
                  data={topHospitalsByStaff}
                  margin={{ top: 10, right: 20, left: 10, bottom: 60 }}
                  barCategoryGap="20%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    height={80}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px', border: '1px solid #e5e7eb',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                    }}
                  />
                  <Bar dataKey="Staff" fill="#0f3460" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Patients" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {expiredTrialCount > 0 && (
            <div
              style={{
                background: '#fee2e2', border: '1px solid #ef4444',
                borderRadius: '8px', padding: '12px 16px', marginBottom: '12px',
                display: 'flex', alignItems: 'center', gap: '10px',
                fontSize: '13px', color: '#991b1b',
              }}
            >
              <span style={{ fontSize: '20px' }}>⏳</span>
              <div>
                <strong>{expiredTrialCount}</strong> hospital{expiredTrialCount === 1 ? '' : 's'} {expiredTrialCount === 1 ? 'has' : 'have'} an expired trial and {expiredTrialCount === 1 ? 'is' : 'are'} currently locked out. Extend their trial or upgrade their plan to restore access.
              </div>
            </div>
          )}

          {deletedCount > 0 && (
            <div
              style={{
                display: 'flex', alignItems: 'center', gap: '10px',
                marginBottom: '12px', padding: '10px 16px',
                background: '#fef3c7', border: '1px solid #f59e0b',
                borderRadius: '8px', fontSize: '13px', color: '#92400e',
              }}
            >
              <span style={{ fontSize: '18px' }}>🗑️</span>
              <span><strong>{deletedCount}</strong> hospital{deletedCount === 1 ? '' : 's'} marked as deleted.</span>
              <button
                onClick={() => setShowDeleted((v) => !v)}
                style={{
                  marginLeft: 'auto', padding: '6px 14px', borderRadius: '6px',
                  border: '1px solid #d97706', background: 'white',
                  color: '#92400e', fontWeight: 600, fontSize: '12px', cursor: 'pointer',
                }}
              >
                {showDeleted ? '🙈 Hide deleted' : '👁️ Show deleted'}
              </button>
            </div>
          )}

          {/* ═══ HOSPITALS TABLE ═══ */}
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th style={{ minWidth: '60px' }}>Logo</th>
                  <th style={{ minWidth: '180px' }}>Name</th>
                  <th>Slug</th>
                  <th>Code</th>
                  <th style={{ minWidth: '80px' }}>Plan</th>
                  <th>Status</th>
                  <th>Staff</th>
                  <th>Patients</th>
                  <th>⏱️ Auto-Advance</th>
                  <th style={{ minWidth: '360px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleHospitals.map((h) => {
                  const trial = getTrialStatus(h);
                  const autoAdvanceValue = h.Settings?.autoAdvanceBillingAfterMinutes ?? '';
                  const isDeleted = !!h.deletedAt;

                  return (
                    <tr
                      key={h.id}
                      style={isDeleted ? { background: '#fef2f2', opacity: 0.8 } : undefined}
                    >
                      <td>
                        <img
                          src={h.logoUrl || '/logo.png'}
                          alt="Logo"
                          style={{
                            width: '40px', height: '40px', objectFit: 'contain',
                            borderRadius: '8px', border: '1px solid #e5e7eb',
                            background: '#f9fafb',
                          }}
                          onError={(e) => { e.target.src = '/logo.png'; }}
                        />
                      </td>
                      <td>
                        <strong>{h.name}</strong>
                        {h.usernamePrefix && (
                          <div style={{ fontSize: '11px', color: '#6b7280' }}>
                            prefix: <code>{h.usernamePrefix}</code>
                          </div>
                        )}
                        {isDeleted && (
                          <div style={{ fontSize: '11px', color: '#991b1b', marginTop: '2px' }}>
                            🗑️ Deleted {new Date(h.deletedAt).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td><code>/{h.slug}</code></td>
                      <td>{h.code}</td>
                      <td>
                        <span
                          style={{
                            display: 'inline-block', padding: '2px 10px',
                            borderRadius: '12px', background: trial.bg, color: trial.color,
                            fontSize: '12px', fontWeight: 600,
                          }}
                        >
                          {h.plan}
                          {h.plan === 'trial' && (
                            <span style={{ marginLeft: '6px', opacity: 0.8 }}>• {trial.label}</span>
                          )}
                        </span>
                      </td>
                      <td>
                        <span className={`status-badge ${h.isActive ? 'status-active' : 'status-inactive'}`}>
                          {isDeleted ? 'deleted' : h.status}
                        </span>
                      </td>
                      <td>{h._count?.Staff || 0}</td>
                      <td>{h._count?.Patient || 0}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <input
                            type="number"
                            min="1"
                            max="1440"
                            placeholder="Off"
                            defaultValue={autoAdvanceValue}
                            disabled={isDeleted}
                            onBlur={(e) => {
                              const newValue = e.target.value.trim();
                              const currentValue = autoAdvanceValue === '' ? '' : String(autoAdvanceValue);
                              if (newValue !== currentValue) handleAutoAdvanceChange(h.id, newValue);
                            }}
                            onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                            style={{
                              width: '70px', padding: '4px 8px', borderRadius: '6px',
                              border: '1px solid #d1d5db', fontSize: '13px', textAlign: 'center',
                            }}
                          />
                          <span style={{ fontSize: '11px', color: '#6b7280' }}>min</span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          {!isDeleted && (
                            <a
                              href={`/h/${h.slug}/login`}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                background: '#e5e7eb', color: '#1f2937',
                                padding: '4px 10px', borderRadius: '6px',
                                textDecoration: 'none', fontSize: '12px', fontWeight: 600,
                              }}
                            >
                              🔗 Login
                            </a>
                          )}

                          <button
                            onClick={() => handleShowCredentials(h)}
                            title="View admin username and login URL"
                            style={{
                              background: '#0f3460', color: 'white', border: 'none',
                              padding: '4px 10px', borderRadius: '6px',
                              fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            🔑 Credentials
                          </button>

                          {!isDeleted && (
                            <button
                              onClick={() => handleResetAdminPassword(h)}
                              title="Reset the hospital Admin's password (platform break-glass)"
                              style={{
                                background: '#dc2626', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              🔓 Reset Admin PW
                            </button>
                          )}

                          {!isDeleted && (
                            <button
                              onClick={() => {
                                setSelectedHospital(h);
                                setShowLogoModal(true);
                              }}
                              title="Change this hospital's custom logo"
                              style={{
                                background: '#7c3aed', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              🖼️ Logo
                            </button>
                          )}

                          {!isDeleted && (
                            <button
                              onClick={() => handleGetOnboardingLink(h)}
                              title="Get copyable onboarding link + QR"
                              style={{
                                background: '#10b981', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              📱 Onboarding
                            </button>
                          )}

                          {!isDeleted && (
                            <button
                              onClick={() => handleOpenEdit(h)}
                              title="Edit hospital details"
                              style={{
                                background: '#3b82f6', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              ✏️ Edit
                            </button>
                          )}

                          {!isDeleted && h.plan === 'trial' && (
                            <button
                              onClick={async () => {
                                const daysRaw = prompt(
                                  'Extend trial by how many days? (negative to shorten)',
                                  '30'
                                );
                                if (daysRaw === null || daysRaw === '') return;
                                const days = parseInt(daysRaw, 10);
                                if (isNaN(days)) return;

                                const base =
                                  h.trialEndsAt && new Date(h.trialEndsAt) > new Date()
                                    ? new Date(h.trialEndsAt)
                                    : new Date();
                                base.setDate(base.getDate() + days);

                                try {
                                  await apiClient.patch(
                                    `/platform/hospitals/${h.id}/trial`,
                                    { trialEndsAt: base.toISOString() }
                                  );
                                  toast.success(
                                    `Trial ${days >= 0 ? 'extended' : 'shortened'} to ${base.toLocaleDateString()}`
                                  );
                                  fetchData();
                                } catch {
                                  toast.error('Failed to update trial');
                                }
                              }}
                              style={{
                                background: '#f59e0b', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              ⏰ Extend Trial
                            </button>
                          )}

                          {!isDeleted && (h.isActive ? (
                            <button
                              onClick={() => handleSuspend(h.id)}
                              style={{
                                background: '#f59e0b', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                              }}
                            >
                              🚫 Suspend
                            </button>
                          ) : (
                            <button
                              onClick={() => handleReactivate(h.id)}
                              style={{
                                background: '#10b981', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                              }}
                            >
                              ✅ Reactivate
                            </button>
                          ))}

                          {!isDeleted && (
                            <button
                              onClick={() => handleSoftDelete(h)}
                              disabled={deletingId === h.id}
                              style={{
                                background: '#ef4444', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600,
                                cursor: deletingId === h.id ? 'not-allowed' : 'pointer',
                                opacity: deletingId === h.id ? 0.6 : 1,
                              }}
                            >
                              🗑️ Delete
                            </button>
                          )}

                          {isDeleted && (
                            <button
                              onClick={() => handleRestore(h)}
                              disabled={deletingId === h.id}
                              style={{
                                background: '#10b981', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600,
                                cursor: deletingId === h.id ? 'not-allowed' : 'pointer',
                              }}
                            >
                              ♻️ Restore
                            </button>
                          )}

                          {isDeleted && (
                            <button
                              onClick={() => handleHardDelete(h)}
                              disabled={deletingId === h.id}
                              style={{
                                background: '#7f1d1d', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600,
                                cursor: deletingId === h.id ? 'not-allowed' : 'pointer',
                              }}
                            >
                              🔥 Erase Forever
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {visibleHospitals.length === 0 && (
                  <tr>
                    <td colSpan="10" className="text-center">
                      {showDeleted
                        ? 'No hospitals registered yet.'
                        : 'No active hospitals. Toggle "Show deleted" to see deleted ones.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════
          CREDENTIALS MODAL
          ═══════════════════════════════════════════════════ */}
      {credentialsFor && (
        <div
          className="modal-overlay"
          onClick={() => { setCredentialsFor(null); setCredentialsData(null); }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '520px' }}
          >
            <div className="modal-header">
              <h3>🔑 Admin Credentials — {credentialsFor.name}</h3>
              <button
                className="modal-close"
                onClick={() => { setCredentialsFor(null); setCredentialsData(null); }}
              >×</button>
            </div>
            <div className="modal-body">
              {credentialsLoading && (
                <div style={{ textAlign: 'center', padding: '30px' }}>
                  <div className="spinner" />
                </div>
              )}

              {credentialsData && (
                <>
                  <div
                    style={{
                      background: '#fef3c7', border: '1px solid #f59e0b',
                      borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
                      fontSize: '13px', color: '#78350f',
                    }}
                  >
                    🔒 The password is <strong>never</strong> stored in plain text.
                    If the admin forgot the password, use Staff Management → Reset PW
                    inside the hospital.
                  </div>

                  <div style={{ display: 'grid', gap: '12px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Username
                      </label>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                        <input
                          readOnly
                          value={credentialsData.adminUsername || '(unknown)'}
                          onFocus={(e) => e.target.select()}
                          style={{
                            flex: 1, padding: '10px 12px', borderRadius: '8px',
                            border: '1px solid #d1d5db', fontSize: '14px',
                            fontFamily: 'monospace', background: '#f9fafb', fontWeight: 600,
                          }}
                        />
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(credentialsData.adminUsername || '');
                              toast.success('Username copied');
                            } catch { toast.error('Clipboard not available'); }
                          }}
                          style={{
                            padding: '10px 16px', borderRadius: '8px', border: 'none',
                            background: '#0f3460', color: 'white', cursor: 'pointer', fontWeight: 600,
                          }}
                        >📋</button>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Email
                      </label>
                      <div style={{ marginTop: '4px', fontSize: '14px', fontWeight: 500 }}>
                        {credentialsData.adminEmail || (
                          <span style={{ color: '#ef4444' }}>⚠️ none on file</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Name
                      </label>
                      <div style={{ marginTop: '4px', fontSize: '14px', fontWeight: 500 }}>
                        {credentialsData.adminName}
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Login URL
                      </label>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                        <input
                          readOnly
                          value={credentialsData.url}
                          onFocus={(e) => e.target.select()}
                          style={{
                            flex: 1, padding: '10px 12px', borderRadius: '8px',
                            border: '1px solid #d1d5db', fontSize: '13px',
                            fontFamily: 'monospace', background: '#f9fafb',
                          }}
                        />
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(credentialsData.url);
                              toast.success('Login URL copied');
                            } catch { toast.error('Clipboard not available'); }
                          }}
                          style={{
                            padding: '10px 16px', borderRadius: '8px', border: 'none',
                            background: '#0f3460', color: 'white', cursor: 'pointer', fontWeight: 600,
                          }}
                        >📋</button>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      background: '#f8fafc', borderRadius: '8px', padding: '12px 16px',
                      fontSize: '13px', color: '#374151',
                    }}
                  >
                    <strong>To reset the admin password:</strong> log in to the hospital
                    as an Admin → Staff Management → find the admin → 🔑 Reset PW.
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => { setCredentialsFor(null); setCredentialsData(null); }}
              >Close</button>
              {credentialsData?.url && (
                <a
                  href={credentialsData.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                  style={{ background: '#0f3460', textDecoration: 'none' }}
                >
                  🔗 Open Login Page
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          RESET ADMIN PASSWORD MODAL
          ═══════════════════════════════════════════════════ */}
      {resetPwFor && (
        <div
          className="modal-overlay"
          onClick={() => { setResetPwFor(null); setResetPwResult(null); }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '560px' }}
          >
            <div className="modal-header">
              <h3>🔓 Reset Admin Password — {resetPwFor.name}</h3>
              <button
                className="modal-close"
                onClick={() => { setResetPwFor(null); setResetPwResult(null); }}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              {!resetPwResult ? (
                <>
                  <div
                    style={{
                      background: '#fef3c7',
                      border: '1px solid #f59e0b',
                      borderRadius: '8px',
                      padding: '12px 16px',
                      marginBottom: '16px',
                      fontSize: '13px',
                      color: '#78350f',
                    }}
                  >
                    ⚠️ This immediately changes the hospital Admin's password.
                    Use this when the Admin has lost their credentials and no one
                    inside the hospital can log in to use Staff Management → Reset PW.
                  </div>

                  <div className="form-group">
                    <label>New password (optional)</label>
                    <input
                      type="text"
                      value={resetPwCustom}
                      onChange={(e) => setResetPwCustom(e.target.value)}
                      placeholder="Leave blank to auto-generate a strong temp password"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        fontSize: '14px',
                      }}
                    />
                    <small style={{ color: '#6b7280', display: 'block', marginTop: 6 }}>
                      If you type one, it must be at least 8 characters. If you
                      leave it blank, the server will generate a strong one and
                      show it on the next screen.
                    </small>
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #10b981',
                      borderRadius: '8px',
                      padding: '12px 16px',
                      marginBottom: '16px',
                      fontSize: '13px',
                      color: '#065f46',
                    }}
                  >
                    ✅ Password reset successfully. Copy the new password below
                    <strong> now</strong> — it will not be shown again.
                  </div>

                  <div style={{ display: 'grid', gap: '10px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>
                        Admin
                      </label>
                      <div style={{ fontSize: '14px', fontWeight: 600, marginTop: 2 }}>
                        {resetPwResult.admin.name} ({resetPwResult.admin.email})
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>
                        Username
                      </label>
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <input
                          readOnly
                          value={resetPwResult.admin.username || resetPwResult.admin.employeeId || ''}
                          onFocus={(e) => e.target.select()}
                          style={{
                            flex: 1,
                            padding: '10px 12px',
                            borderRadius: '8px',
                            border: '1px solid #d1d5db',
                            fontSize: '14px',
                            fontFamily: 'monospace',
                            background: '#f9fafb',
                            fontWeight: 600,
                          }}
                        />
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                resetPwResult.admin.username || resetPwResult.admin.employeeId || ''
                              );
                              toast.success('Username copied');
                            } catch {
                              toast.error('Clipboard not available');
                            }
                          }}
                          style={{
                            padding: '10px 16px',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#0f3460',
                            color: 'white',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          📋
                        </button>
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>
                        New Password
                      </label>
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <input
                          readOnly
                          value={resetPwResult.newPassword}
                          onFocus={(e) => e.target.select()}
                          style={{
                            flex: 1,
                            padding: '10px 12px',
                            borderRadius: '8px',
                            border: '2px solid #10b981',
                            fontSize: '16px',
                            fontFamily: 'monospace',
                            background: '#f0fdf4',
                            fontWeight: 700,
                            letterSpacing: '0.5px',
                          }}
                        />
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(resetPwResult.newPassword);
                              toast.success('Password copied');
                            } catch {
                              toast.error('Clipboard not available');
                            }
                          }}
                          style={{
                            padding: '10px 16px',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#10b981',
                            color: 'white',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          📋
                        </button>
                      </div>
                      {resetPwResult.generated && (
                        <small style={{ color: '#6b7280', display: 'block', marginTop: 6 }}>
                          Auto-generated. Advise the admin to change it after logging in.
                        </small>
                      )}
                    </div>

                    <div>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>
                        Login URL
                      </label>
                      <div style={{ fontSize: '12px', fontFamily: 'monospace', marginTop: 4, wordBreak: 'break-all', color: '#374151' }}>
                        {resetPwResult.loginUrl}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
              {!resetPwResult ? (
                <>
                  <button
                    className="btn btn-secondary"
                    onClick={() => { setResetPwFor(null); setResetPwResult(null); }}
                    disabled={resetPwLoading}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={confirmResetAdminPassword}
                    disabled={resetPwLoading}
                    style={{
                      background: resetPwLoading ? '#9ca3af' : '#dc2626',
                      cursor: resetPwLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {resetPwLoading ? '⏳ Resetting…' : '🔓 Confirm Reset'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn btn-primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          buildResetPasswordMessage(resetPwResult)
                        );
                        toast.success('Message copied');
                      } catch {
                        toast.error('Clipboard not available');
                      }
                    }}
                    style={{ background: '#10b981' }}
                  >
                    📋 Copy as Message
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      buildResetPasswordMessage(resetPwResult)
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary"
                    style={{ background: '#25D366', textDecoration: 'none' }}
                  >
                    💬 Share via WhatsApp
                  </a>

                  <button
                    className="btn btn-primary"
                    onClick={() => { setResetPwFor(null); setResetPwResult(null); }}
                    style={{ background: '#0f3460' }}
                  >
                    Done
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          EDIT MODAL
          ═══════════════════════════════════════════════════ */}
      {editingHospital && (
        <div className="modal-overlay" onClick={() => setEditingHospital(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '600px' }}
          >
            <div className="modal-header">
              <h3>✏️ Edit Hospital — {editingHospital.name}</h3>
              <button className="modal-close" onClick={() => setEditingHospital(null)}>×</button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label>Hospital Name *</label>
                    <input
                      type="text"
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Slug *</label>
                    <input
                      type="text"
                      value={editForm.slug}
                      onChange={(e) => setEditForm({
                        ...editForm,
                        slug: e.target.value.toLowerCase().replace(/\s+/g, '-'),
                      })}
                      required
                    />
                    <small style={{ color: '#ef4444' }}>⚠️ Changing the slug breaks bookmarks</small>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Code *</label>
                    <input
                      type="text"
                      value={editForm.code}
                      onChange={(e) => setEditForm({ ...editForm, code: e.target.value.toUpperCase() })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Username Prefix</label>
                    <input
                      type="text"
                      value={editForm.usernamePrefix}
                      onChange={(e) => setEditForm({
                        ...editForm,
                        usernamePrefix: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''),
                      })}
                      placeholder="lowercase letters and digits"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Email</label>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Phone</label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Address</label>
                  <input
                    type="text"
                    value={editForm.address}
                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>City</label>
                    <input
                      type="text"
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>State</label>
                    <input
                      type="text"
                      value={editForm.state}
                      onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Plan</label>
                  <select
                    value={editForm.plan}
                    onChange={(e) => setEditForm({ ...editForm, plan: e.target.value })}
                  >
                    <option value="trial">Trial</option>
                    <option value="basic">Basic</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Trial End Date</label>
                  <input
                    type="datetime-local"
                    value={
                      editForm.trialEndsAt
                        ? new Date(editForm.trialEndsAt).toISOString().slice(0, 16)
                        : ''
                    }
                    onChange={(e) =>
                      setEditForm({ ...editForm, trialEndsAt: e.target.value })
                    }
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      border: '1px solid #ddd',
                      borderRadius: '8px',
                      fontSize: '14px',
                    }}
                  />
                  <small style={{ display: 'block', marginTop: '6px', color: '#6b7280' }}>
                    {editForm.trialEndsAt
                      ? `Trial ends: ${new Date(editForm.trialEndsAt).toLocaleString()}`
                      : 'No trial end date set. Trial enforcement is off.'}
                  </small>

                  {editForm.plan === 'trial' && (
                    <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + 7);
                          setEditForm({ ...editForm, trialEndsAt: d.toISOString() });
                        }}
                        style={{
                          background: '#10b981', color: 'white', border: 'none',
                          padding: '6px 14px', borderRadius: '6px',
                          fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                        }}
                      >+7 days</button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + 14);
                          setEditForm({ ...editForm, trialEndsAt: d.toISOString() });
                        }}
                        style={{
                          background: '#3b82f6', color: 'white', border: 'none',
                          padding: '6px 14px', borderRadius: '6px',
                          fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                        }}
                      >+14 days</button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + 30);
                          setEditForm({ ...editForm, trialEndsAt: d.toISOString() });
                        }}
                        style={{
                          background: '#8b5cf6', color: 'white', border: 'none',
                          padding: '6px 14px', borderRadius: '6px',
                          fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                        }}
                      >+30 days</button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + 90);
                          setEditForm({ ...editForm, trialEndsAt: d.toISOString() });
                        }}
                        style={{
                          background: '#f59e0b', color: 'white', border: 'none',
                          padding: '6px 14px', borderRadius: '6px',
                          fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                        }}
                      >+90 days</button>
                      <button
                        type="button"
                        onClick={() => setEditForm({ ...editForm, trialEndsAt: '' })}
                        style={{
                          background: '#ef4444', color: 'white', border: 'none',
                          padding: '6px 14px', borderRadius: '6px',
                          fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                        }}
                      >Clear</button>
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingHospital(null)}
                  disabled={savingEdit}
                >Cancel</button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingEdit}
                  style={{
                    background: savingEdit ? '#9ca3af' : '#0f3460',
                    cursor: savingEdit ? 'not-allowed' : 'pointer',
                  }}
                >
                  {savingEdit ? '⏳ Saving…' : '💾 Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          LOGO UPLOAD MODAL
          ═══════════════════════════════════════════════════ */}
      <Modal
        isOpen={showLogoModal}
        onClose={() => setShowLogoModal(false)}
        maxWidth="500px"
      >
        <div style={{ padding: '20px' }}>
          <h3 style={{ margin: '0 0 16px 0' }}>🖼️ Update Hospital Logo</h3>

          {selectedHospital && (
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <p style={{ margin: '0 0 10px 0', color: '#6b7280' }}>
                {selectedHospital.name}
              </p>

              <div style={{
                width: '150px', height: '150px', margin: '0 auto',
                borderRadius: '16px', border: '2px dashed #d1d5db',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#f9fafb', overflow: 'hidden',
              }}>
                <img
                  src={selectedHospital.logoUrl || '/logo.png'}
                  alt="Preview"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  onError={(e) => { e.target.src = '/logo.png'; }}
                />
              </div>
            </div>
          )}

          <input
            type="file"
            accept="image/*"
            ref={fileInputRef}
            onChange={handleLogoUpload}
            style={{ display: 'none' }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingLogo}
              style={{ padding: '12px' }}
            >
              {uploadingLogo ? '⏳ Uploading...' : '📁 Select Image'}
            </button>

            {selectedHospital?.logoUrl && (
              <button
                className="btn btn-danger"
                onClick={handleRemoveLogo}
                disabled={uploadingLogo}
                style={{ padding: '12px', background: '#fee2e2', color: '#991b1b' }}
              >
                🗑️ Remove Custom Logo
              </button>
            )}
          </div>

          <p style={{ fontSize: '12px', color: '#6b7280', textAlign: 'center', marginTop: '16px' }}>
            Recommended: Square PNG with transparent background, max 500KB.
          </p>
        </div>
      </Modal>

      {/* ═══════════════════════════════════════════════════
          ONBOARDING MODAL
          ═══════════════════════════════════════════════════ */}
      {onboardingLinkFor && (
        <div
          className="modal-overlay"
          onClick={() => { setOnboardingLinkFor(null); setOnboardingData(null); setOnboardingView('link'); }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '640px' }}
          >
            <div className="modal-header">
              <h3>🔗 Onboarding Link — {onboardingLinkFor.name}</h3>
              <button
                className="modal-close"
                onClick={() => { setOnboardingLinkFor(null); setOnboardingData(null); setOnboardingView('link'); }}
              >×</button>
            </div>

            <div className="modal-body">
              {onboardingLoading && (
                <div style={{ textAlign: 'center', padding: '40px' }}>
                  <div className="spinner" />
                  <p style={{ color: '#6b7280', marginTop: '12px' }}>Generating link…</p>
                </div>
              )}

              {onboardingData && (
                <>
                  <div
                    style={{
                      display: 'flex', gap: '4px', marginBottom: '16px',
                      padding: '4px', background: '#f3f4f6', borderRadius: '10px',
                    }}
                  >
                    <button
                      onClick={() => setOnboardingView('link')}
                      style={{
                        flex: 1, padding: '8px 16px', border: 'none', borderRadius: '8px',
                        background: onboardingView === 'link' ? 'white' : 'transparent',
                        color: onboardingView === 'link' ? '#1f2937' : '#6b7280',
                        fontWeight: 600, fontSize: '13px', cursor: 'pointer',
                        boxShadow: onboardingView === 'link' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      }}
                    >📋 Copy &amp; Paste</button>
                    <button
                      onClick={() => setOnboardingView('qr')}
                      style={{
                        flex: 1, padding: '8px 16px', border: 'none', borderRadius: '8px',
                        background: onboardingView === 'qr' ? 'white' : 'transparent',
                        color: onboardingView === 'qr' ? '#1f2937' : '#6b7280',
                        fontWeight: 600, fontSize: '13px', cursor: 'pointer',
                        boxShadow: onboardingView === 'qr' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      }}
                    >📱 QR Code</button>
                  </div>

                  {onboardingView === 'link' && (
                    <>
                      <div
                        style={{
                          background: '#eff6ff', border: '1px solid #3b82f6',
                          borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
                          fontSize: '13px', color: '#1e3a5f',
                        }}
                      >
                        🔒 Nothing is sent automatically. Copy the link or message and send it manually.
                      </div>

                      <div style={{ marginBottom: '16px' }}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Staff Login URL
                        </label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            readOnly
                            value={onboardingData.url}
                            onFocus={(e) => e.target.select()}
                            style={{
                              flex: 1, padding: '10px 12px', borderRadius: '8px',
                              border: '1px solid #d1d5db', fontSize: '13px',
                              fontFamily: 'monospace', background: '#f9fafb',
                            }}
                          />
                          <button
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(onboardingData.url);
                                toast.success('URL copied');
                              } catch { toast.error('Clipboard not available'); }
                            }}
                            style={{
                              padding: '10px 16px', borderRadius: '8px', border: 'none',
                              background: '#0f3460', color: 'white', cursor: 'pointer',
                              fontWeight: 600, whiteSpace: 'nowrap',
                            }}
                          >📋 Copy</button>
                        </div>
                      </div>

                      <div style={{ marginBottom: '16px' }}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Patient Portal URL
                        </label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            readOnly
                            value={onboardingData.patientPortalUrl}
                            onFocus={(e) => e.target.select()}
                            style={{
                              flex: 1, padding: '10px 12px', borderRadius: '8px',
                              border: '1px solid #d1d5db', fontSize: '13px',
                              fontFamily: 'monospace', background: '#f9fafb',
                            }}
                          />
                          <button
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(onboardingData.patientPortalUrl);
                                toast.success('Patient portal URL copied');
                              } catch { toast.error('Clipboard not available'); }
                            }}
                            style={{
                              padding: '10px 16px', borderRadius: '8px', border: 'none',
                              background: '#6b7280', color: 'white', cursor: 'pointer',
                              fontWeight: 600, whiteSpace: 'nowrap',
                            }}
                          >📋 Copy</button>
                        </div>
                      </div>

                      <div
                        style={{
                          background: '#f8fafc', border: '1px solid #e2e8f0',
                          borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
                          fontSize: '13px', display: 'grid',
                          gridTemplateColumns: '1fr 1fr', gap: '8px 16px',
                        }}
                      >
                        <div>
                          <span style={{ color: '#6b7280' }}>Admin name</span>
                          <div style={{ fontWeight: 600 }}>{onboardingData.adminName}</div>
                        </div>
                        <div>
                          <span style={{ color: '#6b7280' }}>Login username</span>
                          <div style={{ fontWeight: 600, fontFamily: 'monospace' }}>
                            {onboardingData.adminUsername}
                          </div>
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                          <span style={{ color: '#6b7280' }}>Admin email</span>
                          <div style={{ fontWeight: 600 }}>
                            {onboardingData.adminEmail || (
                              <span style={{ color: '#ef4444' }}>⚠️ none on file</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                          Pre-written message
                        </label>
                        <textarea
                          readOnly
                          value={onboardingData.message}
                          onFocus={(e) => e.target.select()}
                          rows={12}
                          style={{
                            width: '100%', padding: '12px', borderRadius: '8px',
                            border: '1px solid #d1d5db', fontSize: '12px',
                            fontFamily: 'monospace', background: '#f9fafb',
                            resize: 'vertical', boxSizing: 'border-box',
                          }}
                        />
                      </div>
                    </>
                  )}

                  {onboardingView === 'qr' && (
                    <>
                      <div
                        style={{
                          background: '#eff6ff', border: '1px solid #3b82f6',
                          borderRadius: '8px', padding: '12px 16px', marginBottom: '20px',
                          fontSize: '13px', color: '#1e3a5f',
                        }}
                      >
                        📱 Show this QR code to the hospital admin.
                      </div>

                      <div
                        id="onboarding-qr-print-area"
                        style={{
                          background: 'white', border: '2px dashed #0f3460',
                          borderRadius: '16px', padding: '32px 24px', textAlign: 'center',
                        }}
                      >
                        <img
                          src="/logo.png"
                          alt="NexGen EMR"
                          style={{ width: '56px', height: '56px', objectFit: 'contain', marginBottom: '8px' }}
                        />
                        <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f3460', marginBottom: '4px' }}>
                          {onboardingData.hospitalName}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '20px' }}>
                          Staff Login
                        </div>

                        <div
                          style={{
                            display: 'inline-block', padding: '16px',
                            background: 'white', borderRadius: '12px', border: '1px solid #e5e7eb',
                          }}
                        >
                          <InlineQRCode value={onboardingData.url} size={220} />
                        </div>

                        <div style={{ marginTop: '20px', fontSize: '13px', color: '#374151', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                          {onboardingData.url}
                        </div>

                        <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e5e7eb', fontSize: '12px', color: '#6b7280' }}>
                          <div><strong>Username:</strong> <span style={{ fontFamily: 'monospace' }}>{onboardingData.adminUsername}</span></div>
                          <div><strong>Password:</strong> the one set during registration</div>
                        </div>
                      </div>

                      <div
                        style={{
                          marginTop: '20px', background: '#f0fdf4',
                          border: '1px solid #10b981', borderRadius: '12px',
                          padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '16px',
                        }}
                      >
                        <div
                          style={{
                            padding: '8px', background: 'white', borderRadius: '8px',
                            border: '1px solid #e5e7eb', flexShrink: 0,
                          }}
                        >
                          <InlineQRCode value={onboardingData.patientPortalUrl} size={80} />
                        </div>
                        <div style={{ flex: 1, fontSize: '13px', color: '#065f46' }}>
                          <div style={{ fontWeight: 700, marginBottom: '4px' }}>🚑 Patient Portal</div>
                          <div style={{ fontSize: '12px', color: '#374151' }}>Patients scan this to reach the portal.</div>
                        </div>
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(onboardingData.patientPortalUrl);
                              toast.success('Patient portal URL copied');
                            } catch { toast.error('Clipboard not available'); }
                          }}
                          style={{
                            padding: '8px 14px', borderRadius: '8px', border: 'none',
                            background: '#10b981', color: 'white', cursor: 'pointer',
                            fontWeight: 600, whiteSpace: 'nowrap', fontSize: '12px',
                          }}
                        >📋 Copy URL</button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <button
                className="btn btn-secondary"
                onClick={() => { setOnboardingLinkFor(null); setOnboardingData(null); setOnboardingView('link'); }}
              >Close</button>

              {onboardingData && onboardingView === 'link' && (
                <>
                  <button
                    className="btn btn-primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(onboardingData.message);
                        toast.success('Full message copied');
                      } catch { toast.error('Clipboard not available'); }
                    }}
                    style={{ background: '#10b981' }}
                  >📋 Copy Full Message</button>

                  {onboardingData.adminEmail && (
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(onboardingData.message)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-primary"
                      style={{ background: '#25D366', textDecoration: 'none' }}
                    >💬 Share via WhatsApp</a>
                  )}

                  {onboardingData.adminEmail && (
                    <a
                      href={`mailto:${onboardingData.adminEmail}?subject=${encodeURIComponent(`Welcome to NexGen EMR — ${onboardingData.hospitalName}`)}&body=${encodeURIComponent(onboardingData.message)}`}
                      className="btn btn-primary"
                      style={{ background: '#dc2626', textDecoration: 'none' }}
                    >✉️ Open in Gmail</a>
                  )}
                </>
              )}

              {onboardingData && onboardingView === 'qr' && (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    const printContent = document.getElementById('onboarding-qr-print-area')?.outerHTML;
                    if (!printContent) return;
                    const w = window.open('', '_blank', 'width=520,height=760');
                    if (!w) { toast.error('Please allow popups to print'); return; }
                    w.document.write(`
                      <html>
                        <head>
                          <title>Onboarding QR — ${onboardingData.hospitalName}</title>
                          <style>
                            body { font-family: Arial, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
                            #onboarding-qr-print-area { border: 2px dashed #0f3460 !important; border-radius: 16px !important; padding: 32px 24px !important; text-align: center !important; max-width: 400px; background: white !important; }
                            img { max-width: 56px; height: 56px; object-fit: contain; }
                            svg { display: inline-block; }
                          </style>
                        </head>
                        <body>${printContent}</body>
                      </html>
                    `);
                    w.document.close();
                    w.focus();
                    setTimeout(() => { w.print(); w.close(); }, 400);
                  }}
                  style={{ background: '#0f3460' }}
                >🖨️ Print QR</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          PLATFORM USERS TAB
          ═══════════════════════════════════════════════════ */}
      {activeTab === 'users' && (
        <>
          <div
            style={{
              background: '#eff6ff', border: '1px solid #3b82f6',
              borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
              display: 'flex', alignItems: 'center', gap: '10px',
              fontSize: '13px', color: '#1e3a5f',
            }}
          >
            <span style={{ fontSize: '20px' }}>🔐</span>
            <div>
              <strong>Platform Users</strong> have cross-tenant access. Be careful who you grant <strong>PlatformAdmin</strong> to.
            </div>
          </div>

          {usersLoading ? (
            <div className="spinner" />
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Username</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Last Login</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const roleColors = getRoleBadgeColor(u.role);
                    const isSelf = u.id === user?.id;
                    return (
                      <tr key={u.id} style={isSelf ? { background: '#f0f9ff' } : undefined}>
                        <td>
                          <code>{u.username}</code>
                          {isSelf && (
                            <span style={{
                              marginLeft: '8px', fontSize: '10px',
                              background: '#0f3460', color: 'white',
                              padding: '1px 8px', borderRadius: '10px', fontWeight: 600,
                            }}>YOU</span>
                          )}
                        </td>
                        <td>{u.firstName} {u.lastName}</td>
                        <td style={{ fontSize: '13px', color: '#6b7280' }}>{u.email}</td>
                        <td>
                          <select
                            value={u.role}
                            onChange={(e) => handleChangeRole(u, e.target.value)}
                            disabled={isSelf}
                            style={{
                              padding: '4px 10px', borderRadius: '6px', border: 'none',
                              background: roleColors.bg, color: roleColors.color,
                              fontSize: '12px', fontWeight: 600,
                              cursor: isSelf ? 'not-allowed' : 'pointer',
                              opacity: isSelf ? 0.6 : 1,
                            }}
                          >
                            <option value="PlatformAdmin">PlatformAdmin</option>
                            <option value="PlatformSupport">PlatformSupport</option>
                            <option value="PlatformBilling">PlatformBilling</option>
                          </select>
                        </td>
                        <td>
                          <span className={`status-badge ${u.isActive ? 'status-active' : 'status-inactive'}`}>
                            {u.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px', color: '#6b7280' }}>
                          {formatDate(u.lastLogin)}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            <button
                              onClick={() => handleResetUserPassword(u)}
                              style={{
                                background: '#f59e0b', color: 'white', border: 'none',
                                padding: '4px 10px', borderRadius: '6px',
                                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                              }}
                            >🔑 Reset PW</button>
                            {!isSelf && (
                              <button
                                onClick={() => handleToggleActive(u)}
                                style={{
                                  background: u.isActive ? '#ef4444' : '#10b981',
                                  color: 'white', border: 'none',
                                  padding: '4px 10px', borderRadius: '6px',
                                  fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                }}
                              >
                                {u.isActive ? '🚫 Deactivate' : '✅ Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {users.length === 0 && (
                    <tr><td colSpan="7" className="text-center">No platform users found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════
          QUICK-ADD MODAL
          ═══════════════════════════════════════════════════ */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Hospital (Quick Stub)</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div
                  style={{
                    background: '#fef3c7', border: '1px solid #f59e0b',
                    borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
                    fontSize: '13px', color: '#78350f',
                  }}
                >
                  ⚠️ <strong>Quick Add</strong> creates the hospital + role matrix + starter data.
                  It does <strong>NOT</strong> create an admin account.
                  Use <strong>Register New Hospital</strong> for full onboarding.
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Hospital Name *</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Slug *</label>
                    <input
                      type="text"
                      value={formData.slug}
                      onChange={(e) => setFormData({
                        ...formData,
                        slug: e.target.value.toLowerCase().replace(/\s+/g, '-'),
                      })}
                      placeholder="lagos-general"
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Code *</label>
                    <input
                      type="text"
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                      placeholder="LGH001"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Plan</label>
                    <select
                      value={formData.plan}
                      onChange={(e) => setFormData({ ...formData, plan: e.target.value })}
                    >
                      <option value="trial">Trial</option>
                      <option value="basic">Basic</option>
                      <option value="pro">Pro</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Email</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Phone</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Address</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>City</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>State</label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">Create Hospital</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          ADD PLATFORM USER MODAL
          ═══════════════════════════════════════════════════ */}
      {showUserModal && (
        <div className="modal-overlay" onClick={() => setShowUserModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '550px' }}>
            <div className="modal-header">
              <h3>➕ Add Platform User</h3>
              <button className="modal-close" onClick={() => setShowUserModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateUser}>
              <div className="modal-body">
                <div
                  style={{
                    background: '#eff6ff', border: '1px solid #3b82f6',
                    borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
                    fontSize: '13px', color: '#1e3a5f',
                  }}
                >
                  🔐 Platform users can access the Super Admin dashboard across all tenants.
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>First Name *</label>
                    <input
                      type="text"
                      value={userForm.firstName}
                      onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Last Name *</label>
                    <input
                      type="text"
                      value={userForm.lastName}
                      onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Username *</label>
                  <input
                    type="text"
                    value={userForm.username}
                    onChange={(e) => setUserForm({
                      ...userForm,
                      username: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                    })}
                    placeholder="platform-support-1"
                    required
                  />
                  <small style={{ color: '#6b7280' }}>Lowercase letters, numbers, dashes</small>
                </div>

                <div className="form-group">
                  <label>Email *</label>
                  <input
                    type="email"
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    placeholder="user@nexgen.health"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password *</label>
                  <input
                    type="password"
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Role *</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    required
                  >
                    <option value="PlatformAdmin">PlatformAdmin — Full access</option>
                    <option value="PlatformSupport">PlatformSupport — Hospital management</option>
                    <option value="PlatformBilling">PlatformBilling — Billing only</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowUserModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">Create Platform User</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminDashboard;
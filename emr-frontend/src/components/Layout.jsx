// src/components/Layout.jsx
import React, { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, useNavigate, useOutletContext, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import api from '../api/client';
import MobileMenu from './MobileMenu';
import './Layout.css';
import NotificationBell from './NotificationBell';
import { initAudio } from '../utils/notificationSound';

// ============================================================
// NAV DROPDOWN — reusable hover-controlled dropdown
// ============================================================
const NavDropdown = ({ label, children, contentClassName = '' }) => {
  const [open, setOpen] = useState(false);
  const timeoutRef = useRef(null);

  const handleEnter = () => {
    clearTimeout(timeoutRef.current);
    setOpen(true);
  };

  const handleLeave = () => {
    timeoutRef.current = setTimeout(() => setOpen(false), 150);
  };

  const handleContentClick = () => {
    setOpen(false);
  };

  useEffect(() => {
    return () => clearTimeout(timeoutRef.current);
  }, []);

  return (
    <div
      className="nav-dropdown"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <button className="nav-dropdown-header">{label} ▼</button>
      <div
        className={`dropdown-content ${contentClassName}`.trim()}
        onClick={handleContentClick}
        style={{
          opacity: open ? 1 : 0,
          visibility: open ? 'visible' : 'hidden',
          transform: open ? 'translateY(0)' : 'translateY(10px)',
          pointerEvents: open ? 'auto' : 'none',
        }}
      >
        {children}
      </div>
    </div>
  );
};

// ============================================================
// LAYOUT — the main app shell
// ============================================================
const Layout = () => {
  const { user, logout } = useAuth();
  const { clearTenant, hospitalName, hospitalLogo, primaryColor, hospital } = useTenant();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState('');
  const [permissions, setPermissions] = useState(null);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 1400 : false
  );

  // ============================================================
  // AUTO-UNLOCK AUDIO ON FIRST USER INTERACTION
  // ============================================================
  useEffect(() => {
    const unlock = () => {
      initAudio();
      document.removeEventListener('click', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('touchstart', unlock);
    };
    document.addEventListener('click', unlock);
    document.addEventListener('keydown', unlock);
    document.addEventListener('touchstart', unlock);
    return () => {
      document.removeEventListener('click', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('touchstart', unlock);
    };
  }, []);

  // ============================================================
  // MENU STRUCTURE
  // ============================================================
  const menuStructure = {
    '📊 Dashboard': [{ path: '/', label: 'Dashboard' }],
    '👤 Patients': [
      { path: '/patients', label: 'All Patients' },
      { path: '/patient-intake', label: 'Patient Intake' },
      { path: '/admissions', label: 'ADT' },
      { path: '/patient-history', label: 'Patient History' },
      { path: '/archived-patients', label: 'Archived Patients' },
      { path: '/archived-patients-view', label: 'Archived (View)' },
      { path: '/immunization-reminders', label: '💉 Immunization Reminders' },
    ],
    '🤰 Maternity': [
      { path: '/antenatal', label: 'Antenatal Care' },
      { path: '/labor-delivery', label: '🤱 Labor & Delivery' },
      // ✅ NEW
      { path: '/partograph', label: '📊 Labor Partograph' },
    ],
    '👨‍⚕️ Clinical': [
      { path: '/appointments', label: 'Appointments' },
      { path: '/prescriptions', label: 'Prescriptions' },
      { path: '/lab-orders', label: 'Lab Orders' },
      { path: '/doctor-dashboard', label: 'Doctor Dashboard' },
      { path: '/nurse-dashboard', label: 'Nurse Dashboard' },
      { path: '/doctor-queue', label: 'Doctor Queue' },
      { path: '/queue', label: 'Queue Management' },
    ],
    '💊 Pharmacy': [
      { path: '/pharmacy-patients', label: 'Patient List' },
      { path: '/pharmacy', label: 'Inventory' },
      { path: '/pharmacy-dashboard', label: 'Dashboard' },
      { path: '/nhis-drugs', label: 'NHIS Drugs' },
    ],
    '🔬 Lab': [
      { path: '/lab-patients', label: 'Patient List' },
      { path: '/lab-orders', label: 'Lab Orders' },
    ],
    '📷 Radiology': [
      { path: '/radiology-patients', label: 'Patient List' },
      { path: '/radiology-dashboard', label: 'Radiology Dashboard' },
    ],
    '🦷 Dental': [{ path: '/dental', label: '🦷 Dental Clinic' }],
    '👁️ Optometry': [{ path: '/optometry', label: '👁️ Eye Clinic' }],
    '👶 Paediatrics': [{ path: '/paediatric', label: '👶 Paediatric Patients' }],
    '🏥 Surgery': [{ path: '/surgery', label: '🏥 Surgery Patients' }],
    '🧠 Psychiatry': [{ path: '/psychiatry', label: '🧠 Psychiatry Patients' }],
    // ✅ NEW: HIV/ART & Oncology
    '🦠 HIV / ART': [{ path: '/hiv', label: '🦠 HIV / ART Tracking' }],
    '📊 Partograph': [{ path: '/partograph', label: '📊 Labor Partograph' }],
    '🩺 Oncology': [{ path: '/oncology', label: '🩺 Oncology' }],
    '💰 Finance': [
      { path: '/billing', label: 'Billing' },
      { path: '/billing-officer', label: 'Billing Desk' },
      { path: '/pricing', label: 'Service Pricing' },
      { path: '/wallet', label: 'Patient Wallet' },
      { path: '/service-config', label: 'Service Fees' },
      { path: '/ledger', label: '📒 Ledger' },
      { path: '/analytics', label: '📊 Analytics' },
      { path: '/staff-activity', label: '👥 Staff Activity' },
    ],
    '👔 HR': [
      { path: '/hr/dashboard', label: 'HR Dashboard' },
      { path: '/hr/employees', label: 'Employees' },
      { path: '/hr/departments', label: 'Departments' },
      { path: '/hr/leaves', label: 'Leave Management' },
      { path: '/staff-activity', label: '👥 Staff Activity' },
    ],
    '🔐 Admin': [
      { path: '/staff', label: 'Staff Management' },
      { path: '/staff-id-template', label: '🪪 Staff ID Template' },
      { path: '/clinics', label: 'Manage Clinics' },
      { path: '/wards', label: 'Manage Wards' },
      { path: '/permissions', label: 'Role Permissions' },
      { path: '/capabilities', label: 'Capabilities' },
      { path: '/audit-logs', label: 'Audit Logs' },
      { path: '/system-status', label: 'System Status' },
      { path: '/ledger', label: '📒 Ledger' },
    ],
    '🚑 Portal': [
      { path: '/patient-login', label: 'Patient Login' },
      { path: '/kiosk', label: 'Kiosk Mode' },
    ],
  };

  const pathToPermissionKey = {
    '/appointments': 'appointments',
    '/prescriptions': 'prescriptions',
    '/lab-orders': 'labOrders',
    '/pharmacy': 'pharmacy',
    '/billing': 'billing',
    '/billing-officer': 'billingOfficer',
    '/wallet': 'wallet',
    '/staff': 'staff',
    '/staff-id-template': 'staff',
    '/clinics': 'clinics',
    '/wards': 'wards',
    '/pricing': 'pricing',
    '/nurse-dashboard': 'nurseDashboard',
    '/doctor-dashboard': 'doctorDashboard',
    '/patient-intake': 'patientIntake',
    '/admissions': 'admissions',
    '/patient-history': 'patientHistory',
    '/roi-requests': 'roiRequests',
    '/patients': 'patients',
    '/antenatal': 'antenatal',
    '/labor-delivery': 'laborAndDelivery',
    '/archived-patients': 'archivedPatients',
    '/archived-patients-view': 'archivedPatientsView',
    '/nhis-drugs': 'nhisManagement',
    '/pharmacy-dashboard': 'pharmacyDashboard',
    '/doctor-queue': 'doctorQueue',
    '/queue': 'queueManagement',
    '/radiology-dashboard': 'radiology',
    '/pharmacy-patients': 'pharmacy',
    '/lab-patients': 'labOrders',
    '/radiology-patients': 'radiology',
    '/dental': 'dental',
    '/optometry': 'optometry',
    '/paediatric': 'paediatrics',
    '/surgery': 'surgery',
    '/psychiatry': 'psychiatry',
    '/ledger': 'ledger',
    '/analytics': 'analytics',
    '/staff-activity': 'staffActivity',
    '/permissions': 'staff',
    '/capabilities': 'staff',
    // ✅ NEW
    '/hiv': 'hiv',
    '/partograph': 'laborAndDelivery', // Reuse existing permission
    '/oncology': 'oncology',
  };

  // ============================================================
  // FETCH PERMISSIONS
  // ============================================================
  useEffect(() => {
    const fetchPermissions = async () => {
      if (!user) return;
      setLoadingPermissions(true);
      try {
        const res = await api.get('/permissions');
        const rolePerm = res.data.find(p => p.role === user.role);
        setPermissions(rolePerm || null);
      } catch (error) {
        console.error('Failed to load permissions', error);
        setPermissions(null);
      } finally {
        setLoadingPermissions(false);
      }
    };
    fetchPermissions();
  }, [user]);

  // ============================================================
  // VIEWPORT TRACKING
  // ============================================================
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1400;
      setIsMobileView(mobile);
      if (!mobile) setMobileMenuOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ============================================================
  // LOGOUT EVENT — fired by MobileMenu
  // ============================================================
  useEffect(() => {
    const handleLogoutEvent = () => {
      handleLogout();
    };
    window.addEventListener('app:logout', handleLogoutEvent);
    return () => window.removeEventListener('app:logout', handleLogoutEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================
  // PERMISSION CHECK
  // ============================================================
  const canAccess = (path) => {
    if (['Admin', 'ITAdmin'].includes(user?.role)) return true;

    if (path === '/analytics') {
      if (['Admin', 'ITAdmin', 'Pharmacist', 'Accountant'].includes(user?.role)) return true;
      return permissions?.['analytics'] === true;
    }

    if (path === '/staff-activity') {
      if (['Admin', 'ITAdmin', 'HR', 'Accountant'].includes(user?.role)) return true;
      return permissions?.['staffActivity'] === true;
    }

    if (user?.role === 'HR') {
      const hrPaths = ['/hr/dashboard', '/hr/employees', '/hr/departments', '/hr/leaves'];
      return hrPaths.includes(path);
    }

    if (path === '/paediatric') {
      if (user?.role === 'Paediatrician') return true;
      return permissions?.['paediatrics'] === true;
    }

    if (path === '/surgery') {
      if (user?.role === 'Surgeon') return true;
      return permissions?.['surgery'] === true;
    }

    if (path === '/psychiatry') {
      if (user?.role === 'Psychiatrist') return true;
      return permissions?.['psychiatry'] === true;
    }

    if (path === '/dental') {
      if (user?.role === 'Dentist') return true;
      return permissions?.['dental'] === true;
    }

    if (path === '/optometry') {
      if (user?.role === 'Optometrist') return true;
      return permissions?.['optometry'] === true;
    }

    if (path === '/labor-delivery') {
      if (['Obstetrician', 'Midwife', 'Nurse'].includes(user?.role)) return true;
      return permissions?.['laborAndDelivery'] === true;
    }

    if (path === '/antenatal') {
      const allowedRoles = ['Admin', 'ITAdmin', 'Records', 'Obstetrician', 'Midwife'];
      if (allowedRoles.includes(user?.role)) return true;
      return permissions?.['antenatal'] === true;
    }

    if (path === '/wallet') {
      if (['Accountant', 'BillingOfficer'].includes(user?.role)) return true;
      return permissions?.['wallet'] === true;
    }

    if (['/pharmacy', '/pharmacy-dashboard', '/pharmacy-patients', '/nhis-drugs'].includes(path)) {
      if (user?.role === 'Pharmacist') return true;
      return permissions?.['pharmacy'] === true || permissions?.['pharmacyDashboard'] === true;
    }

    if (['/lab-orders', '/lab-patients'].includes(path)) {
      if (['LabTechnician', 'LabScientist'].includes(user?.role)) return true;
      return permissions?.['labOrders'] === true;
    }

    if (['/radiology-dashboard', '/radiology-patients'].includes(path)) {
      if (user?.role === 'Radiologist') return true;
      return permissions?.['radiology'] === true;
    }

    if (path === '/doctor-queue') {
      if (['Doctor', 'Obstetrician'].includes(user?.role)) return true;
      return permissions?.['doctorQueue'] === true;
    }

    if (path === '/queue') {
      if (['Records', 'Nurse', 'Midwife'].includes(user?.role)) return true;
      return permissions?.['queueManagement'] === true;
    }

    if (path === '/archived-patients') {
      if (['Records'].includes(user?.role)) return true;
      return permissions?.['archivedPatients'] === true;
    }

    if (path === '/archived-patients-view') {
      const allowedRoles = ['Doctor', 'Nurse', 'Obstetrician', 'Midwife', 'Records'];
      if (allowedRoles.includes(user?.role)) return true;
      return permissions?.['archivedPatientsView'] === true;
    }

    // ✅ NEW: HIV / ART
    if (path === '/hiv') {
      const allowedRoles = ['Doctor', 'Nurse', 'Midwife', 'Paediatrician', 'HIVClinician'];
      if (allowedRoles.includes(user?.role)) return true;
      return permissions?.['hiv'] === true;
    }

    // ✅ NEW: Partograph — reuses laborAndDelivery permission + maternity roles
    if (path === '/partograph') {
      const allowedRoles = ['Obstetrician', 'Midwife', 'Nurse', 'Doctor'];
      if (allowedRoles.includes(user?.role)) return true;
      return permissions?.['laborAndDelivery'] === true;
    }

    // ✅ NEW: Oncology
    if (path === '/oncology') {
      if (user?.role === 'Oncologist') return true;
      return permissions?.['oncology'] === true;
    }

    if (path === '/') return true;
    if (loadingPermissions) return false;
    if (!permissions) return false;

    const permissionKey = pathToPermissionKey[path];
    if (!permissionKey) return false;
    return permissions[permissionKey] === true;
  };

  // ============================================================
  // ROLE-BASED REDIRECTS
  // ============================================================
  useEffect(() => {
    const hasRedirected = sessionStorage.getItem('hasRedirected');
    if (!hasRedirected && user) {
      if (['Nurse', 'Midwife'].includes(user?.role) && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/nurse-dashboard');
      } else if (['Doctor', 'Obstetrician'].includes(user?.role) && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/doctor-dashboard');
      } else if (user?.role === 'HR' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/hr/dashboard');
      } else if (user?.role === 'Pharmacist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/pharmacy-dashboard');
      } else if (user?.role === 'Radiologist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/radiology-dashboard');
      } else if (user?.role === 'Dentist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/dental');
      } else if (user?.role === 'Optometrist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/optometry');
      } else if (user?.role === 'Paediatrician' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/paediatric');
      } else if (user?.role === 'Surgeon' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/surgery');
      } else if (user?.role === 'Psychiatrist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/psychiatry');
      } else if (user?.role === 'Receptionist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/patients');
      }
      // ✅ NEW: auto-redirect new specialities to their home page
      else if (user?.role === 'Oncologist' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/oncology');
      } else if (user?.role === 'HIVClinician' && location.pathname === '/') {
        sessionStorage.setItem('hasRedirected', 'true');
        navigate('/hiv');
      }
    }
  }, [user, location.pathname, navigate]);

  // ============================================================
  // HELPER: Render dropdown items
  // ============================================================
  const renderDropdownItems = (items) => {
    return items
      .filter((item) => canAccess(item.path))
      .map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          {item.label}
        </NavLink>
      ));
  };

  // ============================================================
  // RENDER NAV
  // ============================================================
  const renderNav = () => {
    if (loadingPermissions) {
      return <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9rem' }}>Loading menu...</span>;
    }

    // SuperAdmin
    if (user?.role === 'SuperAdmin') {
      return (
        <>
          <NavLink to="/super-admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            🔐 Platform Dashboard
          </NavLink>
          <button
            onClick={() => navigate('/register-hospital')}
            className="nav-link"
            style={{
              background: 'rgba(96, 165, 250, 0.15)',
              color: '#60a5fa',
              border: '1px solid rgba(96, 165, 250, 0.3)',
              borderRadius: '6px',
              padding: '8px 14px',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.9rem',
              fontFamily: 'inherit',
            }}
          >
            ➕ Register Hospital
          </button>
        </>
      );
    }

    // Admin / ITAdmin
    if (['Admin', 'ITAdmin'].includes(user?.role)) {
      const moreGroups = [
        { key: '🔬 Lab', title: '🔬 Laboratory' },
        { key: '📷 Radiology', title: '📷 Radiology' },
        { key: '🦷 Dental', title: '🦷 Dental' },
        { key: '👁️ Optometry', title: '👁️ Optometry' },
        { key: '👶 Paediatrics', title: '👶 Paediatrics' },
        { key: '🏥 Surgery', title: '🏥 Surgery' },
        { key: '🧠 Psychiatry', title: '🧠 Psychiatry' },
        // ✅ NEW: new specialities in "More"
        { key: '🦠 HIV / ART', title: '🦠 HIV / ART' },
        { key: '📊 Partograph', title: '📊 Partograph' },
        { key: '🩺 Oncology', title: '🩺 Oncology' },
        { key: '👔 HR', title: '👔 HR' },
        { key: '🔐 Admin', title: '🔐 Admin' },
        { key: '🚑 Portal', title: '🚑 Portal' },
      ];

      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            📊 Dashboard
          </NavLink>

          <NavDropdown label="👤 Patients">
            {renderDropdownItems(menuStructure['👤 Patients'])}
          </NavDropdown>

          <NavDropdown label="👨‍⚕️ Clinical">
            {renderDropdownItems(menuStructure['👨‍⚕️ Clinical'])}
            <div className="dropdown-divider" />
            <div className="dropdown-section-title">Maternity</div>
            {renderDropdownItems(menuStructure['🤰 Maternity'])}
          </NavDropdown>

          <NavDropdown label="💊 Pharmacy">
            {renderDropdownItems(menuStructure['💊 Pharmacy'])}
          </NavDropdown>

          <NavDropdown label="💰 Finance">
            {renderDropdownItems(menuStructure['💰 Finance'])}
          </NavDropdown>

          <NavDropdown label="⋯ More" contentClassName="dropdown-content-tall">
            {moreGroups.map((group, idx) => {
              const items = (menuStructure[group.key] || []).filter((i) => canAccess(i.path));
              if (items.length === 0) return null;
              return (
                <div key={group.key}>
                  {idx > 0 && <div className="dropdown-divider" />}
                  <div className="dropdown-section-title">{group.title}</div>
                  {items.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              );
            })}
          </NavDropdown>
        </>
      );
    }

    // Paediatrician
    if (user?.role === 'Paediatrician') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="👶 Paediatrics">
            <NavLink to="/paediatric" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👶 Paediatric Patients</NavLink>
            <NavLink to="/immunization-reminders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💉 Immunization Reminders</NavLink>
            {/* ✅ NEW: Paediatric ART */}
            <NavLink to="/hiv" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🦠 HIV / ART</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Surgeon
    if (user?.role === 'Surgeon') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="🏥 Surgery">
            <NavLink to="/surgery" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 Surgery Patients</NavLink>
            {/* ✅ NEW: Oncologic surgery */}
            <NavLink to="/oncology" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🩺 Oncology</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Psychiatrist
    if (user?.role === 'Psychiatrist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="🧠 Psychiatry">
            <NavLink to="/psychiatry" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🧠 Psychiatry Patients</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Dentist
    if (user?.role === 'Dentist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="🦷 Dental">
            <NavLink to="/dental" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🦷 Dental Clinic</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Optometrist
    if (user?.role === 'Optometrist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="👁️ Optometry">
            <NavLink to="/optometry" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👁️ Eye Clinic</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Obstetrician
    if (user?.role === 'Obstetrician') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="🤱 Maternity">
            <NavLink to="/antenatal" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤰 Antenatal Care</NavLink>
            <NavLink to="/labor-delivery" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤱 Labor & Delivery</NavLink>
            {/* ✅ NEW: Partograph belongs with L&D */}
            <NavLink to="/partograph" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Partograph</NavLink>
          </NavDropdown>
          <NavDropdown label="👨‍⚕️ Clinical">
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
            <NavLink to="/prescriptions" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💊 Prescriptions</NavLink>
            <NavLink to="/lab-orders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔬 Lab Orders</NavLink>
            <NavLink to="/doctor-queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 My Queue</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Midwife
    if (user?.role === 'Midwife') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/nurse-dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👩‍⚕️ My Patients</NavLink>
          <NavDropdown label="🤱 Maternity">
            <NavLink to="/antenatal" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤰 Antenatal Care</NavLink>
            <NavLink to="/labor-delivery" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤱 Labor & Delivery</NavLink>
            {/* ✅ NEW: Partograph */}
            <NavLink to="/partograph" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Partograph</NavLink>
          </NavDropdown>
          <NavDropdown label="📋 Records">
            <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 All Patients</NavLink>
            <NavLink to="/immunization-reminders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💉 Immunization Reminders</NavLink>
            {/* ✅ NEW: HIV/ART */}
            <NavLink to="/hiv" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🦠 HIV / ART</NavLink>
            <NavLink to="/queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 Queue</NavLink>
            <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
          </NavDropdown>
        </>
      );
    }

    // Doctor
    if (user?.role === 'Doctor') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>

          {(permissions?.antenatal || permissions?.laborAndDelivery) && (
            <NavDropdown label="🤱 Maternity">
              {permissions?.antenatal && (
                <NavLink to="/antenatal" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤰 Antenatal Care</NavLink>
              )}
              {permissions?.laborAndDelivery && (
                <NavLink to="/labor-delivery" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤱 Labor & Delivery</NavLink>
              )}
              {/* ✅ NEW: Partograph */}
              {permissions?.laborAndDelivery && (
                <NavLink to="/partograph" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Partograph</NavLink>
              )}
            </NavDropdown>
          )}

          <NavDropdown label="👨‍⚕️ Clinical">
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
            <NavLink to="/prescriptions" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💊 Prescriptions</NavLink>
            <NavLink to="/lab-orders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔬 Lab Orders</NavLink>
            <NavLink to="/immunization-reminders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💉 Immunization Reminders</NavLink>
            {/* ✅ NEW: HIV/ART */}
            <NavLink to="/hiv" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🦠 HIV / ART</NavLink>
            <NavLink to="/doctor-dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👨‍⚕️ My Patients</NavLink>
            <NavLink to="/doctor-queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 My Queue</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Nurse
    if (user?.role === 'Nurse') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/nurse-dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👩‍⚕️ My Patients</NavLink>
          <NavDropdown label="🤱 Maternity">
            <NavLink to="/antenatal" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤰 Antenatal Care</NavLink>
            <NavLink to="/labor-delivery" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🤱 Labor & Delivery</NavLink>
            {/* ✅ NEW: Partograph */}
            <NavLink to="/partograph" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Partograph</NavLink>
          </NavDropdown>
          <NavDropdown label="📋 Records">
            <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 All Patients</NavLink>
            <NavLink to="/immunization-reminders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💉 Immunization Reminders</NavLink>
            {/* ✅ NEW: HIV/ART */}
            <NavLink to="/hiv" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🦠 HIV / ART</NavLink>
            <NavLink to="/queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 Queue</NavLink>
            <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
          </NavDropdown>
        </>
      );
    }

    // Receptionist
    if (user?.role === 'Receptionist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="📋 Records">
            <NavLink to="/patient-intake" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔄 Patient Intake</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
            <NavLink to="/queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 Queue</NavLink>
          </NavDropdown>
        </>
      );
    }

    // Pharmacist
    if (user?.role === 'Pharmacist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavDropdown label="💊 Pharmacy">
            <NavLink to="/pharmacy-patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patient List</NavLink>
            <NavLink to="/pharmacy" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💊 Inventory</NavLink>
            <NavLink to="/pharmacy-dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
            <NavLink to="/nhis-drugs" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 NHIS Drugs</NavLink>
            <NavLink to="/analytics" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Analytics</NavLink>
          </NavDropdown>
        </>
      );
    }

    // LabTechnician / LabScientist
    if (['LabTechnician', 'LabScientist'].includes(user?.role)) {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavDropdown label="🔬 Laboratory">
            <NavLink to="/lab-patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patient List</NavLink>
            <NavLink to="/lab-orders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔬 Lab Orders</NavLink>
          </NavDropdown>
        </>
      );
    }

    // Radiologist
    if (user?.role === 'Radiologist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavDropdown label="📷 Radiology">
            <NavLink to="/radiology-patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patient List</NavLink>
            <NavLink to="/radiology-dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📷 Dashboard</NavLink>
          </NavDropdown>
        </>
      );
    }

    // HR
    if (user?.role === 'HR') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavDropdown label="👔 HR">
            <NavLink to="/hr/dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 HR Dashboard</NavLink>
            <NavLink to="/hr/employees" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Employees</NavLink>
            <NavLink to="/hr/departments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏢 Departments</NavLink>
            <NavLink to="/hr/leaves" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📋 Leave Management</NavLink>
            <NavLink to="/staff-activity" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👥 Staff Activity</NavLink>
          </NavDropdown>
        </>
      );
    }

    // Records
    if (user?.role === 'Records') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="📋 Records">
            <NavLink to="/patient-intake" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔄 Patient Intake</NavLink>
            <NavLink to="/admissions" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 ADT</NavLink>
            <NavLink to="/patient-history" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📂 Patient History</NavLink>
            <NavLink to="/roi-requests" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📄 ROI Requests</NavLink>
            <NavLink to="/archived-patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived Patients</NavLink>
            <NavLink to="/queue" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🏥 Queue Management</NavLink>
          </NavDropdown>
          <NavLink to="/patient-login" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} style={{ color: '#60a5fa' }}>🚑 Patient Portal</NavLink>
        </>
      );
    }

    // Accountant
    if (user?.role === 'Accountant') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavDropdown label="💰 Finance">
            <NavLink to="/billing" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💰 Billing</NavLink>
            <NavLink to="/pricing" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💲 Service Pricing</NavLink>
            <NavLink to="/wallet" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💳 Patient Wallet</NavLink>
            <NavLink to="/billing-officer" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💳 Billing Desk</NavLink>
            <NavLink to="/ledger" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📒 Ledger</NavLink>
            <NavLink to="/analytics" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Analytics</NavLink>
            <NavLink to="/staff-activity" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👥 Staff Activity</NavLink>
          </NavDropdown>
        </>
      );
    }

    // BillingOfficer
    if (user?.role === 'BillingOfficer') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavDropdown label="💰 Finance">
            <NavLink to="/billing" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💰 Billing</NavLink>
            <NavLink to="/billing-officer" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💳 Billing Desk</NavLink>
            <NavLink to="/wallet" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💳 Patient Wallet</NavLink>
            <NavLink to="/ledger" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📒 Ledger</NavLink>
            <NavLink to="/analytics" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Analytics</NavLink>
          </NavDropdown>
        </>
      );
    }

    // ✅ NEW: Oncologist dedicated nav
    if (user?.role === 'Oncologist') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="🩺 Oncology">
            <NavLink to="/oncology" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🩺 Oncology</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
            <NavLink to="/prescriptions" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💊 Prescriptions</NavLink>
            <NavLink to="/lab-orders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔬 Lab Orders</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // ✅ NEW: HIV Clinician dedicated nav
    if (user?.role === 'HIVClinician') {
      return (
        <>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>👤 Patients</NavLink>
          <NavDropdown label="🦠 HIV / ART">
            <NavLink to="/hiv" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🦠 HIV / ART</NavLink>
            <NavLink to="/appointments" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📅 Appointments</NavLink>
            <NavLink to="/prescriptions" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>💊 Prescriptions</NavLink>
            <NavLink to="/lab-orders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>🔬 Lab Orders</NavLink>
          </NavDropdown>
          <NavLink to="/archived-patients-view" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📦 Archived (View)</NavLink>
        </>
      );
    }

    // Fallback
    return (
      <>
        <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>📊 Dashboard</NavLink>
      </>
    );
  };

  // ============================================================
  // LOGOUT HANDLER
  // ============================================================
  const handleLogout = () => {
    let slugForRedirect = null;
    try {
      const savedHospital = localStorage.getItem('emr_hospital');
      if (savedHospital) {
        slugForRedirect = JSON.parse(savedHospital)?.slug || null;
      }
    } catch {
      slugForRedirect = null;
    }
    if (!slugForRedirect && hospital?.slug) {
      slugForRedirect = hospital.slug;
    }

    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('emr_token');
        localStorage.removeItem('emr_user');
        localStorage.removeItem('emr_tenant_id');
        localStorage.removeItem('emr_hospital');
        localStorage.removeItem('emr_hospital_settings');
        localStorage.removeItem('platform_token');
        localStorage.removeItem('platform_user');
        localStorage.removeItem('patient_token');
        localStorage.removeItem('patient_data');
        localStorage.removeItem('must_change_password');
        sessionStorage.clear();
      }
    } catch (err) {
      console.warn('Failed clearing session during logout:', err);
    }

    clearTenant();
    logout();

    if (slugForRedirect) {
      navigate(`/h/${slugForRedirect}/login`, { replace: true });
    } else {
      navigate('/login', { replace: true });
    }
  };

  const menuGroupsForMobile = Object.entries(menuStructure).map(
    ([title, items]) => ({
      title: title.replace(/^[^\w]+\s*/, '') || title,
      items: items.filter((item) => canAccess(item.path)),
    })
  ).filter((g) => g.items.length > 0);

  return (
    <div className="layout app-container">
      <nav
        className="navbar"
        style={{ borderBottom: `2px solid ${primaryColor || '#00f2fe'}` }}
      >
        <button
          className="nav-hamburger"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation"
        >
          ☰
        </button>

        <div className="nav-brand">
          <img
            src={hospitalLogo || '/logo.png'}
            alt={hospitalName || 'NexGen EMR'}
            className="unique-logo"
            style={{ height: '38px', width: '38px', objectFit: 'contain' }}
          />
          <span>{hospitalName || 'NexGen EMR'}</span>
        </div>

        {!isMobileView && (
          <>
            <div className="nav-menu">{renderNav()}</div>
            <div className="nav-search">
              <input
                type="text"
                placeholder="🔍 Search records..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="nav-user" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <NotificationBell />

          <span>{user?.firstName} {user?.lastName}</span>
          <span className="role-badge">{user?.role}</span>

          <button
            onClick={() => {
              initAudio();
              alert('🔔 Notification sounds enabled for this session!');
            }}
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,255,255,0.3)',
              color: 'white',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
            title="Enable notification sounds"
          >
            🔊 Enable
          </button>

          <button
            onClick={() => navigate('/change-password')}
            className="btn btn-secondary btn-sm"
            style={{
              background: 'rgba(255,255,255,0.15)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
            title="Change your password"
          >
            🔑
          </button>

          <button onClick={handleLogout} className="btn btn-danger btn-sm">Logout</button>
        </div>
      </nav>

      <main className="main-content">
        <div key={location.pathname} className="page-fade-in">
          <Outlet context={{ searchTerm }} />
        </div>
      </main>

      <MobileMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        menuGroups={menuGroupsForMobile}
      />
    </div>
  );
};

export default Layout;
export const useSearch = () => useOutletContext();
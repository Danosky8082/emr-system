// src/pages/PatientDashboard.jsx - COMPLETE WITH WALLET, NOTIFICATIONS, IMMUNIZATIONS, GROWTH & STATEMENT
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import './PatientDashboard.css';
import api from '../api/client';

const PatientDashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  // Wallet
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [walletLoading, setWalletLoading] = useState(false);

  // Statement of Account (patient's own charges, payments, running balance)
  const [statement, setStatement] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementError, setStatementError] = useState(null);

  // Immunization reminders
  const [immunizationReminders, setImmunizationReminders] = useState({ upcoming: [], overdue: [] });

  // Notifications / alerts
  const [alerts, setAlerts] = useState([]);
  const [alertsExpanded, setAlertsExpanded] = useState(true);

  const token = localStorage.getItem('patient_token');

  // ─────────────────────────────────────────────────────────
  // LIFE CYCLE
  // ─────────────────────────────────────────────────────────
  useEffect(() => {
    const mustChange = localStorage.getItem('must_change_password') === 'true';

    if (mustChange) {
      toast.error('⚠️ Please change your credentials first');
      navigate('/patient-change-credentials');
      return;
    }

    if (!token) {
      navigate('/patient-login');
      return;
    }

    fetchDashboard();
    fetchWalletData();
    fetchPatientAlerts();
    fetchReminders();
    fetchStatement();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, navigate]);

  // ─────────────────────────────────────────────────────────
  // FETCHERS
  // ─────────────────────────────────────────────────────────
  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const patientData = JSON.parse(localStorage.getItem('patient_data'));
      setPatient(patientData);

      const res = await api.get('/patient/dashboard');
      setDashboardData(res.data);
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem('patient_token');
        localStorage.removeItem('patient_data');
        navigate('/patient-login');
        toast.error('Session expired. Please login again.');
      } else {
        toast.error('Failed to load dashboard');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchWalletData = async () => {
    setWalletLoading(true);
    try {
      const [balanceRes, txRes] = await Promise.all([
        api.get('/patient/wallet'),
        api.get('/patient/wallet/transactions?limit=10'),
      ]);
      setWalletBalance(balanceRes.data.balance || 0);
      setWalletTransactions(txRes.data.transactions || []);
    } catch (error) {
      console.error('Failed to fetch wallet:', error);
    } finally {
      setWalletLoading(false);
    }
  };

  const fetchStatement = async () => {
    setStatementLoading(true);
    setStatementError(null);
    try {
      const res = await api.get('/v2/patient/statement');
      setStatement(res.data);
    } catch (error) {
      const msg = error.response?.data?.error || 'Failed to load statement';
      setStatementError(msg);
      console.error('Failed to fetch statement:', error);
    } finally {
      setStatementLoading(false);
    }
  };

  const fetchPatientAlerts = async () => {
    try {
      const res = await api.get('/patient/notifications?unreadOnly=true');
      setAlerts(res.data.notifications || []);
    } catch (err) {
      console.error('Failed to fetch alerts:', err);
    }
  };

  const fetchReminders = async () => {
    try {
      const res = await api.get('/patient/immunization-reminders');
      setImmunizationReminders({
        upcoming: res.data?.upcoming || [],
        overdue: res.data?.overdue || [],
      });
    } catch (err) {
      console.error('Failed to fetch reminders:', err);
    }
  };

  // ─────────────────────────────────────────────────────────
  // ACTIONS
  // ─────────────────────────────────────────────────────────
  const handleDismissAlert = async (id) => {
    try {
      await api.patch(`/patient/notifications/${id}/read`);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      toast.success('Notification dismissed');
    } catch {
      toast.error('Failed to dismiss notification');
    }
  };

  const handleNotificationClick = (a) => {
    if (!a.link) return;
    const link = a.link;
    if (link.includes('tab=billing')) setActiveTab('billing');
    else if (link.includes('tab=wallet')) setActiveTab('wallet');
    else if (link.includes('tab=statement')) setActiveTab('statement');
    else if (link.includes('tab=appointments')) setActiveTab('appointments');
    else if (link.includes('tab=prescriptions')) setActiveTab('prescriptions');
    else if (link.includes('tab=lab-results')) setActiveTab('lab-results');
    else if (link.includes('tab=immunizations')) setActiveTab('immunizations');
    else if (link.includes('tab=growth')) setActiveTab('growth');
    else window.location.href = link;
  };

  const handleLogout = () => {
    if (!window.confirm('Are you sure you want to log out?')) return;
    localStorage.removeItem('patient_token');
    localStorage.removeItem('patient_data');
    localStorage.removeItem('must_change_password');
    navigate('/patient-login');
    toast.success('Logged out successfully');
  };

  // ─────────────────────────────────────────────────────────
  // FORMATTERS
  // ─────────────────────────────────────────────────────────
  const formatDate = (date) =>
    date
      ? new Date(date).toLocaleDateString('en-NG', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : '—';

  const formatTime = (date) =>
    date
      ? new Date(date).toLocaleTimeString('en-NG', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—';

  const formatCurrency = (amount) => {
    const n = Number(amount);
    if (!Number.isFinite(n)) return '₦0';
    return `₦${n.toLocaleString()}`;
  };

  // ─────────────────────────────────────────────────────────
  // DERIVED
  // ─────────────────────────────────────────────────────────
  const remindersCount = useMemo(
    () => (immunizationReminders.overdue?.length || 0) + (immunizationReminders.upcoming?.length || 0),
    [immunizationReminders]
  );

  const remindersOverdueCount = immunizationReminders.overdue?.length || 0;

  // ─────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="patient-dashboard-loading">
        <div className="loading-spinner"></div>
        <p>Loading your health records...</p>
      </div>
    );
  }

  return (
    <div className="patient-dashboard-page">
      {/* ─────────── HEADER ─────────── */}
      <header className="dashboard-header">
        <div className="header-left">
          <div className="header-brand">
            <span className="brand-icon">🏥</span>
            <span className="brand-name">NexGen EMR</span>
          </div>
          <span className="header-divider">|</span>
          <span className="header-title">Patient Portal</span>
        </div>
        <div className="header-right">
          <button
            className="notification-bell"
            onClick={() => setAlertsExpanded((v) => !v)}
            title={alerts.length > 0 ? `${alerts.length} unread notifications` : 'Notifications'}
            style={{
              position: 'relative',
              background: 'transparent',
              border: 'none',
              fontSize: '22px',
              cursor: 'pointer',
              marginRight: '12px',
            }}
          >
            🔔
            {alerts.length > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '-4px',
                  right: '-8px',
                  background: '#ef4444',
                  color: 'white',
                  borderRadius: '50%',
                  minWidth: '18px',
                  height: '18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px',
                  fontWeight: '700',
                }}
              >
                {alerts.length}
              </span>
            )}
          </button>
          <div className="patient-info">
            <span className="patient-name">
              {patient?.firstName} {patient?.lastName}
            </span>
            <span className="patient-id">ID: {patient?.hospitalId}</span>
          </div>
          <button onClick={handleLogout} className="logout-btn">
            <span>🚪</span> Logout
          </button>
        </div>
      </header>

      {/* ─────────── WELCOME ─────────── */}
      <div className="welcome-banner">
        <div className="welcome-text">
          <h1>Welcome, {patient?.firstName}! 👋</h1>
          <p>Your health information is secure and accessible 24/7</p>
        </div>
        <div className="welcome-date">
          <span>📅</span>
          <span>
            {new Date().toLocaleDateString('en-NG', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </span>
        </div>
      </div>

      {/* ─────────── ALERTS BANNER ─────────── */}
      {alerts.length > 0 && alertsExpanded && (
        <div
          style={{
            background: '#eff6ff',
            border: '1px solid #3b82f6',
            borderRadius: '12px',
            padding: '16px 20px',
            margin: '0 32px 24px 32px',
            boxShadow: '0 2px 8px rgba(59, 130, 246, 0.1)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <strong
              style={{
                color: '#1e40af',
                fontSize: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span>🔔</span> You have {alerts.length} unread notification(s)
            </strong>
            <button
              onClick={fetchPatientAlerts}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#3b82f6',
                cursor: 'pointer',
                fontWeight: '600',
              }}
            >
              🔄 Refresh
            </button>
          </div>

          {alerts.slice(0, 3).map((a) => (
            <div
              key={a.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '8px',
                padding: '8px 12px',
                background: 'white',
                borderRadius: '8px',
                fontSize: '14px',
                color: '#374151',
                borderLeft: '4px solid #3b82f6',
              }}
            >
              <span
                onClick={() => handleNotificationClick(a)}
                style={{
                  cursor: a.link ? 'pointer' : 'default',
                  textDecoration: a.link ? 'underline' : 'none',
                  flex: 1,
                  marginRight: '12px',
                }}
                title={a.link ? 'Click to view details' : ''}
              >
                • {a.message}
              </span>
              <button
                onClick={() => handleDismissAlert(a.id)}
                style={{
                  background: '#f3f4f6',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  color: '#6b7280',
                  whiteSpace: 'nowrap',
                }}
              >
                Dismiss
              </button>
            </div>
          ))}

          {alerts.length > 3 && (
            <div
              style={{
                marginTop: '8px',
                fontSize: '13px',
                color: '#6b7280',
                textAlign: 'center',
              }}
            >
              + {alerts.length - 3} more notifications
            </div>
          )}
        </div>
      )}

      {/* ─────────── IMMUNIZATION REMINDERS BANNER ─────────── */}
      {remindersCount > 0 && (
        <div
          style={{
            background: '#fef3c7',
            border: '1px solid #f59e0b',
            borderRadius: '12px',
            padding: '16px 20px',
            margin: '0 32px 24px 32px',
          }}
        >
          <strong
            style={{
              color: '#92400e',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '12px',
            }}
          >
            💉 Vaccination Reminders
          </strong>

          {immunizationReminders.overdue.map((imm) => (
            <div
              key={imm.id}
              style={{
                padding: '8px 12px',
                background: '#fee2e2',
                borderRadius: '8px',
                marginBottom: '6px',
                borderLeft: '4px solid #ef4444',
              }}
            >
              <strong>⚠️ Overdue:</strong> {imm.vaccineName} — was due{' '}
              {new Date(imm.nextDueDate).toLocaleDateString()}
            </div>
          ))}

          {immunizationReminders.upcoming.map((imm) => (
            <div
              key={imm.id}
              style={{
                padding: '8px 12px',
                background: 'white',
                borderRadius: '8px',
                marginBottom: '6px',
                borderLeft: '4px solid #f59e0b',
              }}
            >
              <strong>⏰ Upcoming:</strong> {imm.vaccineName} — due{' '}
              {new Date(imm.nextDueDate).toLocaleDateString()}
            </div>
          ))}
        </div>
      )}

      {/* ─────────── STATS ─────────── */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-icon" style={{ background: '#dbeafe' }}>
            <span>📅</span>
          </div>
          <div className="stat-card-info">
            <span className="stat-value">{dashboardData?.stats?.totalAppointments || 0}</span>
            <span className="stat-label">Appointments</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon" style={{ background: '#d1fae5' }}>
            <span>💊</span>
          </div>
          <div className="stat-card-info">
            <span className="stat-value">{dashboardData?.stats?.totalPrescriptions || 0}</span>
            <span className="stat-label">Prescriptions</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon" style={{ background: '#fef3c7' }}>
            <span>🔬</span>
          </div>
          <div className="stat-card-info">
            <span className="stat-value">{dashboardData?.stats?.totalLabOrders || 0}</span>
            <span className="stat-label">Lab Results</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon" style={{ background: '#fce4ec' }}>
            <span>💰</span>
          </div>
          <div className="stat-card-info">
            <span className="stat-value">{dashboardData?.stats?.totalBills || 0}</span>
            <span className="stat-label">Bills</span>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
          <div className="stat-card-icon" style={{ background: '#d1fae5' }}>
            <span>💳</span>
          </div>
          <div className="stat-card-info">
            <span className="stat-value" style={{ color: '#10b981' }}>
              {walletLoading ? '...' : formatCurrency(walletBalance)}
            </span>
            <span className="stat-label">Wallet Balance</span>
          </div>
        </div>
      </div>

      {/* ─────────── TABS ─────────── */}
      <div className="dashboard-tabs">
        <button
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          📊 Overview
        </button>
        <button
          className={`tab-btn ${activeTab === 'appointments' ? 'active' : ''}`}
          onClick={() => setActiveTab('appointments')}
        >
          📅 Appointments
        </button>
        <button
          className={`tab-btn ${activeTab === 'prescriptions' ? 'active' : ''}`}
          onClick={() => setActiveTab('prescriptions')}
        >
          💊 Prescriptions
        </button>
        <button
          className={`tab-btn ${activeTab === 'lab-results' ? 'active' : ''}`}
          onClick={() => setActiveTab('lab-results')}
        >
          🔬 Lab Results
        </button>
        <button
          className={`tab-btn ${activeTab === 'billing' ? 'active' : ''}`}
          onClick={() => setActiveTab('billing')}
        >
          💰 Billing
        </button>
        <button
          className={`tab-btn ${activeTab === 'wallet' ? 'active' : ''}`}
          onClick={() => setActiveTab('wallet')}
          style={{ color: activeTab === 'wallet' ? '#0f3460' : '#6b7280' }}
        >
          💳 Wallet
        </button>
        <button
          className={`tab-btn ${activeTab === 'statement' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('statement');
            if (!statement && !statementLoading) fetchStatement();
          }}
        >
          📄 Statement
        </button>
        <button
          className={`tab-btn ${activeTab === 'immunizations' ? 'active' : ''}`}
          onClick={() => setActiveTab('immunizations')}
          style={{ position: 'relative' }}
        >
          💉 Immunizations
          {remindersOverdueCount > 0 && (
            <span
              style={{
                background: '#ef4444',
                color: 'white',
                borderRadius: '10px',
                padding: '1px 6px',
                fontSize: '10px',
                marginLeft: '4px',
                fontWeight: '700',
              }}
            >
              {remindersOverdueCount}
            </span>
          )}
        </button>
        <button
          className={`tab-btn ${activeTab === 'growth' ? 'active' : ''}`}
          onClick={() => setActiveTab('growth')}
        >
          📈 Growth & Vitals
        </button>
      </div>

      {/* ─────────── TAB CONTENT ─────────── */}
      <div className="tab-content">
        {/* ── Overview ── */}
        {activeTab === 'overview' && (
          <div className="overview-tab">
            {dashboardData?.appointments?.length > 0 && (
              <div className="section-card">
                <div className="section-header">
                  <h3>📅 Upcoming Appointments</h3>
                  <span className="section-badge">{dashboardData.appointments.length}</span>
                </div>
                <div className="appointment-list">
                  {dashboardData.appointments.slice(0, 3).map((a) => (
                    <div key={a.id} className="appointment-item">
                      <div className="appointment-date">
                        <span className="day">{new Date(a.dateTime).getDate()}</span>
                        <span className="month">
                          {new Date(a.dateTime).toLocaleString('default', { month: 'short' })}
                        </span>
                      </div>
                      <div className="appointment-details">
                        <span className="appointment-doctor">
                          Dr. {a.staff?.firstName} {a.staff?.lastName}
                        </span>
                        <span className="appointment-time">{formatTime(a.dateTime)}</span>
                        <span className={`appointment-status status-${a.status?.toLowerCase()}`}>
                          {a.status || 'Scheduled'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="quick-actions">
              <h3>⚡ Quick Actions</h3>
              <div className="quick-actions-grid">
                <button className="quick-action-btn" onClick={() => setActiveTab('appointments')}>
                  <span>📅</span> View Appointments
                </button>
                <button className="quick-action-btn" onClick={() => setActiveTab('prescriptions')}>
                  <span>💊</span> View Prescriptions
                </button>
                <button className="quick-action-btn" onClick={() => setActiveTab('lab-results')}>
                  <span>🔬</span> Lab Results
                </button>
                <button className="quick-action-btn" onClick={() => setActiveTab('billing')}>
                  <span>💰</span> Billing
                </button>
                <button className="quick-action-btn" onClick={() => setActiveTab('immunizations')}>
                  <span>💉</span> Immunizations
                </button>
                <button
                  className="quick-action-btn"
                  onClick={() => (window.location.href = '/patient-wallet')}
                  style={{ borderColor: '#10b981', background: '#f0fdf4' }}
                >
                  <span>💳</span> My Wallet
                </button>
                <button
                  className="quick-action-btn"
                  onClick={() => {
                    setActiveTab('statement');
                    if (!statement && !statementLoading) fetchStatement();
                  }}
                  style={{ borderColor: '#0f3460', background: '#eff6ff' }}
                >
                  <span>📄</span> Statement
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Appointments ── */}
        {activeTab === 'appointments' && (
          <div className="section-card">
            <div className="section-header">
              <h3>📅 All Appointments</h3>
            </div>
            {dashboardData?.appointments?.length > 0 ? (
              <div className="appointment-list full">
                {dashboardData.appointments.map((a) => (
                  <div key={a.id} className="appointment-item">
                    <div className="appointment-date">
                      <span className="day">{new Date(a.dateTime).getDate()}</span>
                      <span className="month">
                        {new Date(a.dateTime).toLocaleString('default', { month: 'short' })}
                      </span>
                    </div>
                    <div className="appointment-details">
                      <span className="appointment-doctor">
                        Dr. {a.staff?.firstName} {a.staff?.lastName}
                      </span>
                      <span className="appointment-time">{formatTime(a.dateTime)}</span>
                      <span className="appointment-type">{a.type || 'Consultation'}</span>
                      <span className={`appointment-status status-${a.status?.toLowerCase()}`}>
                        {a.status || 'Scheduled'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">📅</span>
                <p>No appointments found</p>
              </div>
            )}
          </div>
        )}

        {/* ── Prescriptions ── */}
        {activeTab === 'prescriptions' && (
          <div className="section-card">
            <div className="section-header">
              <h3>💊 All Prescriptions</h3>
            </div>
            {dashboardData?.prescriptions?.length > 0 ? (
              <div className="prescription-list full">
                {dashboardData.prescriptions.map((p) => (
                  <div key={p.id} className="prescription-item expanded">
                    <div className="prescription-header">
                      <span className="medication-name">{p.medication}</span>
                      <span className={`prescription-status status-${p.status?.toLowerCase()}`}>
                        {p.status || 'Prescribed'}
                      </span>
                    </div>
                    <div className="prescription-details">
                      <span>
                        <strong>Dosage:</strong> {p.dosage}
                      </span>
                      <span>
                        <strong>Frequency:</strong> {p.frequency}
                      </span>
                      {p.duration && (
                        <span>
                          <strong>Duration:</strong> {p.duration}
                        </span>
                      )}
                    </div>
                    {p.instructions && (
                      <div className="prescription-instructions">📝 {p.instructions}</div>
                    )}
                    <div className="prescription-meta">
                      <span>
                        Prescribed by: Dr. {p.prescribedBy?.firstName} {p.prescribedBy?.lastName}
                      </span>
                      <span>{formatDate(p.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">💊</span>
                <p>No prescriptions found</p>
              </div>
            )}
          </div>
        )}

        {/* ── Lab Results ── */}
        {activeTab === 'lab-results' && (
          <div className="section-card">
            <div className="section-header">
              <h3>🔬 Lab Results</h3>
            </div>
            {dashboardData?.labOrders?.length > 0 ? (
              <div className="lab-list">
                {dashboardData.labOrders.map((l) => (
                  <div key={l.id} className="lab-item">
                    <div className="lab-header">
                      <span className="lab-name">{l.testName}</span>
                      <span className={`lab-status status-${l.status?.toLowerCase()}`}>
                        {l.status || 'Ordered'}
                      </span>
                    </div>
                    <div className="lab-details">
                      <span>
                        <strong>Type:</strong> {l.testType}
                      </span>
                      <span>
                        <strong>Priority:</strong> {l.priority || 'Routine'}
                      </span>
                    </div>
                    {l.result && (
                      <div className="lab-result">
                        <strong>Result:</strong> {l.result}
                      </div>
                    )}
                    <div className="lab-meta">
                      <span>
                        Ordered by: Dr. {l.orderedBy?.firstName} {l.orderedBy?.lastName}
                      </span>
                      <span>{formatDate(l.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">🔬</span>
                <p>No lab results available</p>
              </div>
            )}
          </div>
        )}

        {/* ── Billing ── */}
        {activeTab === 'billing' && (
          <div className="section-card">
            <div className="section-header">
              <h3>💰 Billing Records</h3>
            </div>
            {dashboardData?.billingRecords?.length > 0 ? (
              <div className="billing-list">
                {dashboardData.billingRecords.map((b) => (
                  <div key={b.id} className="billing-item">
                    <div className="billing-header">
                      <span className="billing-invoice">{b.invoiceNumber}</span>
                      <span className={`billing-status status-${b.status?.toLowerCase()}`}>
                        {b.status || 'Pending'}
                      </span>
                    </div>
                    <div className="billing-details">
                      <span>
                        <strong>Amount:</strong> ₦{b.totalAmount?.toLocaleString() || '0'}
                      </span>
                      <span>
                        <strong>Description:</strong> {b.description}
                      </span>
                      {b.isWalletPayment && (
                        <span style={{ color: '#0f3460', fontWeight: '600' }}>✅ Wallet Payment</span>
                      )}
                    </div>
                    <div className="billing-meta">
                      <span>Date: {formatDate(b.createdAt)}</span>
                      {b.paymentMethod && <span>Method: {b.paymentMethod}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">💰</span>
                <p>No billing records found</p>
              </div>
            )}
          </div>
        )}

        {/* ── Wallet ── */}
        {activeTab === 'wallet' && (
          <div className="section-card">
            <div className="section-header">
              <h3>💳 My Wallet</h3>
              <button className="refresh-btn" onClick={fetchWalletData}>
                🔄
              </button>
            </div>

            <div
              style={{
                background: 'linear-gradient(135deg, #0f3460, #1a4a7a)',
                borderRadius: '12px',
                padding: '24px',
                color: 'white',
                marginBottom: '20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div>
                <span style={{ opacity: 0.8, fontSize: '14px' }}>Available Balance</span>
                <div style={{ fontSize: '32px', fontWeight: '700' }}>
                  {walletLoading ? '...' : formatCurrency(walletBalance)}
                </div>
              </div>
              <button
                onClick={() => (window.location.href = '/patient-wallet')}
                style={{
                  background: 'white',
                  color: '#0f3460',
                  border: 'none',
                  padding: '10px 24px',
                  borderRadius: '8px',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                💳 Go to Wallet
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '12px',
                marginBottom: '20px',
              }}
            >
              <div
                style={{
                  background: '#f8fafc',
                  padding: '12px',
                  borderRadius: '8px',
                  textAlign: 'center',
                }}
              >
                <span
                  style={{
                    fontSize: '20px',
                    fontWeight: 'bold',
                    color: '#10b981',
                    display: 'block',
                  }}
                >
                  {formatCurrency(
                    walletTransactions
                      .filter((t) => t.transactionType === 'Deposit')
                      .reduce((sum, t) => sum + t.amount, 0)
                  )}
                </span>
                <span style={{ fontSize: '12px', color: '#6b7280' }}>Total Deposits</span>
              </div>
              <div
                style={{
                  background: '#f8fafc',
                  padding: '12px',
                  borderRadius: '8px',
                  textAlign: 'center',
                }}
              >
                <span
                  style={{
                    fontSize: '20px',
                    fontWeight: 'bold',
                    color: '#ef4444',
                    display: 'block',
                  }}
                >
                  {formatCurrency(
                    walletTransactions
                      .filter((t) => t.transactionType === 'Payment')
                      .reduce((sum, t) => sum + t.amount, 0)
                  )}
                </span>
                <span style={{ fontSize: '12px', color: '#6b7280' }}>Total Payments</span>
              </div>
              <div
                style={{
                  background: '#f8fafc',
                  padding: '12px',
                  borderRadius: '8px',
                  textAlign: 'center',
                }}
              >
                <span
                  style={{
                    fontSize: '20px',
                    fontWeight: 'bold',
                    color: '#3b82f6',
                    display: 'block',
                  }}
                >
                  {walletTransactions.length}
                </span>
                <span style={{ fontSize: '12px', color: '#6b7280' }}>Transactions</span>
              </div>
            </div>

            <h4 style={{ marginBottom: '12px' }}>📋 Recent Transactions</h4>
            {walletTransactions.length > 0 ? (
              <div className="transaction-list">
                {walletTransactions.slice(0, 10).map((t) => (
                  <div
                    key={t.id}
                    className={`transaction-item ${t.transactionType?.toLowerCase()}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '16px',
                      padding: '12px 16px',
                      borderRadius: '10px',
                      background: '#f8fafc',
                      marginBottom: '8px',
                      borderLeft: `4px solid ${
                        t.transactionType === 'Deposit' ? '#10b981' : '#ef4444'
                      }`,
                    }}
                  >
                    <div className="tx-icon" style={{ fontSize: '24px' }}>
                      {t.transactionType === 'Deposit' ? '📥' : '📤'}
                    </div>
                    <div className="tx-info" style={{ flex: 1 }}>
                      <span className="tx-description" style={{ display: 'block', fontWeight: '600' }}>
                        {t.description}
                      </span>
                      <span
                        className="tx-date"
                        style={{ display: 'block', fontSize: '12px', color: '#6b7280' }}
                      >
                        {new Date(t.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div
                      className={`tx-amount ${
                        t.transactionType === 'Deposit' ? 'positive' : 'negative'
                      }`}
                      style={{
                        fontWeight: '700',
                        fontSize: '16px',
                        color: t.transactionType === 'Deposit' ? '#10b981' : '#ef4444',
                      }}
                    >
                      {t.transactionType === 'Deposit' ? '+' : '-'} ₦{t.amount.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">📭</span>
                <p>No transactions yet</p>
              </div>
            )}

            <div style={{ textAlign: 'center', marginTop: '16px' }}>
              <button
                onClick={() => (window.location.href = '/patient-wallet')}
                className="btn btn-primary"
                style={{
                  background: '#0f3460',
                  color: 'white',
                  border: 'none',
                  padding: '10px 24px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                }}
              >
                💳 View All Transactions
              </button>
            </div>
          </div>
        )}

        {/* ── Statement of Account ── */}
        {activeTab === 'statement' && (
          <div className="section-card">
            <div className="section-header">
              <h3>📄 Statement of Account</h3>
              <button className="refresh-btn" onClick={fetchStatement}>
                🔄
              </button>
            </div>

            <p
              style={{
                margin: '0 0 16px 0',
                fontSize: '13px',
                color: '#6b7280',
                lineHeight: '1.5',
              }}
            >
              A complete record of every charge for services rendered and every payment
              you have made. The <strong>Balance</strong> column shows your running balance —
              positive means you owe the hospital, negative (shown in parentheses) means
              you have credit.
            </p>

            {statementLoading ? (
              <div className="empty-state">
                <span className="empty-icon">⏳</span>
                <p>Loading your statement…</p>
              </div>
            ) : statementError ? (
              <div
                style={{
                  padding: '16px 20px',
                  background: '#fee2e2',
                  border: '1px solid #ef4444',
                  borderRadius: '8px',
                  color: '#991b1b',
                  fontSize: '13px',
                }}
              >
                ⚠️ Could not load your statement. Please try again later.
                <button
                  onClick={fetchStatement}
                  style={{
                    marginLeft: '12px',
                    background: '#991b1b',
                    color: 'white',
                    border: 'none',
                    padding: '4px 12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  Retry
                </button>
              </div>
            ) : !statement ? (
              <div className="empty-state">
                <span className="empty-icon">📄</span>
                <p>No statement available yet</p>
              </div>
            ) : (
              <>
                {/* Summary cards */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                    gap: '12px',
                    marginBottom: '20px',
                  }}
                >
                  <div
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #ef4444',
                      padding: '14px',
                      borderRadius: '10px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11px',
                        color: '#991b1b',
                        textTransform: 'uppercase',
                        fontWeight: '600',
                      }}
                    >
                      Total Charges
                    </div>
                    <div
                      style={{
                        fontSize: '22px',
                        fontWeight: '700',
                        color: '#991b1b',
                        marginTop: '4px',
                      }}
                    >
                      {formatCurrency(statement.summary.totals.totalCharges)}
                    </div>
                  </div>

                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #10b981',
                      padding: '14px',
                      borderRadius: '10px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11px',
                        color: '#065f46',
                        textTransform: 'uppercase',
                        fontWeight: '600',
                      }}
                    >
                      Total Payments
                    </div>
                    <div
                      style={{
                        fontSize: '22px',
                        fontWeight: '700',
                        color: '#065f46',
                        marginTop: '4px',
                      }}
                    >
                      {formatCurrency(statement.summary.totals.totalCredits)}
                    </div>
                  </div>

                  <div
                    style={{
                      background:
                        statement.summary.totals.outstandingBalance > 0
                          ? '#fef2f2'
                          : '#f0fdf4',
                      border:
                        '1px solid ' +
                        (statement.summary.totals.outstandingBalance > 0
                          ? '#ef4444'
                          : '#10b981'),
                      padding: '14px',
                      borderRadius: '10px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11px',
                        color:
                          statement.summary.totals.outstandingBalance > 0
                            ? '#991b1b'
                            : '#065f46',
                        textTransform: 'uppercase',
                        fontWeight: '600',
                      }}
                    >
                      {statement.summary.totals.outstandingBalance > 0
                        ? 'You Owe'
                        : 'Credit Balance'}
                    </div>
                    <div
                      style={{
                        fontSize: '22px',
                        fontWeight: '700',
                        color:
                          statement.summary.totals.outstandingBalance > 0
                            ? '#991b1b'
                            : '#065f46',
                        marginTop: '4px',
                      }}
                    >
                      {formatCurrency(
                        Math.abs(statement.summary.totals.outstandingBalance)
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      background: '#eff6ff',
                      border: '1px solid #3b82f6',
                      padding: '14px',
                      borderRadius: '10px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11px',
                        color: '#1e40af',
                        textTransform: 'uppercase',
                        fontWeight: '600',
                      }}
                    >
                      Wallet Balance
                    </div>
                    <div
                      style={{
                        fontSize: '22px',
                        fontWeight: '700',
                        color: '#1e40af',
                        marginTop: '4px',
                      }}
                    >
                      {formatCurrency(statement.summary.totals.walletBalance)}
                    </div>
                  </div>
                </div>

                {/* Transaction table */}
                {statement.entries.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-icon">📄</span>
                    <p>No transactions recorded yet</p>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '13px',
                      }}
                    >
                      <thead>
                        <tr
                          style={{
                            background: '#f8fafc',
                            textAlign: 'left',
                          }}
                        >
                          <th
                            style={{
                              padding: '10px 12px',
                              fontSize: '11px',
                              color: '#6b7280',
                              fontWeight: '600',
                            }}
                          >
                            Date
                          </th>
                          <th
                            style={{
                              padding: '10px 12px',
                              fontSize: '11px',
                              color: '#6b7280',
                              fontWeight: '600',
                            }}
                          >
                            Description
                          </th>
                          <th
                            style={{
                              padding: '10px 12px',
                              fontSize: '11px',
                              color: '#6b7280',
                              fontWeight: '600',
                              textAlign: 'right',
                            }}
                          >
                            Charges
                          </th>
                          <th
                            style={{
                              padding: '10px 12px',
                              fontSize: '11px',
                              color: '#6b7280',
                              fontWeight: '600',
                              textAlign: 'right',
                            }}
                          >
                            Payments
                          </th>
                          <th
                            style={{
                              padding: '10px 12px',
                              fontSize: '11px',
                              color: '#6b7280',
                              fontWeight: '600',
                              textAlign: 'right',
                            }}
                          >
                            Balance
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {statement.entries.map((e, idx) => (
                          <tr
                            key={idx}
                            style={{ borderTop: '1px solid #f3f4f6' }}
                          >
                            <td
                              style={{
                                padding: '10px 12px',
                                color: '#6b7280',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {new Date(e.date).toLocaleDateString('en-NG', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ fontWeight: '500' }}>
                                {e.description}
                              </div>
                              {e.reference && (
                                <div
                                  style={{
                                    fontSize: '11px',
                                    color: '#9ca3af',
                                    marginTop: '2px',
                                  }}
                                >
                                  Ref: {e.reference}
                                </div>
                              )}
                            </td>
                            <td
                              style={{
                                padding: '10px 12px',
                                textAlign: 'right',
                                color: e.debit > 0 ? '#dc2626' : '#9ca3af',
                                fontWeight: e.debit > 0 ? '600' : '400',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {e.debit > 0 ? formatCurrency(e.debit) : '—'}
                            </td>
                            <td
                              style={{
                                padding: '10px 12px',
                                textAlign: 'right',
                                color: e.credit > 0 ? '#10b981' : '#9ca3af',
                                fontWeight: e.credit > 0 ? '600' : '400',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {e.credit > 0 ? formatCurrency(e.credit) : '—'}
                            </td>
                            <td
                              style={{
                                padding: '10px 12px',
                                textAlign: 'right',
                                fontWeight: '700',
                                whiteSpace: 'nowrap',
                                color:
                                  e.runningBalance > 0
                                    ? '#dc2626'
                                    : e.runningBalance < 0
                                    ? '#10b981'
                                    : '#6b7280',
                              }}
                            >
                              {e.runningBalance > 0
                                ? formatCurrency(e.runningBalance)
                                : e.runningBalance < 0
                                ? `(${formatCurrency(Math.abs(e.runningBalance))})`
                                : '₦0'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr
                          style={{
                            background: '#f8fafc',
                            borderTop: '2px solid #e5e7eb',
                          }}
                        >
                          <td
                            colSpan="2"
                            style={{
                              padding: '12px',
                              fontWeight: '700',
                              fontSize: '13px',
                            }}
                          >
                            TOTALS
                          </td>
                          <td
                            style={{
                              padding: '12px',
                              textAlign: 'right',
                              fontWeight: '700',
                              color: '#dc2626',
                            }}
                          >
                            {formatCurrency(statement.summary.totals.totalCharges)}
                          </td>
                          <td
                            style={{
                              padding: '12px',
                              textAlign: 'right',
                              fontWeight: '700',
                              color: '#10b981',
                            }}
                          >
                            {formatCurrency(statement.summary.totals.totalCredits)}
                          </td>
                          <td
                            style={{
                              padding: '12px',
                              textAlign: 'right',
                              fontWeight: '700',
                              color:
                                statement.summary.totals.outstandingBalance > 0
                                  ? '#dc2626'
                                  : '#10b981',
                            }}
                          >
                            {statement.summary.totals.outstandingBalance > 0
                              ? formatCurrency(
                                  statement.summary.totals.outstandingBalance
                                )
                              : `(${formatCurrency(
                                  Math.abs(
                                    statement.summary.totals.outstandingBalance
                                  )
                                )})`}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── Immunizations ── */}
        {activeTab === 'immunizations' && (
          <div className="section-card">
            <div className="section-header">
              <h3>💉 Immunization History</h3>
              {remindersCount > 0 && (
                <span className="section-badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                  {remindersCount} reminder(s)
                </span>
              )}
            </div>

            {dashboardData?.immunizations?.length > 0 ? (
              <div className="immunization-list">
                {dashboardData.immunizations.map((imm) => {
                  const isOverdue = imm.nextDueDate && new Date(imm.nextDueDate) < new Date();
                  return (
                    <div
                      key={imm.id}
                      className="immunization-item"
                      style={{
                        padding: '14px 16px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        marginBottom: '10px',
                        borderLeft: `4px solid ${isOverdue ? '#ef4444' : '#10b981'}`,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '6px',
                        }}
                      >
                        <strong style={{ fontSize: '15px' }}>{imm.vaccineName}</strong>
                        <span
                          style={{
                            fontSize: '12px',
                            padding: '2px 10px',
                            borderRadius: '12px',
                            background: isOverdue ? '#fee2e2' : '#d1fae5',
                            color: isOverdue ? '#991b1b' : '#065f46',
                            fontWeight: '600',
                          }}
                        >
                          {isOverdue ? '⚠️ Next dose overdue' : '✅ Completed'}
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', color: '#4b5563', lineHeight: '1.7' }}>
                        <div>
                          <strong>Dose:</strong> #{imm.doseNumber} &nbsp;|&nbsp;
                          <strong>Route:</strong> {imm.route} &nbsp;|&nbsp;
                          <strong>Site:</strong> {imm.site}
                        </div>
                        <div>
                          <strong>Given:</strong> {formatDate(imm.administrationDate)}
                          {imm.batchNumber && (
                            <>
                              &nbsp;|&nbsp; <strong>Batch:</strong> {imm.batchNumber}
                            </>
                          )}
                        </div>
                        {imm.nextDueDate && (
                          <div>
                            <strong>Next due:</strong> {formatDate(imm.nextDueDate)}
                          </div>
                        )}
                        {imm.notes && (
                          <div style={{ marginTop: '6px', fontStyle: 'italic', color: '#6b7280' }}>
                            📝 {imm.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">💉</span>
                <p>No immunizations recorded yet</p>
              </div>
            )}
          </div>
        )}

        {/* ── Growth & Vitals ── */}
        {activeTab === 'growth' && (
          <div className="section-card">
            <div className="section-header">
              <h3>📈 Growth & Vitals</h3>
            </div>

            {/* Vitals */}
            <h4 style={{ marginBottom: '12px' }}>🩺 Recent Vitals</h4>
            {dashboardData?.vitalSigns?.length > 0 ? (
              <div style={{ marginBottom: '24px' }}>
                {dashboardData.vitalSigns.slice(0, 10).map((v) => (
                  <div
                    key={v.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                      gap: '8px',
                      padding: '12px 16px',
                      background: '#f8fafc',
                      borderRadius: '10px',
                      marginBottom: '8px',
                      borderLeft: '4px solid #0f3460',
                      fontSize: '13px',
                    }}
                  >
                    <span>
                      <strong>Date:</strong> {formatDate(v.recordedAt)}
                    </span>
                    {v.bloodPressureSystolic && v.bloodPressureDiastolic && (
                      <span>
                        <strong>BP:</strong> {v.bloodPressureSystolic}/{v.bloodPressureDiastolic}
                      </span>
                    )}
                    {v.heartRate && (
                      <span>
                        <strong>HR:</strong> {v.heartRate} bpm
                      </span>
                    )}
                    {v.temperature && (
                      <span>
                        <strong>Temp:</strong> {v.temperature}°C
                      </span>
                    )}
                    {v.weight && (
                      <span>
                        <strong>Weight:</strong> {v.weight} kg
                      </span>
                    )}
                    {v.height && (
                      <span>
                        <strong>Height:</strong> {v.height} cm
                      </span>
                    )}
                    {v.oxygenSaturation && (
                      <span>
                        <strong>SpO₂:</strong> {v.oxygenSaturation}%
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state" style={{ marginBottom: '24px' }}>
                <span className="empty-icon">🩺</span>
                <p>No vitals recorded yet</p>
              </div>
            )}

            {/* Growth Records */}
            <h4 style={{ marginBottom: '12px' }}>📊 Growth Records</h4>
            {dashboardData?.growthRecords?.length > 0 ? (
              <div>
                {dashboardData.growthRecords.map((g) => (
                  <div
                    key={g.id}
                    style={{
                      padding: '12px 16px',
                      background: '#f8fafc',
                      borderRadius: '10px',
                      marginBottom: '8px',
                      borderLeft: '4px solid #10b981',
                      fontSize: '13px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: '6px',
                      }}
                    >
                      <strong>{formatDate(g.measuredAt)}</strong>
                      <span>{g.ageInMonths} months old</span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                        gap: '8px',
                        color: '#4b5563',
                      }}
                    >
                      {g.weight != null && (
                        <span>
                          <strong>Weight:</strong> {g.weight} kg
                        </span>
                      )}
                      {g.height != null && (
                        <span>
                          <strong>Height:</strong> {g.height} cm
                        </span>
                      )}
                      {g.headCircumf != null && (
                        <span>
                          <strong>Head:</strong> {g.headCircumf} cm
                        </span>
                      )}
                      {g.bmi != null && (
                        <span>
                          <strong>BMI:</strong> {g.bmi}
                        </span>
                      )}
                    </div>
                    {g.notes && (
                      <div style={{ marginTop: '6px', fontStyle: 'italic', color: '#6b7280' }}>
                        📝 {g.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">📈</span>
                <p>No growth records yet</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default PatientDashboard;
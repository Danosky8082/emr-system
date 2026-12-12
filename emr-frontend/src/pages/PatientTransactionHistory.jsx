// src/pages/PatientTransactionHistory.jsx
import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/client';
import './Dashboard.css';

const TYPE_CONFIG = {
  BILLING:    { icon: '💰', color: '#0f3460', bg: '#e0e7ff', label: 'Billing' },
  LAB:        { icon: '🔬', color: '#065f46', bg: '#d1fae5', label: 'Lab' },
  IMAGING:    { icon: '📷', color: '#92400e', bg: '#fef3c7', label: 'Imaging' },
  PRESCRIPTION: { icon: '📝', color: '#5b21b6', bg: '#ede9fe', label: 'Prescription' },
  DRUG:       { icon: '💊', color: '#1e40af', bg: '#dbeafe', label: 'Drug' },
  ADMISSION:  { icon: '🏥', color: '#991b1b', bg: '#fee2e2', label: 'Admission' },
  WALLET:     { icon: '👛', color: '#4338ca', bg: '#e0e7ff', label: 'Wallet' },
};

const PatientTransactionHistory = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/patients/${id}/transaction-history`);
        setData(res.data);
      } catch (error) {
        toast.error(error.response?.data?.error || 'Failed to load history');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) return <div className="spinner" />;
  if (!data) return <div>No data</div>;

  const { patient, summary, events } = data;
  const visible =
    filter === 'ALL' ? events : events.filter((e) => e.type === filter);

  const currency = (n) => `₦${Number(n || 0).toLocaleString()}`;

  return (
    <div className="dashboard">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>📋 Transaction History — {patient.name}</h2>
          <p style={{ margin: '4px 0 0 0', color: '#6b7280', fontSize: 14 }}>
            Hospital ID: <strong>{patient.hospitalId}</strong> · Category: {patient.category}
          </p>
        </div>
        <Link to={`/patient-profile/${patient.id}`} className="btn btn-secondary">
          ← Back to Profile
        </Link>
      </div>

      {/* Summary cards */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card" style={{ borderLeft: '4px solid #0f3460' }}>
          <div className="stat-icon">💰</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.billed)}</div>
            <div className="stat-label">Total Billed</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
          <div className="stat-icon">✅</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.billedPaid)}</div>
            <div className="stat-label">Billed & Paid</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
          <div className="stat-icon">💊</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.drugRevenue)}</div>
            <div className="stat-label">Drug Revenue</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
          <div className="stat-icon">👛</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.walletDeposits)}</div>
            <div className="stat-label">Wallet Deposits</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div className="stat-icon">📤</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.walletPayments)}</div>
            <div className="stat-label">Wallet Payments</div>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        <button
          onClick={() => setFilter('ALL')}
          style={{
            padding: '8px 16px', borderRadius: 8, border: 'none',
            background: filter === 'ALL' ? '#0f3460' : 'white',
            color: filter === 'ALL' ? 'white' : '#374151',
            fontWeight: 600, fontSize: 13, cursor: 'pointer',
          }}
        >
          All ({events.length})
        </button>
        {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
          const count = events.filter((e) => e.type === type).length;
          if (count === 0) return null;
          return (
            <button
              key={type}
              onClick={() => setFilter(type)}
              style={{
                padding: '8px 16px', borderRadius: 8, border: 'none',
                background: filter === type ? '#0f3460' : 'white',
                color: filter === type ? 'white' : '#374151',
                fontWeight: 600, fontSize: 13, cursor: 'pointer',
              }}
            >
              {cfg.icon} {cfg.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Event list */}
      <div style={{ background: 'white', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        {visible.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center', color: '#6b7280' }}>
            No transactions in this filter.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', fontSize: 12, color: '#6b7280' }}>Date</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: '#6b7280' }}>Type</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: '#6b7280' }}>Description</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: '#6b7280' }}>By</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: '#6b7280', textAlign: 'right' }}>Amount</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: '#6b7280' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((e) => {
                const cfg = TYPE_CONFIG[e.type] || TYPE_CONFIG.BILLING;
                return (
                  <tr key={e.id} style={{ borderTop: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '10px 16px', fontSize: 13, whiteSpace: 'nowrap', color: '#374151' }}>
                      {new Date(e.timestamp).toLocaleString()}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{
                        display: 'inline-block', padding: '2px 10px',
                        background: cfg.bg, color: cfg.color,
                        borderRadius: 12, fontSize: 11, fontWeight: 600,
                      }}>
                        {cfg.icon} {cfg.label}
                      </span>
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 13 }}>
                      {e.description}
                      {e.reference && (
                        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{e.reference}</div>
                      )}
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 12, color: '#6b7280' }}>
                      {e.performedBy || '—'}
                    </td>
                    <td style={{
                      padding: '10px 16px', fontSize: 13, textAlign: 'right',
                      fontWeight: 600, whiteSpace: 'nowrap',
                      color: e.amount > 0 ? '#10b981' : '#9ca3af',
                    }}>
                      {e.amount > 0 ? currency(e.amount) : '—'}
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: 12 }}>
                      <span style={{
                        color:
                          e.status === 'Paid' || e.status === 'Completed' || e.status === 'Dispensed'
                            ? '#10b981'
                            : e.status === 'Cancelled' || e.status === 'Reversed'
                            ? '#ef4444'
                            : '#f59e0b',
                        fontWeight: 600,
                      }}>
                        {e.status || '—'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default PatientTransactionHistory;
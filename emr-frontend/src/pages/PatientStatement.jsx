// src/pages/PatientStatement.jsx
import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/client';
import './Dashboard.css';

const PatientStatement = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (from) params.append('from', from);
      if (to) params.append('to', to);
      const qs = params.toString();
      const res = await api.get(
        `/patients/${id}/statement-of-account${qs ? '?' + qs : ''}`
      );
      setData(res.data);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to load statement');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <div className="spinner" />;
  if (!data) {
    return (
      <div className="dashboard" style={{ textAlign: 'center', padding: 60 }}>
        <h3>Statement unavailable</h3>
        <p>The backend did not return data. Ensure the endpoint is deployed.</p>
        <Link to={`/patient-profile/${id}`} className="btn btn-secondary">
          ← Back to Profile
        </Link>
      </div>
    );
  }

  const { summary, entries } = data;
  const currency = (n) => {
    if (n == null) return '—';
    const abs = Math.abs(Number(n));
    return `₦${abs.toLocaleString()}`;
  };
  const fmtDate = (d) =>
    new Date(d).toLocaleString('en-NG', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="dashboard">
      <div
        className="page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: 0 }}>
            📄 Statement of Account — {summary.patient.name}
          </h2>
          <p style={{ margin: '4px 0 0 0', color: '#6b7280', fontSize: 13 }}>
            Hospital ID: <strong>{summary.patient.hospitalId}</strong> ·{' '}
            {summary.patient.category}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={load} className="btn btn-secondary">
            🔄 Refresh
          </button>
          <Link
            to={`/patient-profile/${id}`}
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            ← Back to Profile
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          background: 'white',
          padding: '14px 18px',
          borderRadius: 10,
          marginBottom: 16,
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap',
          alignItems: 'flex-end',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: 12, color: '#374151', fontWeight: 600 }}>
            From
          </label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            style={{
              padding: '6px 10px',
              border: '1px solid #d1d5db',
              borderRadius: 8,
            }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, color: '#374151', fontWeight: 600 }}>
            To
          </label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            style={{
              padding: '6px 10px',
              border: '1px solid #d1d5db',
              borderRadius: 8,
            }}
          />
        </div>
        <button className="btn btn-primary" onClick={load}>
          Apply filter
        </button>
      </div>

      {/* Summary cards */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card" style={{ borderLeft: '4px solid #dc2626' }}>
          <div className="stat-icon">💸</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.totalCharges)}</div>
            <div className="stat-label">Total Charges</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
          <div className="stat-icon">💰</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.totalCredits)}</div>
            <div className="stat-label">Total Payments</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
          <div className="stat-icon">💳</div>
          <div className="stat-info">
            <div className="stat-value">{currency(summary.totals.walletBalance)}</div>
            <div className="stat-label">Wallet Balance</div>
          </div>
        </div>
        <div
          className="stat-card"
          style={{
            borderLeft: `4px solid ${
              summary.totals.outstandingBalance > 0 ? '#dc2626' : '#10b981'
            }`,
          }}
        >
          <div className="stat-icon">
            {summary.totals.outstandingBalance > 0 ? '⚠️' : '✅'}
          </div>
          <div className="stat-info">
            <div
              className="stat-value"
              style={{
                color:
                  summary.totals.outstandingBalance > 0 ? '#dc2626' : '#10b981',
              }}
            >
              {summary.totals.outstandingBalance > 0
                ? currency(summary.totals.outstandingBalance)
                : currency(Math.abs(summary.totals.outstandingBalance))}
            </div>
            <div className="stat-label">
              {summary.totals.outstandingBalance > 0
                ? 'Outstanding (Owes)'
                : 'Credit Balance'}
            </div>
          </div>
        </div>
      </div>

      {/* Statement table */}
      <div
        style={{
          background: 'white',
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
        }}
      >
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #f3f4f6' }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Transaction Details</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#6b7280' }}>
            Sorted chronologically. Positive balance = amount owed. Negative = amount paid in advance.
          </p>
        </div>

        {entries.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center', color: '#6b7280' }}>
            No transactions in this period.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                  <th style={{ padding: '10px 14px', fontSize: 11, color: '#6b7280' }}>
                    Date
                  </th>
                  <th style={{ padding: '10px 14px', fontSize: 11, color: '#6b7280' }}>
                    Description
                  </th>
                  <th
                    style={{
                      padding: '10px 14px',
                      fontSize: 11,
                      color: '#6b7280',
                      textAlign: 'right',
                    }}
                  >
                    Charges (₦)
                  </th>
                  <th
                    style={{
                      padding: '10px 14px',
                      fontSize: 11,
                      color: '#6b7280',
                      textAlign: 'right',
                    }}
                  >
                    Payments (₦)
                  </th>
                  <th
                    style={{
                      padding: '10px 14px',
                      fontSize: 11,
                      color: '#6b7280',
                      textAlign: 'right',
                    }}
                  >
                    Balance
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e, idx) => {
                  const typeColor =
                    e.type === 'CHARGE'
                      ? '#dc2626'
                      : e.type === 'CREDIT'
                      ? '#10b981'
                      : '#3b82f6';
                  const typeBg =
                    e.type === 'CHARGE'
                      ? '#fee2e2'
                      : e.type === 'CREDIT'
                      ? '#d1fae5'
                      : '#dbeafe';
                  const typeLabel =
                    e.type === 'CHARGE'
                      ? 'CHARGE'
                      : e.type === 'CREDIT'
                      ? 'CREDIT'
                      : 'PAYMENT';

                  return (
                    <tr
                      key={idx}
                      style={{ borderTop: '1px solid #f3f4f6' }}
                    >
                      <td
                        style={{
                          padding: '10px 14px',
                          fontSize: 12,
                          color: '#6b7280',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {fmtDate(e.date)}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 13 }}>
                        <div>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '1px 8px',
                              borderRadius: 10,
                              fontSize: 10,
                              fontWeight: 700,
                              background: typeBg,
                              color: typeColor,
                              marginRight: 8,
                            }}
                          >
                            {typeLabel}
                          </span>
                          {e.description}
                        </div>
                        {e.reference && (
                          <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                            Ref: {e.reference}
                          </div>
                        )}
                      </td>
                      <td
                        style={{
                          padding: '10px 14px',
                          fontSize: 13,
                          textAlign: 'right',
                          color: e.debit > 0 ? '#dc2626' : '#9ca3af',
                          fontWeight: e.debit > 0 ? 600 : 400,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {e.debit > 0 ? currency(e.debit) : '—'}
                      </td>
                      <td
                        style={{
                          padding: '10px 14px',
                          fontSize: 13,
                          textAlign: 'right',
                          color: e.credit > 0 ? '#10b981' : '#9ca3af',
                          fontWeight: e.credit > 0 ? 600 : 400,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {e.credit > 0 ? currency(e.credit) : '—'}
                      </td>
                      <td
                        style={{
                          padding: '10px 14px',
                          fontSize: 13,
                          textAlign: 'right',
                          fontWeight: 600,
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
                          ? currency(e.runningBalance)
                          : e.runningBalance < 0
                          ? `(${currency(Math.abs(e.runningBalance))})`
                          : '₦0'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ background: '#f8fafc', borderTop: '2px solid #e5e7eb' }}>
                  <td
                    colSpan="2"
                    style={{ padding: '12px 14px', fontWeight: 700, fontSize: 13 }}
                  >
                    TOTALS
                  </td>
                  <td
                    style={{
                      padding: '12px 14px',
                      textAlign: 'right',
                      fontWeight: 700,
                      color: '#dc2626',
                    }}
                  >
                    {currency(summary.totals.totalCharges)}
                  </td>
                  <td
                    style={{
                      padding: '12px 14px',
                      textAlign: 'right',
                      fontWeight: 700,
                      color: '#10b981',
                    }}
                  >
                    {currency(summary.totals.totalCredits)}
                  </td>
                  <td
                    style={{
                      padding: '12px 14px',
                      textAlign: 'right',
                      fontWeight: 700,
                    }}
                  >
                    {summary.totals.outstandingBalance > 0
                      ? currency(summary.totals.outstandingBalance)
                      : `(${currency(Math.abs(summary.totals.outstandingBalance))})`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Explainer */}
      <div
        style={{
          marginTop: 16,
          padding: '12px 16px',
          background: '#eff6ff',
          border: '1px solid #3b82f6',
          borderRadius: 8,
          fontSize: 12,
          color: '#1e3a5f',
        }}
      >
        <strong>How to read this statement:</strong>
        <ul style={{ margin: '6px 0 0 18px', paddingLeft: 0 }}>
          <li>
            <strong>Charges</strong> are services rendered (registration, consultation,
            drugs, etc.) — the money the hospital is owed.
          </li>
          <li>
            <strong>Payments</strong> are money the patient has paid into their wallet
            (deposits, refunds, credits).
          </li>
          <li>
            The <strong>Balance</strong> column shows running totals. Positive = patient
            owes hospital. Negative (shown in parentheses) = patient has credit.
          </li>
          <li>
            <strong>Wallet Balance</strong> is money the patient has deposited but not yet
            applied to charges.
          </li>
        </ul>
      </div>
    </div>
  );
};

export default PatientStatement;
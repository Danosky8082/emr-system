import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import './Dashboard.css';

const UpcomingVaccinations = () => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchUpcoming = async () => {
    try {
      const res = await api.get('/immunizations/upcoming');
      setList(Array.isArray(res.data) ? res.data : []);
    } catch {
      toast.error('Failed to load upcoming vaccinations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUpcoming(); }, []);

  const sendReminder = async (imm) => {
    try {
      // Send WhatsApp / SMS reminder (integrate with your SMS provider)
      toast.success(`Reminder sent to ${imm.Patient.firstName} ${imm.Patient.lastName}`);
    } catch {
      toast.error('Failed to send reminder');
    }
  };

  if (loading) return <div className="spinner" />;

  const today = new Date();
  const overdueList = list.filter(i => new Date(i.nextDueDate) < today);
  const upcomingList = list.filter(i => new Date(i.nextDueDate) >= today);

  return (
    <div className="dashboard">
      <div className="page-header">
        <h2>💉 Immunization Reminders</h2>
        <button className="btn btn-secondary" onClick={fetchUpcoming}>🔄 Refresh</button>
      </div>

      <div className="stats-grid">
        <div className="stat-card" style={{ borderLeft: '4px solid #ef4444' }}>
          <div className="stat-icon">⚠️</div>
          <div className="stat-info">
            <div className="stat-value">{overdueList.length}</div>
            <div className="stat-label">Overdue</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div className="stat-icon">⏰</div>
          <div className="stat-info">
            <div className="stat-value">{upcomingList.length}</div>
            <div className="stat-label">Upcoming (30 days)</div>
          </div>
        </div>
      </div>

      {/* Overdue */}
      {overdueList.length > 0 && (
        <div style={{ background: 'white', borderRadius: '12px', padding: '20px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <h3 style={{ marginTop: 0, color: '#991b1b' }}>⚠️ Overdue Vaccinations</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#fef2f2' }}>
                <th style={{ padding: '10px', textAlign: 'left' }}>Patient</th>
                <th style={{ padding: '10px', textAlign: 'left' }}>Vaccine</th>
                <th style={{ padding: '10px', textAlign: 'left' }}>Due Date</th>
                <th style={{ padding: '10px', textAlign: 'left' }}>Contact</th>
                <th style={{ padding: '10px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {overdueList.map(imm => (
                <tr key={imm.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '10px' }}><strong>{imm.Patient.firstName} {imm.Patient.lastName}</strong><br /><span style={{ fontSize: '11px', color: '#6b7280' }}>{imm.Patient.hospitalId}</span></td>
                  <td style={{ padding: '10px' }}>{imm.vaccineName}</td>
                  <td style={{ padding: '10px', color: '#ef4444', fontWeight: '600' }}>{new Date(imm.nextDueDate).toLocaleDateString()}</td>
                  <td style={{ padding: '10px' }}>{imm.Patient.phone || '—'}</td>
                  <td style={{ padding: '10px' }}>
                    <button className="btn btn-sm" style={{ background: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer', fontSize: '11px' }} onClick={() => sendReminder(imm)}>
                      📤 Send Reminder
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Upcoming */}
      <div style={{ background: 'white', borderRadius: '12px', padding: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        <h3 style={{ marginTop: 0, color: '#92400e' }}>⏰ Upcoming (Next 30 Days)</h3>
        {upcomingList.length === 0 ? (
          <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>No upcoming vaccinations in the next 30 days.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#fef3c7' }}>
                <th style={{ padding: '10px', textAlign: 'left' }}>Patient</th>
                <th style={{ padding: '10px', textAlign: 'left' }}>Vaccine</th>
                <th style={{ padding: '10px', textAlign: 'left' }}>Due Date</th>
                <th style={{ padding: '10px', textAlign: 'left' }}>Contact</th>
                <th style={{ padding: '10px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {upcomingList.map(imm => (
                <tr key={imm.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '10px' }}><strong>{imm.Patient.firstName} {imm.Patient.lastName}</strong><br /><span style={{ fontSize: '11px', color: '#6b7280' }}>{imm.Patient.hospitalId}</span></td>
                  <td style={{ padding: '10px' }}>{imm.vaccineName}</td>
                  <td style={{ padding: '10px', color: '#f59e0b', fontWeight: '600' }}>{new Date(imm.nextDueDate).toLocaleDateString()}</td>
                  <td style={{ padding: '10px' }}>{imm.Patient.phone || '—'}</td>
                  <td style={{ padding: '10px' }}>
                    <button className="btn btn-sm" style={{ background: '#f59e0b', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer', fontSize: '11px' }} onClick={() => sendReminder(imm)}>
                      📤 Send Reminder
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default UpcomingVaccinations;
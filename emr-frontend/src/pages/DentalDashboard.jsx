// src/pages/DentalDashboard.jsx
import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import './Dashboard.css';
import toast from 'react-hot-toast';
import api from '../api/client';

// FDI numbering laid out visually: 18-11 (upper right), 21-28 (upper left), 48-41 (lower right), 31-38 (lower left)
// For simplicity: 32-tooth chart from 1 (upper right third molar) to 32 (lower left third molar)
const TOOTH_LAYOUT = {
  upperRight: [1, 2, 3, 4, 5, 6, 7, 8],
  upperLeft: [9, 10, 11, 12, 13, 14, 15, 16],
  lowerLeft: [17, 18, 19, 20, 21, 22, 23, 24],
  lowerRight: [25, 26, 27, 28, 29, 30, 31, 32],
};

const CONDITION_COLORS = {
  Healthy: { bg: '#d1fae5', color: '#065f46', border: '#10b981' },
  Cavity: { bg: '#fee2e2', color: '#991b1b', border: '#ef4444' },
  Filled: { bg: '#dbeafe', color: '#1e40af', border: '#3b82f6' },
  Missing: { bg: '#f3f4f6', color: '#6b7280', border: '#9ca3af' },
  Crown: { bg: '#fef3c7', color: '#92400e', border: '#f59e0b' },
  Implant: { bg: '#e0e7ff', color: '#3730a3', border: '#8b5cf6' },
};

const DentalDashboard = () => {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [chart, setChart] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showToothModal, setShowToothModal] = useState(false);
  const [activeTooth, setActiveTooth] = useState(null);
  const [toothForm, setToothForm] = useState({
    condition: 'Healthy',
    procedure: '',
    treatmentPlan: '',
    notes: '',
  });

  useEffect(() => {
    fetchPatients();
  }, []);

  const fetchPatients = async () => {
    try {
      const res = await api.get('/dental/patients');
      setPatients(Array.isArray(res.data) ? res.data : []);
    } catch {
      // Fallback: use general patients
      const res = await api.get('/patients');
      setPatients(Array.isArray(res.data) ? res.data : []);
    } finally {
      setLoading(false);
    }
  };

  const loadChart = async (patient) => {
    try {
      const res = await api.get(`/dental/chart/${patient.id}`);
      setChart(res.data.chart);
      setSelectedPatient(patient);
    } catch {
      toast.error('Failed to load dental chart');
    }
  };

  const openTooth = (tooth) => {
    setActiveTooth(tooth);
    setToothForm({
      condition: tooth.condition,
      procedure: tooth.procedure || '',
      treatmentPlan: '',
      notes: tooth.notes || '',
    });
    setShowToothModal(true);
  };

  const saveTooth = async (e) => {
    e.preventDefault();
    try {
      await api.post('/dental/record', {
        patientId: selectedPatient.id,
        toothNumber: activeTooth.toothNumber,
        ...toothForm,
      });
      toast.success(`Tooth #${activeTooth.toothNumber} updated`);
      setShowToothModal(false);
      loadChart(selectedPatient);
    } catch {
      toast.error('Failed to save tooth record');
    }
  };

  const renderTooth = (num) => {
    const tooth = chart[num - 1] || { condition: 'Healthy' };
    const style = CONDITION_COLORS[tooth.condition] || CONDITION_COLORS.Healthy;
    return (
      <button
        key={num}
        onClick={() => openTooth(tooth)}
        style={{
          width: '44px', height: '44px', borderRadius: '8px',
          border: `2px solid ${style.border}`,
          background: style.bg, color: style.color,
          fontWeight: 'bold', fontSize: '12px', cursor: 'pointer',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 0.15s',
        }}
        title={`Tooth #${num}: ${tooth.condition}`}
      >
        <span>🦷</span>
        <span>{num}</span>
      </button>
    );
  };

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      <div className="page-header">
        <h2>🦷 Dental Clinic</h2>
        <p style={{ color: '#6b7280', fontSize: '14px' }}>
          👤 {user?.firstName} {user?.lastName} - {user?.role}
        </p>
      </div>

      {/* Patient selector */}
      <div style={{ background: 'white', padding: '16px 20px', borderRadius: '12px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        <label style={{ fontWeight: '600', marginRight: '12px' }}>Select Patient:</label>
        <select
          value={selectedPatient?.id || ''}
          onChange={(e) => {
            const p = patients.find(x => x.id === e.target.value);
            if (p) loadChart(p);
          }}
          style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', minWidth: '300px' }}
        >
          <option value="">— Choose a patient —</option>
          {patients.map(p => (
            <option key={p.id} value={p.id}>{p.hospitalId} — {p.firstName} {p.lastName}</option>
          ))}
        </select>
      </div>

      {/* Dental Chart */}
      {selectedPatient && (
        <div style={{ background: 'white', padding: '24px', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <h3 style={{ marginTop: 0, textAlign: 'center', color: '#0f3460' }}>
            🦷 {selectedPatient.firstName} {selectedPatient.lastName} — Dental Chart
          </h3>

          {/* Upper Right + Upper Left */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '32px', marginTop: '24px' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              {TOOTH_LAYOUT.upperRight.map(num => renderTooth(num))}
            </div>
            <div style={{ borderLeft: '2px dashed #d1d5db', margin: '0 8px' }} />
            <div style={{ display: 'flex', gap: '4px' }}>
              {TOOTH_LAYOUT.upperLeft.map(num => renderTooth(num))}
            </div>
          </div>

          {/* Divider */}
          <div style={{ borderTop: '2px dashed #d1d5db', margin: '24px 0' }} />

          {/* Lower Left + Lower Right */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '32px' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              {TOOTH_LAYOUT.lowerLeft.map(num => renderTooth(num))}
            </div>
            <div style={{ borderLeft: '2px dashed #d1d5db', margin: '0 8px' }} />
            <div style={{ display: 'flex', gap: '4px' }}>
              {TOOTH_LAYOUT.lowerRight.map(num => renderTooth(num))}
            </div>
          </div>

          {/* Legend */}
          <div style={{ marginTop: '24px', display: 'flex', gap: '16px', flexWrap: 'wrap', justifyContent: 'center' }}>
            {Object.entries(CONDITION_COLORS).map(([name, c]) => (
              <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <div style={{ width: '16px', height: '16px', background: c.bg, border: `2px solid ${c.border}`, borderRadius: '4px' }} />
                <span style={{ color: c.color, fontWeight: '600' }}>{name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tooth Modal */}
      {showToothModal && activeTooth && (
        <div className="modal-overlay" onClick={() => setShowToothModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>🦷 Tooth #{activeTooth.toothNumber}</h3>
              <button className="modal-close" onClick={() => setShowToothModal(false)}>×</button>
            </div>
            <form onSubmit={saveTooth}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Condition *</label>
                  <select
                    value={toothForm.condition}
                    onChange={(e) => setToothForm({ ...toothForm, condition: e.target.value })}
                    required
                  >
                    {Object.keys(CONDITION_COLORS).map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Procedure Performed</label>
                  <input
                    type="text"
                    value={toothForm.procedure}
                    onChange={(e) => setToothForm({ ...toothForm, procedure: e.target.value })}
                    placeholder="e.g., Composite filling, Root canal"
                  />
                </div>
                <div className="form-group">
                  <label>Treatment Plan</label>
                  <textarea
                    value={toothForm.treatmentPlan}
                    onChange={(e) => setToothForm({ ...toothForm, treatmentPlan: e.target.value })}
                    rows="2"
                    placeholder="Next steps, follow-up..."
                  />
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    value={toothForm.notes}
                    onChange={(e) => setToothForm({ ...toothForm, notes: e.target.value })}
                    rows="2"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowToothModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Record</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DentalDashboard;
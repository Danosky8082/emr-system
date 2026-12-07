// src/pages/HIVDashboard.jsx
import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine,
} from 'recharts';
import './Dashboard.css';
import toast from 'react-hot-toast';
import api from '../api/client';

const HIVDashboard = () => {
  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState({
    patientId: '', enrollmentDate: new Date().toISOString().slice(0, 10),
    artStartDate: '', artRegimen: '', viralLoad: '', viralLoadDate: '',
    cd4Count: '', cd4Date: '', adherencePercent: '', adherenceDate: '',
    whoStage: '', tbStatus: '', status: 'On ART', notes: '',
  });

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [r, s, p] = await Promise.all([
        api.get('/hiv/patients'),
        api.get('/hiv/stats'),
        api.get('/patients'),
      ]);
      setRecords(Array.isArray(r.data) ? r.data : []);
      setStats(s.data);
      setPatients(Array.isArray(p.data) ? p.data : []);
    } catch {
      toast.error('Failed to load HIV data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const loadHistory = async (patientId) => {
    try {
      const res = await api.get(`/hiv/patient/${patientId}`);
      setHistory(res.data || []);
      setSelected(records.find(r => r.patientId === patientId));
    } catch {
      toast.error('Failed to load history');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/hiv/record', form);
      toast.success('HIV record saved');
      setShowForm(false);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save');
    }
  };

  // Build chart data
  const chartData = history
    .filter(h => h.viralLoad != null || h.cd4Count != null)
    .map(h => ({
      date: h.viralLoadDate ? new Date(h.viralLoadDate).toLocaleDateString() :
            h.cd4Date ? new Date(h.cd4Date).toLocaleDateString() : '—',
      viralLoad: h.viralLoad,
      cd4: h.cd4Count,
    }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      <div className="page-header">
        <h2>🦠 HIV / ART Tracking</h2>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>➕ New HIV Record</button>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
            <div className="stat-icon">👥</div>
            <div className="stat-info">
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">On ART</div>
            </div>
          </div>
          <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
            <div className="stat-icon">✅</div>
            <div className="stat-info">
              <div className="stat-value">{stats.viralSuppressed}</div>
              <div className="stat-label">Virally Suppressed</div>
            </div>
          </div>
          <div className="stat-card" style={{ borderLeft: '4px solid #ef4444' }}>
            <div className="stat-icon">⚠️</div>
            <div className="stat-info">
              <div className="stat-value">{stats.lostToFollowUp}</div>
              <div className="stat-label">Lost to Follow-up</div>
            </div>
          </div>
        </div>
      )}

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Hospital ID</th>
              <th>Patient</th>
              <th>ART Regimen</th>
              <th>Latest VL</th>
              <th>Latest CD4</th>
              <th>Adherence</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {records.length > 0 ? records.map(r => (
              <tr key={r.id}>
                <td><strong>{r.Patient?.hospitalId}</strong></td>
                <td>{r.Patient?.firstName} {r.Patient?.lastName}</td>
                <td>{r.artRegimen || '—'}</td>
                <td>{r.viralLoad != null ? `${r.viralLoad} cp/mL` : '—'}</td>
                <td>{r.cd4Count != null ? `${r.cd4Count} cells/µL` : '—'}</td>
                <td>{r.adherencePercent != null ? `${r.adherencePercent}%` : '—'}</td>
                <td><span className={`status-badge ${r.status === 'On ART' ? 'status-active' : 'status-inactive'}`}>{r.status}</span></td>
                <td>
                  <button
                    className="btn btn-sm"
                    style={{ background: '#0f3460', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                    onClick={() => loadHistory(r.patientId)}
                  >
                    📈 Trends
                  </button>
                </td>
              </tr>
            )) : (
              <tr><td colSpan="8" className="text-center">No HIV records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Trends Modal */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '900px' }}>
            <div className="modal-header">
              <h3>📈 Viral Load & CD4 Trends — {selected.Patient?.firstName} {selected.Patient?.lastName}</h3>
              <button className="modal-close" onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="modal-body">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="vl" tick={{ fontSize: 11 }} label={{ value: 'Viral Load (cp/mL)', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }} />
                  <YAxis yAxisId="cd4" orientation="right" tick={{ fontSize: 11 }} label={{ value: 'CD4 (cells/µL)', angle: 90, position: 'insideRight', style: { fontSize: 11 } }} />
                  <Tooltip />
                  <Legend />
                  <ReferenceLine yAxisId="vl" y={1000} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Suppression Threshold', fontSize: 10, fill: '#ef4444' }} />
                  <Line yAxisId="vl" type="monotone" dataKey="viralLoad" stroke="#ef4444" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                  <Line yAxisId="cd4" type="monotone" dataKey="cd4" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>

              <div style={{ marginTop: '20px', fontSize: '13px' }}>
                <strong>Visit History:</strong>
                <div style={{ maxHeight: '200px', overflowY: 'auto', marginTop: '8px' }}>
                  {history.slice().reverse().map(h => (
                    <div key={h.id} style={{ padding: '8px 12px', borderBottom: '1px solid #f3f4f6' }}>
                      <div><strong>{new Date(h.createdAt).toLocaleDateString()}</strong> — Adherence: {h.adherencePercent ?? '—'}%</div>
                      <div style={{ fontSize: '12px', color: '#6b7280' }}>
                        VL: {h.viralLoad ?? '—'} cp/mL | CD4: {h.cd4Count ?? '—'} cells/µL | WHO Stage: {h.whoStage ?? '—'} | TB: {h.tbStatus || '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* New Record Modal */}
      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>➕ New HIV / ART Record</h3>
              <button className="modal-close" onClick={() => setShowForm(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Patient *</label>
                  <select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} required>
                    <option value="">Select Patient...</option>
                    {patients.map(p => <option key={p.id} value={p.id}>{p.hospitalId} — {p.firstName} {p.lastName}</option>)}
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Enrollment Date</label>
                    <input type="date" value={form.enrollmentDate} onChange={(e) => setForm({ ...form, enrollmentDate: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>ART Start Date</label>
                    <input type="date" value={form.artStartDate} onChange={(e) => setForm({ ...form, artStartDate: e.target.value })} />
                  </div>
                </div>

                <div className="form-group">
                  <label>ART Regimen</label>
                  <select value={form.artRegimen} onChange={(e) => setForm({ ...form, artRegimen: e.target.value })}>
                    <option value="">Select Regimen...</option>
                    <option value="TDF/3TC/DTG">TDF/3TC/DTG (First line)</option>
                    <option value="TDF/3TC/EFV">TDF/3TC/EFV</option>
                    <option value="ABC/3TC/DTG">ABC/3TC/DTG</option>
                    <option value="AZT/3TC/DTG">AZT/3TC/DTG</option>
                    <option value="TAF/FTC/DTG">TAF/FTC/DTG</option>
                    <option value="AZT/3TC/NVP">AZT/3TC/NVP</option>
                    <option value="DRV/r + DTG">DRV/r + DTG (Second line)</option>
                  </select>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Viral Load</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Viral Load (copies/mL)</label>
                    <input type="number" value={form.viralLoad} onChange={(e) => setForm({ ...form, viralLoad: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Date</label>
                    <input type="date" value={form.viralLoadDate} onChange={(e) => setForm({ ...form, viralLoadDate: e.target.value })} />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>CD4 Count</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>CD4 (cells/µL)</label>
                    <input type="number" value={form.cd4Count} onChange={(e) => setForm({ ...form, cd4Count: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Date</label>
                    <input type="date" value={form.cd4Date} onChange={(e) => setForm({ ...form, cd4Date: e.target.value })} />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Adherence</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Adherence (%)</label>
                    <input type="number" min="0" max="100" value={form.adherencePercent} onChange={(e) => setForm({ ...form, adherencePercent: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Date</label>
                    <input type="date" value={form.adherenceDate} onChange={(e) => setForm({ ...form, adherenceDate: e.target.value })} />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>WHO Stage</label>
                    <select value={form.whoStage} onChange={(e) => setForm({ ...form, whoStage: e.target.value })}>
                      <option value="">—</option>
                      <option value="1">Stage 1</option>
                      <option value="2">Stage 2</option>
                      <option value="3">Stage 3</option>
                      <option value="4">Stage 4</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>TB Status</label>
                    <select value={form.tbStatus} onChange={(e) => setForm({ ...form, tbStatus: e.target.value })}>
                      <option value="">—</option>
                      <option value="Screened - Negative">Screened - Negative</option>
                      <option value="Suspected">Suspected</option>
                      <option value="On TB Treatment">On TB Treatment</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="On ART">On ART</option>
                    <option value="Transferred Out">Transferred Out</option>
                    <option value="Lost to Follow-up">Lost to Follow-up</option>
                    <option value="Deceased">Deceased</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows="2" />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Record</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default HIVDashboard;
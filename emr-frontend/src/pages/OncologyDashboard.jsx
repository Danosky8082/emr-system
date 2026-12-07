// src/pages/OncologyDashboard.jsx
import React, { useState, useEffect } from 'react';
import './Dashboard.css';
import toast from 'react-hot-toast';
import api from '../api/client';

const CANCER_TYPES = [
  'Breast', 'Prostate', 'Cervical', 'Colorectal', 'Lung',
  'Lymphoma', 'Leukemia', 'Ovarian', 'Pancreatic', 'Stomach',
  'Liver', 'Bladder', 'Kidney', 'Thyroid', 'Esophageal', 'Other',
];

const TNM_STAGES = {
  T: ['TX', 'T0', 'Tis', 'T1', 'T2', 'T3', 'T4'],
  N: ['NX', 'N0', 'N1', 'N2', 'N3'],
  M: ['MX', 'M0', 'M1'],
};

const getOverallStage = (t, n, m) => {
  if (m === 'M1') return 'Stage IV';
  if (!t || !n) return '—';
  if (t === 'Tis') return 'Stage 0';
  if (['T1', 'T2'].includes(t) && n === 'N0') return 'Stage I';
  if (['T1', 'T2'].includes(t) && ['N1'].includes(n)) return 'Stage II';
  if (t === 'T3' && n === 'N0') return 'Stage II';
  if (['T1', 'T2', 'T3'].includes(t) && ['N2', 'N3'].includes(n)) return 'Stage III';
  if (t === 'T4') return 'Stage III';
  return '—';
};

const OncologyDashboard = () => {
  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);
  const [protocols, setProtocols] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    patientId: '', cancerType: '', diagnosisDate: new Date().toISOString().slice(0, 10),
    tStage: '', nStage: '', mStage: '', histology: '',
    treatmentPlan: '', chemoProtocol: '', chemoStartDate: '',
    chemoCycle: '', chemoCycleTotal: '', lastChemoDate: '',
    response: '', notes: '', status: 'Active',
  });

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [r, p, pr] = await Promise.all([
        api.get('/oncology/patients'),
        api.get('/patients'),
        api.get('/oncology/protocols'),
      ]);
      setRecords(Array.isArray(r.data) ? r.data : []);
      setPatients(Array.isArray(p.data) ? p.data : []);
      setProtocols(Array.isArray(pr.data) ? pr.data : []);
    } catch {
      toast.error('Failed to load oncology data');
    } finally {
      setLoading(false);
    }
  };

  const handleProtocolChange = (protocolId) => {
    const protocol = protocols.find(p => p.id === protocolId);
    if (protocol) {
      setForm(prev => ({
        ...prev,
        chemoProtocol: protocolId,
        chemoCycleTotal: protocol.totalCycles,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/oncology/record', form);
      toast.success('Oncology record saved');
      setShowForm(false);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save');
    }
  };

  const overallStage = getOverallStage(form.tStage, form.nStage, form.mStage);
  const selectedProtocol = protocols.find(p => p.id === form.chemoProtocol);

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      <div className="page-header">
        <h2>🩺 Oncology</h2>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>➕ New Cancer Record</button>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Cancer Type</th>
              <th>Stage</th>
              <th>Chemo Protocol</th>
              <th>Cycle</th>
              <th>Response</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {records.length > 0 ? records.map(r => (
              <tr key={r.id}>
                <td><strong>{r.Patient?.hospitalId}</strong><br /><span style={{ fontSize: '11px', color: '#6b7280' }}>{r.Patient?.firstName} {r.Patient?.lastName}</span></td>
                <td>{r.cancerType}</td>
                <td>{r.overallStage || '—'}</td>
                <td>{r.chemoProtocol || '—'}</td>
                <td>{r.chemoCycle != null ? `${r.chemoCycle}/${r.chemoCycleTotal ?? '?'}` : '—'}</td>
                <td>{r.response || '—'}</td>
                <td><span className={`status-badge ${r.status === 'Active' ? 'status-scheduled' : 'status-active'}`}>{r.status}</span></td>
              </tr>
            )) : (
              <tr><td colSpan="7" className="text-center">No oncology records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '750px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>➕ New Oncology Record</h3>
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
                    <label>Cancer Type *</label>
                    <select value={form.cancerType} onChange={(e) => setForm({ ...form, cancerType: e.target.value })} required>
                      <option value="">Select...</option>
                      {CANCER_TYPES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Diagnosis Date</label>
                    <input type="date" value={form.diagnosisDate} onChange={(e) => setForm({ ...form, diagnosisDate: e.target.value })} />
                  </div>
                </div>

                <div className="form-group">
                  <label>Histology</label>
                  <input value={form.histology} onChange={(e) => setForm({ ...form, histology: e.target.value })} placeholder="e.g., Invasive ductal carcinoma" />
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>TNM Staging</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>T (Tumor)</label>
                    <select value={form.tStage} onChange={(e) => setForm({ ...form, tStage: e.target.value })}>
                      <option value="">—</option>
                      {TNM_STAGES.T.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>N (Nodes)</label>
                    <select value={form.nStage} onChange={(e) => setForm({ ...form, nStage: e.target.value })}>
                      <option value="">—</option>
                      {TNM_STAGES.N.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>M (Metastasis)</label>
                    <select value={form.mStage} onChange={(e) => setForm({ ...form, mStage: e.target.value })}>
                      <option value="">—</option>
                      {TNM_STAGES.M.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                </div>

                <div style={{ padding: '12px', background: '#eff6ff', borderRadius: '8px', marginBottom: '16px' }}>
                  <strong>Auto-Calculated Overall Stage:</strong>{' '}
                  <span style={{ fontSize: '18px', color: '#0f3460', fontWeight: 'bold' }}>{overallStage}</span>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Chemotherapy</h4>
                <div className="form-group">
                  <label>Protocol</label>
                  <select value={form.chemoProtocol} onChange={(e) => handleProtocolChange(e.target.value)}>
                    <option value="">— None —</option>
                    {protocols.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                {selectedProtocol && (
                  <div style={{ padding: '12px', background: '#f0fdf4', borderRadius: '8px', marginBottom: '16px', fontSize: '13px' }}>
                    <div><strong>Drugs:</strong> {selectedProtocol.drugs}</div>
                    <div><strong>Cycle Length:</strong> {selectedProtocol.cycleLengthDays} days</div>
                    <div><strong>Total Cycles:</strong> {selectedProtocol.totalCycles}</div>
                  </div>
                )}

                <div className="form-row">
                  <div className="form-group">
                    <label>Chemo Start Date</label>
                    <input type="date" value={form.chemoStartDate} onChange={(e) => setForm({ ...form, chemoStartDate: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Current Cycle</label>
                    <input type="number" value={form.chemoCycle} onChange={(e) => setForm({ ...form, chemoCycle: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Total Cycles</label>
                    <input type="number" value={form.chemoCycleTotal} onChange={(e) => setForm({ ...form, chemoCycleTotal: e.target.value })} />
                  </div>
                </div>

                <div className="form-group">
                  <label>Last Chemo Date</label>
                  <input type="date" value={form.lastChemoDate} onChange={(e) => setForm({ ...form, lastChemoDate: e.target.value })} />
                </div>

                <div className="form-group">
                  <label>Treatment Response</label>
                  <select value={form.response} onChange={(e) => setForm({ ...form, response: e.target.value })}>
                    <option value="">—</option>
                    <option value="Complete Response">Complete Response</option>
                    <option value="Partial Response">Partial Response</option>
                    <option value="Stable Disease">Stable Disease</option>
                    <option value="Progressive Disease">Progressive Disease</option>
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Status</label>
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      <option value="Active">Active Treatment</option>
                      <option value="In Remission">In Remission</option>
                      <option value="Deceased">Deceased</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Treatment Plan</label>
                    <input value={form.treatmentPlan} onChange={(e) => setForm({ ...form, treatmentPlan: e.target.value })} placeholder="e.g., Surgery + AC-T + Radiotherapy" />
                  </div>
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

export default OncologyDashboard;
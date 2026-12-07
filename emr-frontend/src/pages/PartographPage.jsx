// src/pages/PartographPage.jsx
import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine, ReferenceDot,
} from 'recharts';
import './Dashboard.css';
import toast from 'react-hot-toast';
import api from '../api/client';

const ALERT_LINE = [
  { h: 0, cm: 4 },
  { h: 2, cm: 4 },
  { h: 4, cm: 5 },
  { h: 6, cm: 6 },
  { h: 8, cm: 7 },
  { h: 10, cm: 8 },
  { h: 12, cm: 10 },
];

const ACTION_LINE = [
  { h: 0, cm: 4 },
  { h: 4, cm: 4 },
  { h: 6, cm: 5 },
  { h: 8, cm: 6 },
  { h: 10, cm: 7 },
  { h: 12, cm: 10 },
];

const PartographPage = () => {
  const [pregnancies, setPregnancies] = useState([]);
  const [selected, setSelected] = useState(null);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    hoursSinceStart: '',
    cervixDilation: '',
    fetalHeadStation: '',
    contractionsPer10Min: '',
    contractionDurationSec: '',
    fetalHeartRate: '',
    maternalPulse: '',
    maternalBP: '',
    temperature: '',
    urineProtein: '',
    urineAcetone: '',
    urineVolume: '',
    drugs: '',
    notes: '',
  });

  useEffect(() => {
    fetchPregnancies();
  }, []);

  const fetchPregnancies = async () => {
    try {
      const res = await api.get('/pregnancies');
      const labor = (res.data || []).filter(p => p.status === 'In Labor' || p.status === 'Delivered');
      setPregnancies(labor);
    } catch {
      toast.error('Failed to load pregnancies');
    } finally {
      setLoading(false);
    }
  };

  const loadEntries = async (pregnancy) => {
    try {
      const res = await api.get(`/partograph/${pregnancy.id}`);
      setEntries(res.data || []);
      setSelected(pregnancy);
    } catch {
      toast.error('Failed to load partograph');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await api.post('/partograph', { ...form, pregnancyId: selected.id });
      toast.success('Partograph entry saved');
      setShowForm(false);
      setForm({
        hoursSinceStart: '', cervixDilation: '', fetalHeadStation: '',
        contractionsPer10Min: '', contractionDurationSec: '', fetalHeartRate: '',
        maternalPulse: '', maternalBP: '', temperature: '',
        urineProtein: '', urineAcetone: '', urineVolume: '', drugs: '', notes: '',
      });
      loadEntries(selected);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save entry');
    }
  };

  // Merge entries into chart data
  const chartData = entries.map(e => ({
    hour: e.hoursSinceStart,
    dilation: e.cervixDilation,
    station: e.fetalHeadStation,
    fetalHR: e.fetalHeartRate,
    maternalPulse: e.maternalPulse,
  }));

  // Merge reference lines with chart data so XAxis spans full range
  const mergedData = [
    ...chartData,
    ...ALERT_LINE.map(l => ({ hour: l.h, alertLine: l.cm })),
    ...ACTION_LINE.map(l => ({ hour: l.h, actionLine: l.cm })),
  ].sort((a, b) => a.hour - b.hour);

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      <div className="page-header">
        <h2>🤱 Labor Partograph</h2>
        <button className="btn btn-primary" onClick={() => setShowForm(true)} disabled={!selected}>
          ➕ Add Entry
        </button>
      </div>

      <div style={{ background: 'white', padding: '16px 20px', borderRadius: '12px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        <label style={{ fontWeight: '600', marginRight: '12px' }}>Select Patient in Labor:</label>
        <select
          value={selected?.id || ''}
          onChange={(e) => {
            const p = pregnancies.find(x => x.id === e.target.value);
            if (p) loadEntries(p);
          }}
          style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', minWidth: '300px' }}
        >
          <option value="">— Choose a patient —</option>
          {pregnancies.map(p => (
            <option key={p.id} value={p.id}>
              {p.patient?.hospitalId} — {p.patient?.firstName} {p.patient?.lastName}
            </option>
          ))}
        </select>
      </div>

      {selected && (
        <>
          <div style={{ background: 'white', padding: '20px', borderRadius: '12px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
            <h3 style={{ marginTop: 0, color: '#0f3460' }}>📈 Cervix Dilation vs. Time (WHO Partograph)</h3>
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={mergedData} margin={{ top: 10, right: 30, left: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="hour" label={{ value: 'Hours Since Labor Start', position: 'insideBottom', offset: -10 }} />
                <YAxis domain={[0, 10]} label={{ value: 'Cervix Dilation (cm)', angle: -90, position: 'insideLeft' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="alertLine" stroke="#f59e0b" strokeDasharray="5 5" name="Alert Line" dot={false} />
                <Line type="monotone" dataKey="actionLine" stroke="#ef4444" strokeDasharray="5 5" name="Action Line" dot={false} />
                <Line type="monotone" dataKey="dilation" stroke="#0f3460" strokeWidth={3} name="Dilation" dot={{ r: 5 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
            <p style={{ fontSize: '12px', color: '#6b7280', marginTop: '12px' }}>
              ⚠️ <strong>Alert Line:</strong> If dilation crosses this, reassess. 
              🚨 <strong>Action Line:</strong> If dilation crosses this, prepare for intervention (augmentation or C-section).
            </p>
          </div>

          {/* Secondary chart: Fetal Heart Rate */}
          <div style={{ background: 'white', padding: '20px', borderRadius: '12px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
            <h3 style={{ marginTop: 0, color: '#dc2626' }}>💓 Fetal Heart Rate</h3>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="hour" />
                <YAxis domain={[60, 200]} />
                <Tooltip />
                <ReferenceLine y={110} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Lower', fontSize: 10 }} />
                <ReferenceLine y={160} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Upper', fontSize: 10 }} />
                <Line type="monotone" dataKey="fetalHR" stroke="#dc2626" strokeWidth={2} name="Fetal HR (bpm)" connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Entries table */}
          <div style={{ background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
            <h3 style={{ marginTop: 0 }}>📋 Partograph Entries</h3>
            {entries.length === 0 ? (
              <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>No entries yet.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#f8fafc' }}>
                    <th style={{ padding: '8px' }}>Hours</th>
                    <th style={{ padding: '8px' }}>Dilation</th>
                    <th style={{ padding: '8px' }}>Station</th>
                    <th style={{ padding: '8px' }}>Contractions</th>
                    <th style={{ padding: '8px' }}>Fetal HR</th>
                    <th style={{ padding: '8px' }}>Maternal Pulse</th>
                    <th style={{ padding: '8px' }}>BP</th>
                    <th style={{ padding: '8px' }}>Temp</th>
                    <th style={{ padding: '8px' }}>Protein</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(e => (
                    <tr key={e.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '8px' }}>{e.hoursSinceStart}h</td>
                      <td style={{ padding: '8px' }}>{e.cervixDilation ?? '—'} cm</td>
                      <td style={{ padding: '8px' }}>{e.fetalHeadStation ?? '—'}</td>
                      <td style={{ padding: '8px' }}>{e.contractionsPer10Min ?? '—'}/10min ({e.contractionDurationSec ?? '—'}s)</td>
                      <td style={{ padding: '8px' }}>{e.fetalHeartRate ?? '—'} bpm</td>
                      <td style={{ padding: '8px' }}>{e.maternalPulse ?? '—'} bpm</td>
                      <td style={{ padding: '8px' }}>{e.maternalBP || '—'}</td>
                      <td style={{ padding: '8px' }}>{e.temperature ?? '—'}°C</td>
                      <td style={{ padding: '8px' }}>{e.urineProtein || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* Add Entry Modal */}
      {showForm && selected && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>➕ Add Partograph Entry</h3>
              <button className="modal-close" onClick={() => setShowForm(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Hours Since Labor Start *</label>
                  <input type="number" step="0.5" value={form.hoursSinceStart} onChange={(e) => setForm({ ...form, hoursSinceStart: e.target.value })} required min="0" />
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Cervix & Fetus</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Dilation (cm)</label>
                    <input type="number" min="0" max="10" value={form.cervixDilation} onChange={(e) => setForm({ ...form, cervixDilation: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Fetal Head Station (-3 to +3)</label>
                    <input type="number" min="-3" max="3" value={form.fetalHeadStation} onChange={(e) => setForm({ ...form, fetalHeadStation: e.target.value })} />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Contractions (per 10 min)</label>
                    <input type="number" min="0" max="10" value={form.contractionsPer10Min} onChange={(e) => setForm({ ...form, contractionsPer10Min: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Contraction Duration (sec)</label>
                    <input type="number" min="0" value={form.contractionDurationSec} onChange={(e) => setForm({ ...form, contractionDurationSec: e.target.value })} />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Fetal Heart Rate (bpm)</label>
                    <input type="number" value={form.fetalHeartRate} onChange={(e) => setForm({ ...form, fetalHeartRate: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Maternal Pulse (bpm)</label>
                    <input type="number" value={form.maternalPulse} onChange={(e) => setForm({ ...form, maternalPulse: e.target.value })} />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>BP (e.g., 120/80)</label>
                    <input value={form.maternalBP} onChange={(e) => setForm({ ...form, maternalBP: e.target.value })} placeholder="120/80" />
                  </div>
                  <div className="form-group">
                    <label>Temperature (°C)</label>
                    <input type="number" step="0.1" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Urine</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Protein</label>
                    <select value={form.urineProtein} onChange={(e) => setForm({ ...form, urineProtein: e.target.value })}>
                      <option value="">—</option>
                      <option value="Negative">Negative</option>
                      <option value="+">+</option>
                      <option value="++">++</option>
                      <option value="+++">+++</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Acetone</label>
                    <select value={form.urineAcetone} onChange={(e) => setForm({ ...form, urineAcetone: e.target.value })}>
                      <option value="">—</option>
                      <option value="Negative">Negative</option>
                      <option value="+">+</option>
                      <option value="++">++</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Volume (mL)</label>
                    <input type="number" value={form.urineVolume} onChange={(e) => setForm({ ...form, urineVolume: e.target.value })} />
                  </div>
                </div>

                <div className="form-group">
                  <label>Drugs Given</label>
                  <input value={form.drugs} onChange={(e) => setForm({ ...form, drugs: e.target.value })} />
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows="2" />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Entry</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PartographPage;
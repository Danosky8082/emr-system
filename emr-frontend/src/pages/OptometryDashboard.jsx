// src/pages/OptometryDashboard.jsx
import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import './Dashboard.css';
import toast from 'react-hot-toast';
import api from '../api/client';

const OptometryDashboard = () => {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showExamModal, setShowExamModal] = useState(false);
  const [showPrescription, setShowPrescription] = useState(null);

  const [examForm, setExamForm] = useState({
    patientId: '',
    visualAcuityRight: '',
    visualAcuityLeft: '',
    iopRight: '',
    iopLeft: '',
    refractionRightSphere: '',
    refractionRightCyl: '',
    refractionRightAxis: '',
    refractionLeftSphere: '',
    refractionLeftCyl: '',
    refractionLeftAxis: '',
    addPower: '',
    pupillaryDistance: '',
    diagnosis: '',
    treatment: '',
    notes: '',
  });

  useEffect(() => { fetchPatients(); }, []);

  const fetchPatients = async () => {
    try {
      const res = await api.get('/optometry/patients');
      setPatients(Array.isArray(res.data) ? res.data : []);
    } catch {
      toast.error('Failed to load patients');
    } finally {
      setLoading(false);
    }
  };

  const loadExams = async (patient) => {
    try {
      const res = await api.get(`/optometry/exams/${patient.id}`);
      setExams(res.data || []);
      setSelectedPatient(patient);
    } catch {
      toast.error('Failed to load exams');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/optometry/exam', examForm);
      toast.success('Eye exam recorded!');
      setShowExamModal(false);
      setExamForm({
        patientId: '', visualAcuityRight: '', visualAcuityLeft: '',
        iopRight: '', iopLeft: '',
        refractionRightSphere: '', refractionRightCyl: '', refractionRightAxis: '',
        refractionLeftSphere: '', refractionLeftCyl: '', refractionLeftAxis: '',
        addPower: '', pupillaryDistance: '',
        diagnosis: '', treatment: '', notes: '',
      });
      if (selectedPatient) loadExams(selectedPatient);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save exam');
    }
  };

  const generatePrescription = async (examId) => {
    try {
      const res = await api.get(`/optometry/prescription/${examId}`);
      setShowPrescription(res.data);
    } catch {
      toast.error('Failed to generate prescription');
    }
  };

  const printPrescription = () => {
    const el = document.getElementById('prescription-print-area');
    if (!el) return;
    const w = window.open('', '_blank', 'width=600,height=800');
    w.document.write(`
      <html>
        <head>
          <title>Optometry Prescription</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #1a1a2e; }
            h1 { font-size: 22px; margin: 0 0 4px; color: #0f3460; }
            .sub { color: #666; font-size: 12px; margin-bottom: 24px; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th, td { padding: 10px; border: 1px solid #d1d5db; text-align: left; }
            th { background: #f3f4f6; font-weight: 700; }
            .footer { margin-top: 40px; font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 12px; }
            .label { font-weight: 600; color: #0f3460; }
          </style>
        </head>
        <body>${el.innerHTML}</body>
      </html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 400);
  };

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      <div className="page-header">
        <h2>👁️ Optometry Clinic</h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-primary" style={{ background: '#06b6d4' }}
            onClick={() => { setExamForm(prev => ({ ...prev, patientId: '' })); setShowExamModal(true); }}>
            👁️ New Eye Exam
          </button>
          <button className="btn btn-secondary" onClick={fetchPatients}>🔄 Refresh</button>
        </div>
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
            if (p) loadExams(p);
          }}
          style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', minWidth: '300px' }}
        >
          <option value="">— Choose a patient —</option>
          {patients.map(p => (
            <option key={p.id} value={p.id}>{p.hospitalId} — {p.firstName} {p.lastName}</option>
          ))}
        </select>
      </div>

      {/* Exam history */}
      {selectedPatient && (
        <div style={{ background: 'white', borderRadius: '12px', padding: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <h3 style={{ marginTop: 0 }}>👁️ Exam History — {selectedPatient.firstName} {selectedPatient.lastName}</h3>
          {exams.length === 0 ? (
            <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>No exams recorded yet.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Date</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Acuity (R/L)</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>IOP (R/L)</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>R. Sphere/Cyl/Axis</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>L. Sphere/Cyl/Axis</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Diagnosis</th>
                  <th style={{ padding: '10px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {exams.map(e => (
                  <tr key={e.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '10px' }}>{new Date(e.examDate).toLocaleDateString()}</td>
                    <td style={{ padding: '10px' }}>{e.visualAcuityRight || '—'} / {e.visualAcuityLeft || '—'}</td>
                    <td style={{ padding: '10px' }}>{e.iopRight || '—'} / {e.iopLeft || '—'} mmHg</td>
                    <td style={{ padding: '10px' }}>{e.refractionRightSphere != null ? e.refractionRightSphere.toFixed(2) : '—'} / {e.refractionRightCyl != null ? e.refractionRightCyl.toFixed(2) : '—'} / {e.refractionRightAxis || '—'}°</td>
                    <td style={{ padding: '10px' }}>{e.refractionLeftSphere != null ? e.refractionLeftSphere.toFixed(2) : '—'} / {e.refractionLeftCyl != null ? e.refractionLeftCyl.toFixed(2) : '—'} / {e.refractionLeftAxis || '—'}°</td>
                    <td style={{ padding: '10px' }}>{e.diagnosis || '—'}</td>
                    <td style={{ padding: '10px' }}>
                      <button className="btn btn-sm" style={{ background: '#0f3460', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer', fontSize: '11px' }}
                        onClick={() => generatePrescription(e.id)}>
                        📄 Prescription
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Exam Form Modal */}
      {showExamModal && (
        <div className="modal-overlay" onClick={() => setShowExamModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>👁️ New Eye Exam</h3>
              <button className="modal-close" onClick={() => setShowExamModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Patient *</label>
                  <select value={examForm.patientId} onChange={(e) => setExamForm({ ...examForm, patientId: e.target.value })} required>
                    <option value="">Select Patient...</option>
                    {patients.map(p => <option key={p.id} value={p.id}>{p.hospitalId} — {p.firstName} {p.lastName}</option>)}
                  </select>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Visual Acuity</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Right Eye (e.g., 6/6)</label>
                    <input value={examForm.visualAcuityRight} onChange={(e) => setExamForm({ ...examForm, visualAcuityRight: e.target.value })} placeholder="6/6" />
                  </div>
                  <div className="form-group">
                    <label>Left Eye</label>
                    <input value={examForm.visualAcuityLeft} onChange={(e) => setExamForm({ ...examForm, visualAcuityLeft: e.target.value })} placeholder="6/6" />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Intraocular Pressure (mmHg)</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Right Eye</label>
                    <input type="number" step="0.1" value={examForm.iopRight} onChange={(e) => setExamForm({ ...examForm, iopRight: e.target.value })} placeholder="15" />
                  </div>
                  <div className="form-group">
                    <label>Left Eye</label>
                    <input type="number" step="0.1" value={examForm.iopLeft} onChange={(e) => setExamForm({ ...examForm, iopLeft: e.target.value })} placeholder="15" />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Refraction — Right Eye</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Sphere (Dpt)</label>
                    <input type="number" step="0.25" value={examForm.refractionRightSphere} onChange={(e) => setExamForm({ ...examForm, refractionRightSphere: e.target.value })} placeholder="-2.00" />
                  </div>
                  <div className="form-group">
                    <label>Cylinder (Dpt)</label>
                    <input type="number" step="0.25" value={examForm.refractionRightCyl} onChange={(e) => setExamForm({ ...examForm, refractionRightCyl: e.target.value })} placeholder="-0.50" />
                  </div>
                  <div className="form-group">
                    <label>Axis (°)</label>
                    <input type="number" value={examForm.refractionRightAxis} onChange={(e) => setExamForm({ ...examForm, refractionRightAxis: e.target.value })} placeholder="90" />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Refraction — Left Eye</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Sphere (Dpt)</label>
                    <input type="number" step="0.25" value={examForm.refractionLeftSphere} onChange={(e) => setExamForm({ ...examForm, refractionLeftSphere: e.target.value })} placeholder="-2.00" />
                  </div>
                  <div className="form-group">
                    <label>Cylinder (Dpt)</label>
                    <input type="number" step="0.25" value={examForm.refractionLeftCyl} onChange={(e) => setExamForm({ ...examForm, refractionLeftCyl: e.target.value })} placeholder="-0.50" />
                  </div>
                  <div className="form-group">
                    <label>Axis (°)</label>
                    <input type="number" value={examForm.refractionLeftAxis} onChange={(e) => setExamForm({ ...examForm, refractionLeftAxis: e.target.value })} placeholder="90" />
                  </div>
                </div>

                <h4 style={{ margin: '16px 0 8px' }}>Additional</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Add Power (Dpt)</label>
                    <input type="number" step="0.25" value={examForm.addPower} onChange={(e) => setExamForm({ ...examForm, addPower: e.target.value })} placeholder="+1.50" />
                  </div>
                  <div className="form-group">
                    <label>Pupillary Distance (mm)</label>
                    <input type="number" step="0.5" value={examForm.pupillaryDistance} onChange={(e) => setExamForm({ ...examForm, pupillaryDistance: e.target.value })} placeholder="62" />
                  </div>
                </div>

                <div className="form-group">
                  <label>Diagnosis</label>
                  <textarea value={examForm.diagnosis} onChange={(e) => setExamForm({ ...examForm, diagnosis: e.target.value })} rows="2" placeholder="e.g., Myopia, Astigmatism" />
                </div>
                <div className="form-group">
                  <label>Treatment / Recommendations</label>
                  <textarea value={examForm.treatment} onChange={(e) => setExamForm({ ...examForm, treatment: e.target.value })} rows="2" />
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <textarea value={examForm.notes} onChange={(e) => setExamForm({ ...examForm, notes: e.target.value })} rows="2" />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowExamModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#06b6d4' }}>Save Exam</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Prescription Modal */}
      {showPrescription && (
        <div className="modal-overlay" onClick={() => setShowPrescription(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <h3>📄 Optometry Prescription</h3>
              <button className="modal-close" onClick={() => setShowPrescription(null)}>×</button>
            </div>
            <div className="modal-body">
              <div id="prescription-print-area" style={{ padding: '8px' }}>
                <h1 style={{ color: '#0f3460', marginBottom: '4px', fontSize: '20px' }}>NexGen EMR — Optometry</h1>
                <div style={{ color: '#666', fontSize: '12px', marginBottom: '16px' }}>
                  {showPrescription.prescription.patient} — {showPrescription.prescription.hospitalId}<br />
                  Date: {new Date(showPrescription.prescription.date).toLocaleDateString()}
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#f3f4f6' }}>
                      <th style={{ padding: '10px', border: '1px solid #d1d5db', textAlign: 'left' }}>Eye</th>
                      <th style={{ padding: '10px', border: '1px solid #d1d5db', textAlign: 'left' }}>Sphere</th>
                      <th style={{ padding: '10px', border: '1px solid #d1d5db', textAlign: 'left' }}>Cylinder</th>
                      <th style={{ padding: '10px', border: '1px solid #d1d5db', textAlign: 'left' }}>Axis</th>
                      <th style={{ padding: '10px', border: '1px solid #d1d5db', textAlign: 'left' }}>Acuity</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db', fontWeight: '600' }}>Right (OD)</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.rightEye.sphere}</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.rightEye.cylinder}</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.rightEye.axis}</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.rightEye.visualAcuity}</td>
                    </tr>
                    <tr>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db', fontWeight: '600' }}>Left (OS)</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.leftEye.sphere}</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.leftEye.cylinder}</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.leftEye.axis}</td>
                      <td style={{ padding: '10px', border: '1px solid #d1d5db' }}>{showPrescription.prescription.leftEye.visualAcuity}</td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ marginTop: '16px', fontSize: '13px' }}>
                  <div><strong>Add Power:</strong> {showPrescription.prescription.addPower}</div>
                  <div><strong>PD:</strong> {showPrescription.prescription.pupillaryDistance}</div>
                  {showPrescription.prescription.diagnosis && (
                    <div style={{ marginTop: '8px' }}><strong>Diagnosis:</strong> {showPrescription.prescription.diagnosis}</div>
                  )}
                  {showPrescription.prescription.treatment && (
                    <div style={{ marginTop: '8px' }}><strong>Treatment:</strong> {showPrescription.prescription.treatment}</div>
                  )}
                </div>
                <div style={{ marginTop: '32px', paddingTop: '12px', borderTop: '1px solid #eee', fontSize: '11px', color: '#666' }}>
                  This prescription is generated by NexGen EMR. Valid for 1 year from date issued.
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowPrescription(null)}>Close</button>
              <button className="btn btn-primary" onClick={printPrescription} style={{ background: '#06b6d4' }}>🖨️ Print</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OptometryDashboard;
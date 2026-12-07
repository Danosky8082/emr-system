// src/pages/PaediatricDashboard.jsx
import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import './Dashboard.css';
import toast from 'react-hot-toast';
import api from '../api/client';

const PaediatricDashboard = () => {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected patient for the side modals
  const [selectedPatient, setSelectedPatient] = useState(null);

  // Growth Chart Modal (existing — read-only view)
  const [showGrowthModal, setShowGrowthModal] = useState(false);
  const [growthData, setGrowthData] = useState({});

  // ============================================================
  // ✅ NEW: Growth Form Modal (record a new measurement)
  // ============================================================
  const [showGrowthForm, setShowGrowthForm] = useState(false);
  const [growthForm, setGrowthForm] = useState({
    patientId: '',
    ageInMonths: '',
    weight: '',
    height: '',
    headCircumf: '',
    notes: '',
  });

  // Immunization Schedule Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [immunizationSchedule, setImmunizationSchedule] = useState(null);

  // Immunization Form Modal
  const [showImmunizationForm, setShowImmunizationForm] = useState(false);
  const [immunizationForm, setImmunizationForm] = useState({
    patientId: '',
    vaccineName: '',
    doseNumber: 1,
    administrationDate: new Date().toISOString().slice(0, 16),
    route: 'IM',
    site: 'Deltoid',
    batchNumber: '',
    expiryDate: '',
    nextDueDate: '',
    notes: ''
  });

  // Milestone Form Modal
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({
    patientId: '',
    milestone: '',
    ageInMonths: '',
    achieved: true,
    notes: ''
  });

  // ============================================================
  // FETCH PATIENTS
  // ============================================================
  const fetchPatients = async () => {
    setLoading(true);
    try {
      const res = await api.get('/paediatric/patients');
      setPatients(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error('Fetch patients error:', error);
      toast.error('Failed to load patients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  // ============================================================
  // GROWTH CHART (read-only modal)
  // ============================================================
  const fetchGrowthData = async (patientId) => {
    try {
      const res = await api.get(`/paediatric/growth/${patientId}`);
      setGrowthData(res.data || {});
      setSelectedPatient(patients.find(p => p.id === patientId));
      setShowGrowthModal(true);
    } catch (error) {
      console.error('Fetch growth data error:', error);
      toast.error('Failed to load growth data');
    }
  };

  // ============================================================
  // ✅ NEW: GROWTH FORM SUBMIT
  // ============================================================
  const handleGrowthSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/paediatric/growth', growthForm);
      toast.success('Growth record saved!');
      setShowGrowthForm(false);
      setGrowthForm({
        patientId: '',
        ageInMonths: '',
        weight: '',
        height: '',
        headCircumf: '',
        notes: '',
      });
      fetchPatients();
    } catch (error) {
      console.error('Growth submit error:', error);
      toast.error(error.response?.data?.error || 'Failed to save growth record');
    }
  };

  // ============================================================
  // IMMUNIZATION SCHEDULE
  // ============================================================
  const fetchImmunizationSchedule = async (patientId) => {
    try {
      const res = await api.get(`/paediatric/immunizations/${patientId}`);
      setImmunizationSchedule(res.data || null);
      setSelectedPatient(patients.find(p => p.id === patientId));
      setShowScheduleModal(true);
    } catch (error) {
      console.error('Fetch immunization schedule error:', error);
      toast.error('Failed to load immunization schedule');
    }
  };

  // ============================================================
  // IMMUNIZATION FORM SUBMIT
  // ============================================================
  const handleImmunizationSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/immunizations', immunizationForm);
      toast.success('Immunization recorded successfully!');
      setShowImmunizationForm(false);
      setImmunizationForm({
        patientId: '',
        vaccineName: '',
        doseNumber: 1,
        administrationDate: new Date().toISOString().slice(0, 16),
        route: 'IM',
        site: 'Deltoid',
        batchNumber: '',
        expiryDate: '',
        nextDueDate: '',
        notes: ''
      });
      fetchPatients();
    } catch (error) {
      console.error('Immunization submit error:', error);
      toast.error(error.response?.data?.error || 'Failed to record immunization');
    }
  };

  // ============================================================
  // MILESTONE FORM SUBMIT
  // ============================================================
  const handleMilestoneSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/paediatric/milestone', milestoneForm);
      toast.success('Milestone recorded successfully!');
      setShowMilestoneForm(false);
      setMilestoneForm({
        patientId: '',
        milestone: '',
        ageInMonths: '',
        achieved: true,
        notes: ''
      });
      fetchPatients();
    } catch (error) {
      console.error('Milestone submit error:', error);
      toast.error(error.response?.data?.error || 'Failed to record milestone');
    }
  };

  const calculateAge = (dob) => {
    if (!dob) return 'N/A';
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
    return age;
  };

  if (loading) return <div className="spinner" />;

  return (
    <div className="dashboard">
      {/* ============= HEADER ============= */}
      <div className="page-header">
        <h2>👶 Paediatrics Dashboard</h2>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {/* ✅ NEW: Record Growth button */}
          <button
            className="btn btn-primary"
            style={{ background: '#0f3460' }}
            onClick={() => {
              setGrowthForm(prev => ({ ...prev, patientId: '' }));
              setShowGrowthForm(true);
            }}
          >
            📈 Record Growth
          </button>
          <button
            className="btn btn-primary"
            style={{ background: '#10b981' }}
            onClick={() => {
              setImmunizationForm(prev => ({ ...prev, patientId: '' }));
              setShowImmunizationForm(true);
            }}
          >
            💉 Record Immunization
          </button>
          <button
            className="btn btn-primary"
            style={{ background: '#8b5cf6' }}
            onClick={() => {
              setMilestoneForm(prev => ({ ...prev, patientId: '' }));
              setShowMilestoneForm(true);
            }}
          >
            📋 Record Milestone
          </button>
          <button className="btn btn-secondary" onClick={fetchPatients}>
            🔄 Refresh
          </button>
        </div>
        <p style={{ color: '#6b7280', fontSize: '14px' }}>
          👤 {user?.firstName} {user?.lastName} - {user?.role}
        </p>
      </div>

      {/* ============= STATS ============= */}
      <div className="stats-grid">
        <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
          <div className="stat-icon">👶</div>
          <div className="stat-info">
            <div className="stat-value">{patients.length}</div>
            <div className="stat-label">Child Patients</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
          <div className="stat-icon">💉</div>
          <div className="stat-info">
            <div className="stat-value">{patients.filter(p => p.immunizations?.length > 0).length}</div>
            <div className="stat-label">Vaccinated</div>
          </div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div className="stat-icon">📈</div>
          <div className="stat-info">
            {/* ✅ Count growth records if API returns them; fall back to vitalSigns */}
            <div className="stat-value">
              {patients.filter(p => (p.growthRecords?.length > 0) || (p.vitalSigns?.length > 0)).length}
            </div>
            <div className="stat-label">Growth Tracked</div>
          </div>
        </div>
      </div>

      {/* ============= PATIENTS TABLE ============= */}
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Hospital ID</th>
              <th>Patient Name</th>
              <th>Age</th>
              <th>Gender</th>
              <th>Last Immunization</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {patients.length > 0 ? patients.map(p => {
              const lastImmunization = p.immunizations?.[0];
              return (
                <tr key={p.id}>
                  <td><strong>{p.hospitalId}</strong></td>
                  <td>{p.firstName} {p.lastName}</td>
                  <td>{calculateAge(p.dateOfBirth)} years</td>
                  <td>{p.gender}</td>
                  <td>
                    {lastImmunization ? (
                      <span style={{ fontSize: '13px' }}>
                        {lastImmunization.vaccineName} ({new Date(lastImmunization.administrationDate).toLocaleDateString()})
                      </span>
                    ) : '—'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button
                        className="btn btn-sm"
                        style={{ background: '#0f3460', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: '600' }}
                        onClick={() => fetchGrowthData(p.id)}
                      >
                        📈 Growth
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ background: '#10b981', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: '600' }}
                        onClick={() => fetchImmunizationSchedule(p.id)}
                      >
                        💉 Schedule
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ background: '#8b5cf6', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: '600' }}
                        onClick={() => {
                          setMilestoneForm({
                            patientId: p.id,
                            milestone: '',
                            ageInMonths: '',
                            achieved: true,
                            notes: ''
                          });
                          setSelectedPatient(p);
                          setShowMilestoneForm(true);
                        }}
                      >
                        📋 Milestone
                      </button>
                    </div>
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan="6" className="text-center">No paediatric patients found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ============================================================
          GROWTH CHART MODAL (read-only)
          ============================================================ */}
      {showGrowthModal && selectedPatient && (
        <div className="modal-overlay" onClick={() => setShowGrowthModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>📈 Growth Chart - {selectedPatient.firstName} {selectedPatient.lastName}</h3>
              <button className="modal-close" onClick={() => setShowGrowthModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {growthData.growthData && growthData.growthData.length > 0 ? (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    <strong>Patient:</strong> {selectedPatient.firstName} {selectedPatient.lastName} ({selectedPatient.hospitalId})<br />
                    <strong>Date of Birth:</strong> {new Date(selectedPatient.dateOfBirth).toLocaleDateString()}
                  </div>
                  <h4>Weight Tracking</h4>
                  <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', marginBottom: '16px' }}>
                    {growthData.growthData.map((point, index) => (
                      <div key={index} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: index < growthData.growthData.length - 1 ? '1px solid #e5e7eb' : 'none' }}>
                        <span>{new Date(point.date).toLocaleDateString()}</span>
                        <span>{point.ageInMonths} months</span>
                        <span style={{ fontWeight: 'bold' }}>{point.weight || '—'} kg</span>
                        <span>{point.height || '—'} cm</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>No growth data available.</p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowGrowthModal(false)}>Close</button>
              {/* ✅ NEW: Quick action to record a new measurement from the chart */}
              <button
                className="btn btn-primary"
                style={{ background: '#0f3460' }}
                onClick={() => {
                  setGrowthForm(prev => ({ ...prev, patientId: selectedPatient.id }));
                  setShowGrowthModal(false);
                  setShowGrowthForm(true);
                }}
              >
                📈 Record New Measurement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          ✅ NEW: GROWTH FORM MODAL
          ============================================================ */}
      {showGrowthForm && (
        <div className="modal-overlay" onClick={() => setShowGrowthForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '550px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>📈 Record Growth Measurement</h3>
              <button className="modal-close" onClick={() => setShowGrowthForm(false)}>×</button>
            </div>
            <form onSubmit={handleGrowthSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Patient *</label>
                  <select
                    value={growthForm.patientId}
                    onChange={(e) => setGrowthForm({ ...growthForm, patientId: e.target.value })}
                    required
                  >
                    <option value="">Select Patient...</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.hospitalId} - {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Age (months) *</label>
                  <input
                    type="number"
                    value={growthForm.ageInMonths}
                    onChange={(e) => setGrowthForm({ ...growthForm, ageInMonths: e.target.value })}
                    required
                    min="0"
                    placeholder="e.g., 12"
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Weight (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={growthForm.weight}
                      onChange={(e) => setGrowthForm({ ...growthForm, weight: e.target.value })}
                      placeholder="e.g., 9.5"
                    />
                  </div>
                  <div className="form-group">
                    <label>Height (cm)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={growthForm.height}
                      onChange={(e) => setGrowthForm({ ...growthForm, height: e.target.value })}
                      placeholder="e.g., 75.0"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Head Circumference (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={growthForm.headCircumf}
                    onChange={(e) => setGrowthForm({ ...growthForm, headCircumf: e.target.value })}
                    placeholder="e.g., 45.0"
                  />
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    value={growthForm.notes}
                    onChange={(e) => setGrowthForm({ ...growthForm, notes: e.target.value })}
                    rows="2"
                    placeholder="Additional observations..."
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowGrowthForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#0f3460' }}>
                  Save Growth
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          IMMUNIZATION SCHEDULE MODAL
          ============================================================ */}
      {showScheduleModal && selectedPatient && (
        <div className="modal-overlay" onClick={() => setShowScheduleModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>💉 Immunization Schedule - {selectedPatient.firstName} {selectedPatient.lastName}</h3>
              <button className="modal-close" onClick={() => setShowScheduleModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {Array.isArray(immunizationSchedule?.schedule) && immunizationSchedule.schedule.length > 0 ? (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    <strong>Patient:</strong> {selectedPatient.firstName} {selectedPatient.lastName} ({selectedPatient.hospitalId})<br />
                    <strong>Completed:</strong>{' '}
                    {immunizationSchedule.schedule.filter(s => s.given).length} / {immunizationSchedule.schedule.length}
                  </div>
                  <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc' }}>
                          <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>Vaccine</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>Due</th>
                          <th style={{ padding: '8px 12px', textAlign: 'center', borderBottom: '2px solid #e2e8f0' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {immunizationSchedule.schedule.map((item, index) => (
                          <tr key={index} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td style={{ padding: '8px 12px' }}>{item.vaccine}</td>
                            <td style={{ padding: '8px 12px' }}>{item.dueAge}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                              <span style={{
                                padding: '2px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: '600',
                                background: item.given ? '#d1fae5' : '#fef3c7',
                                color: item.given ? '#065f46' : '#92400e'
                              }}>
                                {item.given ? '✅ Completed' : '⏳ Pending'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>No immunization schedule available.</p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowScheduleModal(false)}>Close</button>
              <button
                className="btn btn-primary"
                style={{ background: '#10b981' }}
                onClick={() => {
                  setImmunizationForm(prev => ({ ...prev, patientId: selectedPatient.id }));
                  setShowScheduleModal(false);
                  setShowImmunizationForm(true);
                }}
              >
                💉 Record New Immunization
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          IMMUNIZATION FORM MODAL
          ============================================================ */}
      {showImmunizationForm && (
        <div className="modal-overlay" onClick={() => setShowImmunizationForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '550px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>💉 Record Immunization</h3>
              <button className="modal-close" onClick={() => setShowImmunizationForm(false)}>×</button>
            </div>
            <form onSubmit={handleImmunizationSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Patient *</label>
                  <select
                    value={immunizationForm.patientId}
                    onChange={(e) => setImmunizationForm({ ...immunizationForm, patientId: e.target.value })}
                    required
                  >
                    <option value="">Select Patient...</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>{p.hospitalId} - {p.firstName} {p.lastName}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Vaccine Name *</label>
                  <input
                    type="text"
                    value={immunizationForm.vaccineName}
                    onChange={(e) => setImmunizationForm({ ...immunizationForm, vaccineName: e.target.value })}
                    required
                    placeholder="e.g., BCG, Hepatitis B, Polio"
                    list="vaccines"
                  />
                  <datalist id="vaccines">
                    <option value="BCG" />
                    <option value="Hepatitis B" />
                    <option value="Polio (OPV)" />
                    <option value="Pentavalent (DPT-HepB-Hib)" />
                    <option value="Pneumococcal (PCV)" />
                    <option value="Rotavirus" />
                    <option value="Measles (MR)" />
                    <option value="Yellow Fever" />
                    <option value="DPT Booster" />
                    <option value="HPV" />
                  </datalist>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Dose Number</label>
                    <input
                      type="number"
                      value={immunizationForm.doseNumber}
                      onChange={(e) => setImmunizationForm({ ...immunizationForm, doseNumber: parseInt(e.target.value) || 1 })}
                      min="1"
                    />
                  </div>
                  <div className="form-group">
                    <label>Route</label>
                    <select
                      value={immunizationForm.route}
                      onChange={(e) => setImmunizationForm({ ...immunizationForm, route: e.target.value })}
                    >
                      <option value="IM">Intramuscular (IM)</option>
                      <option value="SC">Subcutaneous (SC)</option>
                      <option value="ID">Intradermal (ID)</option>
                      <option value="Oral">Oral</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Administration Date *</label>
                  <input
                    type="datetime-local"
                    value={immunizationForm.administrationDate}
                    onChange={(e) => setImmunizationForm({ ...immunizationForm, administrationDate: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Site</label>
                    <input
                      type="text"
                      value={immunizationForm.site}
                      onChange={(e) => setImmunizationForm({ ...immunizationForm, site: e.target.value })}
                      placeholder="e.g., Deltoid, Thigh"
                    />
                  </div>
                  <div className="form-group">
                    <label>Batch Number</label>
                    <input
                      type="text"
                      value={immunizationForm.batchNumber}
                      onChange={(e) => setImmunizationForm({ ...immunizationForm, batchNumber: e.target.value })}
                      placeholder="e.g., BATCH-001"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Expiry Date</label>
                    <input
                      type="date"
                      value={immunizationForm.expiryDate}
                      onChange={(e) => setImmunizationForm({ ...immunizationForm, expiryDate: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Next Due Date</label>
                    <input
                      type="date"
                      value={immunizationForm.nextDueDate}
                      onChange={(e) => setImmunizationForm({ ...immunizationForm, nextDueDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    value={immunizationForm.notes}
                    onChange={(e) => setImmunizationForm({ ...immunizationForm, notes: e.target.value })}
                    rows="2"
                    placeholder="Additional notes..."
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowImmunizationForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#10b981' }}>
                  Record Immunization
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MILESTONE FORM MODAL
          ============================================================ */}
      {showMilestoneForm && (
        <div className="modal-overlay" onClick={() => setShowMilestoneForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '550px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3>📋 Record Developmental Milestone</h3>
              <button className="modal-close" onClick={() => setShowMilestoneForm(false)}>×</button>
            </div>
            <form onSubmit={handleMilestoneSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Patient *</label>
                  <select
                    value={milestoneForm.patientId}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, patientId: e.target.value })}
                    required
                  >
                    <option value="">Select Patient...</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>{p.hospitalId} - {p.firstName} {p.lastName}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Milestone *</label>
                  <select
                    value={milestoneForm.milestone}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, milestone: e.target.value })}
                    required
                  >
                    <option value="">Select Milestone...</option>
                    <optgroup label="Gross Motor">
                      <option value="Lifts Head">Lifts Head</option>
                      <option value="Rolls Over">Rolls Over</option>
                      <option value="Sits Without Support">Sits Without Support</option>
                      <option value="Crawls">Crawls</option>
                      <option value="Stands With Support">Stands With Support</option>
                      <option value="Walks With Support">Walks With Support</option>
                      <option value="Walks Independently">Walks Independently</option>
                      <option value="Runs">Runs</option>
                    </optgroup>
                    <optgroup label="Fine Motor">
                      <option value="Grasps Objects">Grasps Objects</option>
                      <option value="Picks Up Small Objects">Picks Up Small Objects</option>
                      <option value="Draws Scribbles">Draws Scribbles</option>
                    </optgroup>
                    <optgroup label="Language">
                      <option value="Coos">Coos</option>
                      <option value="Babbles">Babbles</option>
                      <option value="Says First Word">Says First Word</option>
                      <option value="Uses 2-3 Words">Uses 2-3 Words</option>
                      <option value="Speaks Sentences">Speaks Sentences</option>
                    </optgroup>
                    <optgroup label="Social">
                      <option value="Smiles Socially">Smiles Socially</option>
                      <option value="Recognizes Parents">Recognizes Parents</option>
                      <option value="Waves Bye-Bye">Waves Bye-Bye</option>
                      <option value="Plays with Others">Plays with Others</option>
                    </optgroup>
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Age at Milestone (Months) *</label>
                    <input
                      type="number"
                      value={milestoneForm.ageInMonths}
                      onChange={(e) => setMilestoneForm({ ...milestoneForm, ageInMonths: e.target.value })}
                      placeholder="e.g., 12"
                      min="0"
                      max="216"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Status</label>
                    <select
                      value={milestoneForm.achieved ? 'yes' : 'no'}
                      onChange={(e) => setMilestoneForm({ ...milestoneForm, achieved: e.target.value === 'yes' })}
                    >
                      <option value="yes">✅ Achieved</option>
                      <option value="no">⚠️ Not Yet Achieved</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    value={milestoneForm.notes}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, notes: e.target.value })}
                    rows="3"
                    placeholder="Observations, concerns, or details..."
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowMilestoneForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#8b5cf6' }}>
                  Save Milestone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaediatricDashboard;
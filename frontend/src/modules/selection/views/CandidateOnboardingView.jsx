import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import CandidateNavbar from '../../../components/Navbar/CandidateNavbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateOnboardingView() {
  const navigate = useNavigate();
  const [candidate, setCandidate] = useState(null);
  const [form, setForm] = useState({
    gender: 'M',
    dob: '',
    bloodGroup: 'B+',
    guardianPhone: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [assignedChestNo, setAssignedChestNo] = useState(null);

  useEffect(() => {
    const raw = localStorage.getItem('aus_ncc_candidate');
    const token = localStorage.getItem('aus_ncc_candidate_token');

    if (!token || !raw) {
      navigate('/selection/login');
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      setCandidate(parsed);
      if (parsed.chestNo) {
        setAssignedChestNo(parsed.chestNo);
      }
    } catch (e) {
      navigate('/selection/login');
    }
  }, [navigate]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.gender || !form.dob || !form.bloodGroup || !form.guardianPhone) {
      setError('Please fill in all onboarding fields.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateOnboarding(form);
      if (res.success && res.data) {
        setAssignedChestNo(res.data.chestNo);
        localStorage.setItem('aus_ncc_candidate', JSON.stringify(res.data));
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Onboarding failed. Please review your details and retry.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleProceedToDashboard = () => {
    navigate('/selection/dashboard', {
      state: {
        flashMessage: 'Profile completed! Check your email for your Chest Number.',
      },
    });
  };

  const displayGender = form.gender === 'M' ? 'Male' : 'Female';

  return (
    <div className="candidate-page-wrapper">
      <CandidateNavbar candidate={candidate} />

      <main className="candidate-page-main">
        <div className="candidate-auth-card">
          {!assignedChestNo ? (
            <>
              <div className="candidate-auth-header">
                <div className="ncc-badge-ring">
                  <span className="ncc-badge-text">3 AB</span>
                </div>
                <h2>Candidate Onboarding</h2>
                <p className="subtitle">
                  Welcome, {candidate?.name || 'Applicant'} • Let’s generate your official Chest Number
                </p>
                <div className="stage-pill">Stage 2 of 5: Profile &amp; Chest Number Allocation</div>
              </div>

              {error && <div className="alert-banner error">{error}</div>}

              <form onSubmit={handleSubmit} className="candidate-form">
                <div className="form-group">
                  <label>Gender *</label>
                  <div style={{ display: 'flex', gap: '16px', marginTop: '4px' }}>
                    <label
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '12px 16px',
                        border: form.gender === 'M' ? '2px solid var(--navy, #1a237e)' : '1px solid #cbd5e1',
                        borderRadius: '6px',
                        background: form.gender === 'M' ? '#eef2ff' : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="radio"
                        name="gender"
                        value="M"
                        checked={form.gender === 'M'}
                        onChange={handleChange}
                      />
                      <div>
                        <strong>Male</strong>
                      </div>
                    </label>

                    <label
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '12px 16px',
                        border: form.gender === 'F' ? '2px solid var(--navy, #1a237e)' : '1px solid #cbd5e1',
                        borderRadius: '6px',
                        background: form.gender === 'F' ? '#fdf2f8' : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="radio"
                        name="gender"
                        value="F"
                        checked={form.gender === 'F'}
                        onChange={handleChange}
                      />
                      <div>
                        <strong>Female</strong>
                      </div>
                    </label>
                  </div>
                  <span className="field-hint" style={{ marginTop: '6px' }}>
                    Physical selection trials and activity standards are organized by gender category.
                  </span>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Date of Birth *</label>
                    <input
                      type="date"
                      name="dob"
                      value={form.dob}
                      onChange={handleChange}
                      required
                    />
                    <span className="field-hint">Required for eligibility &amp; initial access.</span>
                  </div>

                  <div className="form-group">
                    <label>Blood Group *</label>
                    <select
                      name="bloodGroup"
                      value={form.bloodGroup}
                      onChange={handleChange}
                      required
                    >
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Parent / Guardian Contact Number *</label>
                  <input
                    type="tel"
                    name="guardianPhone"
                    placeholder="10-digit mobile number"
                    value={form.guardianPhone}
                    onChange={handleChange}
                    required
                  />
                  <span className="field-hint">For emergency contact and selection ground coordination.</span>
                </div>

                <button type="submit" className="btn-military-primary" disabled={loading}>
                  {loading ? 'Assigning Sequential Chest Number...' : 'Complete Onboarding & Generate Chest No →'}
                </button>
              </form>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <div
                style={{
                  width: '72px',
                  height: '72px',
                  margin: '0 auto 16px',
                  borderRadius: '50%',
                  background: '#dcfce7',
                  color: '#15803d',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '2.2rem',
                }}
              >
                ✓
              </div>

              <h2 style={{ color: 'var(--navy, #1a237e)', marginBottom: '8px' }}>
                Onboarding Complete!
              </h2>
              <p style={{ color: '#64748b', marginBottom: '24px' }}>
                Your official selection identity has been registered in the AUS-NCC 2026–2027 intake roster.
              </p>

              <div
                style={{
                  background: '#f8fafc',
                  border: '2px dashed var(--navy, #1a237e)',
                  borderRadius: '8px',
                  padding: '24px',
                  maxWidth: '380px',
                  margin: '0 auto 24px',
                }}
              >
                <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', color: '#64748b', letterSpacing: '1px' }}>
                  Assam University Silchar Selection Ground
                </div>
                <div
                  style={{
                    fontSize: '2.6rem',
                    fontWeight: '800',
                    color: 'var(--navy, #1a237e)',
                    margin: '12px 0 6px',
                    letterSpacing: '2px',
                  }}
                >
                  {assignedChestNo}
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--navy, #1a237e)' }}>
                  {candidate?.name} • Gender: {candidate?.gender === 'F' || form.gender === 'F' ? 'Female' : 'Male'}
                </div>
              </div>

              <div
                style={{
                  background: '#fffbeb',
                  borderLeft: '4px solid #f59e0b',
                  padding: '12px 16px',
                  borderRadius: '6px',
                  fontSize: '0.85rem',
                  color: '#92400e',
                  textAlign: 'left',
                  marginBottom: '24px',
                }}
              >
                <strong>Selection Day Instruction:</strong> Remember this Chest Number ({assignedChestNo}).
                You will be called on AU Ground by this number during Round 1 (Physical), Round 2 (Written Paper), and Round 3 (Interview).
              </div>

              <button
                onClick={handleProceedToDashboard}
                className="btn-military-primary"
                style={{ maxWidth: '320px', margin: '0 auto', display: 'block' }}
              >
                Proceed to Dashboard →
              </button>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateRegisterView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);
  const [cadetBatch, setCadetBatch] = useState('2026-2029');
  const [showStagesModal, setShowStagesModal] = useState(false);

  const [form, setForm] = useState({
    name: '',
    admissionNo: '',
    email: '',
    dob: '',
    department: '',
    password: '',
    confirmPassword: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      sessionStorage.setItem('aus_ncc_selected_unit', selectedUnit);
    } catch {
      // ignore
    }
  }, [selectedUnit]);

  useEffect(() => {
    selectionApi
      .getPublicSettings(selectedUnit, '2026-2027')
      .then((res) => {
        if (res.success && res.data) {
          setIsRegistrationOpen(Boolean(res.data.isRegistrationOpen));
          if (res.data.cadetBatch) {
            setCadetBatch(res.data.cadetBatch);
          }
        }
      })
      .catch(() => {})
      .finally(() => setCheckingStatus(false));
  }, [selectedUnit]);

  const departments = [
    'Computer Science & Engineering',
    'Electronics & Communication Engineering',
    'Agricultural Engineering',
    'Applied Science & Humanities',
    'Physics',
    'Chemistry',
    'Mathematics',
    'Life Science & Bioinformatics',
    'Biotechnology',
    'Ecology & Environmental Science',
    'Business Administration (MBA)',
    'Commerce',
    'Economics',
    'English',
    'History',
    'Political Science',
    'Sociology',
    'Social Work',
    'Visual Arts',
    'Law',
    'Pharmaceutical Sciences',
    'Other Undergraduate Department',
  ];

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (
      !form.name ||
      !form.admissionNo ||
      !form.email ||
      !form.dob ||
      !form.department ||
      !form.password ||
      !form.confirmPassword
    ) {
      setError('Please fill in all registration fields including Date of Birth.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateRegister({ ...form, unit: selectedUnit });
      if (res.success && res.data) {
        localStorage.setItem('aus_ncc_candidate_token', res.data.token);
        localStorage.setItem('aus_ncc_candidate', JSON.stringify(res.data.applicant));
        navigate(`/selection/onboarding?unit=${selectedUnit}`);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Registration failed. Please check your details and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const unitDisplayName = selectedUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

  return (
    <div className="candidate-page-wrapper">
      <InstitutionalTopbar unit={selectedUnit} />

      <main className="candidate-page-main">
        <div className="candidate-auth-card">
          <div className="candidate-auth-header">
            <h2>New Cadet Enrollment Registration</h2>
            <button
              type="button"
              className="stage-pill-btn"
              onClick={() => setShowStagesModal(true)}
              title="Click to view the 5-stage selection lifecycle"
            >
              Stage 1 of 5: Candidate Registration ℹ️
            </button>
          </div>

          {error && <div className="alert-banner error">{error}</div>}

          {!checkingStatus && !isRegistrationOpen ? (
            <div style={{ textAlign: 'center', padding: '24px 8px' }}>
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}>⛔</div>
              <h3 style={{ color: 'var(--navy)', marginBottom: '8px' }}>Registrations Closed</h3>
              <p
                style={{
                  color: '#64748b',
                  fontSize: '0.92rem',
                  lineHeight: '1.6',
                  maxWidth: '440px',
                  margin: '0 auto 24px',
                }}
              >
                The online enrollment application window for the <strong>{cadetBatch}</strong> intake has
                concluded by order of {unitDisplayName} Administration. New applications are no
                longer being accepted.
              </p>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '16px',
                  marginBottom: '20px',
                }}
              >
                <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: '#475569' }}>
                  Already registered for this intake? Check your status &amp; scorecards:
                </p>
                <Link
                  to={`/selection/login?unit=${selectedUnit}`}
                  className="btn-military-primary"
                  style={{
                    display: 'inline-block',
                    maxWidth: '280px',
                    textDecoration: 'none',
                    padding: '10px 20px',
                  }}
                >
                  Go to Candidate Login →
                </Link>
              </div>
              <Link
                to="/"
                style={{ color: '#64748b', fontSize: '0.85rem', textDecoration: 'none' }}
              >
                ← Return to AUS-NCC Home
              </Link>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="candidate-form">
                <div className="form-group">
                  <label>Full Name (as per University Records) *</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="e.g. Rahul Sharma"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>University Admission / Student ID *</label>
                    <input
                      type="text"
                      name="admissionNo"
                      placeholder="e.g. 2026010482"
                      value={form.admissionNo}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Date of Birth *</label>
                    <input
                      type="date"
                      name="dob"
                      value={form.dob}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Email Address * (legitimate email)</label>
                    <input
                      type="email"
                      name="email"
                      placeholder="e.g. name@aus.ac.in or gmail.com"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Academic Department *</label>
                    <select
                      name="department"
                      value={form.department}
                      onChange={handleChange}
                      required
                    >
                      <option value="">-- Select Your Department --</option>
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Create Password *</label>
                    <input
                      type="password"
                      name="password"
                      placeholder="Minimum 6 characters"
                      value={form.password}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Confirm Password *</label>
                    <input
                      type="password"
                      name="confirmPassword"
                      placeholder="Re-type password"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn-military-primary" disabled={loading}>
                  {loading ? 'Creating Your Profile...' : 'Register & Proceed to Onboarding →'}
                </button>
              </form>

              <div className="candidate-auth-footer">
                <p>
                  Already registered for this selection cycle?{' '}
                  <Link to={`/selection/login?unit=${selectedUnit}`} className="auth-link">
                    Candidate Login Here
                  </Link>
                </p>
                <div className="auth-back-link">
                  <Link to="/">← Back to AUS-NCC Home</Link>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* ── 5 Stages Modal Popup ─────────────────────────── */}
      {showStagesModal && (
        <div className="stages-modal-backdrop" onClick={() => setShowStagesModal(false)}>
          <div className="stages-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="stages-modal-header">
              <div className="stages-modal-title-row">
                <h3>5 Stage Selection Process</h3>
                <button
                  type="button"
                  className="stages-modal-close"
                  onClick={() => setShowStagesModal(false)}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="stages-timeline">
              <div className="stage-step-row active">
                <div className="stage-number-badge">1</div>
                <div className="stage-step-content">
                  <div className="stage-step-title-wrap">
                    <span className="stage-step-title">Stage 1: Candidate Online Registration</span>
                    <span className="stage-active-badge">Current Stage</span>
                  </div>
                  <p className="stage-step-desc">
                    Initial profile setup, university admission number verification, academic department selection, and applicant credentials creation.
                  </p>
                </div>
              </div>

              <div className="stage-step-row">
                <div className="stage-number-badge">2</div>
                <div className="stage-step-content">
                  <span className="stage-step-title">Stage 2: Detailed Candidate Onboarding</span>
                  <p className="stage-step-desc">
                    Physical measurements (height, weight, chest), medical fitness declaration, sports/extracurricular credentials, and automated Chest Number bib allocation.
                  </p>
                </div>
              </div>

              <div className="stage-step-row">
                <div className="stage-number-badge">3</div>
                <div className="stage-step-content">
                  <span className="stage-step-title">Stage 3: Selection Day Ground Trials</span>
                  <p className="stage-step-desc">
                    Physical trials (Round 1: Endurance Run, Pushups, Shuttle), General Knowledge/Aptitude written test (Round 2), and Officer interview (Round 3) on Assam University Ground.
                  </p>
                </div>
              </div>

              <div className="stage-step-row">
                <div className="stage-number-badge">4</div>
                <div className="stage-step-content">
                  <span className="stage-step-title">Stage 4: Composite Merit Assessment</span>
                  <p className="stage-step-desc">
                    Automated compilation of weighted scores, wing-wise merit rank calculation, and publication of the provisional selection merit list on the digital notice board.
                  </p>
                </div>
              </div>

              <div className="stage-step-row">
                <div className="stage-number-badge">5</div>
                <div className="stage-step-content">
                  <span className="stage-step-title">Stage 5: Central Directory Induction</span>
                  <p className="stage-step-desc">
                    Physical document verification, DG NCC national portal record synchronisation, and official commissioning into the Central Cadet Directory as an enrolled 1st-Year NCC Cadet.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}

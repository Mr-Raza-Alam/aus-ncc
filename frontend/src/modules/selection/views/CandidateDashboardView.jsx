import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import CandidateNavbar from '../../../components/Navbar/CandidateNavbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateDashboardView.css';

export default function CandidateDashboardView() {
  const navigate = useNavigate();
  const location = useLocation();
  const [flashMessage, setFlashMessage] = useState(location.state?.flashMessage || '');
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Regimental verification state
  const [regimentalInput, setRegimentalInput] = useState('');
  const [submittingReg, setSubmittingReg] = useState(false);
  const [regSuccessMessage, setRegSuccessMessage] = useState('');
  const [regErrorMessage, setRegErrorMessage] = useState('');

  const loadProfile = async () => {
    try {
      setLoading(true);
      const res = await selectionApi.getCandidateProfile();
      if (res.success && res.data) {
        setProfileData(res.data);
      }
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('aus_ncc_candidate_token');
        navigate('/selection/login');
      } else {
        setError('Failed to load candidate profile. Please refresh.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('aus_ncc_candidate_token');
    if (!token) {
      navigate('/selection/login');
      return;
    }
    loadProfile();
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('aus_ncc_candidate_token');
    localStorage.removeItem('aus_ncc_candidate');
    navigate('/selection/login');
  };

  const handleRegimentalSubmit = async (e) => {
    e.preventDefault();
    setRegErrorMessage('');
    setRegSuccessMessage('');

    if (!regimentalInput.trim()) {
      setRegErrorMessage('Please enter your permanent Regimental Number.');
      return;
    }

    try {
      setSubmittingReg(true);
      const res = await selectionApi.submitRegimentalNo(regimentalInput.trim());
      if (res.success) {
        setRegSuccessMessage(
          res.message || 'Enrollment activated! You are officially enrolled in Central Cadet Directory Slot 1!'
        );
        // Refresh profile
        await loadProfile();
      }
    } catch (err) {
      setRegErrorMessage(
        err.response?.data?.message || 'Verification failed. Please check the regimental number.'
      );
    } finally {
      setSubmittingReg(false);
    }
  };

  if (loading) {
    return (
      <div className="candidate-dashboard-page">
        <CandidateNavbar />
        <div className="candidate-dash-loading">
          <div className="dash-spinner"></div>
          <p>Loading candidate records &amp; scorecards...</p>
        </div>
        <Footer />
      </div>
    );
  }

  const applicant = profileData?.applicant;
  const settings = profileData?.settings;
  const isEnrolled = applicant?.status === 'enrolled';
  const isSelected = applicant?.status === 'selected' || isEnrolled;
  const isWaitingList = applicant?.status === 'waiting_list';
  const isDisqualified = applicant?.status === 'disqualified';

  const getDignifiedStatusLabel = (status) => {
    switch (status) {
      case 'enrolled':
        return 'Inducted Cadet';
      case 'selected':
        return 'Selected in Merit List';
      case 'waiting_list':
        return 'Waiting List (Standby)';
      case 'disqualified':
        return 'Participation Acknowledged';
      case 'onboarded':
        return 'Onboarding Complete';
      default:
        return 'Registered';
    }
  };

  return (
    <div className="candidate-dashboard-page">
      <CandidateNavbar candidate={applicant} onLogout={handleLogout} />

      <main className="candidate-dash-main">
        <div className="candidate-dash-container">
          {flashMessage && (
            <div
              className="alert-banner success"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <span>{flashMessage}</span>
              <button
                type="button"
                onClick={() => setFlashMessage('')}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  color: 'inherit',
                }}
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          )}
          {error && <div className="alert-banner error">{error}</div>}

          {/* Hero Chest Bib & Identity Card */}
          <section className="dash-card candidate-hero-card">
            <div className="chest-bib-box">
              <div className="chest-bib-label">CHEST NO.</div>
              <div className="chest-bib-number">{applicant?.chestNo || 'PENDING'}</div>
              <div className="chest-bib-sub">AU TRIAL GROUND</div>
            </div>

            <div className="hero-details-container">
              <div className="hero-name-row">
                <div>
                  <h1 className="hero-candidate-name">{applicant?.name}</h1>
                  <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
                    Assam University Silchar • 2026–2027 Cadet Intake
                  </span>
                </div>
                <span className={`status-badge-pill ${applicant?.status}`}>
                  {getDignifiedStatusLabel(applicant?.status)}
                </span>
              </div>

              <div className="hero-details-grid">
                <div className="identity-item">
                  <span className="label">Admission / Roll No</span>
                  <strong className="value">{applicant?.admissionNo}</strong>
                </div>
                <div className="identity-item">
                  <span className="label">Academic Department</span>
                  <strong className="value">{applicant?.department}</strong>
                </div>
                <div className="identity-item">
                  <span className="label">Gender</span>
                  <strong className="value">
                    {applicant?.gender === 'F' || applicant?.wing === 'SW' ? 'Female' : 'Male'}
                  </strong>
                </div>
                <div className="identity-item">
                  <span className="label">Blood Group</span>
                  <strong className="value">{applicant?.bloodGroup || '—'}</strong>
                </div>
              </div>
            </div>
          </section>

          {/* Live Status Callout Banner */}
          <section className={`dash-callout-banner ${applicant?.status}`}>
            {isEnrolled && (
              <div className="callout-content">
                <div className="callout-icon">🎖️</div>
                <div>
                  <h3 style={{ color: 'var(--gold, #ffc107)' }}>
                    OFFICIALLY INDUCTED INTO 3 ASSAM BN NCC!
                  </h3>
                  <p style={{ color: '#ffffff' }}>
                    Cadet <strong>{applicant?.name}</strong>, your verification is complete.
                    Permanent Regimental Number: <strong>{applicant?.regimentalNo}</strong>.
                    You are officially inducted into the{' '}
                    <strong>
                      Central Cadet Directory (Slot 1: 1st Year Cadet • Batch {settings?.cadetBatch || '2026–2029'})
                    </strong>
                    . Report to the NCC Office for official uniform measurement and kit issuance.
                  </p>
                  <div style={{ marginTop: '12px' }}>
                    <Link to="/login?unit=3AB" className="btn-gateway-gold">
                      🚀 Proceed to Official Cadet Portal →
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {applicant?.status === 'selected' && !isEnrolled && (
              <div className="callout-content">
                <div className="callout-icon">🏆</div>
                <div>
                  <h3>CONGRATULATIONS! SELECTED IN MERIT LIST</h3>
                  <p>
                    You have qualified through all selection trials for 3 Assam Battalion NCC!
                    Please follow the 5-step handshake below: download the official enrollment form,
                    obtain medical fitness sign, submit your physical dossier to SUO at the NCC office,
                    register on the DG NCC portal, and enter your permanent Regimental Number.
                  </p>
                </div>
              </div>
            )}

            {isWaitingList && (
              <div className="callout-content">
                <div className="callout-icon">⏳</div>
                <div>
                  <h3>WAITING LIST (WL) — STANDBY ALLOCATION</h3>
                  <p>
                    You are currently placed on the Waiting List in order of merit. If any selected candidate does not submit
                    medical fitness or complete DG NCC enrollment within the deadline, vacant seats will be allotted to the
                    waiting list roster.
                  </p>
                </div>
              </div>
            )}

            {isDisqualified && (
              <div className="callout-content">
                <div className="callout-icon">🎖️</div>
                <div>
                  <h3>PARTICIPATION ACKNOWLEDGED • ELIGIBLE FOR NEXT INTAKE</h3>
                  <p>
                    We commend your courage, discipline, and spirited participation on Assam University ground during the selection trials.
                    You have demonstrated exemplary commitment. We look forward to welcoming you in our upcoming enrollment intake.
                  </p>
                </div>
              </div>
            )}

            {applicant?.status === 'onboarded' && (
              <div className="callout-content">
                <div className="callout-icon">🎯</div>
                <div>
                  <h3>ONBOARDING COMPLETE • SELECTION DAY TRIAL</h3>
                  <p>
                    Your assigned Chest Number is <strong>{applicant?.chestNo}</strong>.
                    All selection evaluations (Physical Test, Written Assessment, Interview) are conducted on Assam University Ground.
                    Keep your Student ID card and sports attire ready.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Selection Scoreboard */}
          <section className="dash-card">
            <div className="card-header-styled">
              <h2>Selection Evaluation Summary</h2>
              <span className="card-badge">Assam University Ground</span>
            </div>

            <div className="scoreboard-grid">
              <div className="score-block">
                <div className="score-round-title">Round 1: Physical Evaluation</div>
                <div className="score-value-big">
                  {applicant?.r1Physical?.totalScore ?? '—'}
                  <span className="score-unit">pts</span>
                </div>
                <div className="score-breakdown">
                  <div>Status: <strong>{applicant?.r1Physical?.attended ? 'Completed' : 'Pending'}</strong></div>
                  <div>Activities: All Physical Tasks Evaluated</div>
                </div>
              </div>

              <div className="score-block">
                <div className="score-round-title">Round 2: Written Assessment</div>
                <div className="score-value-big">
                  {applicant?.r2Written?.attended ? applicant?.r2Written?.marks : '—'}
                  <span className="score-unit">/ {settings?.r2MaxMarks || 50}</span>
                </div>
                <div className="score-breakdown">
                  <div>Status: <strong>{applicant?.r2Written?.attended ? 'Paper Evaluated' : 'Pending'}</strong></div>
                  <div>Paper: General Awareness &amp; NCC Knowledge</div>
                </div>
              </div>

              <div className="score-block">
                <div className="score-round-title">Round 3: Interview</div>
                <div className="score-value-big">
                  {applicant?.r3Interview?.attended ? applicant?.r3Interview?.marks : '—'}
                  <span className="score-unit">/ {settings?.r3MaxMarks || 50}</span>
                </div>
                <div className="score-breakdown">
                  <div>Status: <strong>{applicant?.r3Interview?.attended ? 'Interview Conducted' : 'Pending'}</strong></div>
                  <div>Assessment: Officer Bearing &amp; Personality</div>
                </div>
              </div>

              <div className="score-block total-score-block">
                <div className="score-round-title">Total Merit Score</div>
                <div className="score-value-big highlight">
                  {applicant?.totalMeritScore ?? 0}
                  <span className="score-unit">total</span>
                </div>
                <div className="score-breakdown">
                  <div>Consolidated Selection Score</div>
                  <div>
                    Merit Status:{' '}
                    <strong>
                      {applicant?.status === 'selected' || isEnrolled
                        ? 'Selected in Merit List'
                        : isWaitingList
                        ? 'Waiting List'
                        : isDisqualified
                        ? 'Participation Acknowledged'
                        : 'In Progress'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Stage 5 Handshake & Graduation Console */}
          {isSelected && (
            <section className="dash-card handshake-card">
              <div className="card-header-styled">
                <h2>Stage 5: Official Enrollment &amp; DG NCC Handshake</h2>
                <span className="card-badge highlight">Required for Active Induction</span>
              </div>

              <div className="handshake-timeline">
                {/* Step 1: Download Form */}
                <div className="timeline-step">
                  <div className="step-number">1</div>
                  <div className="step-details">
                    <h4>Download Official Enrollment &amp; Medical Form</h4>
                    <p>
                      Download the recruitment dossier. Fill your details, obtain signature and seal from a Government/University Medical Officer, and University Dean/HOD.
                    </p>
                    {settings?.enrollmentFormUrl ? (
                      <a
                        href={settings.enrollmentFormUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-download-form"
                      >
                        📥 Download Enrollment &amp; Medical PDF Form
                      </a>
                    ) : (
                      <div className="empty-form-note">
                        Form is being uploaded by the NCC office. Please check back shortly.
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 2: Physical Verification by SUO */}
                <div className="timeline-step">
                  <div className="step-number">2</div>
                  <div className="step-details">
                    <h4>Submit Physical Dossier to SUO at NCC Office</h4>
                    <p>
                      Submit the signed original physical form and medical fitness certificate to the Senior Under Officer (SUO) or senior cadets at the AUS NCC Office.
                    </p>
                    <div className="verification-status-pill">
                      {applicant?.physicalFormSubmittedToSUO ? (
                        <span className="status-confirmed">
                          ✓ Physical Form Received by SUO at NCC Office on{' '}
                          {new Date(applicant.physicalFormSubmittedAt).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="status-pending">
                          ⏳ Pending Submission to Senior Cadets at NCC Office
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Step 3: Battalion Forwarding */}
                <div className="timeline-step">
                  <div className="step-number">3</div>
                  <div className="step-details">
                    <h4>Battalion HQ Dossier Clearance</h4>
                    <p>
                      AUS-NCC administration submits consolidated candidate dossiers to 3 Assam Battalion NCC HQ, Silchar.
                    </p>
                    <div className="verification-status-pill">
                      {applicant?.physicalFormForwardedToUnit ? (
                        <span className="status-confirmed">
                          ✓ Dossier Forwarded to 3 Assam Bn HQ on{' '}
                          {new Date(applicant.physicalFormForwardedAt).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="status-pending">
                          ⏳ Battalion Submission Processing by AUS-NCC Office
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Step 4: DG NCC National Portal Pre-Flight */}
                <div className="timeline-step">
                  <div className="step-number">4</div>
                  <div className="step-details">
                    <h4>DG NCC Online Enrollment Portal (Pre-Flight Checklist)</h4>
                    <div className="preflight-box">
                      <strong>Pre-Flight Checklist before clicking:</strong>
                      <ul>
                        <li>Aadhaar Card and Student ID ready on hand.</li>
                        <li>
                          Bank Account Passbook / IFSC code ready (required for annual Cadet Uniform &amp; Refreshment Allowance).
                        </li>
                        <li>
                          Under &quot;Unit&quot;, select: <strong>3 Assam Battalion NCC, Silchar</strong> (Assam University).
                        </li>
                      </ul>
                    </div>
                    <a
                      href={settings?.nationalPortalUrl || 'https://nccauto.gov.in/enrolment'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-national-portal"
                    >
                      Open DG NCC National Portal (nccauto.gov.in) ↗
                    </a>
                  </div>
                </div>

                {/* Step 5: Regimental Number Verification */}
                <div className="timeline-step highlight-step">
                  <div className="step-number">5</div>
                  <div className="step-details">
                    <h4>Activate Enrollment (Enter Permanent Regimental Number)</h4>
                    <p>
                      Once DG NCC approves your online form, you will receive an official email confirmation containing your permanent Regimental Number (e.g. <code>AS26SDA102938</code>). Enter it below to graduate into the Central Cadet Directory Slot 1!
                    </p>

                    {isEnrolled ? (
                      <div className="enrolled-success-box">
                        <div className="enrolled-badge">✓ ACTIVE 1ST YEAR CADET INDUCTED</div>
                        <p style={{ margin: '0 0 6px' }}>
                          Permanent Regimental Number: <strong>{applicant?.regimentalNo}</strong> • Batch:{' '}
                          <strong>{settings?.cadetBatch || '2026–2029'}</strong>
                        </p>
                        <p className="enrolled-timestamp">
                          Enrolled on {new Date(applicant.enrolledAt).toLocaleString()}
                        </p>
                        <div style={{ marginTop: '16px' }}>
                          <Link to="/login?unit=3AB" className="btn-gateway-gold">
                            🚀 Proceed to Official Cadet Portal →
                          </Link>
                          <p style={{ fontSize: '0.82rem', color: '#15803d', marginTop: '8px' }}>
                            Your official cadet account is active. Log in with your Regimental Number or email and your Date of Birth (DDMMYYYY) password.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleRegimentalSubmit} className="regimental-verify-form">
                        {regSuccessMessage && (
                          <div className="alert-banner success">{regSuccessMessage}</div>
                        )}
                        {regErrorMessage && (
                          <div className="alert-banner error">{regErrorMessage}</div>
                        )}

                        <div className="reg-input-group">
                          <input
                            type="text"
                            placeholder="e.g. AS26SDA102938"
                            value={regimentalInput}
                            onChange={(e) => setRegimentalInput(e.target.value.toUpperCase())}
                            required
                          />
                          <button
                            type="submit"
                            className="btn-military-primary"
                            style={{ width: 'auto', padding: '10px 20px', margin: 0 }}
                            disabled={submittingReg}
                          >
                            {submittingReg ? 'Verifying & Activating...' : 'Verify & Activate Cadet Record'}
                          </button>
                        </div>
                        <span className="field-hint">
                          Submitting will activate your 1st-year cadet account with your DOB initial password.
                        </span>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

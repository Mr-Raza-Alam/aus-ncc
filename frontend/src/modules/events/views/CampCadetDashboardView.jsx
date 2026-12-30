import { useState, useEffect, useCallback } from 'react';
import { eventsApi } from '../services/eventsApi';
import { useAuth } from '../../../shared/auth/AuthContext';
import { formatDateIST, formatDateTimeIST } from '../../../shared/utils/dateTime';
import './CampAdminDashboardView.css';

const CAMP_TYPES = [
  { value: 'ANNUAL_TRAINING', label: 'Annual Training (ATC / CATC)' },
  { value: 'CENTRALLY_ORGANISED', label: 'Centrally Organised (TSC / EBSB / RDC / NIC)' },
  { value: 'ATTACHMENT', label: 'Army Attachment (IMA / OTA / Military Hospital)' },
  { value: 'ADVENTURE', label: 'Adventure (Trekking / Paragliding / Mountaineering)' },
  { value: 'INTERNATIONAL', label: 'Youth Exchange Programme (YEP)' },
  { value: 'SOCIAL_SERVICE', label: 'Social Outreach / Convocation Guard Duty' },
];

function campTypeBadge(type) {
  const map = {
    ANNUAL_TRAINING: { label: 'ATC / CATC', cls: 'badge-blue' },
    CENTRALLY_ORGANISED: { label: 'National / NIC', cls: 'badge-purple' },
    ATTACHMENT: { label: 'Army Attach.', cls: 'badge-navy' },
    ADVENTURE: { label: 'Adventure', cls: 'badge-gold' },
    INTERNATIONAL: { label: 'YEP', cls: 'badge-green' },
    SOCIAL_SERVICE: { label: 'Social / Duty', cls: 'badge-gray' },
  };
  const b = map[type] || { label: type || 'Camp', cls: 'badge-gray' };
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

function formatDate(d) {
  return formatDateIST(d, '—');
}

export default function CampCadetDashboardView({ onBanner = () => {} }) {
  const { user } = useAuth();
  const is62AB = (user?.unit || '3AB') === '62AB';
  const [notices, setNotices] = useState([]);
  const [myClaims, setMyClaims] = useState([]);
  const [loading, setLoading] = useState(true);

  // Application Modal (Express Interest)
  const [applyingNotice, setApplyingNotice] = useState(null);
  const [specialSkills, setSpecialSkills] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  // Pre-Portal Past Camp Claim Modal (5 fields for mid-tenure 2nd & 3rd yr cadets)
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimForm, setClaimForm] = useState({
    campName: '',
    datesRange: '',
    location: '',
    achievements: '',
    experience: '',
  });
  const [submittingClaim, setSubmittingClaim] = useState(false);

  // Post-Camp Feedback Modal (2 fields permanent for portal-attended camps)
  const [feedbackNotice, setFeedbackNotice] = useState(null);
  const [feedbackForm, setFeedbackForm] = useState({
    experience: '',
    achievements: '',
  });
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Check 1st Year Status
  const isFirstYear = String(user?.year) === '1' || user?.year === 1;

  const loadData = useCallback(async () => {
    // 1st year cadets don't need to load camp vacancies or claims
    if (isFirstYear) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [noticesRes, claimsRes] = await Promise.all([
        eventsApi.getNotices({ status: 'all' }),
        eventsApi.getClaims('all'),
      ]);

      setNotices(noticesRes.data || []);
      // Filter claims belonging to this cadet
      const allClaims = claimsRes.data || [];
      const userClaims = allClaims.filter(
        (c) => String(c.cadetId) === String(user?._id) || c.regimentalNo === user?.regimentalNo
      );
      setMyClaims(userClaims);
    } catch (err) {
      console.error('Failed to load cadet camp data:', err);
    } finally {
      setLoading(false);
    }
  }, [user?._id, user?.regimentalNo, isFirstYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handlers
  const handleApply = async (e) => {
    e.preventDefault();
    if (!applyingNotice) return;
    setSubmittingApp(true);
    try {
      await eventsApi.applyForCamp(applyingNotice._id, { specialSkills });
      onBanner('success', 'Your expression of interest for this camp has been submitted to Admin!');
      setApplyingNotice(null);
      setSpecialSkills('');
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleClaimSubmit = async (e) => {
    e.preventDefault();
    if (!claimForm.campName?.trim()) {
      onBanner('error', 'Please enter the Camp Name.');
      return;
    }
    setSubmittingClaim(true);
    try {
      await eventsApi.claimPastCamp({
        campName: claimForm.campName.trim(),
        datesRange: claimForm.datesRange.trim(),
        location: claimForm.location.trim() || 'Silchar',
        achievements: claimForm.achievements.trim(),
        experience: claimForm.experience.trim(),
        campType: 'ANNUAL_TRAINING',
        yearAttended: new Date().getFullYear() - 1,
      });
      onBanner('success', 'Past camp details submitted! Admin will verify and update your B/C exam eligibility.');
      setShowClaimModal(false);
      setClaimForm({
        campName: '',
        datesRange: '',
        location: '',
        achievements: '',
        experience: '',
      });
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!feedbackNotice) return;
    if (!feedbackForm.experience?.trim()) {
      onBanner('error', 'Please write a brief summary of your camp experience.');
      return;
    }
    setSubmittingFeedback(true);
    try {
      await eventsApi.submitPostCampFeedback(feedbackNotice._id, {
        experience: feedbackForm.experience.trim(),
        achievements: feedbackForm.achievements.trim(),
      });
      onBanner('success', 'Camp experience and achievements submitted for officer verification!');
      setFeedbackNotice(null);
      setFeedbackForm({ experience: '', achievements: '' });
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  // ═════════════════════════════════════════════════════════════════════════════
  // 1ST-YEAR CADET INDUCTION VIEW (Positive guidance, no confusing warnings)
  // ═════════════════════════════════════════════════════════════════════════════
  if (isFirstYear) {
    return (
      <div className="camp-dashboard">
        <div className="camp-header">
          <div className="camp-title-wrap">
            <h1 className="camp-main-heading">Path to Camp Eligibility &amp; Institutional Training</h1>
            <p className="camp-sub-heading">
              Welcome to Assam University NCC! Learn the official training roadmap and build your eligibility for 2nd Year ATC / CATC camps.
            </p>
          </div>
        </div>

        {/* Motivational Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
            color: '#ffffff',
            borderRadius: 12,
            padding: '24px 28px',
            marginBottom: 24,
            boxShadow: '0 4px 14px rgba(26, 35, 126, 0.15)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 }}>
            <span style={{ fontSize: '2rem' }}>🇮🇳</span>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#ffffff' }}>
                Welcome, 1st-Year Cadet! Your NCC Journey Has Just Begun
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.88rem', opacity: 0.9 }}>
                Official camp attending eligibility officially begins in your <strong>2nd Year</strong> as per DG NCC training regulations.
              </p>
            </div>
          </div>
          <p style={{ fontSize: '0.85rem', lineHeight: 1.6, margin: '12px 0 0', opacity: 0.95 }}>
            In your first year, the primary objective is mastering the basics: regular institutional parades, drill practice, turnout discipline, and weapon handling. Stay consistent and maintain above <strong>75% parade attendance</strong> to become first in line for 2nd-Year Combined Annual Training Camps (CATC / ATC)!
          </p>
        </div>

        {/* Roadmap Cards */}
        <div style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy, #1a237e)', marginBottom: 14 }}>
            🎯 3-Year AUS-NCC Training Roadmap
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            {/* Step 1 */}
            <div
              style={{
                background: '#ffffff',
                border: '2px solid #2563eb',
                borderRadius: 8,
                padding: '20px',
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Step 1 • Current Stage
                </span>
                <span className="badge badge-blue">1st Year (Active)</span>
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 8px', color: '#1e293b' }}>
                Institutional Grounding &amp; Drill Foundation
              </h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
                <li>Attend all weekend university parades (75%+ required).</li>
                <li>Master Foot Drill, Salute with hand, and Squad Turning.</li>
                <li>Learn basic weapon safety (.22 Deluxe rifle) and Range protocol.</li>
                <li>Study common syllabus: Military History, National Integration, Civil Defense.</li>
              </ul>
            </div>

            {/* Step 2 */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                padding: '20px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Step 2 • Next Year
                </span>
                <span className="badge badge-gold">2nd Year (Eligibility)</span>
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 8px', color: '#1e293b' }}>
                Camp Eligibility &amp; B-Certificate Exam
              </h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
                <li>Eligible for 10-12 days Combined Annual Training Camp (CATC / ATC).</li>
                <li>Opportunity for Army Attachment &amp; Pre-TSC / EBSB trials.</li>
                <li>Complete mandatory camp requirement for B-Certificate Board Examination.</li>
                <li>Compete for Best Cadet, Firing &amp; Drill Medals.</li>
              </ul>
            </div>

            {/* Step 3 */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                padding: '20px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Step 3 • Final Year
                </span>
                <span className="badge badge-navy">3rd Year (Leadership)</span>
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 8px', color: '#1e293b' }}>
                National Camps &amp; C-Certificate
              </h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
                <li>Represent Directorate at National Camps (RDC New Delhi, EBSB, TSC).</li>
                <li>Senior Rank Appointments: Senior Under Officer (SUO) &amp; Under Officer (UO).</li>
                <li>Appear for C-Certificate Exam (direct entry to SSB Indian Army / Armed Forces).</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Action Guidance Card */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#1a237e' }}>
            📌 Advice from SUO &amp; Associate NCC Officer (CTO Sir)
          </h3>
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569', lineHeight: 1.6 }}>
            "Dear 1st-Year Cadets, do not worry about missing camps right now. Battalion training orders require recruit cadets to complete at least one academic year of parade grounding before attending field camps. Stay punctual on parade mornings, keep your uniform crisp, and maintain high attendance. Your dedication today will decide your selection for elite camps next year!"
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <span className="badge badge-green">✓ No Action Required for Camp Notices</span>
            <span className="badge badge-blue">✓ Focus on Institutional Parades</span>
          </div>
        </div>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // 2ND & 3RD YEAR CADET CAMP CONSOLE
  // ═════════════════════════════════════════════════════════════════════════════
  const verifiedCamps = myClaims.filter((c) => c.verificationStatus === 'verified');
  const hasVerifiedCamp = verifiedCamps.length > 0;

  return (
    <div className="camp-dashboard">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="camp-header">
        <div className="camp-title-wrap">
          <h1 className="camp-main-heading">My Camps &amp; Activity Opportunities</h1>
          <p className="camp-sub-heading">
            Discover upcoming camp circulars, express interest for nomination, and track your mandatory B &amp; C Certificate camp eligibility.
          </p>
        </div>

        <button className="btn-secondary" onClick={() => setShowClaimModal(true)}>
          ➕ Log Past Camp (Pre-Portal)
        </button>
      </div>

      {/* ── Status Cards Grid ──────────────────────────────────────────────── */}
      <div className="camp-metrics-grid">
        <div className="camp-metric-card">
          <span className="camp-metric-label">B / C Exam Camp Rule</span>
          <span
            className="camp-metric-value"
            style={{ fontSize: '1.25rem', color: hasVerifiedCamp ? '#15803d' : '#b91c1c' }}
          >
            {hasVerifiedCamp ? '🟢 FULFILLED' : '🔴 PENDING CAMP'}
          </span>
          <span className="camp-metric-sub">
            {hasVerifiedCamp
              ? `Verified: ${verifiedCamps[0].campName}`
              : 'Must attend at least 1 camp before exam'}
          </span>
        </div>

        <div className="camp-metric-card">
          <span className="camp-metric-label">Verified Camps Completed</span>
          <span className="camp-metric-value">{verifiedCamps.length}</span>
          <span className="camp-metric-sub">Official records in your profile</span>
        </div>

        <div className="camp-metric-card">
          <span className="camp-metric-label">Pending Verifications</span>
          <span className="camp-metric-value" style={{ color: '#b45309' }}>
            {myClaims.filter((c) => c.verificationStatus === 'pending').length}
          </span>
          <span className="camp-metric-sub">Awaiting officer confirmation</span>
        </div>

        <div className="camp-metric-card">
          <span className="camp-metric-label">Medals &amp; Honors</span>
          <span className="camp-metric-value" style={{ color: '#b45309' }}>
            {verifiedCamps.filter((c) => c.achievements).length}
          </span>
          <span className="camp-metric-sub">On AUS-NCC Roll of Honour</span>
        </div>
      </div>

      {/* ── Section A: Active Camp Vacancies ───────────────────────────────── */}
      <div style={{ marginTop: 28, marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: 0 }}>
              📢 Upcoming Official Camps (Open for Nomination)
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '2px 0 0' }}>
              Direct circulars from 3 Assam Bn NCC &amp; Directorate. Express interest before the application deadline.
            </p>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
            Loading available camps…
          </div>
        ) : notices.length === 0 ? (
          <div className="camp-empty-state">
            <div className="camp-empty-icon">⛺</div>
            <div className="camp-empty-text">No active camp circulars right now</div>
            <div className="camp-empty-sub">
              New camp announcements from the Unit will be broadcast here automatically.
            </div>
          </div>
        ) : (
          <div className="camp-cards-list">
            {notices.map((n) => {
              // Check if current cadet applied
              const myApp = (n.applicants || []).find(
                (a) => String(a.cadetId) === String(user?._id) || a.regimentalNo === user?.regimentalNo
              );

              return (
                <div key={n._id} className="camp-notice-card">
                  <div className="camp-card-top">
                    {campTypeBadge(n.campType)}
                    {myApp ? (
                      myApp.status === 'nominated' ? (
                        <span className="badge badge-green">🎖️ Nominated (Selected)</span>
                      ) : myApp.status === 'standby' ? (
                        <span className="badge badge-gold">📋 On Standby</span>
                      ) : myApp.status === 'attended' ? (
                        <span className="badge badge-navy">✅ Camp Attended</span>
                      ) : (
                        <span className="badge badge-blue">⏳ Applied (Under Review)</span>
                      )
                    ) : n.votingOpen ? (
                      <span className="badge badge-green">Voting Open</span>
                    ) : (
                      <span className="badge badge-gray">Voting Closed</span>
                    )}
                  </div>

                  <h3 className="camp-card-title">{n.title}</h3>

                  <div className="camp-card-meta">
                    <div className="camp-meta-row">
                      <span>📍</span>
                      <strong>{n.location}</strong>
                    </div>
                    <div className="camp-meta-row">
                      <span>📅</span>
                      <span>
                        {formatDate(n.startDate)} – {formatDate(n.endDate)} ({n.durationDays} Days)
                      </span>
                    </div>
                    <div className="camp-meta-row">
                      <span>🎯</span>
                      <div className="camp-vacancies-badge-wrap">
                        {is62AB ? (
                          <span className="camp-vacancy-chip" style={{ background: '#f1f5f9', color: '#334155' }}>
                            Vacancies: {Number(n.vacancies?.total) || ((Number(n.vacancies?.sd) || 0) + (Number(n.vacancies?.sw) || 0))}
                          </span>
                        ) : (
                          <>
                            <span className="camp-vacancy-chip">SD: {n.vacancies?.sd || 0}</span>
                            <span className="camp-vacancy-chip" style={{ background: '#fce7f3', color: '#9d174d' }}>
                              SW: {n.vacancies?.sw || 0}
                            </span>
                            <span className="camp-vacancy-chip" style={{ background: '#f1f5f9', color: '#334155' }}>
                              Total: {n.vacancies?.total || 0}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {(n.votingDeadline || n.applicationDeadline) && (
                      <div className="camp-meta-row" style={{ fontSize: '0.78rem', color: '#b45309' }}>
                        <span>Closing:</span>
                        <strong>
                          {n.votingDeadline
                            ? formatDateTimeIST(n.votingDeadline)
                            : formatDate(n.applicationDeadline)}
                        </strong>
                      </div>
                    )}
                  </div>

                  {n.instructions && (
                    <div
                      style={{
                        fontSize: '0.78rem',
                        color: '#64748b',
                        background: '#f8fafc',
                        padding: '6px 10px',
                        borderRadius: 4,
                      }}
                    >
                      ℹ️ {n.instructions}
                    </div>
                  )}

                  <div className="camp-card-actions">
                    {!myApp ? (
                      n.votingOpen && n.status === 'published' ? (
                        <button
                          className="btn-primary"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => setApplyingNotice(n)}
                        >
                          Express Interest &amp; Vote
                        </button>
                      ) : (
                        <div style={{ fontSize: '0.8rem', color: '#64748b', textAlign: 'center', width: '100%', padding: '8px', background: '#f8fafc', borderRadius: 6 }}>
                          Voting is not open right now
                        </div>
                      )
                    ) : myApp.status === 'nominated' && !myApp.feedback?.attended ? (
                      <button
                        className="btn-secondary"
                        style={{ width: '100%', justifyContent: 'center' }}
                        onClick={() => {
                          setFeedbackNotice(n);
                          setFeedbackForm({
                            experience: '',
                            achievements: '',
                          });
                        }}
                      >
                        📝 Submit Post-Camp Experience &amp; Medals
                      </button>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#64748b', textAlign: 'center', width: '100%' }}>
                        Application logged on {formatDate(myApp.appliedAt)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Section B: My Camp Record & History ────────────────────────────── */}
      <div style={{ marginTop: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: 0 }}>
              My Camp Records
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '2px 0 0' }}>
              Permanent record of all camps attended, key achievements, and reflections during your NCC tenure.
            </p>
          </div>
        </div>

        {myClaims.length === 0 ? (
          <div className="camp-empty-state">
            <div className="camp-empty-icon">📁</div>
            <div className="camp-empty-text">No camp records logged yet</div>
            <div className="camp-empty-sub">
              If you attended a camp previously (e.g. CATC-2024 or 2025), click "Log Past Camp (Pre-Portal)" above to record it.
            </div>
          </div>
        ) : (
          <div className="camp-table-wrapper">
            <table className="camp-table">
              <thead>
                <tr>
                  <th>Camp Name</th>
                  <th>Dates / Duration</th>
                  <th>Location</th>
                  <th>Achievements / Medals</th>
                  <th>Experience / Reflection</th>
                  <th>Verification Status</th>
                </tr>
              </thead>
              <tbody>
                {myClaims.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <strong>{c.campName}</strong>
                    </td>
                    <td>
                      <span className="badge badge-navy">
                        {c.datesRange || (c.yearAttended ? String(c.yearAttended) : '—')}
                      </span>
                    </td>
                    <td>{c.location || 'Silchar'}</td>
                    <td>
                      {c.achievements ? (
                        <span className="badge badge-gold">🏆 {c.achievements}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td style={{ maxWidth: 280, fontSize: '0.82rem', color: '#475569' }}>
                      {c.experience ? (
                        <span>{c.experience}</span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>— None recorded</span>
                      )}
                    </td>
                    <td>
                      {c.verificationStatus === 'verified' && (
                        <span className="badge badge-green">✓ Verified by Officer</span>
                      )}
                      {c.verificationStatus === 'pending' && (
                        <span className="badge badge-gold">⏳ Pending Review</span>
                      )}
                      {c.verificationStatus === 'rejected' && (
                        <span className="badge badge-red">✕ Rejected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── MODAL 1: EXPRESS INTEREST / APPLY ──────────────────────────────── */}
      {applyingNotice && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setApplyingNotice(null)}>
          <div className="modal-box">
            <div className="modal-header">
              <h3 className="modal-title">✋ Apply for Nomination: {applyingNotice.title}</h3>
              <button className="modal-close-btn" onClick={() => setApplyingNotice(null)}>✕</button>
            </div>

            <form onSubmit={handleApply}>
              <div className="modal-body">
                <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: 0 }}>
                  You are expressing interest for <strong>{applyingNotice.title}</strong> held at{' '}
                  <strong>{applyingNotice.location}</strong> from <strong>{formatDate(applyingNotice.startDate)}</strong>{' '}
                  to <strong>{formatDate(applyingNotice.endDate)}</strong>.
                </p>

                <div className="form-group">
                  <label className="form-label">Special Aptitudes / Strengths (Optional)</label>
                  <textarea
                    rows="3"
                    className="form-textarea"
                    placeholder="e.g. Experienced in .22 Firing, State-level Dancer/Singer for Cultural, Guard of Honour turnout…"
                    value={specialSkills}
                    onChange={(e) => setSpecialSkills(e.target.value)}
                  />
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    Admin will review your parade drill attendance % along with this information for final selection.
                  </span>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setApplyingNotice(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submittingApp}>
                  {submittingApp ? 'Submitting…' : '✓ Confirm Expression of Interest'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: LOG PAST CAMP RECORD (PRE-PORTAL 5-FIELDS) ──────────────── */}
      {showClaimModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowClaimModal(false)}>
          <div className="modal-box">
            <div className="modal-header">
              <h3 className="modal-title">➕ Self-Declare Past Camp (Pre-Portal Record)</h3>
              <button className="modal-close-btn" onClick={() => setShowClaimModal(false)}>✕</button>
            </div>

            <form onSubmit={handleClaimSubmit}>
              <div className="modal-body">
                <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 0 }}>
                  For existing 2nd &amp; 3rd year cadets who completed camps before this portal went live. Once verified by your CTO / SUO, your mandatory B/C exam camp requirement will be marked fulfilled.
                </p>

                {/* 1. Camp Name */}
                <div className="form-group">
                  <label className="form-label">1. Camp's Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. CATC-XI Srikona / Pre-RDC Silchar / EBSB Tezpur"
                    value={claimForm.campName}
                    onChange={(e) => setClaimForm({ ...claimForm, campName: e.target.value })}
                    required
                  />
                </div>

                {/* 2. Duration / Dates */}
                <div className="form-group">
                  <label className="form-label">2. Duration / Dates *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 12/10/2024 to 22/10/2024 (10 Days)"
                    value={claimForm.datesRange}
                    onChange={(e) => setClaimForm({ ...claimForm, datesRange: e.target.value })}
                    required
                  />
                </div>

                {/* 3. Location */}
                <div className="form-group">
                  <label className="form-label">3. Location *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Srikona, Tezpur, Silchar, Guwahati"
                    value={claimForm.location}
                    onChange={(e) => setClaimForm({ ...claimForm, location: e.target.value })}
                    required
                  />
                </div>

                {/* 4. Achievements */}
                <div className="form-group">
                  <label className="form-label">4. Achievements / Medals Won (if any)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Best Firer Gold Medal, Drill Squad 1st, Cultural Solo 2nd (or None)"
                    value={claimForm.achievements}
                    onChange={(e) => setClaimForm({ ...claimForm, achievements: e.target.value })}
                  />
                </div>

                {/* 5. Experience */}
                <div className="form-group">
                  <label className="form-label">5. Experience / Reflection *</label>
                  <textarea
                    rows="3"
                    className="form-textarea"
                    placeholder="Briefly describe your camp experience, tent pitching, firing, training lessons, and key takeaways…"
                    value={claimForm.experience}
                    onChange={(e) => setClaimForm({ ...claimForm, experience: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setShowClaimModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submittingClaim}>
                  {submittingClaim ? 'Submitting…' : '✓ Submit for Officer Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: POST-CAMP FEEDBACK & MEDALS (PORTAL-ATTENDED 2-FIELDS) ───── */}
      {feedbackNotice && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setFeedbackNotice(null)}>
          <div className="modal-box">
            <div className="modal-header">
              <h3 className="modal-title">🏆 Post-Camp Experience &amp; Medals</h3>
              <button className="modal-close-btn" onClick={() => setFeedbackNotice(null)}>✕</button>
            </div>

            <form onSubmit={handleFeedbackSubmit}>
              <div className="modal-body">
                <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 0 }}>
                  Camp: <strong>{feedbackNotice.title}</strong> ({feedbackNotice.location})
                </p>

                {/* 1. Experience */}
                <div className="form-group">
                  <label className="form-label">1. Camp Experience / Reflection *</label>
                  <textarea
                    rows="4"
                    className="form-textarea"
                    placeholder="Share your camp experience, training discipline, guard duty, firing practice, and overall learning takeaways…"
                    value={feedbackForm.experience}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, experience: e.target.value })}
                    required
                  />
                </div>

                {/* 2. Achievements */}
                <div className="form-group">
                  <label className="form-label">2. Achievements / Medals Won (if any)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Best Firer Gold Medal, Guard of Honour Commander, Cultural 1st Prize"
                    value={feedbackForm.achievements}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, achievements: e.target.value })}
                  />
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    Verified achievements will automatically sync with your profile and the AUS-NCC Roll of Honour.
                  </span>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setFeedbackNotice(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submittingFeedback}>
                  {submittingFeedback ? 'Submitting…' : '✓ Submit Experience'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

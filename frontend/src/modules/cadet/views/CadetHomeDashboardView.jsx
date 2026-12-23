import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import api from '../../../shared/api/axios';
import { eventsApi } from '../../events/services/eventsApi';
import learningApi from '../../learning/services/learningApi';
import galleryApi from '../../gallery/services/galleryApi';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import './CadetHomeDashboardView.css';

const CADET_QUOTES = [
  'Unity and Discipline begin with how you show up today.',
  'Punctuality is the first lesson of leadership.',
  'Character, turnout, and teamwork define an NCC cadet.',
  'Be ready, be respectful, and give your best on every parade.',
  'Small disciplined habits build extraordinary leaders.',
];

const CARDINAL_PRINCIPLES = [
  'Obey with a smile.',
  'Be punctual.',
  'Work hard and without fuss.',
  'Make no excuses and tell no lies.',
];

const CIVIC_RULES = [
  { title: 'Leave problems outside the gate', text: 'Come with a clear mind and open heart.' },
  { title: 'Learn every class', text: 'Take one new skill home from every parade.' },
  { title: 'Reflect & grow', text: 'Track how NCC is shaping your discipline and confidence.' },
  { title: 'Take initiative', text: 'Step forward for personality development and leadership.' },
  { title: 'Respect the flag & anthem', text: 'Stand tall with pride and discipline.' },
  { title: 'Keep campus clean', text: 'Follow rules, protect property, and stay punctual.' },
  { title: 'Help your community', text: 'Be honest, humble, and ready to serve.' },
];

const NCC_SONG_VERSES = [
  `हम सब भारतीय हैं, हम सब भारतीय हैं।
अपनी मंज़िल एक है,
हा, हा, हा, एक है,
हो, हो, हो, एक है।
हम सब भारतीय हैं।`,
  `कश्मीर की धरती रानी है,
सरताज हिमालय है।
सदियों से हमने इसको
अपने खून से पाला है।
देश की रक्षा की खातिर
हम शमशीर उठा लेंगे,
हम शमशीर उठा लेंगे।`,
  `बिखरे-बिखरे तारे हैं हम,
लेकिन झिलमिल एक है।
हा, हा, हा, एक है,
हम सब भारतीय हैं।`,
  `मंदिर-गुरुद्वारे भी हैं यहाँ
और मस्जिद भी है यहाँ।
गिरिजा का है घड़ियाल कहीं
मुल्ला की कहीं है अज़ान।`,
  `एक ही अपना राम है,
एक ही अल्लाह ताला है।
एक ही अल्लाह ताला है,
रंग-बिरंगे दीपक हैं हम,
लेकिन जगमग एक है।
हा, हा, हा, एक है,
हो, हो, हो, एक है।
हम सब भारतीय हैं, हम सब भारतीय हैं।`,
];

function cleanTitle(str = '') {
  return String(str).replace(/\s*[—–]\s*/g, ': ');
}

function formatDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export default function CadetHomeDashboardView({ onTabChange = () => {} }) {
  const { user, updateUser } = useAuth();
  const cadetName = user?.name || 'Cadet';
  const rank = user?.rank || 'Cadet';
  const isAlumni = user?.status === 'alumni' || user?.year === 'alumni';
  const isFirstYear = String(user?.year) === '1' || user?.year === 1;

  const [songOpen, setSongOpen] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [myReview, setMyReview] = useState(null);
  const [reviewForm, setReviewForm] = useState({ achievement: '', comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');
  const [liveStats, setLiveStats] = useState({
    attendancePct: null,
    attendedCount: 0,
    totalSessionsHeld: 0,
    minPct: 75,
    liveParade: false,
    pendingTests: 0,
    liveAssessment: null,
    openCamps: 0,
    pendingCampForm: null,
    upcomingEvents: 0,
    latestNotices: [],
  });

  const dailyQuote = useMemo(() => {
    const dayIdx = Math.floor(Date.now() / (24 * 60 * 60 * 1000)) % CADET_QUOTES.length;
    return CADET_QUOTES[dayIdx];
  }, []);

  const loadSnapshot = useCallback(async () => {
    const [attMeRes, activeParadeRes, testsRes, campsRes, eventsRes, myRevRes] = await Promise.allSettled([
      api.get('/api/attendance/me'),
      isAlumni ? Promise.resolve({ data: { data: null } }) : api.get('/api/attendance/session/active'),
      isAlumni ? Promise.resolve({ data: { assessments: [] } }) : learningApi.getCadetTests(),
      isFirstYear || isAlumni ? Promise.resolve({ data: [] }) : eventsApi.getNotices({ status: 'all' }),
      eventsApi.getInstitutionalEvents({ status: 'all' }),
      galleryApi.getMyCadetReview(),
    ]);

    if (myRevRes.status === 'fulfilled' && myRevRes.value) {
      setMyReview(myRevRes.value);
      setReviewForm({
        achievement: myRevRes.value.achievement || '',
        comment: myRevRes.value.comment || '',
      });
    }

    let attendancePct = null;
    let attendedCount = 0;
    let totalSessionsHeld = 0;
    let minPct = 75;
    if (attMeRes.status === 'fulfilled') {
      const d = attMeRes.value?.data?.data;
      if (d) {
        attendancePct = d.tenurePercentage ?? null;
        attendedCount = d.attendedCount ?? 0;
        totalSessionsHeld = d.totalSessionsHeld ?? 0;
        minPct = d.minAttendancePercent || 75;
      }
    }

    const liveParade =
      activeParadeRes.status === 'fulfilled' && Boolean(activeParadeRes.value?.data?.data);

    let pendingTests = 0;
    let liveAssessment = null;
    const noticePool = [];

    if (testsRes.status === 'fulfilled') {
      const assessments = testsRes.value?.data?.assessments || [];
      const now = Date.now();
      assessments.forEach((t) => {
        const unattempted = (t.attemptCount || 0) === 0;
        const start = t.schedule?.startDate ? new Date(t.schedule.startDate).getTime() : null;
        const end = t.schedule?.endDate ? new Date(t.schedule.endDate).getTime() : null;
        const isLive = (!start || now >= start) && (!end || now <= end);
        if (unattempted) {
          pendingTests += 1;
          if (isLive && !liveAssessment) liveAssessment = t;
        }
        noticePool.push({
          id: `exam_${t._id}`,
          category: 'Exams',
          title: cleanTitle(t.title),
          date: t.createdAt || t.schedule?.startDate || '',
          tab: 'tests',
        });
      });
    }

    let openCamps = 0;
    let pendingCampForm = null;
    if (campsRes.status === 'fulfilled') {
      const camps = campsRes.value?.data || [];
      camps.forEach((c) => {
        if (c.status === 'published') openCamps += 1;
        const entry = (c.applicants || []).find(
          (a) => String(a.cadetId) === String(user?._id) || a.regimentalNo === user?.regimentalNo
        );
        if (entry && entry.status === 'nominated' && !entry.isCampFormSubmitted && !pendingCampForm) {
          pendingCampForm = c;
        }
        if (c.status === 'published') {
          noticePool.push({
            id: `camp_${c._id}`,
            category: 'Camps',
            title: cleanTitle(c.title),
            date: c.createdAt || c.startDate || '',
            tab: 'nominations',
          });
        }
      });
    }

    let upcomingEvents = 0;
    if (eventsRes.status === 'fulfilled') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const events = eventsRes.value?.data || [];
      events.forEach((ev) => {
        if (ev.status !== 'approved_published') return;
        const evDate = ev.date ? new Date(ev.date) : null;
        if (!evDate || evDate >= startOfToday) upcomingEvents += 1;
        noticePool.push({
          id: `event_${ev._id}`,
          category: 'Events',
          title: cleanTitle(ev.title),
          date: ev.publishedAt || ev.createdAt || ev.date || '',
          tab: 'events',
        });
      });
    }

    noticePool.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    setLiveStats({
      attendancePct,
      attendedCount,
      totalSessionsHeld,
      minPct,
      liveParade,
      pendingTests,
      liveAssessment,
      openCamps,
      pendingCampForm,
      upcomingEvents,
      latestNotices: noticePool.slice(0, 3),
    });
    },
    [isAlumni, isFirstYear, user?._id, user?.regimentalNo]
  );

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    const cleanComment = reviewForm.comment.trim();
    if (!cleanComment) return;
    setSubmittingReview(true);
    setReviewMsg('');
    try {
      const res = await galleryApi.submitCadetReview({
        achievement: reviewForm.achievement.trim(),
        comment: cleanComment,
      });
      if (res?.data) setMyReview(res.data);
      setReviewModalOpen(false);
      setReviewMsg('Thank you! Your NCC story has been sent for Admin review.');
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handlePhotoUpload = async (file) => {
    if (!file) return;
    setPhotoError('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressImage(file, COMPRESSION_PROFILES.ID_PORTRAIT);
      if (compressed.size > 1024 * 1024) {
        setPhotoError('Compressed photo still exceeds 1 MB. Please choose a smaller image.');
        return;
      }
      const formData = new FormData();
      formData.append('photo', compressed, 'passport.jpg');
      const res = await api.post('/api/users/me/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.data) {
        updateUser(res.data.data);
      }
    } catch (err) {
      setPhotoError(err.response?.data?.message || err.message || 'Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const attOk = liveStats.attendancePct === null || liveStats.attendancePct >= liveStats.minPct;

  return (
    <div className="ch-wrap">
      {/* 1. Greeting + Cadet Motivation Line (no redundant unit/year/reg tag) */}
      <div className="ch-greeting">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ch-passport-thumb"
              onClick={() => {
                setPhotoError('');
                setPhotoModalOpen(true);
              }}
              title={user?.photoUrl ? 'Click to view or change passport photo' : 'Upload passport-size photo'}
            >
              {user?.photoUrl ? (
                <img src={user.photoUrl} alt={`${cadetName} passport`} />
              ) : (
                <span className="ch-passport-placeholder">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <span>Photo</span>
                </span>
              )}
            </button>
            <div>
              <h1 className="ch-greeting-title">
                <span style={{ color: 'var(--gold-dark, #b78103)', fontSize: '1.05rem', fontWeight: 700 }}>Jai Hind,</span>{' '}
                <span>{rank}</span> {cadetName}
              </h1>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {isAlumni && (
              <span
                style={{
                  background: '#eef2ff',
                  color: '#1a237e',
                  border: '1px solid #c7d2fe',
                  borderRadius: '999px',
                  padding: '4px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                NCC Alumni{user?.tenureBatch ? ` • ${user.tenureBatch}` : ''}
              </span>
            )}
            <button
              type="button"
              className="ch-toggle-btn"
              onClick={() => setSongOpen(true)}
              title="Read Official NCC Song history and Hindi lyrics"
            >
              🎵 NCC Song • About &amp; Lyrics
            </button>
          </div>
        </div>
        <p className="ch-greeting-quote">{dailyQuote}</p>
      </div>

      {/* 2. Action Needed Strip (renders only for active cadets when real action exists) */}
      {!isAlumni && liveStats.liveParade && (
        <div className="ch-action-banner live">
          <span>A parade session is currently live. Mark your attendance now.</span>
          <button type="button" onClick={() => onTabChange('classroom')}>
            Mark Attendance →
          </button>
        </div>
      )}

      {liveStats.pendingCampForm && (
        <div className="ch-action-banner camp">
          <span>
            Selected for <strong>{cleanTitle(liveStats.pendingCampForm.title)}</strong>. Confirm your signed offline camp form once submitted.
          </span>
          <button type="button" onClick={() => onTabChange('nominations')}>
            Mark Camp Form →
          </button>
        </div>
      )}

      {liveStats.liveAssessment && (
        <div className="ch-action-banner exam">
          <span>
            Assessment test live: <strong>{cleanTitle(liveStats.liveAssessment.title)}</strong>
          </span>
          <button type="button" onClick={() => onTabChange('tests')}>
            Start Test →
          </button>
        </div>
      )}

      {/* 3. 4 Live Snapshot Tiles (all clickable) */}
      <div className="ch-stats-grid">
        {isAlumni ? (
          <>
            <div className="ch-stat-card" style={{ cursor: 'default' }}>
              <span className="ch-stat-label">Final Rank</span>
              <strong className="ch-stat-value">{rank}</strong>
              <span className="ch-stat-sub">{user?.unit === '62AB' ? '62 Assam Girls Bn' : '3 Assam Bn'}</span>
            </div>

            <div className="ch-stat-card" style={{ cursor: 'default' }}>
              <span className="ch-stat-label">3-Year NCC Journey</span>
              <strong className={`ch-stat-value ${attOk ? 'ok' : 'low'}`}>
                {liveStats.totalSessionsHeld > 0 && liveStats.attendancePct !== null
                  ? `${liveStats.attendancePct}%`
                  : '—'}
              </strong>
              <span className="ch-stat-sub">
                {liveStats.totalSessionsHeld > 0
                  ? `${liveStats.attendedCount} / ${liveStats.totalSessionsHeld} Classes Attended`
                  : 'No Classes Yet'}
              </span>
            </div>

            <button type="button" className="ch-stat-card" onClick={() => onTabChange('noticeboard')}>
              <span className="ch-stat-label">Notices</span>
              <strong className="ch-stat-value">{liveStats.latestNotices.length}</strong>
              <span className="ch-stat-sub">View Notice Board</span>
            </button>

            <button type="button" className="ch-stat-card" onClick={() => onTabChange('events')}>
              <span className="ch-stat-label">Upcoming Events</span>
              <strong className="ch-stat-value">{liveStats.upcomingEvents}</strong>
              <span className="ch-stat-sub">Open Calendar</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="ch-stat-card" onClick={() => onTabChange('classroom')}>
              <span className="ch-stat-label">Attendance</span>
              <strong className={`ch-stat-value ${attOk ? 'ok' : 'low'}`}>
                {liveStats.totalSessionsHeld > 0 && liveStats.attendancePct !== null
                  ? `${liveStats.attendancePct}%`
                  : '—'}
              </strong>
              <span className="ch-stat-sub">
                {liveStats.totalSessionsHeld === 0 || liveStats.attendancePct === null
                  ? 'No Classes Yet'
                  : attOk
                  ? 'Eligible (≥75%)'
                  : 'Below 75%'}
              </span>
            </button>

            <button type="button" className="ch-stat-card" onClick={() => onTabChange('tests')}>
              <span className="ch-stat-label">Pending Tests</span>
              <strong className="ch-stat-value">{liveStats.pendingTests}</strong>
              <span className="ch-stat-sub">Assessments &amp; Mocks</span>
            </button>

            <button type="button" className="ch-stat-card" onClick={() => onTabChange('nominations')}>
              <span className="ch-stat-label">Open Camps</span>
              <strong className="ch-stat-value">{isFirstYear ? '—' : liveStats.openCamps}</strong>
              <span className="ch-stat-sub">{isFirstYear ? 'Opens 2nd Year' : 'View Nominations'}</span>
            </button>

            <button type="button" className="ch-stat-card" onClick={() => onTabChange('events')}>
              <span className="ch-stat-label">Upcoming Events</span>
              <strong className="ch-stat-value">{liveStats.upcomingEvents}</strong>
              <span className="ch-stat-sub">Open Calendar</span>
            </button>
          </>
        )}
      </div>

      {/* 4. Latest 3 Notices */}
      <section className="ch-section-card">
        <div className="ch-section-head">
          <h2>Latest Notices</h2>
          <button type="button" className="ch-link-btn" onClick={() => onTabChange('noticeboard')}>
            View All →
          </button>
        </div>

        {liveStats.latestNotices.length === 0 ? (
          <p className="ch-empty-text">No recent notices posted yet.</p>
        ) : (
          <div className="ch-notice-list">
            {liveStats.latestNotices.map((n) => (
              <button
                key={n.id}
                type="button"
                className="ch-notice-row"
                onClick={() => onTabChange(n.tab)}
              >
                <span className={`ch-cat-pill cat-${n.category.toLowerCase()}`}>{n.category}</span>
                <span className="ch-notice-title">{n.title}</span>
                <span className="ch-notice-date">{formatDate(n.date)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 5. NCC Pride & Essentials */}
      <div className="ch-essentials-grid">
        <section className="ch-section-card">
          <div className="ch-section-head">
            <h2>Cardinal Principles &amp; Pledge</h2>
          </div>
          <ol className="ch-clean-list">
            {CARDINAL_PRINCIPLES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
          <div className="ch-pledge-box">
            <strong>NCC Pledge:</strong> We the cadets of the National Cadet Corps, do solemnly pledge that we shall always uphold the unity of India. We resolve to be disciplined and responsible citizens of our nation. We shall undertake positive community service in the spirit of selflessness and concern for our fellow beings.
          </div>
        </section>

        <section className="ch-section-card">
          <div className="ch-section-head">
            <h2>Basic Rules &amp; Civic Sense</h2>
          </div>
          <ul className="ch-clean-list">
            {CIVIC_RULES.map((item) => (
              <li key={item.title}>
                <strong>{item.title}:</strong> {item.text}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {songOpen && (
        <div className="ch-song-drawer-backdrop" onClick={() => setSongOpen(false)}>
          <aside className="ch-song-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ch-song-drawer-head">
              <div>
                <h3>Official NCC Song: हम सब भारतीय हैं</h3>
                <p className="ch-song-sub">रचना: सुदर्शन फ़ाकिर (Sudarshan Faakir)</p>
              </div>
              <button
                type="button"
                className="ch-modal-close"
                aria-label="Close"
                onClick={() => setSongOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="ch-song-drawer-body">
              <div className="ch-song-history">
                <div className="ch-song-history-title">Key Details &amp; History</div>
                <ul>
                  <li>
                    <strong>Lyricist &amp; Composer:</strong> Widely credited to poet and lyricist Sudarshan Faakir (some archival records also note Virender Sharma and Haricharan Singh Parvana in early versions). The musical arrangement was supervised by Pandit Vijai Raghavan Rao.
                  </li>
                  <li>
                    <strong>Adoption &amp; Evolution:</strong> Originally heard as &ldquo;Ham Sab Hindi Hain&rdquo; at a youth festival in Chandigarh around 1968&ndash;69, the word &ldquo;Hindi&rdquo; was changed to &ldquo;Bharatiya&rdquo; in 1980. It was officially recorded at Western Outdoor Studio, Delhi, and adopted in October 1982.
                  </li>
                  <li>
                    <strong>Previous Anthem:</strong> Prior to 1982, &ldquo;Kadam Mila Ke Chal&rdquo; (adopted in 1963) served as the official NCC song.
                  </li>
                  <li>
                    <strong>Core Theme:</strong> Reflects the NCC motto &ldquo;Unity and Discipline&rdquo;, celebrating India&apos;s cultural, geographic, and religious diversity while emphasizing national integration and readiness to defend the country.
                  </li>
                </ul>
              </div>

              <div className="ch-lyrics-divider">
                <span>Lyrics</span>
              </div>

              <div className="ch-song-lyrics">
                {NCC_SONG_VERSES.map((verse, idx) => (
                  <p key={idx}>{verse}</p>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {photoModalOpen && (
        <div className="ch-modal-backdrop" onClick={() => setPhotoModalOpen(false)}>
          <div className="ch-modal" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="ch-modal-head">
              <div>
                <h3>Cadet Passport Photo</h3>
                <p>Passport-size photo (JPG/PNG, Maximum 1 MB or less)</p>
              </div>
              <button
                type="button"
                className="ch-modal-close"
                aria-label="Close"
                onClick={() => setPhotoModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="ch-passport-preview-box">
              {user?.photoUrl ? (
                <img src={user.photoUrl} alt={`${cadetName} passport`} />
              ) : (
                <div className="ch-passport-empty">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <span>No passport photo uploaded yet</span>
                </div>
              )}
            </div>

            {photoError && <div className="ch-modal-error">{photoError}</div>}

            <div className="ch-modal-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="ch-modal-cancel"
                onClick={() => setPhotoModalOpen(false)}
              >
                Close
              </button>
              <label className="ch-modal-submit" style={{ cursor: uploadingPhoto ? 'not-allowed' : 'pointer', display: 'inline-block' }}>
                {uploadingPhoto ? 'Uploading…' : user?.photoUrl ? 'Change Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  disabled={uploadingPhoto}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePhotoUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 7. Bottom-Center Rounded Pill CTA: Share NCC Journey */}
      <div className="ch-review-cta-wrap">
        {reviewMsg && <div className="ch-review-toast">{reviewMsg}</div>}
        <button
          type="button"
          className={`ch-review-pill-btn ${myReview ? 'submitted' : ''}`}
          onClick={() => setReviewModalOpen(true)}
        >
          {myReview ? 'Review Submitted ✓ (Edit)' : 'Share Your NCC Journey'}
        </button>
      </div>

      {reviewModalOpen && (
        <div className="ch-modal-backdrop" onClick={() => setReviewModalOpen(false)}>
          <form
            className="ch-modal"
            onSubmit={handleSubmitReview}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ch-modal-head">
              <div>
                <h3>Share Your NCC Journey</h3>
                <p>Inspire incoming students on the official AUS-NCC portal.</p>
              </div>
              <button
                type="button"
                className="ch-modal-close"
                onClick={() => setReviewModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="ch-modal-field">
              <label>Defence / Police / Govt. Selection (Optional)</label>
              <input
                type="text"
                maxLength={120}
                placeholder="e.g. Indian Army (IMA), Assam Police SI, CAPF, SSC"
                value={reviewForm.achievement}
                onChange={(e) =>
                  setReviewForm((prev) => ({ ...prev, achievement: e.target.value }))
                }
              />
            </div>

            <div className="ch-modal-field">
              <div className="ch-field-label-row">
                <label>Your NCC Experience *</label>
                <span>{reviewForm.comment.length} / 250</span>
              </div>
              <textarea
                rows={4}
                required
                maxLength={250}
                placeholder="Share how NCC shaped your discipline, leadership, and confidence…"
                value={reviewForm.comment}
                onChange={(e) =>
                  setReviewForm((prev) => ({ ...prev, comment: e.target.value }))
                }
              />
            </div>

            <div className="ch-modal-actions">
              <button
                type="button"
                className="ch-modal-cancel"
                onClick={() => setReviewModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="ch-modal-submit"
                disabled={submittingReview || !reviewForm.comment.trim()}
              >
                {submittingReview ? 'Submitting…' : myReview ? 'Update Review' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

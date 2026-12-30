import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import api from '../../../shared/api/axios';
import { eventsApi } from '../../events/services/eventsApi';
import learningApi from '../../learning/services/learningApi';
import galleryApi from '../../gallery/services/galleryApi';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import { formatDateIST, getTodayISTIso } from '../../../shared/utils/dateTime';
import './CadetHomeDashboardView.css';

const CADET_QUOTES = [
  'Daily discipline shapes true character.',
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
  return formatDateIST(d, '');
}

export default function CadetHomeDashboardView({ onTabChange = () => {} }) {
  const { user, updateUser } = useAuth();
  const cadetName = user?.name || 'Cadet';
  const rank = user?.rank || 'Cadet';
  const isAlumni = user?.status === 'alumni' || user?.year === 'alumni';
  const isFirstYear = String(user?.year) === '1' || user?.year === 1;

  const [songOpen, setSongOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [forceOpen, setForceOpen] = useState(false);
  const [forceTab, setForceTab] = useState('ncc'); // 'ncc' | 'army'
  const [forceData, setForceData] = useState(null);
  const [forceLoading, setForceLoading] = useState(false);
  const [forcePreview, setForcePreview] = useState(null);
  const forceWrapRef = useRef(null);

  useEffect(() => {
    if (!forceOpen) return undefined;
    const handleOutside = (e) => {
      if (forceWrapRef.current && !forceWrapRef.current.contains(e.target)) {
        setForceOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setForceOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [forceOpen]);
  const [notes, setNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [noteForm, setNoteForm] = useState(() => ({
    date: getTodayISTIso(),
    learned: '',
    reflection: '',
  }));
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [essentialsTab, setEssentialsTab] = useState('principles'); // 'principles' | 'rules'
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

  const loadMyNotes = useCallback(async () => {
    setNotesLoading(true);
    setNoteError('');
    try {
      const res = await api.get('/api/users/me/notes');
      setNotes(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setNoteError(err.response?.data?.message || 'Failed to load notebook entries.');
    } finally {
      setNotesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAlumni) {
      loadMyNotes();
    }
  }, [loadMyNotes, isAlumni]);

  const openNotebook = () => {
    setNotebookOpen(true);
    loadMyNotes();
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!noteForm.learned.trim()) return;
    setNoteSaving(true);
    setNoteError('');
    try {
      const res = await api.post('/api/users/me/notes', {
        date: noteForm.date,
        learned: noteForm.learned.trim(),
        reflection: noteForm.reflection.trim(),
      });
      if (res.data?.data) {
        setNotes((prev) => [res.data.data, ...prev]);
        setNoteForm((prev) => ({ ...prev, learned: '', reflection: '' }));
      }
    } catch (err) {
      setNoteError(err.response?.data?.message || 'Failed to save note.');
    } finally {
      setNoteSaving(false);
    }
  };

  const handleTogglePinNote = async (noteId) => {
    setNoteError('');
    try {
      const res = await api.patch(`/api/users/me/notes/${noteId}/pin`);
      if (Array.isArray(res.data?.data)) {
        setNotes(res.data.data);
      }
    } catch (err) {
      setNoteError(err.response?.data?.message || 'Failed to update pin.');
    }
  };

  const handleDeleteNote = async (noteId) => {
    setNoteError('');
    try {
      await api.delete(`/api/users/me/notes/${noteId}`);
      setNotes((prev) => prev.filter((n) => n._id !== noteId));
    } catch (err) {
      setNoteError(err.response?.data?.message || 'Failed to delete note.');
    }
  };

  const pinnedNotes = useMemo(
    () => notes.filter((n) => Boolean(n.pinned)).slice(0, 7),
    [notes]
  );
  const stickyTrackRef = React.useRef(null);
  const [activePinIdx, setActivePinIdx] = useState(0);

  useEffect(() => {
    if (activePinIdx >= pinnedNotes.length && pinnedNotes.length > 0) {
      setActivePinIdx(pinnedNotes.length - 1);
    } else if (pinnedNotes.length === 0) {
      setActivePinIdx(0);
    }
  }, [pinnedNotes.length, activePinIdx]);

  const handleStickyScroll = () => {
    const el = stickyTrackRef.current;
    if (!el || pinnedNotes.length <= 1) return;
    const cardWidth = el.firstElementChild?.getBoundingClientRect().width || el.clientWidth;
    const step = cardWidth + 12;
    const idx = Math.min(pinnedNotes.length - 1, Math.max(0, Math.round(el.scrollLeft / step)));
    setActivePinIdx(idx);
  };

  const scrollToSticky = (idx) => {
    const el = stickyTrackRef.current;
    if (!el) return;
    const card = el.children[idx];
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
      setActivePinIdx(idx);
    }
  };

  const attOk = liveStats.attendancePct === null || liveStats.attendancePct >= liveStats.minPct;

  return (
    <div className="ch-wrap">
      <div className="ch-layout">
        {/* LEFT (~30%) — Sticky Personal Welcome Card + Pinned Sticky Notes */}
        <div className="ch-left-col">
        <aside className="ch-profile-card">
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
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>Add Photo</span>
              </span>
            )}
          </button>
          <span className="ch-photo-hint">
            {user?.photoUrl ? 'Tap photo to view' : 'Passport photo · Max 1 MB'}
          </span>

          {isAlumni && (
            <span className="ch-alumni-badge">
              NCC Alumni{user?.tenureBatch ? ` • ${user.tenureBatch}` : ''}
            </span>
          )}

          <h1 className="ch-greeting-title">
            <span className="ch-jai-hind">Jai Hind,</span>
            <span className="ch-cadet-name">
              <span className="ch-rank">{rank}</span> {cadetName}
            </span>
          </h1>
          <div className="ch-title-accent" aria-hidden="true" />

          <p className="ch-greeting-quote">&ldquo;{dailyQuote}&rdquo;</p>

          <div className="ch-profile-divider" />

          <div className="ch-profile-actions">
            <button
              type="button"
              className="ch-song-btn"
              onClick={() => setSongOpen(true)}
              title="Read Official NCC Song history and Hindi lyrics"
            >
              <span>🎵 NCC Song</span>
              <span className="ch-song-btn-sub">About &amp; Lyrics</span>
            </button>

            {!isAlumni && (
              <button
                type="button"
                className="ch-song-btn ch-notebook-btn"
                onClick={openNotebook}
                title="Write down what you learned in each NCC class"
              >
                <span>📓 My Notebook</span>
                <span className="ch-song-btn-sub">Reflection Diary</span>
              </button>
            )}

            <div className="ch-force-wrap" ref={forceWrapRef}>
              <button
                type="button"
                className={`ch-song-btn ch-force-btn${forceOpen ? ' active' : ''}`}
                aria-expanded={forceOpen}
                onClick={async () => {
                  const next = !forceOpen;
                  setForceOpen(next);
                  if (next && !forceData && !forceLoading) {
                    setForceLoading(true);
                    try {
                      const data = await galleryApi.getForceGuide();
                      setForceData(data);
                    } catch {
                      setForceData({ assets: [], leadership: { shared: {}, unit: {}, unitCode: user?.unit || '3AB' } });
                    } finally {
                      setForceLoading(false);
                    }
                  }
                }}
                title="View NCC & Army structure, ranks, and current leadership"
              >
                <span>Force Guide</span>
                <span className="ch-song-btn-sub">NCC &amp; Army</span>
              </button>

              {forceOpen && (() => {
                const assetMap = new Map((forceData?.assets || []).map((a) => [a.slotKey, a]));
                const shared = forceData?.leadership?.shared || {};
                const unitStaff = forceData?.leadership?.unit || {};
                const unitCode = forceData?.leadership?.unitCode || user?.unit || '3AB';
                const is62AB = unitCode === '62AB';

                const renderDocBtn = (slotKey, label) => {
                  const item = assetMap.get(slotKey);
                  return (
                    <button
                      type="button"
                      key={slotKey}
                      className={`ch-fg-doc-btn${item ? '' : ' empty'}`}
                      disabled={!item}
                      onClick={() => {
                        if (!item) return;
                        setForceOpen(false);
                        setForcePreview({ ...item, label });
                      }}
                    >
                      <span className="ch-fg-doc-title">{label}</span>
                      <span className="ch-fg-doc-meta">
                        {item ? (item.fileType === 'pdf' ? 'View PDF →' : 'View Poster →') : 'Pending upload'}
                      </span>
                    </button>
                  );
                };

                return (
                  <>
                    <div
                      className="ch-fg-mobile-backdrop"
                      onClick={() => setForceOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="ch-fg-popover" role="dialog" aria-label="Force Guide">
                      <div className="ch-fg-head">
                        <strong>Force Guide</strong>
                        <button
                          type="button"
                          className="ch-fg-close"
                          aria-label="Close Force Guide"
                          onClick={() => setForceOpen(false)}
                        >
                          ✕
                        </button>
                      </div>

                      <div className="ch-fg-tabs" role="tablist">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={forceTab === 'ncc'}
                          className={`ch-fg-tab${forceTab === 'ncc' ? ' active' : ''}`}
                          onClick={() => setForceTab('ncc')}
                        >
                          NCC
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={forceTab === 'army'}
                          className={`ch-fg-tab${forceTab === 'army' ? ' active' : ''}`}
                          onClick={() => setForceTab('army')}
                        >
                          Army
                        </button>
                      </div>

                      {forceLoading ? (
                        <div className="ch-fg-loading">Loading Force Guide…</div>
                      ) : forceTab === 'ncc' ? (
                        <div className="ch-fg-body">
                          <div className="ch-fg-doc-row">
                            {renderDocBtn('ncc_structure', 'Structure')}
                            {renderDocBtn('ncc_ranks', 'Ranks')}
                          </div>

                          <div className="ch-fg-section-label">Chain of Command</div>
                          <div className="ch-fg-leader-list">
                            <div><span>DG NCC</span><strong>{shared.dgNcc || '—'}</strong></div>
                            <div><span>ADG (NER)</span><strong>{shared.adgNer || '—'}</strong></div>
                            <div><span>Group Cdr.</span><strong>{shared.groupCommander || '—'}</strong></div>
                          </div>

                          <div className="ch-fg-section-label">
                            {is62AB ? '62 Assam Bn HQ' : '3 Assam Bn HQ'}
                          </div>
                          <div className="ch-fg-leader-list">
                            <div><span>CO</span><strong>{unitStaff.co || '—'}</strong></div>
                            <div><span>AO</span><strong>{unitStaff.ao || '—'}</strong></div>
                            <div><span>SM</span><strong>{unitStaff.sm || '—'}</strong></div>
                            {!is62AB && (
                              <div><span>Trg. JCO</span><strong>{unitStaff.trgJco || '—'}</strong></div>
                            )}
                            <div><span>Trg. GCI</span><strong>{unitStaff.trgGci || '—'}</strong></div>
                          </div>
                        </div>
                      ) : (
                        <div className="ch-fg-body">
                          <div className="ch-fg-doc-row">
                            {renderDocBtn('army_structure', 'Structure')}
                            {renderDocBtn('army_ranks', 'Ranks')}
                          </div>

                          <div className="ch-fg-section-label">Top Leadership</div>
                          <div className="ch-fg-leader-list">
                            <div><span>Defence Minister</span><strong>{shared.defenceMinister || '—'}</strong></div>
                            <div><span>CDS</span><strong>{shared.cds || '—'}</strong></div>
                            <div><span>COAS</span><strong>{shared.coas || '—'}</strong></div>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            <button
              type="button"
              className={`ch-review-pill-btn ${myReview ? 'submitted' : ''}`}
              onClick={() => setReviewModalOpen(true)}
            >
              {myReview ? 'Review Submitted ✓ (Edit)' : 'Share Your NCC Journey'}
            </button>

            {reviewMsg && <div className="ch-review-toast">{reviewMsg}</div>}
          </div>
        </aside>

        {!isAlumni && pinnedNotes.length > 0 && (
          <div className="ch-sticky-wrap">
            <div className="ch-sticky-bar">
              <span className="ch-sticky-bar-title">
                Pinned Notes ({pinnedNotes.length}/7)
              </span>
              {pinnedNotes.length > 1 && (
                <span className="ch-sticky-swipe-hint">Swipe &rarr;</span>
              )}
            </div>

            <div
              ref={stickyTrackRef}
              className="ch-sticky-track"
              onScroll={handleStickyScroll}
            >
              {pinnedNotes.map((pn, idx) => (
                <div
                  key={pn._id}
                  className={`ch-sticky-note tone-${idx % 4}`}
                  role="button"
                  tabIndex={0}
                  onClick={openNotebook}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') openNotebook();
                  }}
                >
                  <span className="ch-sticky-pin-dot" aria-hidden="true" />
                  <div className="ch-sticky-head">
                    <span className="ch-sticky-date">{formatDate(pn.date)}</span>
                    <button
                      type="button"
                      className="ch-sticky-unpin"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePinNote(pn._id);
                      }}
                    >
                      Unpin
                    </button>
                  </div>
                  <p className="ch-sticky-text">{pn.learned}</p>
                  {pn.reflection && (
                    <p className="ch-sticky-ref">
                      <strong>Growth:</strong> {pn.reflection}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {pinnedNotes.length > 1 && (
              <div className="ch-sticky-dots" role="tablist" aria-label="Pinned notes pagination">
                {pinnedNotes.map((pn, idx) => (
                  <button
                    key={pn._id}
                    type="button"
                    className={`ch-sticky-dot ${idx === activePinIdx ? 'active' : ''}`}
                    aria-label={`View pinned note ${idx + 1}`}
                    onClick={() => scrollToSticky(idx)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        </div>

        {/* RIGHT (~70%) — Open Summary & Feed */}
        <div className="ch-main">
          {/* Action Needed Banners (render only when real action exists) */}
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

          {/* Single Unified Summary Strip (hairline dividers, no 4 separate boxes) */}
          <section className="ch-kpi-strip" aria-label="Dashboard Summary">
            {isAlumni ? (
              <>
                <div className="ch-kpi-item static">
                  <span className="ch-kpi-label">Final Rank</span>
                  <strong className="ch-kpi-value">{rank}</strong>
                  <span className="ch-kpi-sub">{user?.unit === '62AB' ? '62 Assam Girls Bn' : '3 Assam Bn'}</span>
                </div>

                <div className="ch-kpi-item static">
                  <span className="ch-kpi-label">3-Year NCC Journey</span>
                  <strong className={`ch-kpi-value ${attOk ? 'ok' : 'low'}`}>
                    {liveStats.totalSessionsHeld > 0 && liveStats.attendancePct !== null
                      ? `${liveStats.attendancePct}%`
                      : '—'}
                  </strong>
                  <span className="ch-kpi-sub">
                    {liveStats.totalSessionsHeld > 0
                      ? `${liveStats.attendedCount} / ${liveStats.totalSessionsHeld} Classes Attended`
                      : 'No Classes Yet'}
                  </span>
                </div>

                <button type="button" className="ch-kpi-item" onClick={() => onTabChange('noticeboard')}>
                  <span className="ch-kpi-label">Notices</span>
                  <strong className="ch-kpi-value">{liveStats.latestNotices.length}</strong>
                  <span className="ch-kpi-sub">View Notice Board →</span>
                </button>

                <button type="button" className="ch-kpi-item" onClick={() => onTabChange('events')}>
                  <span className="ch-kpi-label">Upcoming Events</span>
                  <strong className="ch-kpi-value">{liveStats.upcomingEvents}</strong>
                  <span className="ch-kpi-sub">Open Calendar →</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" className="ch-kpi-item" onClick={() => onTabChange('classroom')}>
                  <span className="ch-kpi-label">Attendance</span>
                  <strong className={`ch-kpi-value ${attOk ? 'ok' : 'low'}`}>
                    {liveStats.totalSessionsHeld > 0 && liveStats.attendancePct !== null
                      ? `${liveStats.attendancePct}%`
                      : '—'}
                  </strong>
                  <span className="ch-kpi-sub">
                    {liveStats.totalSessionsHeld === 0 || liveStats.attendancePct === null
                      ? 'No Classes Yet'
                      : attOk
                      ? 'Eligible (≥75%)'
                      : 'Below 75%'}
                  </span>
                </button>

                <button type="button" className="ch-kpi-item" onClick={() => onTabChange('tests')}>
                  <span className="ch-kpi-label">Pending Tests</span>
                  <strong className="ch-kpi-value">{liveStats.pendingTests}</strong>
                  <span className="ch-kpi-sub">Assessments &amp; Mocks</span>
                </button>

                <button type="button" className="ch-kpi-item" onClick={() => onTabChange('nominations')}>
                  <span className="ch-kpi-label">Open Camps</span>
                  <strong className="ch-kpi-value">{isFirstYear ? '—' : liveStats.openCamps}</strong>
                  <span className="ch-kpi-sub">{isFirstYear ? 'Opens 2nd Year' : 'View Nominations'}</span>
                </button>

                <button type="button" className="ch-kpi-item" onClick={() => onTabChange('events')}>
                  <span className="ch-kpi-label">Upcoming Events</span>
                  <strong className="ch-kpi-value">{liveStats.upcomingEvents}</strong>
                  <span className="ch-kpi-sub">Open Calendar</span>
                </button>
              </>
            )}
          </section>

          {/* Latest Notices — Open List with Hairline Dividers */}
          <section className="ch-open-section">
            <div className="ch-open-head">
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

          {/* NCC Essentials — Clean 2-Tab Switcher (No Stacked Boxes) */}
          <section className="ch-open-section">
            <div className="ch-essentials-tabs" role="tablist" aria-label="NCC Essentials">
              <button
                type="button"
                role="tab"
                aria-selected={essentialsTab === 'principles'}
                className={`ch-ess-tab ${essentialsTab === 'principles' ? 'active' : ''}`}
                onClick={() => setEssentialsTab('principles')}
              >
                Core Values
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={essentialsTab === 'rules'}
                className={`ch-ess-tab ${essentialsTab === 'rules' ? 'active' : ''}`}
                onClick={() => setEssentialsTab('rules')}
              >
                Cadet Guidelines
              </button>
            </div>

            {essentialsTab === 'principles' ? (
              <div className="ch-ess-body">
                <div>
                  <h3 className="ch-ess-subhead ch-daily-habits-badge">Daily Habits</h3>
                  <ol className="ch-clean-list ch-principles-cols">
                    {CARDINAL_PRINCIPLES.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ol>
                </div>
                <blockquote className="ch-pledge-quote">
                  <strong className="ch-pledge-title">NCC Pledge</strong>
                  <ul className="ch-pledge-list">
                    <li>We the cadets of the National Cadet Corps, do solemnly pledge that we shall always uphold the unity of India.</li>
                    <li>We resolve to be disciplined and responsible citizens of our nation.</li>
                    <li>We shall undertake positive community service in the spirit of selflessness and concern for our fellow beings.</li>
                  </ul>
                </blockquote>
              </div>
            ) : (
              <div className="ch-ess-body">
                <ul className="ch-clean-list ch-rules-list">
                  {CIVIC_RULES.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}:</strong> {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Subtle Field Guide Launcher Row */}
          <button
            type="button"
            className="ch-fieldguide-strip"
            onClick={() => onTabChange('fieldguide')}
          >
            <div>
              <strong>Field Guide</strong>
              <span>Dress · PT · Drill · Sports · Weapons · Videos</span>
            </div>
            <span className="ch-fieldguide-arrow">Explore →</span>
          </button>
        </div>
      </div>

      {notebookOpen && (
        <div className="ch-song-drawer-backdrop" onClick={() => setNotebookOpen(false)}>
          <aside className="ch-song-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ch-song-drawer-head">
              <div>
                <h3>📓 My NCC Notebook</h3>
                <p className="ch-song-sub">Sunday reflection diary · Notes auto-clear after 6 months</p>
              </div>
              <button
                type="button"
                className="ch-modal-close"
                aria-label="Close"
                onClick={() => setNotebookOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="ch-song-drawer-body ch-nb-body">
              <form className="ch-nb-form" onSubmit={handleSaveNote}>
                <div className="ch-modal-field">
                  <label>Class Date</label>
                  <input
                    type="date"
                    value={noteForm.date}
                    onChange={(e) => setNoteForm((prev) => ({ ...prev, date: e.target.value }))}
                  />
                </div>

                <div className="ch-modal-field">
                  <div className="ch-field-label-row">
                    <label>What did I learn today? *</label>
                    <span>{noteForm.learned.length} / 500</span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    maxLength={500}
                    placeholder="e.g. Practiced Dahine Mud, learned beret setting, rifle parts..."
                    value={noteForm.learned}
                    onChange={(e) => setNoteForm((prev) => ({ ...prev, learned: e.target.value }))}
                  />
                </div>

                <div className="ch-modal-field">
                  <div className="ch-field-label-row">
                    <label>How does it help me grow? (Optional)</label>
                    <span>{noteForm.reflection.length} / 500</span>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    placeholder="e.g. Built confidence, patience, teamwork, or leadership..."
                    value={noteForm.reflection}
                    onChange={(e) => setNoteForm((prev) => ({ ...prev, reflection: e.target.value }))}
                  />
                </div>

                {noteError && <div className="ch-modal-error">{noteError}</div>}

                <button
                  type="submit"
                  className="ch-modal-submit"
                  disabled={noteSaving || !noteForm.learned.trim()}
                >
                  {noteSaving ? 'Saving…' : 'Save Note'}
                </button>
              </form>

              <div className="ch-nb-list-wrap">
                <h4 className="ch-nb-list-title">Saved Reflections ({notes.length})</h4>
                {notesLoading ? (
                  <p className="ch-empty-text">Loading notes…</p>
                ) : notes.length === 0 ? (
                  <p className="ch-empty-text">
                    No reflections saved yet. Jot down what you learned after your next parade.
                  </p>
                ) : (
                  <div className="ch-nb-list">
                    {notes.map((n) => (
                      <article key={n._id} className="ch-nb-item">
                        <div className="ch-nb-item-head">
                          <span className="ch-nb-date">{formatDate(n.date)}</span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                            <button
                              type="button"
                              className={`ch-nb-pin ${n.pinned ? 'active' : ''}`}
                              onClick={() => handleTogglePinNote(n._id)}
                              title={n.pinned ? 'Unpin from Home' : 'Pin to Home (max 7)'}
                            >
                              {n.pinned ? 'Pinned' : 'Pin'}
                            </button>
                            <button
                              type="button"
                              className="ch-nb-del"
                              onClick={() => handleDeleteNote(n._id)}
                              title="Delete note"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        <p className="ch-nb-learned">{n.learned}</p>
                        {n.reflection && (
                          <p className="ch-nb-reflection">
                            <strong>Growth:</strong> {n.reflection}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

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
      {forcePreview && (
        <div className="ch-modal-backdrop" onClick={() => setForcePreview(null)}>
          <div
            className="ch-modal-card ch-fg-viewer-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={forcePreview.label}
          >
            <div className="ch-modal-head">
              <div>
                <h3>{forcePreview.label}</h3>
                <p>{forcePreview.fileType === 'pdf' ? 'Official PDF document' : 'Official reference poster'}</p>
              </div>
              <button
                type="button"
                className="ch-modal-close"
                onClick={() => setForcePreview(null)}
              >
                ✕
              </button>
            </div>

            {forcePreview.fileType === 'pdf' ? (
              <div className="ch-fg-viewer-body">
                <iframe
                  src={forcePreview.fileUrl}
                  title={forcePreview.label}
                  className="ch-fg-viewer-frame"
                />
                <a
                  href={forcePreview.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ch-fg-open-link"
                >
                  Open Full PDF →
                </a>
              </div>
            ) : (
              <div className="ch-fg-viewer-body">
                <img
                  src={forcePreview.fileUrl}
                  alt={forcePreview.label}
                  className="ch-fg-viewer-img"
                />
                <a
                  href={forcePreview.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ch-fg-open-link"
                >
                  Open Full Image →
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

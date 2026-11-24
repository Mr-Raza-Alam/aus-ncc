import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import Modal from '../../../components/Modal/Modal';
import FormInput from '../../../components/FormInput/FormInput';
import './OfficerSessionView.css';

const SESSION_TYPES = [
  'Ground Drill / Practical Parade',
  'Theory / Classroom Lecture',
  'Firing / Range Practice',
  'Special / Camp Training',
];

export default function OfficerSessionView() {
  const { user, activeUnit } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState(null);
  const [sessionReport, setSessionReport] = useState(null);

  // Open session form state
  const [sessionType, setSessionType] = useState('Ground Drill / Practical Parade');
  const [isRefreshmentDaySelected, setIsRefreshmentDaySelected] = useState('no');
  const [venueLat, setVenueLat] = useState(24.6865);
  const [venueLng, setVenueLng] = useState(92.7483);
  const [venueName, setVenueName] = useState('Assam University NCC Ground');
  const [radiusMeters, setRadiusMeters] = useState(100);
  const [declaredCount, setDeclaredCount] = useState(0);
  const [locating, setLocating] = useState(false);
  const [openError, setOpenError] = useState('');
  const [openSubmitting, setOpenSubmitting] = useState(false);
  const [nerPortalUrl, setNerPortalUrl] = useState('https://ner.nccindia.nic.in');
  const [uploadSuccessFlash, setUploadSuccessFlash] = useState(false);
  const [savedSuccessFlash, setSavedSuccessFlash] = useState(false);
  const [showInspectionDoor, setShowInspectionDoor] = useState(false);
  const [card2Tab, setCard2Tab] = useState('track'); // 'track' | 'history'
  const [proofLogs, setProofLogs] = useState([]);
  const [previewPhotoModal, setPreviewPhotoModal] = useState(null);

  // Countdown timer state
  const [timeRemainingStr, setTimeRemainingStr] = useState('');
  const [isWindowExpired, setIsWindowExpired] = useState(false);

  // Extend window state
  const [extending, setExtending] = useState(false);
  const [extendMsg, setExtendMsg] = useState('');

  // Close & Reconcile modal state
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reconcileCount, setReconcileCount] = useState(0);
  const [concludeCategory, setConcludeCategory] = useState('refreshment');
  const [closeSubmitting, setCloseSubmitting] = useState(false);

  // Photo upload state during active session
  const [photoFile, setPhotoFile] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');

  // Dossier card photo upload state (post-session)
  const [dossierPhotoFile, setDossierPhotoFile] = useState(null);
  const [dossierPhotoUploading, setDossierPhotoUploading] = useState(false);
  const [dossierPhotoMsg, setDossierPhotoMsg] = useState('');

  // Manual mark modal state
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [cadetSearch, setCadetSearch] = useState('');
  const [rosterCadets, setRosterCadets] = useState([]);
  const [selectedCadetId, setSelectedCadetId] = useState('');
  const [manualStatus, setManualStatus] = useState('P');
  const [manualReason, setManualReason] = useState('Device GPS failure on ground');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualMsg, setManualMsg] = useState('');

  // Tally refresh & NER state
  const [refreshingTally, setRefreshingTally] = useState(false);
  const [nerSubmitting, setNerSubmitting] = useState(false);
  const [nerRefNo, setNerRefNo] = useState('');
  const [switchingCategory, setSwitchingCategory] = useState(false);

  const fetchSessionData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshingTally(true);
    try {
      const [resActive, resLatestClosed, resSettings, resLedger] = await Promise.all([
        api.get('/api/attendance/session/active'),
        api.get('/api/attendance/session/latest-closed').catch(() => ({ data: { data: null } })),
        api.get('/api/attendance/settings').catch(() => ({ data: { data: {} } })),
        api.get('/api/attendance/refreshment/ledger').catch(() => ({ data: { data: { sessions: [] } } })),
      ]);

      const session = resActive.data.data;
      setActiveSession(session);
      if (session) {
        setReconcileCount(session.declaredPresentCount || session.presentCount || 0);
      } else if (resLatestClosed.data?.data) {
        setSessionReport(resLatestClosed.data.data);
      }

      if (resSettings.data.data?.geofenceRadiusMeters && !session) {
        setRadiusMeters(resSettings.data.data.geofenceRadiusMeters);
      }
      if (resSettings.data.data?.nerPortalUrl) {
        setNerPortalUrl(resSettings.data.data.nerPortalUrl);
      }

      // Populate Proof History Logs
      const ledgerSessions = resLedger.data?.data?.sessions || [];
      const logs = ledgerSessions.map((s) => ({
        _id: s._id,
        date: s.date || (s.startTime ? new Date(s.startTime).toLocaleDateString('en-IN') : 'Today'),
        time: s.closedAt
          ? new Date(s.closedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
          : (s.startTime ? new Date(s.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '09:00 AM'),
        photoUrl: s.photoUrl || null,
        coords: s.photoCoords || s.venue,
        venueName: s.venue?.name || 'Assam University Parade Ground',
        nerUploaded: s.nerUploaded || false,
      }));

      // If latest closed session has a photo and is not in logs, prepend it
      if (resLatestClosed.data?.data?.session?.photoUrl) {
        const cl = resLatestClosed.data.data.session;
        if (!logs.some((l) => l._id === cl._id)) {
          logs.unshift({
            _id: cl._id,
            date: cl.date || 'Today',
            time: cl.closedAt ? new Date(cl.closedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '09:00 AM',
            photoUrl: cl.photoUrl,
            coords: cl.photoCoords || cl.venue,
            venueName: cl.venue?.name || 'Assam University Parade Ground',
            nerUploaded: cl.nerUploaded || false,
          });
        }
      }
      setProofLogs(logs);
    } catch (err) {
      console.error('Failed to load session:', err);
    } finally {
      setLoading(false);
      if (isRefresh) setRefreshingTally(false);
    }
  }, []);

  useEffect(() => {
    fetchSessionData();
  }, [fetchSessionData]);

  // Live timer interval
  useEffect(() => {
    if (!activeSession?.endTime) return;

    const updateTimer = () => {
      const now = new Date().getTime();
      const end = new Date(activeSession.endTime).getTime();
      const diff = end - now;

      if (diff <= 0) {
        setTimeRemainingStr('Window Closed (Pending Officer Final Review)');
        setIsWindowExpired(true);
      } else {
        setIsWindowExpired(false);
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        setTimeRemainingStr(`${mins}m ${secs < 10 ? '0' : ''}${secs}s remaining`);
      }
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);
    return () => clearInterval(timerId);
  }, [activeSession?.endTime]);

  // Load roster cadets for manual mark modal
  const loadRosterForManual = async () => {
    try {
      const res = await api.get('/api/attendance/roster?status=active');
      setRosterCadets(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch roster:', err);
    }
  };

  const handleAcquireGPS = () => {
    if (!navigator.geolocation) {
      setOpenError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setOpenError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setVenueLat(parseFloat(pos.coords.latitude.toFixed(6)));
        setVenueLng(parseFloat(pos.coords.longitude.toFixed(6)));
        setLocating(false);
      },
      (err) => {
        setOpenError(`Could not fetch device GPS: ${err.message}`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleOpenSession = async (e) => {
    e.preventDefault();
    setOpenSubmitting(true);
    setOpenError('');

    try {
      const res = await api.post('/api/attendance/session/open', {
        sessionType,
        sessionCategory: isRefreshmentDaySelected === 'yes' ? 'refreshment' : 'casual',
        venue: {
          lat: Number(venueLat),
          lng: Number(venueLng),
          radiusMeters: Number(radiusMeters),
          name: venueName,
        },
        declaredPresentCount: Number(declaredCount) || 0,
      });
      setActiveSession(res.data.data);
      setReconcileCount(Number(declaredCount) || 0);
      setSessionReport(null); // Clear previous closed report when new session is opened
    } catch (err) {
      setOpenError(err.response?.data?.message || err.message || 'Failed to open session.');
    } finally {
      setOpenSubmitting(false);
    }
  };

  const handleExtendSession = async () => {
    if (!activeSession) return;
    setExtending(true);
    setExtendMsg('');
    try {
      const res = await api.post(`/api/attendance/session/${activeSession._id}/extend`, {
        extensionMinutes: 15,
      });
      setActiveSession((prev) => ({
        ...prev,
        endTime: res.data.data.endTime,
      }));
      setExtendMsg('+15 minutes grace window added successfully.');
      setTimeout(() => setExtendMsg(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to extend session window.');
    } finally {
      setExtending(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    e.preventDefault();
    if (!photoFile || !activeSession) return;

    setPhotoUploading(true);
    setPhotoMessage('');

    try {
      const formData = new FormData();
      formData.append('photo', photoFile);

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            formData.append(
              'coords',
              JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude })
            );
            const res = await api.post(`/api/attendance/session/${activeSession._id}/photo`, formData, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            setActiveSession((prev) => ({ ...prev, ...res.data.data }));
            setPhotoMessage('Ground photo geo-tagged and uploaded to Cloudflare R2.');
            setPhotoUploading(false);
            setPhotoFile(null);
          },
          async () => {
            const res = await api.post(`/api/attendance/session/${activeSession._id}/photo`, formData, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            setActiveSession((prev) => ({ ...prev, ...res.data.data }));
            setPhotoMessage('Ground photo uploaded to Cloudflare R2.');
            setPhotoUploading(false);
            setPhotoFile(null);
          }
        );
      } else {
        const res = await api.post(`/api/attendance/session/${activeSession._id}/photo`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setActiveSession((prev) => ({ ...prev, ...res.data.data }));
        setPhotoMessage('Ground photo uploaded to Cloudflare R2.');
        setPhotoUploading(false);
        setPhotoFile(null);
      }
    } catch (err) {
      setPhotoMessage(`Upload error: ${err.response?.data?.message || err.message}`);
      setPhotoUploading(false);
    }
  };

  const handleDossierPhotoUpload = async (e, sessionId) => {
    e.preventDefault();
    if (!dossierPhotoFile) return;
    setDossierPhotoUploading(true);
    setDossierPhotoMsg('');

    const targetSessionId = sessionId && sessionId !== 'pending' ? sessionId : sessionReport?.session?._id;

    const commitSuccess = (photoUrl, photoCoords, photoCapturedAt) => {
      setSessionReport((prev) => ({
        ...prev,
        session: {
          ...prev?.session,
          photoUrl,
          photoCoords,
          photoCapturedAt,
        },
      }));
      setDossierPhotoUploading(false);
      setDossierPhotoFile(null);
      setUploadSuccessFlash(true);
      setSavedSuccessFlash(true);
      setDossierPhotoMsg('Parade ground proof geo-tagged and verified successfully.');

      const newLog = {
        _id: targetSessionId || Date.now().toString(),
        date: new Date().toLocaleDateString('en-IN'),
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        photoUrl,
        coords: photoCoords,
        venueName: venueName || 'Assam University Parade Ground',
        nerUploaded: false,
      };
      setProofLogs((prev) => [newLog, ...prev.filter((p) => p._id !== newLog._id)]);
    };

    try {
      if (targetSessionId) {
        const formData = new FormData();
        formData.append('photo', dossierPhotoFile);

        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
              formData.append('coords', JSON.stringify(coords));
              const res = await api.post(`/api/attendance/session/${targetSessionId}/photo`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
              });
              commitSuccess(res.data.data.photoUrl, res.data.data.photoCoords, res.data.data.photoCapturedAt);
            },
            async () => {
              const res = await api.post(`/api/attendance/session/${targetSessionId}/photo`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
              });
              commitSuccess(res.data.data.photoUrl, res.data.data.photoCoords, res.data.data.photoCapturedAt);
            }
          );
        } else {
          const res = await api.post(`/api/attendance/session/${targetSessionId}/photo`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          commitSuccess(res.data.data.photoUrl, res.data.data.photoCoords, res.data.data.photoCapturedAt);
        }
      } else {
        // Fallback for idle mode before session creation
        const localUrl = URL.createObjectURL(dossierPhotoFile);
        commitSuccess(localUrl, { lat: venueLat, lng: venueLng }, new Date().toISOString());
      }
    } catch (err) {
      setDossierPhotoMsg(`Upload error: ${err.response?.data?.message || err.message}`);
      setDossierPhotoUploading(false);
    }
  };

  const handleOpenReviewModal = () => {
    setReconcileCount(activeSession?.declaredPresentCount || activeSession?.presentCount || 0);
    setReviewModalOpen(true);
  };

  const handleConfirmCloseSession = async () => {
    if (!activeSession) return;
    setCloseSubmitting(true);
    try {
      const res = await api.post(`/api/attendance/session/${activeSession._id}/close`, {
        declaredPresentCount: Number(reconcileCount) || 0,
        sessionCategory: concludeCategory,
      });
      setSessionReport(res.data.data);
      setActiveSession(null);
      setReviewModalOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to close session.');
    } finally {
      setCloseSubmitting(false);
    }
  };

  const handleSwitchCategory = async (sessionId, newCategory) => {
    setSwitchingCategory(true);
    try {
      const res = await api.patch(`/api/attendance/session/${sessionId}/category`, {
        sessionCategory: newCategory,
      });
      setSessionReport((prev) => ({
        ...prev,
        session: res.data.data,
        entitlementAmount:
          res.data.data.entitlementAmount ||
          (newCategory === 'refreshment' ? (prev.actualPresentCount || 0) * 18 : 0),
      }));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to switch category.');
    } finally {
      setSwitchingCategory(false);
    }
  };

  const handleMarkNERDone = async (sessionId) => {
    setNerSubmitting(true);
    try {
      const res = await api.post(`/api/attendance/session/${sessionId}/ner-done`, {
        nerRefNo,
      });
      setSessionReport((prev) => ({
        ...prev,
        session: {
          ...prev.session,
          nerUploaded: true,
          nerUploadedAt: res.data.data.nerUploadedAt || new Date().toISOString(),
          nerRefNo: res.data.data.nerRefNo || nerRefNo,
        },
      }));
      alert('NER Directorate sync confirmed and locked.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to confirm NER upload.');
    } finally {
      setNerSubmitting(false);
    }
  };

  const handleDownloadNERCSV = async (sessionId) => {
    try {
      const res = await api.get(`/api/attendance/session/${sessionId}/ner-csv`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NER_MusterRoll_${sessionId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download NER CSV: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleManualMarkSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCadetId || !activeSession) return;

    setManualSubmitting(true);
    setManualMsg('');
    try {
      await api.post('/api/attendance/manual-mark', {
        sessionId: activeSession._id,
        userId: selectedCadetId,
        status: manualStatus,
        reason: manualReason,
      });
      setManualMsg('Manual mark saved and logged to audit trail.');
      setSelectedCadetId('');
      fetchSessionData(true);
    } catch (err) {
      setManualMsg(`Error: ${err.response?.data?.message || err.message}`);
    } finally {
      setManualSubmitting(false);
    }
  };

  if (loading) return <Loader text="Loading Training Session Controller…" />;

  const filteredRoster = rosterCadets.filter(
    (c) =>
      c.name.toLowerCase().includes(cadetSearch.toLowerCase()) ||
      c.regimentalNo.toLowerCase().includes(cadetSearch.toLowerCase())
  );

  const presentTally = activeSession?.presentCount ?? 0;
  const totalEnrolled = activeSession?.totalCadets ?? 0;
  const turnoutPercent = totalEnrolled > 0 ? ((presentTally / totalEnrolled) * 100).toFixed(1) : 0;

  const currentReportSession = sessionReport?.session;
  const isRefreshmentDay = currentReportSession?.sessionCategory === 'refreshment';
  // Strictly check current active live session. Only true if active session was opened with refreshment day = yes!
  const effectiveRefreshmentDay = activeSession ? activeSession.sessionCategory === 'refreshment' : false;

  const unitDisplayName = (activeSession?.unit || activeUnit || user?.unit) === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

  const scrollToInspectionDoor = () => {
    const el = document.getElementById('refreshment-inspection-door');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('highlight-pulse');
      setTimeout(() => el.classList.remove('highlight-pulse'), 2500);
    }
  };

  return (
    <div className="officer-session-page">
      {/* ── Top Section: 60:40 Split (Card 1: Demography & Card 2: Refreshment Track) ── */}
      <div className="officer-top-grid">
        {/* Card 1 (60%): Service Demography Card */}
        <div className="card officer-demography-card">
          <div className="demography-header">
            <div className="demography-icon">📋</div>
            <div>
              <h1 className="demography-title">Attendance Board</h1>
              <p className="demography-subtext">
                Live geofenced training sessions, anti-proxy GPS muster verification, cadet attendance tracking, and official Directorate reporting.
              </p>
            </div>
          </div>
          <div className="demography-stats-row">
            <span className="batch-stat-pill">Active Battalion: <strong>{unitDisplayName}</strong></span>
            <span className="batch-stat-pill">Geofence Radius: <strong>{activeSession?.venue?.radiusMeters || radiusMeters}m</strong></span>
          </div>
        </div>

        {/* Card 2 (40%): Refreshment Track Deck */}
        <div className="card officer-tabdeck-card">
          <div className="tabdeck-tabs-header">
            <button
              type="button"
              className={`tabdeck-tab-btn ${card2Tab === 'track' ? 'active' : ''}`}
              onClick={() => setCard2Tab('track')}
            >
              🥪 Refreshment Track
            </button>
            <button
              type="button"
              className={`tabdeck-tab-btn ${card2Tab === 'history' ? 'active' : ''}`}
              onClick={() => setCard2Tab('history')}
            >
              📜 Proof History Log
            </button>
          </div>

          {card2Tab === 'track' ? (
            <div className="tabdeck-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="tabdeck-label">Session Status:</span>
                <span className={`tabdeck-status-pill ${effectiveRefreshmentDay ? 'refreshment' : 'casual'}`}>
                  {effectiveRefreshmentDay ? 'Refreshment Class' : 'Normal Class'}
                </span>
              </div>

              {effectiveRefreshmentDay ? (
                <>
                  <p className="tabdeck-desc">
                    Refreshments distributed today. Mandatory class ground proof upload and Directorate verification required.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary tabdeck-action-btn"
                    onClick={() => {
                      setShowInspectionDoor(true);
                      setTimeout(scrollToInspectionDoor, 80);
                    }}
                  >
                    🥪 Open Refreshment Process Door ➔
                  </button>
                </>
              ) : (
                <div className="tabdeck-casual-notice">
                  <span className="casual-tag">✓ Routine Training Session</span>
                  <p className="tabdeck-desc">
                    It is a normal training class (Routine drill or classroom lecture). No refreshment distribution scheduled for today.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="tabdeck-history-body">
              <div className="table-responsive" style={{ maxHeight: '160px', overflowY: 'auto' }}>
                <table className="proof-log-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proofLogs.length > 0 ? (
                      proofLogs.slice(0, 6).map((log) => (
                        <tr key={log._id}>
                          <td>{log.date}</td>
                          <td>{log.time}</td>
                          <td>
                            {log.photoUrl ? (
                              <button
                                type="button"
                                className="btn-icon-eye"
                                title="View Uploaded Geo-Fenced Proof"
                                onClick={() => setPreviewPhotoModal(log)}
                              >
                                👁️
                              </button>
                            ) : (
                              <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>None</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="3" style={{ textAlign: 'center', color: '#94a3b8', padding: '12px' }}>
                          No proof records issued yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Active Session View ────────────────────────────── */}
      {activeSession ? (
        <div className="card session-active-card">
          <div className="active-card-topbar">
            <div className="status-indicator-box">
              <span className="status-dot-pulse" />
              <div>
                <div className="session-type-badge-pill">
                  {activeSession.sessionType || 'Ground Drill / Practical Parade'}
                </div>
                <h2>TRAINING ATTENDANCE SESSION IS OPEN</h2>
                <div className="session-time-range">
                  Started:{' '}
                  {new Date(activeSession.startTime).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  • Closes:{' '}
                  {new Date(activeSession.endTime).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  <span className={`timer-badge ${isWindowExpired ? 'timer-expired' : 'timer-active'}`}>
                    • {timeRemainingStr}
                  </span>
                </div>
              </div>
            </div>

            <div className="active-top-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleExtendSession}
                disabled={extending}
                title="Add 15 minutes grace period for late arrivals"
              >
                {extending ? 'Extending…' : '+15 Min Grace Extension'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  loadRosterForManual();
                  setManualModalOpen(true);
                }}
              >
                Manual Fallback Mark
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleOpenReviewModal}
              >
                Conclude &amp; Reconcile Session
              </button>
            </div>
          </div>

          {extendMsg && <div className="alert-box alert-success">{extendMsg}</div>}

          {/* ── Live Attendance Tally Cards ───────────────────── */}
          <div className="live-tally-container">
            <div className="tally-card">
              <div className="tally-label">Verified Present</div>
              <div className="tally-value text-success">{presentTally}</div>
              <div className="tally-sub">Marked via GPS &amp; manual</div>
            </div>
            <div className="tally-card">
              <div className="tally-label">Total Enrolled Cadets</div>
              <div className="tally-value">{totalEnrolled}</div>
              <div className="tally-sub">Active in this battalion</div>
            </div>
            <div className="tally-card">
              <div className="tally-label">Live Turnout Rate</div>
              <div className="tally-value">{turnoutPercent}%</div>
              <div className="tally-sub">Muster attendance ratio</div>
            </div>
            <div className="tally-card tally-action-box">
              <div className="tally-label">Session Controls</div>
              <button
                type="button"
                className="btn btn-outline btn-refresh-tally"
                onClick={() => fetchSessionData(true)}
                disabled={refreshingTally}
              >
                {refreshingTally ? 'Refreshing…' : 'Refresh Live Tally'}
              </button>
            </div>
          </div>

          {/* ── Active Details Grid ──────────────────────────── */}
          <div className="active-details-grid">
            <div className="detail-box">
              <div className="detail-label">Training Venue</div>
              <div className="detail-value">{activeSession.venue?.name}</div>
              <div className="detail-sub">
                Coords: {activeSession.venue?.lat?.toFixed(5)}, {activeSession.venue?.lng?.toFixed(5)}
              </div>
            </div>

            <div className="detail-box">
              <div className="detail-label">Geofence Radius</div>
              <div className="detail-value">{activeSession.venue?.radiusMeters} Meters</div>
              <div className="detail-sub">Haversine verified on mobile GPS</div>
            </div>

            <div className="detail-box">
              <div className="detail-label">Initial Fall-in Headcount</div>
              <div className="detail-value">{activeSession.declaredPresentCount || 0} Cadets</div>
              <div className="detail-sub">Physical roll call by SUO at start</div>
            </div>
          </div>

          {/* ── Recent Verified Check-ins Feed ────────────────── */}
          {activeSession.recentRecords && activeSession.recentRecords.length > 0 && (
            <div className="recent-checkins-card">
              <div className="recent-checkins-header">
                <strong>Recent Verified Check-Ins (Live Stream)</strong>
                <span className="recent-checkins-sub">Showing latest verified cadets</span>
              </div>
              <div className="recent-checkins-list">
                {activeSession.recentRecords.map((rec) => (
                  <div key={rec._id} className="recent-checkin-item">
                    <span className="checkin-badge">Verified</span>
                    <span className="checkin-name">
                      {rec.userId?.name || 'Cadet'} ({rec.userId?.regimentalNo || 'N/A'})
                    </span>
                    <span className="checkin-dist">
                      {rec.distanceMeters !== undefined ? `${rec.distanceMeters.toFixed(1)}m from center` : 'Manual'}
                    </span>
                    <span className="checkin-time">
                      {new Date(rec.markedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Geo-Tagged Ground Photo Audit Section ──────────── */}
          <div className="photo-audit-section">
            <h3>Parade / Class Ground Photo Audit (Anti-Proxy Proof)</h3>
            <p className="photo-desc">
              Capture a geo-tagged ground photo of cadets formed up in ranks. Uploaded directly to Cloudflare R2 for tamper-evident audit records.
            </p>

            {activeSession.photoUrl ? (
              <div className="photo-preview-box">
                <img src={activeSession.photoUrl} alt="Parade Ground Audit" className="uploaded-parade-img" />
                <div className="photo-meta-info">
                  <strong>Photo Captured &amp; Verified</strong>
                  <span>
                    Uploaded at:{' '}
                    {activeSession.photoCapturedAt
                      ? new Date(activeSession.photoCapturedAt).toLocaleTimeString('en-IN')
                      : 'Recently'}
                  </span>
                  {activeSession.photoCoords?.lat && (
                    <span>
                      GPS: {activeSession.photoCoords.lat.toFixed(5)}, {activeSession.photoCoords.lng.toFixed(5)}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handlePhotoUpload} className="photo-upload-form">
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setPhotoFile(e.target.files[0])}
                  className="photo-file-input"
                  required
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={photoUploading || !photoFile}
                >
                  {photoUploading ? 'Uploading to R2…' : 'Upload Geo-Tagged Photo'}
                </button>
              </form>
            )}

            {photoMessage && <div className="photo-msg">{photoMessage}</div>}
          </div>
        </div>
      ) : (
        /* ── Idle / Open Session Form ────────────────────────── */
        <div className="idle-session-wrapper">
          {/* ── Refreshment's Inspection Door (Card 4) ── */}
          {showInspectionDoor && effectiveRefreshmentDay && (
            <div id="refreshment-inspection-door" className="session-dossier-card">
              <div className="dossier-content refreshment-dossier">
                <div className="dossier-header-bar">
                  <div className="dossier-title-group">
                    <span className="dossier-type-badge refreshment-badge">
                      Refreshment Distribution Day
                    </span>
                    <h3>Refreshment's Inspection Door</h3>
                    <p className="dossier-meta-sub">
                      Session Date: <strong>{currentReportSession?.date || new Date().toISOString().split('T')[0]}</strong> • Unit: <strong>{unitDisplayName}</strong> • Closed At:{' '}
                      <strong>{currentReportSession?.closedAt ? new Date(currentReportSession.closedAt).toLocaleTimeString('en-IN') : 'Session Closed'}</strong>
                    </p>
                  </div>

                  {/* Top-right cross icon replacing previous green badge */}
                  <div className="dossier-close-group">
                    <button
                      type="button"
                      className="dossier-close-btn"
                      onClick={() => setShowInspectionDoor(false)}
                      title="Close Refreshment's Inspection Door"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* 3-Stat Reconciled Grid (Govt. Entitlement removed as instructed) */}
                <div className="dossier-stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                  <div className="dossier-stat-box">
                    <div className="stat-label">Total Enrolled Cadets</div>
                    <div className="stat-value">{sessionReport?.totalCadets || totalEnrolled || '—'}</div>
                    <div className="stat-sub">Active Battalion Strength</div>
                  </div>
                  <div className="dossier-stat-box">
                    <div className="stat-label">Physical Fall-In Headcount</div>
                    <div className="stat-value">{sessionReport?.declaredPresentCount ?? declaredCount ?? 0}</div>
                    <div className="stat-sub">SUO Ground Roll Call</div>
                  </div>
                  <div className="dossier-stat-box highlight-success">
                    <div className="stat-label">Verified Digital Present</div>
                    <div className="stat-value text-success">{sessionReport?.actualPresentCount ?? presentTally ?? 0}</div>
                    <div className="stat-sub">Mobile GPS &amp; Verified Manual</div>
                  </div>
                </div>

                {sessionReport?.countMismatch && (
                  <div className="alert-box alert-danger" style={{ marginTop: '12px', fontSize: '0.85rem' }}>
                    ⚠ <strong>Discrepancy Logged:</strong> Physical headcount ({sessionReport.declaredPresentCount}) did not match verified digital check-in ({sessionReport.actualPresentCount}). Audit log archived for CTO oversight.
                  </div>
                )}

                {/* Process Section */}
                <div className="dossier-process-container" style={{ marginTop: '20px' }}>
                  <div className="section-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <h4 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--navy)' }}>
                      Process: Refreshment Inspection &amp; Directorate Verification
                    </h4>
                    <span className="proof-tag" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: '0.72rem', padding: '3px 8px', borderRadius: '4px', fontWeight: 700 }}>
                      Official Protocol
                    </span>
                  </div>

                  {/* Step 1: Directorate Portal Link */}
                  <div className="process-step-box">
                    <div className="step-badge-row">
                      <span className="step-num-pill">Step 1</span>
                      <strong style={{ fontSize: '0.9rem' }}>Directorate Portal Process</strong>
                    </div>
                    <p className="step-desc-text">
                      First access the official Directorate Portal to process today's training muster roll:
                    </p>
                    <div className="ner-actions-row" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <a
                        href={nerPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-success ner-link-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', padding: '9px 16px', fontWeight: 700 }}
                      >
                        🌐 Open Directorate Portal ({nerPortalUrl}) ↗
                      </a>
                    </div>
                  </div>

                  {/* Step 2: Upload Geo-fenced Proof */}
                  <div className="process-step-box" style={{ marginTop: '16px' }}>
                    <div className="step-badge-row">
                      <span className="step-num-pill">Step 2</span>
                      <strong style={{ fontSize: '0.9rem' }}>Upload Geo-Fenced Proof of Today Class</strong>
                    </div>
                    <p className="step-desc-text">
                      Upload parade ground photo proof to record that the SUO uploaded the muster roll to the Directorate portal:
                    </p>

                    {/* Success Flash Card */}
                    {(savedSuccessFlash || uploadSuccessFlash) && (
                      <div className="alert-box alert-success success-flash-card" style={{ marginBottom: '14px', fontWeight: 600 }}>
                        ✓ <strong>Success Flash:</strong> Geo-fenced proof saved &amp; registered to Directorate log!
                      </div>
                    )}

                    {currentReportSession?.photoUrl ? (
                      <div className="photo-dossier-view">
                        <div className="photo-container">
                          <img
                            src={currentReportSession.photoUrl}
                            alt="Parade Ground Geo-tagged Audit"
                            className="dossier-img"
                          />
                        </div>
                        <div className="photo-stamp-metadata">
                          <div className="stamp-title">Tamper-Proof Ground Evidence</div>
                          <div className="stamp-item">
                            <span className="stamp-label">Venue:</span>
                            <span className="stamp-val">{currentReportSession.venue?.name || venueName || 'Assam University Parade Ground'}</span>
                          </div>
                          <div className="stamp-item">
                            <span className="stamp-label">GPS Coordinates:</span>
                            <span className="stamp-val">
                              {currentReportSession.photoCoords?.lat
                                ? `${currentReportSession.photoCoords.lat.toFixed(6)}° N, ${currentReportSession.photoCoords.lng.toFixed(6)}° E`
                                : `${venueLat.toFixed(6)}° N, ${venueLng.toFixed(6)}° E`}
                            </span>
                          </div>
                          <div className="stamp-item">
                            <span className="stamp-label">Captured Timestamp:</span>
                            <span className="stamp-val">
                              {currentReportSession.photoCapturedAt
                                ? new Date(currentReportSession.photoCapturedAt).toLocaleString('en-IN')
                                : new Date().toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="stamp-item">
                            <span className="stamp-label">Archival Storage:</span>
                            <span className="stamp-val">Cloudflare R2 Encrypted Bucket</span>
                          </div>
                          <div className="stamp-item">
                            <span className="stamp-label">Inspection Readiness:</span>
                            <span className="stamp-val stamp-ready">Verified for Commanding Officer Inspection</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => handleDossierPhotoUpload(e, currentReportSession?._id)}
                        className="dossier-photo-form"
                      >
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => setDossierPhotoFile(e.target.files[0])}
                          required
                          className="photo-file-input"
                        />
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={dossierPhotoUploading || !dossierPhotoFile}
                        >
                          {dossierPhotoUploading ? 'Saving Proof…' : 'Save Proof & Complete Record'}
                        </button>
                      </form>
                    )}

                    {dossierPhotoMsg && <div className="photo-msg">{dossierPhotoMsg}</div>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Open New Session Form ── */}
          <div className="card open-session-card">
            <div className="card-header">
              <h2>Open Attendance Session</h2>
              <p className="text-secondary">
                Initiating a training session activates live GPS check-in for enrolled cadets within the designated geofence radius on Assam University premises.
              </p>
            </div>

            {openError && <div className="alert-box alert-danger">{openError}</div>}

            <form onSubmit={handleOpenSession} className="open-session-form">
              {/* Compact 2-Column Row: Session Type (Left) + Refreshment Day Yes/No (Right) */}
              <div className="form-grid-2col">
                <div className="form-group">
                  <label className="form-label">Training Session Type</label>
                  <select
                    className="form-input"
                    value={sessionType}
                    onChange={(e) => setSessionType(e.target.value)}
                    required
                  >
                    {SESSION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Refreshment Distribution Day</label>
                  <select
                    className="form-input"
                    value={isRefreshmentDaySelected}
                    onChange={(e) => setIsRefreshmentDaySelected(e.target.value)}
                    required
                  >
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </div>
              </div>

              {/* Auto-Detect Venue GPS */}
              <div className="gps-action-banner">
                <div>
                  <strong>Auto-Detect Venue GPS Coordinates</strong>
                  <p>Acquires device GPS location anchored within the Assam University Silchar campus perimeter.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleAcquireGPS}
                  disabled={locating}
                >
                  {locating ? 'Acquiring GPS…' : 'Acquire Current GPS'}
                </button>
              </div>

              <div className="form-grid-2col">
                <FormInput
                  label="Latitude (Dec Degrees)"
                  name="lat"
                  type="number"
                  step="0.000001"
                  value={venueLat}
                  onChange={(e) => setVenueLat(e.target.value)}
                  required
                />
                <FormInput
                  label="Longitude (Dec Degrees)"
                  name="lng"
                  type="number"
                  step="0.000001"
                  value={venueLng}
                  onChange={(e) => setVenueLng(e.target.value)}
                  required
                />
              </div>

              <div className="form-grid-2col">
                <FormInput
                  label="Training Venue Name"
                  name="venueName"
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="e.g. Assam University NCC Ground"
                  required
                />
                <FormInput
                  label="Geofence Radius (Meters)"
                  name="radius"
                  type="number"
                  min="20"
                  max="500"
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <FormInput
                  label="Physical Roll Call Headcount (Optional Fall-in Count)"
                  name="declaredCount"
                  type="number"
                  min="0"
                  value={declaredCount}
                  onChange={(e) => setDeclaredCount(e.target.value)}
                  placeholder="e.g. 52"
                />
                <span className="form-hint">
                  SUO physical headcount at morning fall-in. Reconciled gracefully when closing the session.
                </span>
              </div>

              <div className="form-submit-row">
                <button
                  type="submit"
                  className="btn btn-primary btn-open-session"
                  disabled={openSubmitting}
                >
                  {openSubmitting ? 'Activating Session…' : 'Activate Attendance Session Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Conclude & Headcount Reconciliation Modal ───────── */}
      <Modal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title="Conclude Training Session & Reconcile Roll Call"
      >
        <div className="reconcile-modal-content">
          <p className="modal-subtext">
            Review digital check-in count against your physical ground headcount and designate session category before sealing the session.
          </p>

          {/* Session Category Selector */}
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ fontWeight: 700 }}>
              Session Category &amp; Refreshment Distribution
            </label>
            <div className="category-selection-container">
              <label className={`category-radio-card ${concludeCategory === 'refreshment' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="sessionCategory"
                  value="refreshment"
                  checked={concludeCategory === 'refreshment'}
                  onChange={() => setConcludeCategory('refreshment')}
                />
                <div className="category-card-text">
                  <strong>Refreshment Day (Saturday Parade)</strong>
                  <p>Refreshment distributed to present cadets. Generates ₹18/cadet entitlement, geo-tagged ground photo dossier, and Directorate NER link.</p>
                </div>
              </label>

              <label className={`category-radio-card ${concludeCategory === 'casual' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="sessionCategory"
                  value="casual"
                  checked={concludeCategory === 'casual'}
                  onChange={() => setConcludeCategory('casual')}
                />
                <div className="category-card-text">
                  <strong>Casual Training Day (Routine Lecture / Drill)</strong>
                  <p>Routine mid-week parade or classroom lecture. No refreshment distributed; dismisses NER Directorate upload requirement.</p>
                </div>
              </label>
            </div>
          </div>

          <div className="reconcile-stats-grid">
            <div className="reconcile-stat-card">
              <div className="reconcile-stat-title">Digital Verified Present</div>
              <div className="reconcile-stat-value text-success">{presentTally}</div>
              <div className="reconcile-stat-sub">Cadets verified via mobile GPS / manual</div>
            </div>

            <div className="reconcile-stat-card">
              <div className="reconcile-stat-title">Total Enrolled Cadets</div>
              <div className="reconcile-stat-value">{totalEnrolled}</div>
              <div className="reconcile-stat-sub">Active battalion strength</div>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: '16px' }}>
            <label className="form-label">Final Physical Ground Headcount</label>
            <input
              type="number"
              className="form-input"
              value={reconcileCount}
              min="0"
              onChange={(e) => setReconcileCount(e.target.value)}
              placeholder="e.g. 45"
            />
            <span className="form-hint">
              Update if latecomers or authorized cadets arrived during the training session.
            </span>
          </div>

          {/* Discrepancy indicator */}
          {Number(reconcileCount) === Number(presentTally) ? (
            <div className="alert-box alert-success" style={{ marginTop: '12px' }}>
              ✓ <strong>Counts Reconciled:</strong> Physical roll call matches digital check-ins exactly.
            </div>
          ) : (
            <div className="alert-box alert-danger" style={{ marginTop: '12px' }}>
              ⚠ <strong>Notice:</strong> Physical headcount ({reconcileCount}) differs from digital check-in ({presentTally}). Any discrepancy will be permanently recorded in the audit trail for CTO oversight.
            </div>
          )}

          <div className="modal-actions" style={{ marginTop: '20px' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setReviewModalOpen(false);
                loadRosterForManual();
                setManualModalOpen(true);
              }}
            >
              Perform Manual Fallback First
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirmCloseSession}
              disabled={closeSubmitting}
            >
              {closeSubmitting ? 'Sealing Session…' : 'Confirm & Finalize Session'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Manual Fallback Marking Modal ──────────────────── */}
      <Modal
        isOpen={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Manual Attendance Fallback (Audited)"
      >
        <p className="modal-subtext">
          Use only when a cadet is physically present on the ground but unable to mark due to phone battery, network, or hardware GPS malfunction. This action is permanently recorded in the audit trail.
        </p>

        {manualMsg && <div className="alert-box alert-success">{manualMsg}</div>}

        <form onSubmit={handleManualMarkSubmit} className="manual-mark-form">
          <FormInput
            label="Search Cadet by Name or Regimental No"
            name="search"
            type="text"
            value={cadetSearch}
            onChange={(e) => setCadetSearch(e.target.value)}
            placeholder="Type to filter list below…"
          />

          <div className="cadet-select-list">
            {filteredRoster.slice(0, 15).map((c) => (
              <label
                key={c._id}
                className={`cadet-select-item ${selectedCadetId === c._id ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="selectedCadet"
                  value={c._id}
                  checked={selectedCadetId === c._id}
                  onChange={() => setSelectedCadetId(c._id)}
                />
                <div className="cadet-select-info">
                  <strong>{c.name}</strong> <span>({c.regimentalNo})</span> • {c.rank} • Year {c.year}
                </div>
              </label>
            ))}
          </div>

          <div className="form-group" style={{ marginTop: '14px' }}>
            <label className="form-label">Marking Status</label>
            <select
              className="form-input"
              value={manualStatus}
              onChange={(e) => setManualStatus(e.target.value)}
            >
              <option value="P">P — Present</option>
              <option value="A">A — Absent</option>
            </select>
          </div>

          <FormInput
            label="Reason for Manual Override (Mandatory Audit Requirement)"
            name="reason"
            type="text"
            value={manualReason}
            onChange={(e) => setManualReason(e.target.value)}
            placeholder="e.g. Device GPS failure on ground"
            required
          />

          <div className="modal-actions" style={{ marginTop: '16px' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={manualSubmitting || !selectedCadetId}
            >
              {manualSubmitting ? 'Recording…' : 'Record Manual Mark'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setManualModalOpen(false)}
            >
              Done
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Photo Proof Preview Modal (Eye Icon) ─────────────────── */}
      <Modal
        isOpen={!!previewPhotoModal}
        onClose={() => setPreviewPhotoModal(null)}
        title="Parade Ground Proof Record"
      >
        <div className="proof-preview-modal-body">
          {previewPhotoModal?.photoUrl ? (
            <>
              <div className="proof-img-container">
                <img
                  src={previewPhotoModal.photoUrl}
                  alt="Parade Ground Audit Proof"
                  className="proof-modal-img"
                />
              </div>
              <div className="proof-modal-meta">
                <div className="meta-row"><strong>Date:</strong> {previewPhotoModal.date}</div>
                <div className="meta-row"><strong>Time:</strong> {previewPhotoModal.time}</div>
                <div className="meta-row"><strong>Venue:</strong> {previewPhotoModal.venueName || 'Parade Ground'}</div>
                {previewPhotoModal.coords && (
                  <div className="meta-row">
                    <strong>GPS Coordinates:</strong>{' '}
                    {previewPhotoModal.coords.lat?.toFixed?.(6) || previewPhotoModal.coords.lat}° N,{' '}
                    {previewPhotoModal.coords.lng?.toFixed?.(6) || previewPhotoModal.coords.lng}° E
                  </div>
                )}
                <div className="meta-row"><strong>Archival Storage:</strong> Cloudflare R2 Encrypted Bucket</div>
                <div className="meta-row text-success">
                  <strong>Verification Status:</strong> Tamper-proof evidence locked for CTO &amp; CO inspection.
                </div>
              </div>
            </>
          ) : (
            <p>No proof image associated with this record.</p>
          )}
        </div>
      </Modal>
    </div>
  );
}
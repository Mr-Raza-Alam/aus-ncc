import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import api from '../../../shared/api/axios';
import { formatDateIST, formatTimeIST, getTodayISTIso } from '../../../shared/utils/dateTime';
import Loader from '../../../components/Loader/Loader';
import Modal from '../../../components/Modal/Modal';
import FormInput from '../../../components/FormInput/FormInput';
import Pagination from '../../../components/Pagination/Pagination';
import VenueMapPicker from '../../../components/VenueMapPicker/VenueMapPicker';
import './OfficerSessionView.css';

const LIVE_PAGE_SIZE = 10;

const SESSION_TYPES = [
  'Ground Drill / Practical Parade',
  'Theory / Classroom Lecture',
  'Firing / Range Practice',
  'Special / Camp Training',
];

export default function OfficerSessionView() {
  const { user, activeUnit, isCTO, isLeadAdmin } = useAuth();
  const canConfigure = isCTO || isLeadAdmin;
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState(null);
  const [sessionReport, setSessionReport] = useState(null);

  // Open session launch state
  const [sessionType, setSessionType] = useState('Ground Drill / Practical Parade');
  const [isRefreshmentDaySelected, setIsRefreshmentDaySelected] = useState('no');
  const [targetYears, setTargetYears] = useState([1, 2, 3]);
  const [venueLat, setVenueLat] = useState(24.6865);
  const [venueLng, setVenueLng] = useState(92.7483);
  const [venueName, setVenueName] = useState('Assam University Parade Ground');
  const [radiusMeters, setRadiusMeters] = useState(100);
  const [windowMinutes, setWindowMinutes] = useState(30);
  const [declaredCount, setDeclaredCount] = useState('');
  const [locating, setLocating] = useState(false);
  const [openError, setOpenError] = useState('');
  const [openSubmitting, setOpenSubmitting] = useState(false);
  const [nerPortalUrl, setNerPortalUrl] = useState('https://nerdashboard.com/');

  // Live Session Configuration modal state
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [configDraft, setConfigDraft] = useState({
    defaultVenueName: 'Assam University Parade Ground',
    defaultVenueLat: '24.6865',
    defaultVenueLng: '92.7483',
    geofenceRadiusMeters: '100',
    attendanceWindowMinutes: '30',
  });
  const [configSaving, setConfigSaving] = useState(false);
  const [configError, setConfigError] = useState('');
  const [configMsg, setConfigMsg] = useState('');
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState(null);
  const [launchReset, setLaunchReset] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());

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

  // Live Attendance Panel state
  const [liveRoster, setLiveRoster] = useState([]);
  const [liveRosterLoading, setLiveRosterLoading] = useState(false);
  const [liveYearFilter, setLiveYearFilter] = useState('all');
  const [livePage, setLivePage] = useState(1);
  const [togglingUserId, setTogglingUserId] = useState(null);

  const fetchLiveRoster = useCallback(async (sessionId) => {
    if (!sessionId) {
      setLiveRoster([]);
      return;
    }
    setLiveRosterLoading(true);
    try {
      const res = await api.get(`/api/attendance/session/${sessionId}/live-roster`);
      const payload = res.data?.data;
      setLiveRoster(Array.isArray(payload?.roster) ? payload.roster : []);
      if (payload) {
        setActiveSession((prev) =>
          prev && prev._id === sessionId
            ? { ...prev, presentCount: payload.presentCount, totalCadets: payload.totalCadets }
            : prev
        );
      }
    } catch (err) {
      console.error('Failed to load live roster:', err);
    } finally {
      setLiveRosterLoading(false);
    }
  }, []);

  const fetchSessionData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshingTally(true);
    try {
      const [resActive, resLatestClosed, resSettings] = await Promise.all([
        api.get('/api/attendance/session/active'),
        api.get('/api/attendance/session/latest-closed').catch(() => ({ data: { data: null } })),
        api.get('/api/attendance/settings').catch(() => ({ data: { data: {} } })),
      ]);

      const session = resActive.data.data;
      setActiveSession(session);
      if (session) {
        setReconcileCount(session.presentCount || 0);
        setConcludeCategory(session.sessionCategory || 'casual');
        await fetchLiveRoster(session._id);
      } else {
        setLiveRoster([]);
        if (resLatestClosed.data?.data) {
          setSessionReport(resLatestClosed.data.data);
        }
      }

      const s = resSettings.data?.data;
      if (s) {
        if (s.defaultVenueName) setVenueName(s.defaultVenueName);
        if (s.defaultVenueLat !== undefined && s.defaultVenueLat !== null) setVenueLat(s.defaultVenueLat);
        if (s.defaultVenueLng !== undefined && s.defaultVenueLng !== null) setVenueLng(s.defaultVenueLng);
        if (s.geofenceRadiusMeters) setRadiusMeters(s.geofenceRadiusMeters);
        if (s.attendanceWindowMinutes) setWindowMinutes(s.attendanceWindowMinutes);
        if (s.nerPortalUrl) setNerPortalUrl(s.nerPortalUrl);
        if (Array.isArray(s.activeYears) && s.activeYears.length > 0 && !session) {
          setTargetYears(s.activeYears);
        }
      }
    } catch (err) {
      console.error('Failed to load session:', err);
    } finally {
      setLoading(false);
      if (isRefresh) setRefreshingTally(false);
    }
  }, [fetchLiveRoster]);

  useEffect(() => {
    setLivePage(1);
  }, [liveYearFilter]);

  const handleToggleCadetStatus = async (row) => {
    if (!activeSession?._id) return;
    const nextStatus = row.status === 'P' ? 'A' : 'P';
    setTogglingUserId(row.userId);
    try {
      await api.post('/api/attendance/manual-mark', {
        sessionId: activeSession._id,
        userId: row.userId,
        status: nextStatus,
        reason: 'Live session manual checkbox',
      });
      setLiveRoster((prev) =>
        prev.map((item) =>
          item.userId === row.userId
            ? { ...item, status: nextStatus, markedVia: 'manual', markedAt: new Date().toISOString() }
            : item
        )
      );
      setActiveSession((prev) => {
        if (!prev) return prev;
        const delta = nextStatus === 'P' ? 1 : -1;
        return { ...prev, presentCount: Math.max(0, (prev.presentCount || 0) + delta) };
      });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update attendance status.');
    } finally {
      setTogglingUserId(null);
    }
  };

  useEffect(() => {
    fetchSessionData();
  }, [fetchSessionData]);

  // Live clock for idle launch table (Date DD-MM-YYYY & 12-hour IST Time)
  useEffect(() => {
    const t = setInterval(() => setClockNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // Live timer interval (auto-triggers refresh at 00:00 so backend auto-closes cleanly)
  useEffect(() => {
    if (!activeSession?.endTime) return;

    let closedTriggered = false;
    const updateTimer = () => {
      const now = new Date().getTime();
      const end = new Date(activeSession.endTime).getTime();
      const diff = end - now;

      if (diff <= 0) {
        setTimeRemainingStr('Auto-closing session…');
        setIsWindowExpired(true);
        if (!closedTriggered) {
          closedTriggered = true;
          fetchSessionData();
        }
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
  }, [activeSession?.endTime, fetchSessionData]);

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
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const openConfigModal = () => {
    setConfigError('');
    setGpsAccuracyMeters(null);
    setConfigDraft({
      defaultVenueName: venueName || '',
      defaultVenueLat: String(venueLat ?? ''),
      defaultVenueLng: String(venueLng ?? ''),
      geofenceRadiusMeters: String(radiusMeters ?? 100),
      attendanceWindowMinutes: String(windowMinutes ?? 30),
    });
    setConfigModalOpen(true);
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError('');
    try {
      const res = await api.put('/api/attendance/settings', {
        defaultVenueName: configDraft.defaultVenueName.trim(),
        defaultVenueLat: Number(configDraft.defaultVenueLat),
        defaultVenueLng: Number(configDraft.defaultVenueLng),
        geofenceRadiusMeters: Number(configDraft.geofenceRadiusMeters),
        attendanceWindowMinutes: Number(configDraft.attendanceWindowMinutes),
      });
      const s = res.data?.data;
      if (s) {
        setVenueName(s.defaultVenueName);
        setVenueLat(s.defaultVenueLat);
        setVenueLng(s.defaultVenueLng);
        setRadiusMeters(s.geofenceRadiusMeters);
        setWindowMinutes(s.attendanceWindowMinutes);
      }
      setConfigModalOpen(false);
      setConfigMsg('Live session configuration saved.');
      setTimeout(() => setConfigMsg(''), 4000);
    } catch (err) {
      setConfigError(err.response?.data?.message || err.message || 'Failed to save configuration.');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleAcquireConfigGPS = () => {
    if (!navigator.geolocation) {
      setConfigError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setConfigError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setConfigDraft((prev) => ({
          ...prev,
          defaultVenueLat: String(Number(pos.coords.latitude.toFixed(6))),
          defaultVenueLng: String(Number(pos.coords.longitude.toFixed(6))),
        }));
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy || 0));
        setLocating(false);
      },
      (err) => {
        setConfigError(`GPS Error: ${err.message}. You can enter coordinates manually.`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleOpenSession = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setOpenSubmitting(true);
    setOpenError('');

    try {
      const res = await api.post('/api/attendance/session/open', {
        sessionType,
        sessionCategory: isRefreshmentDaySelected === 'yes' ? 'refreshment' : 'casual',
        targetYears,
        venue: {
          lat: Number(venueLat),
          lng: Number(venueLng),
          radiusMeters: Number(radiusMeters),
          name: venueName.trim(),
        },
        declaredPresentCount: Number(declaredCount) || 0,
      });
      const opened = res.data.data;
      setActiveSession(opened);
      setLaunchReset(false);
      setReconcileCount(Number(declaredCount) || 0);
      setSessionReport(null);
      if (opened?._id) {
        await fetchLiveRoster(opened._id);
      }
    } catch (err) {
      setOpenError(err.response?.data?.message || err.message || 'Failed to activate session.');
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

  const handleOpenReviewModal = () => {
    const livePresent = liveRoster.length > 0
      ? liveRoster.filter((r) => r.status === 'P').length
      : (activeSession?.presentCount || 0);
    setReconcileCount(livePresent);
    setConcludeCategory(activeSession?.sessionCategory || 'casual');
    setReviewModalOpen(true);
  };

  const handleConfirmCloseSession = async (nerUploadedFlag = false) => {
    if (!activeSession) return;
    setCloseSubmitting(true);
    try {
      const livePresent = liveRoster.length > 0
        ? liveRoster.filter((r) => r.status === 'P').length
        : (Number(reconcileCount) || 0);
      const res = await api.post(`/api/attendance/session/${activeSession._id}/close`, {
        declaredPresentCount: livePresent,
        sessionCategory: activeSession.sessionCategory || 'casual',
        nerUploaded: Boolean(nerUploadedFlag),
      });
      setSessionReport(res.data.data);
      setActiveSession(null);
      setLiveRoster([]);
      setLaunchReset(false);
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
      setManualMsg('Manual mark saved.');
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

  const previewVenueName = activeSession?.venue?.name || venueName || 'Not configured';
  const previewLat = activeSession?.venue?.lat ?? venueLat;
  const previewLng = activeSession?.venue?.lng ?? venueLng;
  const previewRadius = activeSession?.venue?.radiusMeters || radiusMeters;

  return (
    <div className="officer-session-page">
      {/* ── Top Section: 50:50 Split (Card 1: Demography & Card 2: Read-Only Venue Map) ── */}
      <div className="officer-top-grid">
        {/* Card 1 (50%): Service Demography Card */}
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
          <div className="demography-stats-row live-demography-row">
            {canConfigure && (
              <button
                type="button"
                className="btn btn-outline live-config-trigger-btn"
                onClick={openConfigModal}
              >
                ⚙ Session Settings
              </button>
            )}
            <span className="batch-stat-pill live-stat-pill">Range: <strong>{previewRadius}m</strong></span>
            <span className="batch-stat-pill live-stat-pill">Auto-Close: <strong>{windowMinutes} min</strong></span>
          </div>
          {configMsg && <div className="alert-box alert-success" style={{ marginTop: '10px', padding: '8px 12px', fontSize: '0.84rem' }}>{configMsg}</div>}
        </div>

        {/* Card 2 (50%): Read-Only Venue Preview Map */}
        <div className="card officer-tabdeck-card" style={{ padding: '14px 16px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.9rem', color: 'var(--navy)' }}>
              {previewVenueName}
            </strong>
            <span className={`tabdeck-status-pill ${activeSession ? 'refreshment' : 'casual'}`}>
              {activeSession ? 'Active Session Venue' : 'Saved Venue'}
            </span>
          </div>

          <VenueMapPicker
            lat={previewLat}
            lng={previewLng}
            radiusMeters={previewRadius}
            height={260}
            readOnly
          />
        </div>
      </div>

      {/* ── Active Session View ────────────────────────────── */}
      {activeSession ? (
        <div className="card session-active-card">
          <div className="active-card-topbar">
            <div className="status-indicator-box">
              <span className="status-dot-pulse" />
              <div>
                <h2>Live Session Open</h2>
                <div className="session-time-range">
                  Started: {formatTimeIST(activeSession.startTime)} • Closes: {formatTimeIST(activeSession.endTime)}{' '}
                  {Array.isArray(activeSession.targetYears) && activeSession.targetYears.length > 0 && activeSession.targetYears.length < 3 && (
                    <span style={{ fontWeight: 700, color: '#1a237e' }}>
                      • Yr {activeSession.targetYears.join(', ')}{' '}
                    </span>
                  )}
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
                {extending ? 'Extending…' : '+15 Min'}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleOpenReviewModal}
              >
                Close
              </button>
            </div>
          </div>

          {extendMsg && <div className="alert-box alert-success">{extendMsg}</div>}

          {/* ── Single Summary Strip + Manual Refresh ─────────── */}
          {(() => {
            const totalLive = liveRoster.length > 0 ? liveRoster.length : totalEnrolled;
            const presentLive = liveRoster.length > 0
              ? liveRoster.filter((r) => r.status === 'P').length
              : presentTally;
            const absentLive = Math.max(0, totalLive - presentLive);
            const pctLive = totalLive > 0 ? Math.round((presentLive / totalLive) * 100) : 0;

            const filteredLive = liveYearFilter === 'all'
              ? liveRoster
              : liveRoster.filter((r) => String(r.year) === liveYearFilter);
            const showYearCol = liveYearFilter === 'all';
            const totalLivePages = Math.max(1, Math.ceil(filteredLive.length / LIVE_PAGE_SIZE));
            const safeLivePage = Math.min(livePage, totalLivePages);
            const pageRows = filteredLive.slice(
              (safeLivePage - 1) * LIVE_PAGE_SIZE,
              safeLivePage * LIVE_PAGE_SIZE
            );

            return (
              <>
                <div className="live-summary-strip">
                  <div className="live-summary-cell">
                    <span className="live-summary-lbl">Present</span>
                    <strong className="live-summary-val text-success">{presentLive}</strong>
                  </div>
                  <div className="live-summary-cell">
                    <span className="live-summary-lbl">Absent</span>
                    <strong className="live-summary-val text-danger">{absentLive}</strong>
                  </div>
                  <div className="live-summary-cell">
                    <span className="live-summary-lbl">Total</span>
                    <strong className="live-summary-val">{totalLive}</strong>
                  </div>
                  <div className="live-summary-cell">
                    <span className="live-summary-lbl">Turnout</span>
                    <strong className="live-summary-val">{pctLive}%</strong>
                  </div>
                  <div className="live-summary-action">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => fetchSessionData(true)}
                      disabled={refreshingTally || liveRosterLoading}
                    >
                      {refreshingTally || liveRosterLoading ? 'Refreshing…' : '↻ Refresh'}
                    </button>
                  </div>
                </div>

                {/* ── R-day Only: Compact Geo-Proof Upload + Directorate Portal Strip ── */}
                {effectiveRefreshmentDay && (
                  <div className="rday-live-strip">
                    <div className="rday-live-left">
                      <strong>Refreshment Day Proof</strong>
                      {activeSession.photoUrl ? (
                        <div className="rday-proof-done">
                          <img src={activeSession.photoUrl} alt="R-day ground proof" />
                          <span>Geo-proof uploaded ✓</span>
                        </div>
                      ) : (
                        <form onSubmit={handlePhotoUpload} className="rday-inline-upload">
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                            className="rday-file-input"
                          />
                          <button
                            type="submit"
                            className="btn btn-primary"
                            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                            disabled={photoUploading || !photoFile}
                          >
                            {photoUploading ? 'Uploading…' : 'Upload Proof'}
                          </button>
                        </form>
                      )}
                      {photoMessage && <span className="rday-upload-msg">{photoMessage}</span>}
                    </div>
                    <a
                      href={nerPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline rday-ner-link"
                    >
                      Open {nerPortalUrl} →
                    </a>
                  </div>
                )}

                {/* ── Live Attendance Panel Table ─────────────── */}
                <div className="live-roster-card">
                  <div className="live-roster-head">
                    <div>
                      <h3>Live Attendance</h3>
                      <p>Checked (P) updates when cadets mark via GPS or when Admin checks a row.</p>
                    </div>
                    <div className="live-roster-filter">
                      <label htmlFor="live-year-filter">Year</label>
                      <select
                        id="live-year-filter"
                        value={liveYearFilter}
                        onChange={(e) => setLiveYearFilter(e.target.value)}
                      >
                        <option value="all">All</option>
                        <option value="1">Year 1</option>
                        <option value="2">Year 2</option>
                        <option value="3">Year 3</option>
                      </select>
                    </div>
                  </div>

                  <div className="table-responsive">
                    <table className="live-roster-table">
                      <thead>
                        <tr>
                          <th>Reg. No.</th>
                          <th>Name</th>
                          {showYearCol && <th>Year</th>}
                          <th style={{ textAlign: 'center' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((row) => {
                          const isPresent = row.status === 'P';
                          const isBusy = togglingUserId === row.userId;
                          return (
                            <tr key={row.userId}>
                              <td className="live-reg-cell">{row.regimentalNo}</td>
                              <td><strong>{row.name}</strong></td>
                              {showYearCol && <td>Year {row.year}</td>}
                              <td style={{ textAlign: 'center' }}>
                                <label className={`live-check-pill ${isPresent ? 'present' : 'absent'}${isBusy ? ' busy' : ''}`}>
                                  <input
                                    type="checkbox"
                                    checked={isPresent}
                                    disabled={isBusy}
                                    onChange={() => handleToggleCadetStatus(row)}
                                  />
                                  <span>{isPresent ? 'P' : 'A'}</span>
                                </label>
                              </td>
                            </tr>
                          );
                        })}
                        {!liveRosterLoading && pageRows.length === 0 && (
                          <tr>
                            <td colSpan={showYearCol ? 4 : 3} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                              No active cadets found for this filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    currentPage={safeLivePage}
                    totalItems={filteredLive.length}
                    pageSize={LIVE_PAGE_SIZE}
                    onPageChange={setLivePage}
                    itemLabel="cadets"
                  />
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        /* ── Idle / Open Session Form ────────────────────────── */
        <div className="idle-session-wrapper">
          {/* ── Clean Horizontal Launch Table ── */}
          {(() => {
            const todayIso = getTodayISTIso(clockNow);
            const istParts = formatDateIST(clockNow);
            const istTime = formatTimeIST(clockNow);
            const isConfigComplete =
              Boolean(String(venueName || '').trim()) &&
              venueLat !== '' &&
              venueLng !== '' &&
              !Number.isNaN(Number(venueLat)) &&
              !Number.isNaN(Number(venueLng)) &&
              Number(radiusMeters) >= 20;

            const todayClosedSession =
              currentReportSession?.date === todayIso ? currentReportSession : null;
            const showClosedRow = Boolean(todayClosedSession) && !launchReset;

            return (
              <div className="card open-session-card">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h2>Live Session</h2>
                    <p className="text-secondary">
                      {showClosedRow
                        ? "Today's session is closed and recorded in Class Record."
                        : isConfigComplete
                        ? 'Choose class type and click Start to open live attendance.'
                        : 'Configure Training Venue inside Session Settings first.'}
                    </p>
                  </div>
                  {showClosedRow ? (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => {
                        setDeclaredCount('');
                        setOpenError('');
                        setLaunchReset(true);
                      }}
                    >
                      + Next Class
                    </button>
                  ) : (
                    todayClosedSession && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setLaunchReset(false)}
                      >
                        Cancel
                      </button>
                    )
                  )}
                </div>

                {openError && <div className="alert-box alert-danger" style={{ marginBottom: '12px' }}>{openError}</div>}

                <div className="table-responsive">
                  <table className="launch-session-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Time</th>
                        <th>Type</th>
                        <th>Batch</th>
                        <th>Training Venue</th>
                        <th>Range</th>
                        <th>Headcount</th>
                        <th style={{ textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {showClosedRow ? (
                        <tr>
                          <td className="launch-nowrap"><strong>{istParts}</strong></td>
                          <td className="launch-nowrap">
                            {todayClosedSession.closedAt ? formatTimeIST(todayClosedSession.closedAt) : istTime}
                          </td>
                          <td>
                            <span style={{ fontWeight: 700, fontSize: '0.84rem', color: todayClosedSession.sessionCategory === 'refreshment' ? '#854d0e' : '#166534' }}>
                              {todayClosedSession.sessionCategory === 'refreshment' ? 'R-day' : 'N-day'}
                            </span>
                          </td>
                          <td className="launch-nowrap" style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155' }}>
                            {Array.isArray(todayClosedSession.targetYears) && todayClosedSession.targetYears.length > 0 && todayClosedSession.targetYears.length < 3
                              ? `Yr ${todayClosedSession.targetYears.join(', ')}`
                              : 'All Years'}
                          </td>
                          <td className="launch-venue-cell">{todayClosedSession.venue?.name || venueName}</td>
                          <td className="launch-nowrap">{todayClosedSession.venue?.radiusMeters || radiusMeters} m</td>
                          <td className="launch-nowrap">
                            <strong>{sessionReport?.actualPresentCount ?? todayClosedSession.declaredPresentCount ?? 0}</strong> / {todayClosedSession.totalStrength || sessionReport?.totalCadets || 0}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-outline launch-activate-btn"
                              disabled
                              style={{ opacity: 0.7 }}
                            >
                              Closed
                            </button>
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td className="launch-nowrap"><strong>{istParts}</strong></td>
                          <td className="launch-nowrap">{istTime}</td>
                          <td>
                            <select
                              className="launch-select"
                              value={isRefreshmentDaySelected}
                              onChange={(e) => setIsRefreshmentDaySelected(e.target.value)}
                              aria-label="Class type"
                            >
                              <option value="no">N-day</option>
                              <option value="yes">R-day</option>
                            </select>
                          </td>
                          <td className="launch-nowrap">
                            <div style={{ display: 'inline-flex', gap: '4px' }} role="group" aria-label="Target batches">
                              {[1, 2, 3].map((yr) => {
                                const selected = targetYears.includes(yr);
                                return (
                                  <button
                                    key={yr}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() =>
                                      setTargetYears((prev) => {
                                        if (prev.includes(yr)) {
                                          return prev.length > 1 ? prev.filter((y) => y !== yr) : prev;
                                        }
                                        return [...prev, yr].sort();
                                      })
                                    }
                                    style={{
                                      border: selected ? '1px solid #1a237e' : '1px solid #cbd5e1',
                                      background: selected ? '#1a237e' : '#ffffff',
                                      color: selected ? '#ffffff' : '#475569',
                                      borderRadius: '6px',
                                      padding: '3px 7px',
                                      fontSize: '0.75rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                    title={selected ? `Include Year ${yr} (click to exclude)` : `Exclude Year ${yr} (click to include)`}
                                  >
                                    Y{yr}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="launch-venue-cell">{venueName || 'Not configured'}</td>
                          <td className="launch-nowrap">{radiusMeters ? `${radiusMeters} m` : '—'}</td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              className="launch-headcount-input"
                              value={declaredCount}
                              onChange={(e) => setDeclaredCount(e.target.value)}
                              placeholder="Opt."
                              aria-label="Optional headcount"
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-primary launch-activate-btn"
                              onClick={handleOpenSession}
                              disabled={openSubmitting || !isConfigComplete}
                            >
                              {openSubmitting ? 'Starting…' : 'Start'}
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ── Session Settings Modal (Balanced 580px) ────────── */}
      <Modal
        isOpen={configModalOpen}
        onClose={() => !configSaving && setConfigModalOpen(false)}
        title="Session Settings"
        className="live-config-modal"
      >
        <form onSubmit={handleSaveConfig} className="live-config-form">
          <p className="modal-subtext" style={{ margin: 0 }}>
            Saved once and reused automatically for future sessions until updated.
          </p>

          <FormInput
            label="Training Venue"
            name="defaultVenueName"
            type="text"
            required
            placeholder="e.g. Assam University Parade Ground"
            value={configDraft.defaultVenueName}
            onChange={(e) =>
              setConfigDraft((prev) => ({ ...prev, defaultVenueName: e.target.value }))
            }
          />

          <div className="live-config-coords-head">
            <span>Coordinates</span>
            <button
              type="button"
              className="btn btn-outline live-gps-btn"
              onClick={handleAcquireConfigGPS}
              disabled={locating}
            >
              {locating ? 'Locating…' : 'Use Current GPS'}
            </button>
          </div>

          <VenueMapPicker
            lat={configDraft.defaultVenueLat}
            lng={configDraft.defaultVenueLng}
            radiusMeters={configDraft.geofenceRadiusMeters}
            height={360}
            onChange={(nextLat, nextLng) => {
              setGpsAccuracyMeters(null);
              setConfigDraft((prev) => ({
                ...prev,
                defaultVenueLat: String(nextLat),
                defaultVenueLng: String(nextLng),
              }));
            }}
            onPlaceSelect={(placeName) => {
              setConfigDraft((prev) => ({
                ...prev,
                defaultVenueName: placeName,
              }));
            }}
          />
          {gpsAccuracyMeters !== null && (
            <p className={`live-gps-acc ${gpsAccuracyMeters > 40 ? 'warn' : 'ok'}`}>
              GPS accuracy: ±{gpsAccuracyMeters} m
              {gpsAccuracyMeters > 40
                ? ' (Weak indoor/Wi-Fi fix — step outside toward open sky or drag the pin onto the exact ground.)'
                : ' (Good outdoor lock.)'}
            </p>
          )}

          <div className="form-grid-2col">
            <FormInput
              label="Latitude"
              name="defaultVenueLat"
              type="number"
              step="0.000001"
              required
              value={configDraft.defaultVenueLat}
              onChange={(e) =>
                setConfigDraft((prev) => ({ ...prev, defaultVenueLat: e.target.value }))
              }
            />
            <FormInput
              label="Longitude"
              name="defaultVenueLng"
              type="number"
              step="0.000001"
              required
              value={configDraft.defaultVenueLng}
              onChange={(e) =>
                setConfigDraft((prev) => ({ ...prev, defaultVenueLng: e.target.value }))
              }
            />
          </div>

          <div className="form-grid-2col">
            <FormInput
              label="Range (Meters)"
              name="geofenceRadiusMeters"
              type="number"
              min="20"
              max="500"
              required
              value={configDraft.geofenceRadiusMeters}
              onChange={(e) =>
                setConfigDraft((prev) => ({ ...prev, geofenceRadiusMeters: e.target.value }))
              }
            />
            <FormInput
              label="Auto-Close Timer (Minutes)"
              name="attendanceWindowMinutes"
              type="number"
              min="5"
              max="240"
              required
              value={configDraft.attendanceWindowMinutes}
              onChange={(e) =>
                setConfigDraft((prev) => ({ ...prev, attendanceWindowMinutes: e.target.value }))
              }
            />
          </div>

          {configError && <div className="alert-box alert-danger">{configError}</div>}

          <div className="modal-actions" style={{ marginTop: '6px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-outline"
              disabled={configSaving}
              onClick={() => setConfigModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={configSaving}
            >
              {configSaving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Close Session Modal (No Redundant Type Selector) ── */}
      <Modal
        isOpen={reviewModalOpen}
        onClose={() => !closeSubmitting && setReviewModalOpen(false)}
        title="Close Session"
      >
        <div className="reconcile-modal-content">
          <div className="reconcile-stats-grid" style={{ marginBottom: '16px' }}>
            <div className="reconcile-stat-card">
              <div className="reconcile-stat-title">Present (P)</div>
              <div className="reconcile-stat-value text-success">
                {liveRoster.length > 0 ? liveRoster.filter((r) => r.status === 'P').length : presentTally}
              </div>
              <div className="reconcile-stat-sub">GPS &amp; manual checkboxes</div>
            </div>

            <div className="reconcile-stat-card">
              <div className="reconcile-stat-title">Total Strength (Y)</div>
              <div className="reconcile-stat-value">
                {liveRoster.length > 0 ? liveRoster.length : totalEnrolled}
              </div>
              <div className="reconcile-stat-sub">Saved with this class</div>
            </div>
          </div>

          {effectiveRefreshmentDay ? (
            <>
              <div className="alert-box" style={{ background: '#fef9c3', border: '1px solid #fde68a', color: '#713f12', marginBottom: '14px' }}>
                <strong>Refreshment Day Confirmation:</strong> Have you successfully uploaded the refreshment record on{' '}
                <a
                  href={nerPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#1a237e', fontWeight: 700 }}
                >
                  {nerPortalUrl}
                </a>
                ?
              </div>

              <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={closeSubmitting}
                  onClick={() => handleConfirmCloseSession(false)}
                >
                  Close as Pending
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={closeSubmitting}
                  onClick={() => handleConfirmCloseSession(true)}
                >
                  {closeSubmitting ? 'Closing…' : 'Yes, Uploaded & Close'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="modal-subtext">
                Close this Normal Day (N-day) session and record the attendance in Class Record &amp; Attendance Report?
              </p>
              <div className="modal-actions" style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={closeSubmitting}
                  onClick={() => setReviewModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={closeSubmitting}
                  onClick={() => handleConfirmCloseSession(false)}
                >
                  {closeSubmitting ? 'Closing…' : 'Close'}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* ── Manual Fallback Marking Modal ──────────────────── */}
      <Modal
        isOpen={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Manual Attendance Fallback (Audited)"
      >
        <p className="modal-subtext">
          Use only when a cadet is physically present on the ground but unable to mark due to phone battery, network, or hardware GPS malfunction.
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
    </div>
  );
}
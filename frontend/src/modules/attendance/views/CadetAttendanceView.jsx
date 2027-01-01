import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import Pagination from '../../../components/Pagination/Pagination';
import { formatDateIST, formatTimeIST } from '../../../shared/utils/dateTime';
import './CadetAttendanceView.css';

const HISTORY_PAGE_SIZE = 10;
const GPS_LOCK_MS = 8000;
const GPS_EARLY_LOCK_ACCURACY_M = 25;
const GPS_MAX_ACCEPTED_ACCURACY_M = 200;
const DEVICE_ID_KEY = 'aus_ncc_device_id';

function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function writeCookie(name, value) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; max-age=31536000; path=/; SameSite=Lax`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

function generateDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getOrCreateDeviceId() {
  let id = '';
  try {
    id = window.localStorage.getItem(DEVICE_ID_KEY) || '';
  } catch {
    id = '';
  }
  if (!id) {
    id = readCookie(DEVICE_ID_KEY);
  }
  if (!id && typeof window !== 'undefined' && window.__ausNccDeviceId) {
    id = window.__ausNccDeviceId;
  }
  if (!/^[a-zA-Z0-9_-]{12,128}$/.test(id)) {
    id = generateDeviceId();
  }
  try {
    window.localStorage.setItem(DEVICE_ID_KEY, id);
  } catch {
    // Ignore storage errors in restricted contexts
  }
  writeCookie(DEVICE_ID_KEY, id);
  if (typeof window !== 'undefined') {
    window.__ausNccDeviceId = id;
  }
  return id;
}

function calcDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function CadetAttendanceView() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [marking, setMarking] = useState(false);
  const [gpsStatus, setGpsStatus] = useState(null);
  const [markResult, setMarkResult] = useState(null);
  const [markError, setMarkError] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [viewYear, setViewYear] = useState(''); // '' = default (current year for active, 'all' for alumni)
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);
  const watchIdRef = useRef(null);
  const lockTimerRef = useRef(null);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (lockTimerRef.current) {
      clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopGpsWatch();
  }, [stopGpsWatch]);

  useEffect(() => {
    if (!markResult) return undefined;
    const timer = setTimeout(() => {
      setMarkResult(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [markResult]);

  const fetchAttendanceData = useCallback(async (includeAll = showAllHistory, yearChoice = viewYear) => {
    try {
      try {
        const resActive = await api.get('/api/attendance/session/active');
        setActiveSession(resActive.data.data);
      } catch (errActive) {
        console.error('Failed to load active session:', errActive);
      }

      try {
        const resMe = await api.get('/api/attendance/me', {
          params: {
            ...(includeAll ? { showAll: 'true' } : {}),
            ...(yearChoice ? { viewYear: yearChoice } : {}),
          },
        });
        setData(resMe.data.data);
      } catch (errMe) {
        console.error('Failed to load personal attendance record:', errMe);
      }
    } finally {
      setLoading(false);
    }
  }, [showAllHistory, viewYear]);

  useEffect(() => {
    fetchAttendanceData(showAllHistory, viewYear);
    const interval = setInterval(() => fetchAttendanceData(showAllHistory, viewYear), 30000);
    return () => clearInterval(interval);
  }, [fetchAttendanceData, showAllHistory, viewYear]);

  const handleViewYearChange = (nextYear) => {
    if (nextYear === viewYear) return;
    setViewYear(nextYear);
    setHistoryPage(1);
  };

  const handleClearHistoryView = async () => {
    setClearingHistory(true);
    try {
      await api.post('/api/attendance/me/clear-history');
      setShowClearConfirm(false);
      setShowAllHistory(false);
      setHistoryPage(1);
      await fetchAttendanceData(false);
    } catch (err) {
      setMarkError(err.response?.data?.message || 'Could not clear history view.');
    } finally {
      setClearingHistory(false);
    }
  };

  const handleShowAllHistory = async () => {
    try {
      await api.post('/api/attendance/me/restore-history');
    } catch {
      // still display locally if endpoint call fails
    }
    setShowAllHistory(true);
    setHistoryPage(1);
    await fetchAttendanceData(true);
  };

  const historyList = useMemo(() => data?.history || [], [data?.history]);
  const pagedHistory = useMemo(() => {
    const start = (historyPage - 1) * HISTORY_PAGE_SIZE;
    return historyList.slice(start, start + HISTORY_PAGE_SIZE);
  }, [historyList, historyPage]);
  const hiddenCount = data?.hiddenHistoryCount || 0;

  const handleMarkAttendance = () => {
    stopGpsWatch();
    setMarking(true);
    setGpsStatus('Locking GPS signal…');
    setMarkResult(null);
    setMarkError(null);

    if (!navigator.geolocation) {
      setMarkError('Geolocation is not supported by your browser.');
      setGpsStatus(null);
      setMarking(false);
      return;
    }

    const venueLat = Number(activeSession?.venue?.lat);
    const venueLng = Number(activeSession?.venue?.lng);
    const hasVenueCoords = Number.isFinite(venueLat) && Number.isFinite(venueLng);

    let bestPos = null;
    let submitted = false;

    const getLiveDistanceText = (coords) => {
      if (!hasVenueCoords) return '';
      const dist = Math.round(
        calcDistanceMeters(coords.latitude, coords.longitude, venueLat, venueLng)
      );
      return ` • ${dist} m from ground`;
    };

    const finalizeWithBest = async () => {
      if (submitted) return;
      submitted = true;
      stopGpsWatch();

      if (!bestPos) {
        setGpsStatus(null);
        setMarkError('Could not get a GPS fix. Step into open sky, enable High Accuracy location, and try again.');
        setMarking(false);
        return;
      }

      const acc = Math.round(bestPos.coords.accuracy || 0);
      if (acc > GPS_MAX_ACCEPTED_ACCURACY_M) {
        setGpsStatus(null);
        setMarkError(
          `GPS signal is too weak (±${acc} m). Step into open sky and retry, or report to your SUO / CTO.`
        );
        setMarking(false);
        return;
      }

      setGpsStatus(`Submitting (±${acc} m${getLiveDistanceText(bestPos.coords)})…`);
      try {
        const res = await api.post('/api/attendance/mark', {
          coords: {
            lat: bestPos.coords.latitude,
            lng: bestPos.coords.longitude,
            accuracy: bestPos.coords.accuracy,
          },
          deviceId: getOrCreateDeviceId(),
        });
        setMarkResult(res.data);
        setGpsStatus(null);
        fetchAttendanceData();
      } catch (err) {
        const baseMsg = err.response?.data?.message || err.message || 'Attendance verification failed.';
        const guide =
          acc > 100 && !baseMsg.toLowerCase().includes('open sky')
            ? ` (GPS ±${acc} m — step toward open sky and retry.)`
            : '';
        setGpsStatus(null);
        setMarkError(`${baseMsg}${guide}`);
      } finally {
        setMarking(false);
      }
    };

    lockTimerRef.current = setTimeout(() => {
      finalizeWithBest();
    }, GPS_LOCK_MS);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (submitted) return;
        const acc = Math.round(pos.coords.accuracy || 0);
        if (!bestPos || (pos.coords.accuracy || Infinity) < (bestPos.coords.accuracy || Infinity)) {
          bestPos = pos;
        }
        const bestAcc = Math.round(bestPos.coords.accuracy || 0);
        setGpsStatus(
          `Refining GPS… ±${bestAcc} m${getLiveDistanceText(bestPos.coords)}` +
            (bestAcc > 100 ? ' (step toward open sky for a sharper fix)' : '')
        );

        if (acc > 0 && acc <= GPS_EARLY_LOCK_ACCURACY_M) {
          finalizeWithBest();
        }
      },
      (err) => {
        if (submitted) return;
        if (err.code === 1) {
          submitted = true;
          stopGpsWatch();
          setGpsStatus(null);
          setMarkError('Location permission denied. Please allow GPS access and try again.');
          setMarking(false);
          return;
        }
        if (bestPos) {
          finalizeWithBest();
          return;
        }
        submitted = true;
        stopGpsWatch();
        setGpsStatus(null);
        if (err.code === 2) {
          setMarkError('Location unavailable. Ensure device GPS is turned on and try again.');
        } else if (err.code === 3) {
          setMarkError('Location request timed out. Step toward open sky and try again.');
        } else {
          setMarkError('Failed to acquire GPS location. Please try again.');
        }
        setMarking(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  if (loading) return <Loader text="Loading Attendance…" />;

  const minPct = data?.minAttendancePercent || 75;
  const attended = data?.attendedCount || 0;
  const total = data?.totalSessionsHeld || 0;
  const hasClasses = total > 0 && data?.tenurePercentage !== null && data?.tenurePercentage !== undefined;
  const pct = hasClasses ? data.tenurePercentage : 0;
  const isEligible = !hasClasses || pct >= minPct;

  // Calculate how many consecutive parades are needed to reach minPct
  const needed =
    total > 0 && !isEligible
      ? Math.max(1, Math.ceil((minPct * total - 100 * attended) / (100 - minPct)))
      : 0;

  return (
    <div className="ca-wrap">
      {/* 1. Slim Live Check-In Bar */}
      <div className={`ca-live-bar ${activeSession ? 'is-live' : 'is-idle'}`}>
        <div className="ca-live-left">
          <span className={`ca-dot ${activeSession ? 'live' : ''}`} />
          {activeSession ? (
            <div className="ca-live-text">
              <strong>Live Parade:</strong> {activeSession.venue?.name || 'NCC Ground'}
              <span className="ca-live-sub">
                {' '}
                • Closes {formatTimeIST(activeSession.endTime)}
              </span>
            </div>
          ) : (
            <span className="ca-idle-text">No live parade right now</span>
          )}
        </div>

        <div className="ca-live-right">
          {activeSession ? (
            activeSession.alreadyMarked ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: '#dcfce7',
                  color: '#166534',
                  border: '1px solid #86efac',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}
              >
                Marked Present ✓
              </span>
            ) : (
              <button
                type="button"
                className="ca-btn-mark"
                onClick={handleMarkAttendance}
                disabled={marking}
              >
                {marking ? 'Verifying GPS…' : 'Mark Attendance'}
              </button>
            )
          ) : (
            <button type="button" className="ca-btn-refresh" onClick={fetchAttendanceData}>
              Refresh
            </button>
          )}
        </div>
      </div>

      {gpsStatus && <div className="ca-alert info">{gpsStatus}</div>}

      {markResult && (
        <div className="ca-alert ok" role="status">
          <span>
            Attendance marked present ({markResult.distanceMeters ?? markResult.data?.distanceMeters ?? 0} m from ground
            {markResult.data?.accuracyMeters ? `, GPS ±${markResult.data.accuracyMeters} m` : ''}).
          </span>
          <button
            type="button"
            className="ca-alert-close"
            aria-label="Dismiss message"
            onClick={() => setMarkResult(null)}
          >
            ×
          </button>
        </div>
      )}

      {markError && (
        <div className="ca-alert err" role="alert">
          <span>{markError}</span>
          <button
            type="button"
            className="ca-alert-close"
            aria-label="Dismiss error"
            onClick={() => setMarkError(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* 2. Single Compact Summary Strip */}
      <div className="ca-summary-card">
        <div className="ca-summary-row">
          <div className="ca-summary-main">
            {hasClasses ? (
              <span className={`ca-pct ${isEligible ? 'ok' : 'low'}`}>{pct}%</span>
            ) : (
              <span className="ca-pct" style={{ color: '#64748b', fontSize: '1.1rem' }}>No Classes Yet</span>
            )}
            <span className="ca-parades">
              {attended} / {total} Parades
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {(() => {
              const isAlum = Boolean(data?.isAlumni);
              const currYr = data?.currentCadetYear || 1;
              if (!isAlum && currYr <= 1) return null;

              const selectVal = viewYear || String(data?.viewYear || (isAlum ? 'all' : currYr));
              const options = isAlum
                ? [
                    { value: 'all', label: 'All 3 Years' },
                    { value: '3', label: 'Year 3' },
                    { value: '2', label: 'Year 2' },
                    { value: '1', label: 'Year 1' },
                  ]
                : Array.from({ length: currYr }, (_, idx) => {
                    const yr = currYr - idx;
                    return {
                      value: String(yr),
                      label: yr === currYr ? `Year ${yr} (Current)` : `Year ${yr}`,
                    };
                  });

              return (
                <select
                  className="ca-year-select"
                  value={selectVal}
                  onChange={(e) => handleViewYearChange(e.target.value)}
                  aria-label="Select training year"
                >
                  {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              );
            })()}
            <span
              className={`ca-elig-pill ${!hasClasses ? '' : isEligible ? 'ok' : 'low'}`}
              style={!hasClasses ? { background: '#f1f5f9', color: '#64748b' } : undefined}
            >
              {!hasClasses ? 'No Classes Yet' : isEligible ? 'Eligible' : `Need ${needed} more`}
            </span>
          </div>
        </div>
        <div className="ca-progress-track">
          <div
            className={`ca-progress-fill ${isEligible ? 'ok' : 'low'}`}
            style={{ width: `${hasClasses ? Math.min(100, pct) : 0}%` }}
          />
        </div>
      </div>

      {/* 3. Clean 3-Column Attendance History Table (Display-only Clear + Pagination) */}
      <div className="ca-table-wrap">
        <div className="ca-table-head">
          <h3>Parade History</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span>{historyList.length} sessions</span>
            {hiddenCount > 0 && !showAllHistory && (
              <button
                type="button"
                className="ca-btn-link"
                onClick={handleShowAllHistory}
              >
                Show All ({hiddenCount} hidden)
              </button>
            )}
            {historyList.length > 0 && (
              <button
                type="button"
                className="ca-btn-clear"
                onClick={() => setShowClearConfirm(true)}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {historyList.length > 0 ? (
          <>
            <table className="ca-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Venue</th>
                  <th style={{ textAlign: 'right' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {pagedHistory.map((s, idx) => (
                  <tr key={s.sessionId || idx}>
                    <td>
                      <div className="ca-date-cell">{formatDateIST(s.date, s.date)}</div>
                      {s.markedAt && (
                        <div className="ca-time-cell">{formatTimeIST(s.markedAt)}</div>
                      )}
                    </td>
                    <td>{s.venueName || 'Main Parade Ground'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <span className={`ca-status-pill ${s.status === 'P' ? 'present' : 'absent'}`}>
                        {s.status === 'P' ? 'Present' : 'Absent'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              currentPage={historyPage}
              totalItems={historyList.length}
              pageSize={HISTORY_PAGE_SIZE}
              onPageChange={setHistoryPage}
              itemLabel="sessions"
            />
          </>
        ) : (
          <div className="ca-empty">
            {hiddenCount > 0 ? (
              <>
                Older parade records are hidden from your view.{' '}
                <button type="button" className="ca-btn-link" onClick={handleShowAllHistory}>
                  Show All ({hiddenCount})
                </button>
              </>
            ) : (
              'No parade attendance records yet.'
            )}
          </div>
        )}
      </div>

      {showClearConfirm && (
        <div className="ca-modal-backdrop" onClick={() => setShowClearConfirm(false)}>
          <div className="ca-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Clear Parade History View?</h3>
            <p>
              This hides older sessions from your screen only. Your official attendance percentage,
              Admin records, and reports remain completely safe — you can click{' '}
              <strong>Show All</strong> anytime.
            </p>
            <div className="ca-modal-actions">
              <button
                type="button"
                className="ca-btn-refresh"
                disabled={clearingHistory}
                onClick={() => setShowClearConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ca-btn-mark"
                disabled={clearingHistory}
                onClick={handleClearHistoryView}
              >
                {clearingHistory ? 'Clearing…' : 'Clear View'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

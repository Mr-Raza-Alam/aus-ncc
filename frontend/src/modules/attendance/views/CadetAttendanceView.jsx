import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import Pagination from '../../../components/Pagination/Pagination';
import { formatDateIST, formatTimeIST } from '../../../shared/utils/dateTime';
import './CadetAttendanceView.css';

const HISTORY_PAGE_SIZE = 10;

export default function CadetAttendanceView() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [marking, setMarking] = useState(false);
  const [markResult, setMarkResult] = useState(null);
  const [markError, setMarkError] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);

  const fetchAttendanceData = useCallback(async (includeAll = showAllHistory) => {
    try {
      try {
        const resActive = await api.get('/api/attendance/session/active');
        setActiveSession(resActive.data.data);
      } catch (errActive) {
        console.error('Failed to load active session:', errActive);
      }

      try {
        const resMe = await api.get('/api/attendance/me', {
          params: includeAll ? { showAll: 'true' } : undefined,
        });
        setData(resMe.data.data);
      } catch (errMe) {
        console.error('Failed to load personal attendance record:', errMe);
      }
    } finally {
      setLoading(false);
    }
  }, [showAllHistory]);

  useEffect(() => {
    fetchAttendanceData(showAllHistory);
    const interval = setInterval(() => fetchAttendanceData(showAllHistory), 30000);
    return () => clearInterval(interval);
  }, [fetchAttendanceData, showAllHistory]);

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
    setMarking(true);
    setMarkResult(null);
    setMarkError(null);

    if (!navigator.geolocation) {
      setMarkError('Geolocation is not supported by your browser.');
      setMarking(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await api.post('/api/attendance/mark', {
            coords: {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
            },
          });
          setMarkResult(res.data);
          fetchAttendanceData();
        } catch (err) {
          setMarkError(err.response?.data?.message || err.message || 'Attendance verification failed.');
        } finally {
          setMarking(false);
        }
      },
      (err) => {
        let msg = 'Failed to acquire GPS location.';
        if (err.code === 1) msg = 'Location permission denied. Please allow GPS access.';
        else if (err.code === 2) msg = 'Location unavailable. Ensure GPS is turned on.';
        else if (err.code === 3) msg = 'Location request timed out. Please try again.';
        setMarkError(msg);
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

      {markResult && (
        <div className="ca-alert ok">
          Attendance marked present ({markResult.distanceMeters ?? markResult.data?.distanceMeters ?? 0} m from ground).
        </div>
      )}

      {markError && <div className="ca-alert err">{markError}</div>}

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
          <span
            className={`ca-elig-pill ${!hasClasses ? '' : isEligible ? 'ok' : 'low'}`}
            style={!hasClasses ? { background: '#f1f5f9', color: '#64748b' } : undefined}
          >
            {!hasClasses ? 'No Classes Yet' : isEligible ? 'Eligible' : `Need ${needed} more`}
          </span>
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

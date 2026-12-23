import { useState, useEffect, useCallback } from 'react';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import './CadetAttendanceView.css';

export default function CadetAttendanceView() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [marking, setMarking] = useState(false);
  const [markResult, setMarkResult] = useState(null);
  const [markError, setMarkError] = useState(null);

  const fetchAttendanceData = useCallback(async () => {
    try {
      try {
        const resActive = await api.get('/api/attendance/session/active');
        setActiveSession(resActive.data.data);
      } catch (errActive) {
        console.error('Failed to load active session:', errActive);
      }

      try {
        const resMe = await api.get('/api/attendance/me');
        setData(resMe.data.data);
      } catch (errMe) {
        console.error('Failed to load personal attendance record:', errMe);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAttendanceData();
    const interval = setInterval(fetchAttendanceData, 30000);
    return () => clearInterval(interval);
  }, [fetchAttendanceData]);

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
                • Closes{' '}
                {new Date(activeSession.endTime).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ) : (
            <span className="ca-idle-text">No live parade right now</span>
          )}
        </div>

        <div className="ca-live-right">
          {activeSession ? (
            <button
              type="button"
              className="ca-btn-mark"
              onClick={handleMarkAttendance}
              disabled={marking}
            >
              {marking ? 'Verifying GPS…' : 'Mark Attendance'}
            </button>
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

      {/* 3. Clean 3-Column Attendance History Table */}
      <div className="ca-table-wrap">
        <div className="ca-table-head">
          <h3>Parade History</h3>
          <span>{data?.history?.length || 0} sessions</span>
        </div>

        {data?.history && data.history.length > 0 ? (
          <table className="ca-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Venue</th>
                <th style={{ textAlign: 'right' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.history.map((s, idx) => (
                <tr key={idx}>
                  <td>
                    <div className="ca-date-cell">{s.date}</div>
                    {s.markedAt && (
                      <div className="ca-time-cell">
                        {new Date(s.markedAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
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
        ) : (
          <div className="ca-empty">No parade attendance records yet.</div>
        )}
      </div>
    </div>
  );
}

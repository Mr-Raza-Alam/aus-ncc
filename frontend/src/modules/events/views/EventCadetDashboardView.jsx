import { useState, useEffect, useCallback } from 'react';
import { eventsApi } from '../services/eventsApi';
import { useAuth } from '../../../shared/auth/AuthContext';
import SharedEventCalendar from '../components/SharedEventCalendar';
import { formatDateIST, formatDateTimeIST } from '../../../shared/utils/dateTime';
import './CampAdminDashboardView.css';

export default function EventCadetDashboardView({ onBanner = () => {} }) {
  const { user } = useAuth();
  const [calendarItems, setCalendarItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Volunteering Modal State
  const [volunteeringEvent, setVolunteeringEvent] = useState(null);
  const [selectedRole, setSelectedRole] = useState('');
  const [submittingVolunteer, setSubmittingVolunteer] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, eventsRes] = await Promise.all([
        eventsApi.getCalendar(),
        eventsApi.getInstitutionalEvents({ status: 'all' }),
      ]);
      setCalendarItems(calRes.data || []);
      setEvents(eventsRes.data || []);
    } catch (err) {
      console.error('Failed to load cadet event data:', err);
      onBanner('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [onBanner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Submit Volunteer Application
  const handleVolunteerSubmit = async (e) => {
    e.preventDefault();
    if (!volunteeringEvent) return;
    setSubmittingVolunteer(true);
    try {
      await eventsApi.volunteerForEvent(volunteeringEvent._id, selectedRole || 'General Contingent');
      onBanner('success', 'Your voluntary service interest has been registered with the Unit!');
      setVolunteeringEvent(null);
      setSelectedRole('');
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSubmittingVolunteer(false);
    }
  };

  // Filter Active Events (Approved and broadcasted)
  const publishedEvents = events.filter((e) => e.status === 'approved_published');

  // Filter My Nominated Events (Where cadet is nominated or attended)
  const myNominatedEvents = events.filter((e) => {
    const myEntry = (e.volunteers || []).find(
      (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
    );
    return myEntry && (myEntry.status === 'nominated' || myEntry.status === 'attended');
  });

  // Filter My Past Events
  const myAttendedEvents = events.filter((e) => {
    const myEntry = (e.volunteers || []).find(
      (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
    );
    return myEntry && myEntry.status === 'attended';
  });

  return (
    <div className="camp-dashboard">
      {/* ── Top Header ──────────────────────────────────────────────────────────── */}
      <div className="camp-header">
        <div className="camp-title-wrap">
          <h1 className="camp-main-heading">My Campus Events &amp; Voluntary Duties</h1>
          <p className="camp-sub-heading">
            View scheduled institutional events, volunteer for ceremonial squads and sports competitions, and track your verified social service record.
          </p>
        </div>
      </div>

      {/* ── Highlighted Orders Box (If Nominated on Squad) ───────────────────── */}
      {myNominatedEvents.length > 0 && (
        <div
          style={{
            background: 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)',
            color: '#ffffff',
            borderRadius: 10,
            padding: '18px 24px',
            marginBottom: 24,
            boxShadow: '0 4px 12px rgba(30, 58, 138, 0.15)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{ fontSize: '1.4rem' }}>🎖️</span>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#ffffff' }}>
              Official Duty Orders: You are Nominated for Upcoming Event!
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, marginTop: 10 }}>
            {myNominatedEvents.map((evt) => {
              const myEntry = (evt.volunteers || []).find(
                (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
              );
              return (
                <div
                  key={evt._id}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    borderRadius: 6,
                    padding: '10px 14px',
                    border: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  <strong style={{ fontSize: '0.92rem', display: 'block', marginBottom: 4 }}>
                    {evt.title}
                  </strong>
                  <div style={{ fontSize: '0.78rem', opacity: 0.9 }}>
                    Assigned Duty: <strong style={{ color: '#fde047' }}>{myEntry?.assignedRole || myEntry?.rolePreference || 'Contingent Squad'}</strong>
                  </div>
                  <div style={{ fontSize: '0.76rem', opacity: 0.85, marginTop: 2 }}>
                    🕒 Reporting: {evt.reportingTime} at {evt.venue}
                  </div>
                  <div style={{ fontSize: '0.74rem', opacity: 0.85, marginTop: 2 }}>
                    👔 Turnout: {evt.dressCode}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Section 1: Shared Event Calendar ─────────────────────────────────── */}
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: '0 0 12px' }}>
          📅 Shared Event Calendar &amp; Schedule
        </h2>
        <SharedEventCalendar items={calendarItems} />
      </div>

      {/* ── Section 2: Virtual Notice Board (Active Events) ─────────────────── */}
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: '0 0 4px' }}>
          📢 Active Official Event Circulars (Open for Volunteering)
        </h2>
        <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 14px' }}>
          Official unit announcements published 1–2 weeks prior. Cadets across all years can volunteer for duties or register for competitions.
        </p>

        {loading ? (
          <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
            Loading active event circulars…
          </div>
        ) : publishedEvents.length === 0 ? (
          <div className="camp-empty-state">
            <div className="camp-empty-icon">🎪</div>
            <div className="camp-empty-text">No active event circulars right now</div>
            <div className="camp-empty-sub">
              Upcoming university events broadcasted by CTO Sir and the SUO will appear here automatically.
            </div>
          </div>
        ) : (
          <div className="camp-cards-list">
            {publishedEvents.map((evt) => {
              const myVolunteer = (evt.volunteers || []).find(
                (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
              );

              return (
                <div key={evt._id} className="camp-notice-card">
                  <div className="camp-card-top">
                    <span className="badge badge-purple">{evt.eventType}</span>
                    {myVolunteer ? (
                      myVolunteer.status === 'nominated' ? (
                        <span className="badge badge-green">🎖️ Nominated on Squad</span>
                      ) : myVolunteer.status === 'attended' ? (
                        <span className="badge badge-navy">✅ Service Verified</span>
                      ) : (
                        <span className="badge badge-blue">⏳ Volunteered (Under Review)</span>
                      )
                    ) : (
                      <span className="badge badge-green">🟢 Open to Volunteer</span>
                    )}
                  </div>

                  <h3 className="camp-card-title">{evt.title}</h3>

                  <div className="camp-card-meta">
                    <div className="camp-meta-row">
                      <span>📍</span>
                      <strong>{evt.venue}</strong>
                    </div>
                    <div className="camp-meta-row">
                      <span>📅</span>
                      <span>{formatDateIST(evt.date)} at <strong>{evt.reportingTime}</strong></span>
                    </div>
                  </div>

                  {evt.dressCode && (
                    <div style={{ fontSize: '0.78rem', color: '#1e40af', background: '#eff6ff', padding: '6px 10px', borderRadius: 4, margin: '6px 0' }}>
                      👔 <strong>Dress Code:</strong> {evt.dressCode}
                    </div>
                  )}

                  {evt.agenda && evt.agenda.length > 0 && (
                    <div style={{ fontSize: '0.78rem', color: '#475569', background: '#f8fafc', padding: '6px 10px', borderRadius: 4, marginBottom: 8 }}>
                      <strong>Program / Competitions:</strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                        {evt.agenda.slice(0, 3).map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="camp-card-actions">
                    {!myVolunteer ? (
                      evt.votingOpen ? (
                        <div style={{ width: '100%' }}>
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => {
                              setVolunteeringEvent(evt);
                              const roleList =
                                Array.isArray(evt.roleQuotas) && evt.roleQuotas.length > 0
                                  ? evt.roleQuotas.map((r) => r.roleName)
                                  : evt.availableRoles || ['General Volunteer'];
                              setSelectedRole(roleList[0] || 'General Volunteer');
                            }}
                          >
                            Vote for a Role
                          </button>
                          {evt.votingDeadline && (
                            <div style={{ fontSize: '0.72rem', color: '#64748b', textAlign: 'center', marginTop: 4 }}>
                              Open until {formatDateTimeIST(evt.votingDeadline)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.8rem', color: '#64748b', textAlign: 'center', width: '100%', padding: '8px', background: '#f8fafc', borderRadius: 6 }}>
                          Role voting is closed
                        </div>
                      )
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#166534', textAlign: 'center', width: '100%', fontWeight: 600 }}>
                        Voted for: {myVolunteer.rolePreference}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Section 3: My Past Events ────────────────────────────────────────── */}
      <div>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: '0 0 4px' }}>
          My Past Events
        </h2>
        <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 14px' }}>
          Verified events you attended during your NCC tenure.
        </p>

        {myAttendedEvents.length === 0 ? (
          <div className="camp-empty-state">
            <div className="camp-empty-icon">📁</div>
            <div className="camp-empty-text">No verified event records yet</div>
            <div className="camp-empty-sub">
              Volunteer for upcoming campus events above. Once attendance is confirmed by the SUO, records appear here.
            </div>
          </div>
        ) : (
          <div className="camp-table-wrapper">
            <table className="camp-table">
              <thead>
                <tr>
                  <th>Event Name</th>
                  <th>Category</th>
                  <th>Date Attended</th>
                  <th>Venue</th>
                  <th>Assigned Role / Squad</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {myAttendedEvents.map((evt) => {
                  const myEntry = (evt.volunteers || []).find(
                    (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
                  );
                  return (
                    <tr key={evt._id}>
                      <td><strong>{evt.title}</strong></td>
                      <td><span className="badge badge-purple">{evt.eventType}</span></td>
                      <td>{formatDateIST(evt.date)}</td>
                      <td>{evt.venue}</td>
                      <td>{myEntry?.assignedRole || myEntry?.rolePreference || 'Participant'}</td>
                      <td>
                        <span className="badge badge-green">✓ Verified</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── VOLUNTEER REGISTRATION MODAL ─────────────────────────────────────── */}
      {volunteeringEvent && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setVolunteeringEvent(null)}>
          <div className="modal-box">
            <div className="modal-header">
              <h3 className="modal-title">✋ Volunteer for Event</h3>
              <button className="modal-close-btn" onClick={() => setVolunteeringEvent(null)}>✕</button>
            </div>

            <form onSubmit={handleVolunteerSubmit}>
              <div className="modal-body">
                <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: 0 }}>
                  You are volunteering for <strong>{volunteeringEvent.title}</strong> on{' '}
                  <strong>{formatDateIST(volunteeringEvent.date)}</strong> at{' '}
                  <strong>{volunteeringEvent.venue}</strong>.
                </p>

                <div className="form-group">
                  <label className="form-label">Select One Role *</label>
                  <select
                    className="form-select"
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value)}
                    required
                  >
                    {(Array.isArray(volunteeringEvent.roleQuotas) && volunteeringEvent.roleQuotas.length > 0
                      ? volunteeringEvent.roleQuotas.map((r) => r.roleName)
                      : volunteeringEvent.availableRoles || ['General Volunteer']
                    ).map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Each cadet can select one role per event.
                  </span>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setVolunteeringEvent(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submittingVolunteer}>
                  {submittingVolunteer ? 'Registering…' : '✓ Confirm Volunteer Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

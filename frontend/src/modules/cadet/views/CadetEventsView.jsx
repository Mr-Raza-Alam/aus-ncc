import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { eventsApi } from '../../events/services/eventsApi';
import SharedEventCalendar from '../../events/components/SharedEventCalendar';
import { useAuth } from '../../../shared/auth/AuthContext';
import Loader from '../../../components/Loader/Loader';
import './CadetEventsView.css';

function cleanTitle(str = '') {
  return String(str).replace(/\s*[—–]\s*/g, ': ');
}

function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function formatType(t) {
  const map = {
    CEREMONIAL: 'Ceremonial',
    PROTOCOL: 'Protocol',
    SSCD: 'Social Service',
    TRAINING_SPORTS: 'Training & Sports',
    CAMP_PREP: 'Camp Prep',
  };
  return map[t] || 'Event';
}

export default function CadetEventsView({ onNavigate = () => {} }) {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState('calendar'); // 'calendar' | 'upcoming' | 'past'
  const [calendarItems, setCalendarItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [calRes, evRes] = await Promise.allSettled([
        eventsApi.getCalendar(),
        eventsApi.getInstitutionalEvents({ status: 'all' }),
      ]);
      if (calRes.status === 'fulfilled') {
        setCalendarItems(calRes.value?.data || []);
      }
      if (evRes.status === 'fulfilled') {
        const list = (evRes.value?.data || []).filter((ev) =>
          ['approved_published', 'completed'].includes(ev.status)
        );
        setEvents(list);
      }
    } catch (err) {
      setError(err.message || 'Failed to load events calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const { upcoming, past } = useMemo(() => {
    const up = [];
    const pa = [];
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    events.forEach((ev) => {
      const evDate = ev.date ? new Date(ev.date) : null;
      if (ev.status === 'completed' || (evDate && evDate < startOfToday)) {
        pa.push(ev);
      } else {
        up.push(ev);
      }
    });

    up.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    pa.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    return { upcoming: up, past: pa };
  }, [events]);

  const findMyVolunteer = (ev) =>
    (ev.volunteers || []).find(
      (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
    ) || null;

  if (loading) return <Loader text="Loading Events Calendar…" />;

  const list = subTab === 'upcoming' ? upcoming : past;

  return (
    <div className="cev-wrap">
      <div className="cev-toolbar">
        <div className="cev-tabs">
          <button
            type="button"
            className={`cev-tab ${subTab === 'calendar' ? 'active' : ''}`}
            onClick={() => setSubTab('calendar')}
          >
            Event Calendar
          </button>
          <button
            type="button"
            className={`cev-tab ${subTab === 'upcoming' ? 'active' : ''}`}
            onClick={() => setSubTab('upcoming')}
          >
            Upcoming Events ({upcoming.length})
          </button>
          <button
            type="button"
            className={`cev-tab ${subTab === 'past' ? 'active' : ''}`}
            onClick={() => setSubTab('past')}
          >
            Past Events ({past.length})
          </button>
        </div>
      </div>

      {error && <div className="cev-error">{error}</div>}

      {subTab === 'calendar' ? (
        <SharedEventCalendar
          items={calendarItems}
          onSelectEvent={() => setSubTab('upcoming')}
          onPlanEvent={null}
        />
      ) : (
      <div className="cev-grid">
        {list.length === 0 ? (
          <div className="cev-empty">
            {subTab === 'upcoming'
              ? 'No upcoming institutional events scheduled right now.'
              : 'No completed past events archived yet.'}
          </div>
        ) : (
          list.map((ev) => {
            const myVol = findMyVolunteer(ev);
            const hasDuty = Boolean(myVol?.assignedRole);
            const isVol = Boolean(myVol);

            return (
              <article key={ev._id} className={`cev-card ${hasDuty ? 'has-duty' : ''}`}>
                <div className="cev-card-top">
                  <span className="cev-type-pill">{formatType(ev.eventType)}</span>
                  {hasDuty ? (
                    <span className="cev-duty-pill">My Duty: {myVol.assignedRole}</span>
                  ) : isVol ? (
                    <span className="cev-vol-pill">Volunteered</span>
                  ) : subTab === 'past' ? (
                    <span className="cev-done-pill">Completed</span>
                  ) : null}
                </div>

                <h3 className="cev-title">{cleanTitle(ev.title)}</h3>

                <div className="cev-meta-list">
                  <div>
                    <strong>Date:</strong> {formatDate(ev.date)}
                  </div>
                  {ev.reportingTime && (
                    <div>
                      <strong>Reporting:</strong> {ev.reportingTime}
                    </div>
                  )}
                  <div>
                    <strong>Venue:</strong> {ev.venue || '—'}
                  </div>
                  {subTab === 'upcoming' && ev.dressCode && (
                    <div>
                      <strong>Dress:</strong> {ev.dressCode}
                    </div>
                  )}
                  {subTab === 'upcoming' && hasDuty && ev.kitInstructions && (
                    <div>
                      <strong>Kit:</strong> {ev.kitInstructions}
                    </div>
                  )}
                  {subTab === 'past' && myVol && (
                    <div>
                      <strong>Participation:</strong>{' '}
                      {myVol.attendance === 'present'
                        ? 'Present'
                        : myVol.attendance === 'absent'
                        ? 'Absent'
                        : hasDuty
                        ? `Assigned (${myVol.assignedRole})`
                        : 'Volunteered'}
                    </div>
                  )}
                </div>

                {subTab === 'upcoming' && !isVol && (
                  <div className="cev-card-footer">
                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Want to participate?</span>
                    <button
                      type="button"
                      className="cev-link-btn"
                      onClick={() => onNavigate('nominations')}
                    >
                      Apply in Nominations →
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
      )}
    </div>
  );
}

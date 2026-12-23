import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { eventsApi } from '../../events/services/eventsApi';
import learningApi from '../../learning/services/learningApi';
import Loader from '../../../components/Loader/Loader';
import './CadetNoticeBoardView.css';

const FILTERS = ['All', 'Urgent', 'Camps', 'Events', 'Exams'];

function cleanTitle(str = '') {
  return String(str).replace(/\s*[—–]\s*/g, ': ');
}

function formatDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function isRecent(d) {
  if (!d) return false;
  const ts = new Date(d).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= 7 * 24 * 60 * 60 * 1000;
}

export default function CadetNoticeBoardView({ onNavigate = () => {} }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState([]);
  const [activeFilter, setActiveFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedNotice, setSelectedNotice] = useState(null);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [campsRes, eventsRes, testsRes] = await Promise.allSettled([
        eventsApi.getNotices({ status: 'open' }),
        eventsApi.getInstitutionalEvents({ status: 'approved_published' }),
        learningApi.getCadetTests(),
      ]);

      const combined = [];

      if (campsRes.status === 'fulfilled') {
        const list = campsRes.value?.data || [];
        list.forEach((c) => {
          const deadlineTs = c.applicationDeadline ? new Date(c.applicationDeadline).getTime() : null;
          const isUrgent = Boolean(deadlineTs && deadlineTs - Date.now() <= 3 * 24 * 60 * 60 * 1000 && deadlineTs >= Date.now());
          const dateRange = [formatDate(c.startDate), formatDate(c.endDate)].filter(Boolean).join(' to ');
          const summaryParts = [
            dateRange ? `Dates: ${dateRange}` : null,
            c.location ? `Venue: ${c.location}` : null,
            c.applicationDeadline ? `Deadline: ${formatDate(c.applicationDeadline)}` : null,
          ].filter(Boolean);

          combined.push({
            id: `camp_${c._id}`,
            category: 'Camps',
            urgent: isUrgent,
            isNew: isRecent(c.createdAt || c.updatedAt),
            createdAt: c.createdAt || c.startDate || new Date().toISOString(),
            title: cleanTitle(c.title),
            summary: summaryParts.join(' • ') || (c.description || '').slice(0, 140) || 'Camp circular published for eligible cadets.',
            body: [
              c.description || 'Camp nomination circular published by the unit.',
              dateRange ? `Camp Dates: ${dateRange}` : null,
              c.location ? `Location: ${c.location}` : null,
              c.applicationDeadline ? `Application Deadline: ${formatDate(c.applicationDeadline)}` : null,
            ]
              .filter(Boolean)
              .join('\n\n'),
            issuedBy: `Unit HQ (${c.unit || 'NCC'})`,
            dateLabel: formatDate(c.createdAt || c.startDate),
            ctaLabel: 'Open Nominations →',
            ctaTab: 'nominations',
          });
        });
      }

      if (eventsRes.status === 'fulfilled') {
        const list = eventsRes.value?.data || [];
        list.forEach((ev) => {
          const eventDate = formatDate(ev.date || ev.eventDate || ev.startDate);
          const summaryParts = [
            eventDate ? `Date: ${eventDate}` : null,
            ev.venue ? `Venue: ${ev.venue}` : null,
            ev.dressCode ? `Dress: ${ev.dressCode}` : null,
          ].filter(Boolean);

          combined.push({
            id: `event_${ev._id}`,
            category: 'Events',
            urgent: Boolean(ev.isUrgent),
            isNew: isRecent(ev.publishedAt || ev.createdAt),
            createdAt: ev.publishedAt || ev.createdAt || ev.eventDate || new Date().toISOString(),
            title: cleanTitle(ev.title),
            summary: summaryParts.join(' • ') || (ev.description || '').slice(0, 140) || 'Institutional event circular.',
            body: [
              ev.description || ev.objective || 'Institutional event published on the AUS-NCC Portal.',
              eventDate ? `Event Date: ${eventDate}` : null,
              ev.venue ? `Venue: ${ev.venue}` : null,
              ev.reportingTime ? `Reporting Time: ${ev.reportingTime}` : null,
              ev.kitInstructions ? `Kit / Dress: ${ev.kitInstructions}` : null,
            ]
              .filter(Boolean)
              .join('\n\n'),
            issuedBy: 'AUS-NCC Event Desk',
            dateLabel: formatDate(ev.publishedAt || ev.createdAt || ev.eventDate),
            ctaLabel: 'View Events →',
            ctaTab: 'events',
          });
        });
      }

      if (testsRes.status === 'fulfilled') {
        const list = testsRes.value?.data?.assessments || [];
        list.forEach((t) => {
          const startStr = formatDate(t.schedule?.startDate);
          const endStr = formatDate(t.schedule?.endDate);
          const isUnattempted = (t.attemptCount || 0) === 0;
          const summary = [
            `${t.questionCount || 0} MCQs`,
            `${t.durationMinutes || 30} mins`,
            startStr ? `Scheduled: ${startStr}` : 'Available Now',
          ].join(' • ');

          combined.push({
            id: `exam_${t._id}`,
            category: 'Exams',
            urgent: isUnattempted && Boolean(t.schedule?.startDate),
            isNew: isRecent(t.createdAt),
            createdAt: t.createdAt || t.schedule?.startDate || new Date().toISOString(),
            title: cleanTitle(t.title),
            summary,
            body: [
              t.description || 'Official unit assessment test published by your CTO.',
              `Format: ${t.questionCount || 0} MCQs • ${t.durationMinutes || 30} mins • ${t.totalMarks || 0} Marks`,
              startStr ? `Start Window: ${startStr}${endStr ? ` to ${endStr}` : ''}` : null,
              'Note: Keep your device charged (50%+) and turn on DND mode before starting.',
            ]
              .filter(Boolean)
              .join('\n\n'),
            issuedBy: 'CTO Office',
            dateLabel: startStr || formatDate(t.createdAt),
            ctaLabel: 'Go to Tests →',
            ctaTab: 'tests',
          });
        });
      }

      combined.sort((a, b) => {
        if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      setNotices(combined);
    } catch (err) {
      setError(err.message || 'Failed to load Notice Board.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotices();
  }, [loadNotices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notices.filter((n) => {
      if (activeFilter === 'Urgent' && !n.urgent) return false;
      if (activeFilter !== 'All' && activeFilter !== 'Urgent' && n.category !== activeFilter) return false;
      if (q && !`${n.title} ${n.summary} ${n.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [notices, activeFilter, search]);

  if (loading) return <Loader text="Loading Notice Board…" />;

  return (
    <div className="cnb-wrap">
      <div className="cnb-toolbar">
        <div className="cnb-pills">
          {FILTERS.map((f) => {
            const count =
              f === 'All'
                ? notices.length
                : f === 'Urgent'
                ? notices.filter((n) => n.urgent).length
                : notices.filter((n) => n.category === f).length;
            return (
              <button
                key={f}
                type="button"
                className={`cnb-pill ${activeFilter === f ? 'active' : ''}`}
                onClick={() => setActiveFilter(f)}
              >
                {f} ({count})
              </button>
            );
          })}
        </div>

        <input
          type="text"
          className="cnb-search"
          placeholder="Search notices…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <div className="cnb-error">{error}</div>}

      <div className="cnb-list">
        {filtered.length === 0 ? (
          <div className="cnb-empty">No notices match this filter right now.</div>
        ) : (
          filtered.map((n) => (
            <article
              key={n.id}
              className={`cnb-card ${n.urgent ? 'is-urgent' : ''}`}
              onClick={() => setSelectedNotice(n)}
            >
              <div className="cnb-card-top">
                <div className="cnb-badges">
                  <span className={`cnb-cat cat-${n.category.toLowerCase()}`}>{n.category}</span>
                  {n.urgent && <span className="cnb-urgent-badge">Urgent</span>}
                  {n.isNew && <span className="cnb-new-dot" title="New" />}
                </div>
                <span className="cnb-date">{n.dateLabel}</span>
              </div>

              <h3 className="cnb-title">{n.title}</h3>
              <p className="cnb-summary">{n.summary}</p>

              <div className="cnb-card-footer">
                <span className="cnb-issuer">By {n.issuedBy}</span>
                <button
                  type="button"
                  className="cnb-cta-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (n.ctaTab) onNavigate(n.ctaTab);
                    else setSelectedNotice(n);
                  }}
                >
                  {n.ctaLabel || 'Read More →'}
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      {selectedNotice && (
        <div className="cnb-modal-backdrop" onClick={() => setSelectedNotice(null)}>
          <div className="cnb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cnb-modal-head">
              <div>
                <div className="cnb-badges" style={{ marginBottom: 6 }}>
                  <span className={`cnb-cat cat-${selectedNotice.category.toLowerCase()}`}>
                    {selectedNotice.category}
                  </span>
                  {selectedNotice.urgent && <span className="cnb-urgent-badge">Urgent</span>}
                </div>
                <h3 className="cnb-modal-title">{selectedNotice.title}</h3>
                <p className="cnb-modal-meta">
                  Issued by: {selectedNotice.issuedBy} • {selectedNotice.dateLabel}
                </p>
              </div>
              <button
                type="button"
                className="cnb-close-btn"
                onClick={() => setSelectedNotice(null)}
              >
                ✕
              </button>
            </div>

            <div className="cnb-modal-body">{selectedNotice.body}</div>

            <div className="cnb-modal-actions">
              {selectedNotice.ctaTab && (
                <button
                  type="button"
                  className="cnb-btn-primary"
                  onClick={() => {
                    const tab = selectedNotice.ctaTab;
                    setSelectedNotice(null);
                    onNavigate(tab);
                  }}
                >
                  {selectedNotice.ctaLabel}
                </button>
              )}
              <button
                type="button"
                className="cnb-btn-outline"
                onClick={() => setSelectedNotice(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

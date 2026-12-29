import React, { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext';
import CadetHomeDashboardView from './CadetHomeDashboardView';
import CadetClassroomView from './CadetClassroomView';
import CadetNoticeBoardView from './CadetNoticeBoardView';
import CadetNominationsView from './CadetNominationsView';
import CadetEventsView from './CadetEventsView';
import CadetFieldGuideView from './CadetFieldGuideView';
import CadetTestsView from '../../learning/views/CadetTestsView';
import './CadetPortalView.css';

function NavIcon({ name }) {
  const props = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };
  switch (name) {
    case 'home':
      return (
        <svg {...props}>
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5 9.5V21h14V9.5" />
        </svg>
      );
    case 'classroom':
      return (
        <svg {...props}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      );
    case 'noticeboard':
      return (
        <svg {...props}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case 'tests':
      return (
        <svg {...props}>
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case 'nominations':
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case 'events':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case 'fieldguide':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </svg>
      );
    case 'more':
    default:
      return (
        <svg {...props}>
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      );
  }
}

const VALID_TABS = new Set(['home', 'classroom', 'noticeboard', 'tests', 'nominations', 'events', 'fieldguide']);

export default function CadetPortalView() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [moreOpen, setMoreOpen] = useState(false);
  const [examActive, setExamActive] = useState(false);

  const isAlumni = user?.status === 'alumni' || user?.year === 'alumni';

  const rawTab = searchParams.get('tab') || 'home';
  const activeTab =
    !VALID_TABS.has(rawTab) || (isAlumni && (rawTab === 'classroom' || rawTab === 'tests' || rawTab === 'nominations'))
      ? 'home'
      : rawTab;

  // Close mobile More drawer when navigating via device Back/Forward gesture
  useEffect(() => {
    setMoreOpen(false);
  }, [activeTab]);

  const handleSelectTab = useCallback(
    (tabKey) => {
      setMoreOpen(false);
      if (tabKey !== activeTab) {
        if (tabKey === 'home') {
          setSearchParams({});
        } else {
          setSearchParams({ tab: tabKey });
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeTab, setSearchParams]
  );

  const handleExamActiveChange = useCallback((isRunning) => {
    setExamActive(Boolean(isRunning));
    if (isRunning) setMoreOpen(false);
  }, []);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  // Mobile bottom navigation tabs (4 primary + right-corner More menu for remaining 3)
  const mobilePrimaryTabs = isAlumni
    ? [
        { key: 'home', label: 'Home' },
        { key: 'noticeboard', label: 'Notices' },
        { key: 'events', label: 'Events' },
        { key: 'fieldguide', label: 'Guide' },
      ]
    : [
        { key: 'home', label: 'Home' },
        { key: 'classroom', label: 'Classroom' },
        { key: 'tests', label: 'Tests' },
        { key: 'noticeboard', label: 'Notices' },
      ];

  const mobileMoreTabs = isAlumni
    ? []
    : [
        { key: 'nominations', label: 'Nominations', sub: 'Camp & event participation' },
        { key: 'events', label: 'Events', sub: 'Annual calendar & duties' },
        { key: 'fieldguide', label: 'Field Guide', sub: 'Dress, training & videos' },
      ];

  const isMoreTabActive = mobileMoreTabs.some((t) => t.key === activeTab);

  return (
    <div className={`cadet-portal-wrapper${examActive ? ' is-exam-active' : ''}`}>
      {/* ── Desktop Subbar Pillar Navigation (hidden on <= 768px) ── */}
      <div className="cadet-pillar-nav-bar">
        <div className="container cadet-pillar-nav-inner">
          <div className="cadet-pillar-buttons-group">
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'home' ? 'active' : ''}`}
              onClick={() => handleSelectTab('home')}
            >
              Home
            </button>
            {!isAlumni && (
              <button
                type="button"
                className={`cadet-pillar-btn ${activeTab === 'classroom' ? 'active' : ''}`}
                onClick={() => handleSelectTab('classroom')}
              >
                Classroom
              </button>
            )}
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'noticeboard' ? 'active' : ''}`}
              onClick={() => handleSelectTab('noticeboard')}
            >
              Notice Board
            </button>
            {!isAlumni && (
              <button
                type="button"
                className={`cadet-pillar-btn ${activeTab === 'tests' ? 'active' : ''}`}
                onClick={() => handleSelectTab('tests')}
              >
                Tests
              </button>
            )}
            {!isAlumni && (
              <button
                type="button"
                className={`cadet-pillar-btn ${activeTab === 'nominations' ? 'active' : ''}`}
                onClick={() => handleSelectTab('nominations')}
              >
                Nominations
              </button>
            )}
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'events' ? 'active' : ''}`}
              onClick={() => handleSelectTab('events')}
            >
              Events
            </button>
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'fieldguide' ? 'active' : ''}`}
              onClick={() => handleSelectTab('fieldguide')}
            >
              Field Guide
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Dynamic Tab Content ──────────────────────── */}
      <div className="container cadet-portal-content-body">
        {activeTab === 'home' && (
          <CadetHomeDashboardView
            activeTab={activeTab}
            onTabChange={handleSelectTab}
          />
        )}

        {activeTab === 'classroom' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Classroom &amp; Training</h2>
              <p>Mark parade attendance, review your history, read year-wise syllabus notes, and download PYQ papers.</p>
            </div>
            <CadetClassroomView />
          </div>
        )}

        {activeTab === 'noticeboard' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Official Notice Board</h2>
              <p>Published camp circulars, institutional events, and scheduled assessments for all cadets.</p>
            </div>
            <CadetNoticeBoardView onNavigate={handleSelectTab} />
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Tests &amp; Self-Assessment</h2>
              <p>Attempt scheduled unit assessments, practice 24×7 mock tests, and review your results.</p>
            </div>
            <CadetTestsView onExamActiveChange={handleExamActiveChange} />
          </div>
        )}

        {activeTab === 'nominations' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Camp &amp; Event Nominations</h2>
              <p>Apply for camps and institutional events, track selection status, and confirm offline form submission.</p>
            </div>
            <CadetNominationsView />
          </div>
        )}

        {activeTab === 'events' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Annual Events Calendar</h2>
              <p>View upcoming and past institutional events along with your assigned duty and reporting details.</p>
            </div>
            <CadetEventsView onNavigate={handleSelectTab} />
          </div>
        )}

        {activeTab === 'fieldguide' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header" style={{ marginTop: '20px' }}>
              <h2>NCC Field Guide</h2>
              <p>Quick visual reference for Dress, PT, Drill, Sports, Weapons, and curated Videos.</p>
            </div>
            <CadetFieldGuideView />
          </div>
        )}
      </div>

      {/* ── Mobile Bottom Navigation Bar (hidden on desktop & during active exams) ── */}
      {!examActive && (
        <>
          <nav className="cadet-mobile-bottom-nav" aria-label="Cadet Navigation">
            {mobilePrimaryTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`cadet-mnav-btn${activeTab === t.key && !moreOpen ? ' active' : ''}`}
                onClick={() => handleSelectTab(t.key)}
              >
                <NavIcon name={t.key} />
                <span>{t.label}</span>
              </button>
            ))}

            {mobileMoreTabs.length > 0 && (
              <button
                type="button"
                className={`cadet-mnav-btn${moreOpen || isMoreTabActive ? ' active' : ''}`}
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-label="More navigation options"
              >
                <NavIcon name="more" />
                <span>More</span>
              </button>
            )}
          </nav>

          {moreOpen && (
            <div className="cadet-more-backdrop" onClick={() => setMoreOpen(false)}>
              <div
                className="cadet-more-sheet"
                role="dialog"
                aria-label="More Cadet Tabs"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="cadet-more-handle" aria-hidden="true" />
                <div className="cadet-more-head">
                  <span>More Sections</span>
                  <button
                    type="button"
                    className="cadet-more-close"
                    aria-label="Close menu"
                    onClick={() => setMoreOpen(false)}
                  >
                    ×
                  </button>
                </div>
                <div className="cadet-more-list">
                  {mobileMoreTabs.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      className={`cadet-more-item${activeTab === t.key ? ' active' : ''}`}
                      onClick={() => handleSelectTab(t.key)}
                    >
                      <span className="cadet-more-icon">
                        <NavIcon name={t.key} />
                      </span>
                      <span className="cadet-more-text">
                        <strong>{t.label}</strong>
                        <small>{t.sub}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

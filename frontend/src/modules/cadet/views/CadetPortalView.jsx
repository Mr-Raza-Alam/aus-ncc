import React, { useState } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import CadetHomeDashboardView from './CadetHomeDashboardView';
import CadetClassroomView from './CadetClassroomView';
import CadetNoticeBoardView from './CadetNoticeBoardView';
import CadetNominationsView from './CadetNominationsView';
import CadetEventsView from './CadetEventsView';
import CadetTestsView from '../../learning/views/CadetTestsView';
import './CadetPortalView.css';

export default function CadetPortalView() {
  const { user } = useAuth();
  // Active pillar: 'home' | 'classroom' | 'noticeboard' | 'tests' | 'nominations'
  const [activeTab, setActiveTab] = useState('home');

  const rank = user?.rank || 'Cadet';
  const name = user?.name || 'Cadet';
  const unit = user?.unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const isAlumni = user?.status === 'alumni' || user?.year === 'alumni';

  return (
    <div className="cadet-portal-wrapper">
      {/* ── Subbar Pillar Navigation ────────────────────── */}
      <div className="cadet-pillar-nav-bar">
        <div className="container cadet-pillar-nav-inner">
          <div className="cadet-pillar-buttons-group">
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'home' ? 'active' : ''}`}
              onClick={() => setActiveTab('home')}
            >
              Home
            </button>
            {!isAlumni && (
              <button
                type="button"
                className={`cadet-pillar-btn ${activeTab === 'classroom' ? 'active' : ''}`}
                onClick={() => setActiveTab('classroom')}
              >
                Classroom
              </button>
            )}
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'noticeboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('noticeboard')}
            >
              Notice Board
            </button>
            {!isAlumni && (
              <button
                type="button"
                className={`cadet-pillar-btn ${activeTab === 'tests' ? 'active' : ''}`}
                onClick={() => setActiveTab('tests')}
              >
                Tests
              </button>
            )}
            {!isAlumni && (
              <button
                type="button"
                className={`cadet-pillar-btn ${activeTab === 'nominations' ? 'active' : ''}`}
                onClick={() => setActiveTab('nominations')}
              >
                Nominations
              </button>
            )}
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'events' ? 'active' : ''}`}
              onClick={() => setActiveTab('events')}
            >
              Events
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Dynamic Tab Content ──────────────────────── */}
      <div className="container cadet-portal-content-body">
        {activeTab === 'home' && (
          <CadetHomeDashboardView
            activeTab={activeTab}
            onTabChange={(tabKey) => setActiveTab(tabKey)}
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
            <CadetNoticeBoardView onNavigate={setActiveTab} />
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Tests &amp; Self-Assessment</h2>
              <p>Attempt scheduled unit assessments, practice 24×7 mock tests, and review your results.</p>
            </div>
            <CadetTestsView />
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
            <CadetEventsView onNavigate={setActiveTab} />
          </div>
        )}
      </div>
    </div>
  );
}

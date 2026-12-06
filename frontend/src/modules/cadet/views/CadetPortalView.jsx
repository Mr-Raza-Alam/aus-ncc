import React, { useState } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import CadetHomeDashboardView from './CadetHomeDashboardView';
import CadetAttendanceView from '../../attendance/views/CadetAttendanceView';
import CampCadetDashboardView from '../../events/views/CampCadetDashboardView';
import './CadetPortalView.css';

export default function CadetPortalView() {
  const { user } = useAuth();
  // Active pillar: 'home' | 'classroom' | 'noticeboard' | 'tests' | 'nominations'
  const [activeTab, setActiveTab] = useState('home');

  const rank = user?.rank || 'Cadet';
  const name = user?.name || 'Cadet';
  const unit = user?.unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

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
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'classroom' ? 'active' : ''}`}
              onClick={() => setActiveTab('classroom')}
            >
              Classroom
            </button>
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'noticeboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('noticeboard')}
            >
              Notice Board
            </button>
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'tests' ? 'active' : ''}`}
              onClick={() => setActiveTab('tests')}
            >
              Tests
            </button>
            <button
              type="button"
              className={`cadet-pillar-btn ${activeTab === 'nominations' ? 'active' : ''}`}
              onClick={() => setActiveTab('nominations')}
            >
              Nominations
            </button>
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
              <p>Mark attendance during active parades and prepare with official NCC manuals.</p>
            </div>
            {/* Embedded Live Attendance & Check-in View */}
            <CadetAttendanceView />
          </div>
        )}

        {activeTab === 'noticeboard' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Official Notice Board</h2>
              <p>Official circulars, reporting schedules, and battalion orders published by the Department.</p>
            </div>
            {/* Embedded Camp & Event Circular Notices */}
            <CampCadetDashboardView />
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Tests &amp; Self-Assessment Hall</h2>
              <p>Attempt official scheduled CTO unit tests or practice self-paced mock tests.</p>
            </div>
            <div className="card" style={{ padding: '32px', textAlign: 'center' }}>
              <h3 style={{ color: 'var(--navy, #1a237e)' }}>Assessment Hall</h3>
              <p style={{ color: '#64748b', maxWidth: '500px', margin: '8px auto 16px' }}>
                Unit tests configured by the CTO (Single Subject, Cluster, Full Syllabus) will appear here for live timed attempts.
              </p>
              <span className="badge badge-blue">Ready for Integration</span>
            </div>
          </div>
        )}

        {activeTab === 'nominations' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Camp &amp; Event Nominations</h2>
              <p>Apply for open camp vacancies (CATC, EBSB, RDC) and express preference for special squads.</p>
            </div>
            <div className="card" style={{ padding: '32px', textAlign: 'center' }}>
              <h3 style={{ color: 'var(--navy, #1a237e)' }}>Nomination Desk</h3>
              <p style={{ color: '#64748b', maxWidth: '500px', margin: '8px auto 16px' }}>
                Active nomination circulars with 75% attendance verification will appear here for 1-click application.
              </p>
              <span className="badge badge-success">Ready for Integration</span>
            </div>
          </div>
        )}

        {activeTab === 'events' && (
          <div className="cadet-tab-panel">
            <div className="cadet-tab-header">
              <h2>Annual Events Calendar</h2>
              <p>Official calendar of all training, ceremonial, and institutional events scheduled for the academic year.</p>
            </div>
            <div className="card" style={{ padding: '32px', textAlign: 'center' }}>
              <h3 style={{ color: 'var(--navy, #1a237e)' }}>AUS-NCC Event Calendar</h3>
              <p style={{ color: '#64748b', maxWidth: '500px', margin: '8px auto 16px' }}>
                Month-by-month schedule of all parades, blood donation drives, national day celebrations, and social service camps.
              </p>
              <span className="badge badge-blue">Annual Training Calendar</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

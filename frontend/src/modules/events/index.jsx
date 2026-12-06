import { useState, useCallback, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import CampAdminDashboardView from './views/CampAdminDashboardView';
import CampCadetDashboardView from './views/CampCadetDashboardView';
import EventAdminDashboardView from './views/EventAdminDashboardView';
import EventCadetDashboardView from './views/EventCadetDashboardView';

export default function EventsModule() {
  const { isAdmin, isLeadAdmin, isCTO } = useAuth();
  const isOfficerOrAdmin = isAdmin || isLeadAdmin || isCTO;

  const location = useLocation();
  const navigate = useNavigate();

  // Default to Camp Management first in workflow order
  const isExplicitEvents = location.pathname.includes('/events') && !location.pathname.includes('/camps') && location.search.includes('tab=events');
  const [activeSubService, setActiveSubService] = useState(isExplicitEvents ? 'events' : 'camps');

  useEffect(() => {
    if (location.pathname.includes('/camps')) {
      setActiveSubService('camps');
    } else if (location.pathname.includes('/events') && location.search.includes('tab=events')) {
      setActiveSubService('events');
    } else if (location.pathname.includes('/events')) {
      // Default to camps unless explicit
      setActiveSubService('camps');
    }
  }, [location.pathname, location.search]);

  const handleSubServiceChange = (sub) => {
    setActiveSubService(sub);
    navigate(sub === 'camps' ? '/dashboard/camps' : '/dashboard/events', { replace: true });
  };

  const [banner, setBanner] = useState(null); // { type: 'success' | 'error', message: string }

  const showBanner = useCallback((type, message) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  }, []);

  return (
    <div>
      {/* ── Floating Notification Banner ─────────────────────────────── */}
      {banner && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: 6,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: '#ffffff',
            background: banner.type === 'error' ? '#dc2626' : '#15803d',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            maxWidth: 420,
          }}
        >
          <span>{banner.type === 'error' ? '⚠️' : '✓'}</span>
          <span>{banner.message}</span>
          <button
            onClick={() => setBanner(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ffffff',
              cursor: 'pointer',
              marginLeft: 'auto',
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Sub-Service Switcher Navigation Bar ──────────────────────── */}
      <div
        style={{
          maxWidth: 1320,
          margin: '0 auto 16px',
          padding: '16px 20px 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            background: '#f1f5f9',
            padding: 4,
            borderRadius: 8,
            border: '1px solid #e2e8f0',
          }}
        >
          <button
            type="button"
            style={{
              padding: '8px 18px',
              borderRadius: 6,
              border: 'none',
              background: activeSubService === 'camps' ? '#ffffff' : 'transparent',
              color: activeSubService === 'camps' ? 'var(--navy, #1a237e)' : '#64748b',
              fontWeight: activeSubService === 'camps' ? 700 : 500,
              fontSize: '0.86rem',
              cursor: 'pointer',
              boxShadow: activeSubService === 'camps' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.15s ease',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
            onClick={() => handleSubServiceChange('camps')}
          >
            <span>Camp Management</span>
          </button>

          <button
            type="button"
            style={{
              padding: '8px 18px',
              borderRadius: 6,
              border: 'none',
              background: activeSubService === 'events' ? '#ffffff' : 'transparent',
              color: activeSubService === 'events' ? 'var(--navy, #1a237e)' : '#64748b',
              fontWeight: activeSubService === 'events' ? 700 : 500,
              fontSize: '0.86rem',
              cursor: 'pointer',
              boxShadow: activeSubService === 'events' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.15s ease',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
            onClick={() => handleSubServiceChange('events')}
          >
            <span>Event Management</span>
          </button>
        </div>
      </div>

      {/* ── Strict Role & Sub-Service View Rendering ──────────────────── */}
      {activeSubService === 'events' ? (
        isOfficerOrAdmin ? (
          <EventAdminDashboardView onBanner={showBanner} />
        ) : (
          <EventCadetDashboardView onBanner={showBanner} />
        )
      ) : isOfficerOrAdmin ? (
        <CampAdminDashboardView onBanner={showBanner} />
      ) : (
        <CampCadetDashboardView onBanner={showBanner} />
      )}
    </div>
  );
}

export {
  CampAdminDashboardView,
  CampCadetDashboardView,
  EventAdminDashboardView,
  EventCadetDashboardView,
};

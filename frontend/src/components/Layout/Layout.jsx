import { Fragment, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import { goBackOrFallback } from '../../shared/utils/navigation';
import Navbar from '../Navbar/Navbar';
import Footer from '../Footer/Footer';
import './Layout.css';

const MOBILE_HINT_KEY = 'aus_ncc_hide_mobile_admin_hint';

const SERVICE_TITLES = {
  '/dashboard/cadets': 'Cadet Directory Hub',
  '/dashboard/roster': 'Cadet Directory Hub',
  '/dashboard/attendance': 'Attendance Board',
  '/dashboard/attendance/session': 'Live Attendance Session',
  '/dashboard/attendance/roster': 'Cadet Directory',
  '/dashboard/refreshment': 'Class Record',
  '/dashboard/attendance/refreshment': 'Class Record',
  '/dashboard/reports': 'Attendance Reports',
  '/dashboard/attendance/reports': 'Attendance Reports',
  '/dashboard/attendance/promote': 'Yearly Promotion',
  '/dashboard/settings': 'Attendance Settings',
  '/dashboard/attendance/settings': 'Attendance Settings',
  '/dashboard/users': 'System Administration',
  '/dashboard/account': 'Account & Settings',
  '/dashboard/learning': 'Learning & Certificate Prep',
  '/dashboard/events': 'Events Management',
  '/dashboard/camps': 'Camp Management',
  '/dashboard/selection': 'Cadet Selection & Intake',
  '/dashboard/selection/intake': 'Cadet Selection & Intake',
  '/dashboard/selection/rank': 'Rank Selection Board',
};

export default function Layout({ children }) {
  const { isAdmin, isLeadAdmin, activeUnit } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [hideMobileHint, setHideMobileHint] = useState(() => {
    try {
      return sessionStorage.getItem(MOBILE_HINT_KEY) === '1';
    } catch {
      return false;
    }
  });

  const dismissMobileHint = () => {
    setHideMobileHint(true);
    try {
      sessionStorage.setItem(MOBILE_HINT_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const normalizedPath = location.pathname.replace(/\/+$/, '');
  const showContextBar = normalizedPath !== '/dashboard';
  const serviceName = SERVICE_TITLES[normalizedPath] || '';

  return (
    <div className="layout">
      <Navbar />
      <main className="layout-main">
        <div className="container">
          {isAdmin && !hideMobileHint && (
            <div className="layout-mobile-admin-hint" role="note">
              <span>
                For wide tables and full controls, rotate your phone sideways or enable{' '}
                <strong>Desktop site</strong> in your browser menu.
              </span>
              <button
                type="button"
                className="layout-mobile-hint-close"
                onClick={dismissMobileHint}
                aria-label="Dismiss tip"
              >
                ×
              </button>
            </div>
          )}
          {showContextBar && (
            <div className="layout-context-bar">
              <button
                type="button"
                className="layout-back-btn"
                onClick={() => goBackOrFallback(navigate, '/dashboard')}
                title="Back to previous page"
              >
                <span aria-hidden="true">←</span>
                <span>Back</span>
              </button>
              {serviceName && (
                <>
                  <span className="layout-context-sep" aria-hidden="true">/</span>
                  <span className="layout-context-title">{serviceName}</span>
                </>
              )}
            </div>
          )}
          <Fragment key={isLeadAdmin ? activeUnit : 'unit'}>{children}</Fragment>
        </div>
      </main>
      <Footer />
    </div>
  );
}

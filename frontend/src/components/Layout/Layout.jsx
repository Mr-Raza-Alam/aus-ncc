import { useLocation, useNavigate } from 'react-router-dom';
import { goBackOrFallback } from '../../shared/utils/navigation';
import Navbar from '../Navbar/Navbar';
import Footer from '../Footer/Footer';
import './Layout.css';

const SERVICE_TITLES = {
  '/dashboard/cadets': 'Cadet Directory Hub',
  '/dashboard/roster': 'Cadet Directory Hub',
  '/dashboard/attendance': 'Attendance Board',
  '/dashboard/attendance/session': 'Live Attendance Session',
  '/dashboard/attendance/roster': 'Cadet Roster',
  '/dashboard/refreshment': 'Refreshment Ledger',
  '/dashboard/attendance/refreshment': 'Refreshment Ledger',
  '/dashboard/reports': 'Attendance Reports',
  '/dashboard/attendance/reports': 'Attendance Reports',
  '/dashboard/attendance/promote': 'Yearly Promotion',
  '/dashboard/settings': 'Attendance Settings',
  '/dashboard/attendance/settings': 'Attendance Settings',
  '/dashboard/attendance/audit': 'Audit Trail',
  '/dashboard/users': 'Vendor Management',
  '/dashboard/learning': 'Learning & Certificate Prep',
  '/dashboard/events': 'Events Management',
  '/dashboard/camps': 'Camp Management',
  '/dashboard/selection': 'Cadet Selection & Intake',
  '/dashboard/selection/intake': 'Cadet Selection & Intake',
  '/dashboard/selection/rank': 'Rank Selection Board',
};

export default function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();

  const normalizedPath = location.pathname.replace(/\/+$/, '');
  const showContextBar = normalizedPath !== '/dashboard';
  const serviceName = SERVICE_TITLES[normalizedPath] || '';

  return (
    <div className="layout">
      <Navbar />
      <main className="layout-main">
        <div className="container">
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
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}

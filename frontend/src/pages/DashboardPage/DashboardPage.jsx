import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import CadetPortalView from '../../modules/cadet/views/CadetPortalView';
import './DashboardPage.css';

export default function DashboardPage() {
  const { user, isAdmin, isLeadAdmin, isCTO, isCadet } = useAuth();
  const location = useLocation();
  const [flashMessage, setFlashMessage] = useState(location.state?.flashMessage || '');

  // Official Role Title — Admins & CTOs hold official appointments, NOT cadet ranks!
  const getRoleLabel = () => {
    if (user?.roles?.includes('lead_admin')) return 'Lead Administrator';
    if (user?.roles?.includes('cto')) return 'Care Taker Officer (CTO)';
    if (user?.roles?.includes('assistant')) return 'Assistant In-charge';
    if (user?.roles?.includes('ncc-cdt')) return user?.rank || 'NCC Cadet';
    return 'Cadet';
  };

  const getYearLabel = (yr) => {
    if (yr === 1 || yr === '1') return '1st Year Cadet';
    if (yr === 2 || yr === '2') return '2nd Year Cadet (B-Cert)';
    if (yr === 3 || yr === '3') return '3rd Year Cadet (C-Cert)';
    if (yr === 'alumni') return 'NCC Alumni';
    return 'Cadet';
  };

  return (
    <div className="dashboard-wrapper">
      {flashMessage && (
        <div
          className="badge badge-success"
          style={{
            width: '100%',
            padding: '12px 16px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.92rem',
            borderRadius: '8px',
            textTransform: 'none',
            letterSpacing: 'normal',
            fontWeight: 500,
          }}
        >
          <span>{flashMessage}</span>
          <button
            type="button"
            onClick={() => setFlashMessage('')}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.15rem',
              fontWeight: 700,
              cursor: 'pointer',
              color: 'inherit',
            }}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}
      {/* ── Admin Greeting Header (Only shown for Admin views) ──────── */}
      {isAdmin && (
        <div className="dashboard-header">
          <div className="dashboard-greeting">
            <div className="greeting-top-row">
              <span className="greeting-salutation">Jai Hind,</span>
              <h1>{getRoleLabel()}</h1>
            </div>
            <div className="greeting-motto">
              Unity and Discipline — एकता और अनुशासन
            </div>
          </div>
        </div>
      )}

      {/* ── Admin View ─────────────────────────────────────── */}
      {isAdmin && (
        <div className="admin-section-block">
          <h2 className="admin-section-heading">Available Administrative Services</h2>
          <div className="cards-grid">
              {/* Service 01 */}
              <Link to="/dashboard/cadets" className="module-card">
                <div>
                  <div className="module-card-pill">Service 01</div>
                  <h3 className="module-card-title">Cadet Directory Hub</h3>
                  <p className="module-card-desc">
                    Single point of contact for cadet records. 3-slot CSV batch intake, master search &amp; filters, profile edits, and annual promotions.
                  </p>
                </div>
                <div className="module-card-footer">
                  <span>Open Cadet Directory</span>
                  <span>→</span>
                </div>
              </Link>

              {/* Service 02 */}
              <Link to="/dashboard/attendance" className="module-card">
                <div>
                  <div className="module-card-pill">Service 02</div>
                  <h3 className="module-card-title">Attendance Board</h3>
                  <p className="module-card-desc">
                    Live geofenced training sessions, muster roll marking, refreshment allowance ledger (@ ₹18), and attendance policy rules.
                  </p>
                </div>
                <div className="module-card-footer">
                  <span>Open Attendance Board</span>
                  <span>→</span>
                </div>
              </Link>

              {/* Service 03 */}
              <Link to="/dashboard/selection" className="module-card">
                <div>
                  <div className="module-card-pill">Service 03</div>
                  <h3 className="module-card-title">Cadet Intake &amp; Selection</h3>
                  <p className="module-card-desc">
                    Annual student induction trials, 5-stage selection lifecycle, physical &amp; written tests, and 2nd-year rank selection board.
                  </p>
                </div>
                <div className="module-card-footer">
                  <span>Open Selection Console</span>
                  <span>→</span>
                </div>
              </Link>

              {/* Service 04 */}
              <Link to="/dashboard/camps" className="module-card">
                <div>
                  <div className="module-card-pill">Service 04</div>
                  <h3 className="module-card-title">Camp &amp; Event</h3>
                  <p className="module-card-desc">
                    Official camp notices, transparent merit nominations, Sarthi AI event planner, platoon squad allocations, and NAAC dossiers.
                  </p>
                </div>
                <div className="module-card-footer">
                  <span>Manage Camps &amp; Events</span>
                  <span>→</span>
                </div>
              </Link>

              {/* Service 05 */}
              <Link to="/dashboard/learning" className="module-card">
                <div>
                  <div className="module-card-pill">Service 05</div>
                  <h3 className="module-card-title">Learning &amp; Training Management</h3>
                  <p className="module-card-desc">
                    DG NCC Common &amp; Specialised training syllabus, question bank repository, computer-based mock assessments, and historical PYQ archives.
                  </p>
                </div>
                <div className="module-card-footer">
                  <span>Open Learning Console</span>
                  <span>→</span>
                </div>
              </Link>

              {/* System Admin */}
              {(isLeadAdmin || isCTO) && (
                <Link to="/dashboard/users" className="module-card">
                  <div>
                    <div className="module-card-pill">System Administration</div>
                    <h3 className="module-card-title">System Administration</h3>
                    <p className="module-card-desc">
                      Officer accounts, role-based access control (RBAC), vendor establishments, and institutional policies.
                    </p>
                  </div>
                  <div className="module-card-footer">
                    <span>Manage Administration</span>
                    <span>→</span>
                  </div>
                </Link>
              )}
            </div>
          </div>
        )
      }

      {/* ── Cadet View (Renovated Cockpit Experience) ─────── */}
      {isCadet && (
        <CadetPortalView />
      )}
    </div>
  );
}

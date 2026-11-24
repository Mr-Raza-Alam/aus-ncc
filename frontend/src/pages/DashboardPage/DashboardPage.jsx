import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import './DashboardPage.css';

export default function DashboardPage() {
  const { user, isAdmin, isLeadAdmin, isCTO, isCadet } = useAuth();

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
      {/* ── Header / Welcome Card ──────────────────────────── */}
      <div className="dashboard-header">
        <div className="dashboard-greeting">
          <div className="greeting-top-row">
            <span className="greeting-salutation">Jai Hind,</span>
            <h1>{isAdmin ? getRoleLabel() : (user?.name || 'Cadet')}</h1>
          </div>
          <div className="greeting-motto">
            Unity and Discipline — एकता और अनुशासन
          </div>
          {isCadet && (
            <div className="dashboard-user-badges">
              {user?.rank && (
                <span className="dashboard-meta-pill">Rank: {user.rank}</span>
              )}
              {user?.regimentalNo && (
                <span className="dashboard-meta-pill">Regt: {user.regimentalNo}</span>
              )}
              {user?.year && (
                <span className="dashboard-meta-pill">{getYearLabel(user.year)}</span>
              )}
            </div>
          )}
        </div>
      </div>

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
              <Link to="/dashboard/events" className="module-card">
                <div>
                  <div className="module-card-pill">Service 04</div>
                  <h3 className="module-card-title">Camp &amp; Event</h3>
                  <p className="module-card-desc">
                    Official camp notices, transparent merit nominations, AI event strategy studio, platoon squad allocations, and NAAC dossiers.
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
                    <h3 className="module-card-title">Officer Accounts &amp; RBAC</h3>
                    <p className="module-card-desc">
                      Manage CTO accounts, battalion assignments, permissions, and institutional role-based access control policies.
                    </p>
                  </div>
                  <div className="module-card-footer">
                    <span>Manage Accounts</span>
                    <span>→</span>
                  </div>
                </Link>
              )}
            </div>
          </div>
        )
      }

      {/* ── Cadet View ─────────────────────────────────────── */}
      {isCadet && (
        <div className="cadet-quick-actions">
          <h2 className="admin-section-heading">My NCC Services</h2>
          <div className="cards-grid">
            <Link to="/dashboard/attendance" className="module-card">
              <div>
                <h3 className="module-card-title">Mark Attendance</h3>
                <p className="module-card-desc">
                  Verify your GPS location and mark attendance during an active class session.
                </p>
              </div>
              <div className="module-card-footer">
                <span>Go to Attendance</span>
                <span>→</span>
              </div>
            </Link>

            <Link to="/dashboard/learning" className="module-card">
              <div>
                <h3 className="module-card-title">Study Materials &amp; Syllabus</h3>
                <p className="module-card-desc">
                  Access NCC Common and Specialised subjects, drill manuals, and question banks.
                </p>
              </div>
              <div className="module-card-footer">
                <span>Open Library</span>
                <span>→</span>
              </div>
            </Link>

            <Link to="/dashboard/events" className="module-card">
              <div>
                <h3 className="module-card-title">Camps &amp; Activities</h3>
                <p className="module-card-desc">
                  View upcoming ATC, CATC, and national camps. Track nomination status and schedules.
                </p>
              </div>
              <div className="module-card-footer">
                <span>View Camps</span>
                <span>→</span>
              </div>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

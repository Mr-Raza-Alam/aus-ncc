import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import CadetPortalView from '../../modules/cadet/views/CadetPortalView';
import adminsApi from '../AdminVendorManagement/adminsApi';
import { compressImage, COMPRESSION_PROFILES } from '../../shared/utils/mediaCompressor';
import './DashboardPage.css';

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function DashboardPage() {
  const { user, updateUser, isAdmin, isLeadAdmin, isCTO, isSUOAdmin, isCadet, hasServiceAccess, activeUnit } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [flashMessage, setFlashMessage] = useState(location.state?.flashMessage || '');

  // Strip flashMessage from browser history immediately so refreshing never replays it
  useEffect(() => {
    if (location.state?.flashMessage) {
      setFlashMessage(location.state.flashMessage);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  // Auto-dismiss flash banner after 6 seconds
  useEffect(() => {
    if (!flashMessage) return undefined;
    const timer = setTimeout(() => setFlashMessage(''), 6000);
    return () => clearTimeout(timer);
  }, [flashMessage]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const avatarInputRef = useRef(null);

  // Official Role Title — Admins & CTOs hold official appointments, NOT cadet ranks!
  const getRoleLabel = () => {
    if (user?.roles?.includes('lead_admin')) return 'Lead Administrator';
    if (user?.roles?.includes('cto')) return 'Care Taker Officer (CTO)';
    if (user?.roles?.includes('suo')) return 'Senior Under Officer (SUO)';
    if (user?.roles?.includes('assistant')) return 'Assistant In-charge';
    if (user?.roles?.includes('ncc-cdt')) return user?.rank || 'NCC Cadet';
    return 'Cadet';
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressImage(file, COMPRESSION_PROFILES.ID_PORTRAIT);
      const res = await adminsApi.uploadMyPhoto(compressed);
      if (res?.data?.photoUrl) {
        updateUser({ photoUrl: res.data.photoUrl });
      }
    } catch (err) {
      setPhotoError(err?.response?.data?.message || err.message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const canCadets = hasServiceAccess('cadets');
  const canAttendance = hasServiceAccess('attendance');
  const canSelection = hasServiceAccess('selection');
  const canCampsEvents = hasServiceAccess('camps_events');
  const canLearning = hasServiceAccess('learning');
  const canVendors = hasServiceAccess('vendors');
  const canOpenSysAdmin = isLeadAdmin || isCTO || isSUOAdmin;
  const sysAdminHref = isLeadAdmin || canVendors ? '/dashboard/users' : '/dashboard/users?tab=officers';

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

      {/* ── Admin View: Left Welcome Card + Right 2-Column Services ── */}
      {isAdmin && (
        <div className="admin-home-layout">
          {/* Left: Officer Welcome Card */}
          <aside className="admin-welcome-card">
            <div className="admin-welcome-avatar-wrap">
              <div className="admin-welcome-avatar">
                {user?.photoUrl ? (
                  <img src={user.photoUrl} alt={user?.name || 'Officer'} />
                ) : (
                  <span>{getInitials(user?.name)}</span>
                )}
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleAvatarUpload}
              />
              <button
                type="button"
                className="admin-avatar-edit-btn"
                disabled={uploadingPhoto}
                onClick={() => avatarInputRef.current?.click()}
                title="Upload or change profile photo"
              >
                {uploadingPhoto ? '…' : user?.photoUrl ? 'Change' : 'Upload'}
              </button>
            </div>

            {photoError && <div className="admin-photo-error">{photoError}</div>}

            <div className="admin-welcome-salutation">Jai Hind,</div>
            <h1 className="admin-welcome-name">{user?.name || getRoleLabel()}</h1>
            <div className="admin-welcome-role">{user?.designation || getRoleLabel()}</div>

            {user?.email && (
              <div className="admin-welcome-meta">
                <div className="admin-welcome-meta-row">
                  <span>Email</span>
                  <strong className="admin-welcome-email">{user.email}</strong>
                </div>
              </div>
            )}

            <div className="admin-welcome-motto">
              Unity and Discipline — एकता और अनुशासन
            </div>

            <Link to="/dashboard/account" className="admin-welcome-settings-link">
              Account &amp; Settings →
            </Link>
          </aside>

          {/* Right: Available Services (2 cards per row) */}
          <section className="admin-services-panel">
            <h2 className="admin-section-heading">Available Administrative Services</h2>
            <div className="cards-grid admin-cards-two-col">
              {/* Service 01 */}
              {canCadets && (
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
              )}

              {/* Service 02 */}
              {canAttendance && (
                <Link to="/dashboard/attendance" className="module-card">
                  <div>
                    <div className="module-card-pill">Service 02</div>
                    <h3 className="module-card-title">Attendance Board</h3>
                    <p className="module-card-desc">
                      Live geofenced training sessions, class register (R-day &amp; N-day), attendance reports, and unit settings.
                    </p>
                  </div>
                  <div className="module-card-footer">
                    <span>Open Attendance Board</span>
                    <span>→</span>
                  </div>
                </Link>
              )}

              {/* Service 03 */}
              {canSelection && (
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
              )}

              {/* Service 04 */}
              {canCampsEvents && (
                <Link to="/dashboard/camps" className="module-card">
                  <div>
                    <div className="module-card-pill">Service 04</div>
                    <h3 className="module-card-title">Camp &amp; Event</h3>
                    <p className="module-card-desc">
                      Official camp notices, nominations, Sarthi AI event planner, event squads, and past event highlights.
                    </p>
                  </div>
                  <div className="module-card-footer">
                    <span>Manage Camps &amp; Events</span>
                    <span>→</span>
                  </div>
                </Link>
              )}

              {/* Service 05 */}
              {canLearning && (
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
              )}

              {/* System Admin */}
              {canOpenSysAdmin && (
                <Link to={sysAdminHref} className="module-card">
                  <div>
                    <div className="module-card-pill">System Administration</div>
                    <h3 className="module-card-title">System Administration</h3>
                    <p className="module-card-desc">
                      {canVendors || isLeadAdmin
                        ? 'Vendor management, role access overview, and controlled officer handover.'
                        : 'View your allotted services and manage appointment handover when enabled.'}
                    </p>
                  </div>
                  <div className="module-card-footer">
                    <span>Manage Administration</span>
                    <span>→</span>
                  </div>
                </Link>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ── Cadet View (Renovated Cockpit Experience) ─────── */}
      {isCadet && (
        <CadetPortalView />
      )}
    </div>
  );
}

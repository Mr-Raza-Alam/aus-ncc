import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import CadetIdCardModal from '../CadetIdCardModal/CadetIdCardModal';
import './Navbar.css';

export default function Navbar() {
  const { user, logout, isAdmin, isLeadAdmin, isCTO, isSUOAdmin, hasServiceAccess, activeUnit, setActiveUnit } = useAuth();
  const [serviceDrawerOpen, setServiceDrawerOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [showCdtCard, setShowCdtCard] = useState(false);
  const [ausLogoError, setAusLogoError] = useState(false);
  const [nccLogoError, setNccLogoError] = useState(false);

  const profileRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close on Escape key
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setServiceDrawerOpen(false);
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, []);

  const closeAllMenus = () => {
    setServiceDrawerOpen(false);
    setProfileDropdownOpen(false);
  };

  const handleLogout = () => {
    closeAllMenus();
    logout();
    navigate('/entry-gate', { replace: true });
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  // Official Role Label — Admins & CTOs hold appointments, NOT cadet ranks!
  const getRoleLabel = () => {
    if (user?.roles?.includes('lead_admin')) return 'Lead Administrator';
    if (user?.roles?.includes('cto')) return 'Care Taker Officer (CTO)';
    if (user?.roles?.includes('suo')) return 'Senior Under Officer (SUO)';
    if (user?.roles?.includes('assistant')) return 'Assistant In-charge';
    if (user?.roles?.includes('ncc-cdt')) return user?.rank || 'Cadet';
    return 'Cadet';
  };

  // Concise Battalion Name based on active unit / user unit (Strictly '62 Assam Bn NCC' without 'Girls')
  const currentUnitCode = isAdmin ? activeUnit : user?.unit || '3AB';
  const getConciseUnitName = () => {
    if (currentUnitCode === '62AB') return '62 Assam Bn NCC';
    return '3 Assam Bn NCC';
  };

  const getUnitWingTag = () => {
    if (currentUnitCode === '62AB') return 'Senior Wing (SW) • Silchar Group';
    return 'Senior Division (SD) • Silchar Group';
  };

  return (
    <>
      <header className="institutional-header-wrapper">
        {/* ── Tier 1: Reusable Institutional Topbar ────────────────── */}
        <div className="inst-topbar">
          <div className="container inst-topbar-inner">
            {/* Left: Assam University Logo + Official Title */}
            <Link to={user ? '/dashboard' : '/'} className="inst-brand-link" onClick={closeAllMenus}>
              {!ausLogoError && (
                <img
                  src="/logos/aus_logo.jpg"
                  alt="Assam University Crest"
                  className="inst-logo-img"
                  onError={() => setAusLogoError(true)}
                />
              )}
              <div className="inst-brand-text">
                <span className="inst-title-main">AUS-NCC Portal</span>
                <span className="inst-title-sub">Assam University Silchar</span>
              </div>
            </Link>

            {/* Right: NCC Crest + Inverted Pyramid Hierarchy */}
            <div className="inst-topbar-right">
              {!nccLogoError && (
                <img
                  src="/logos/Ncc_Logo.jpg"
                  alt="NCC Official Crest"
                  className="inst-logo-img ncc-crest-img"
                  onError={() => setNccLogoError(true)}
                />
              )}
              <div className="inst-inverted-pyramid">
                <span className="pyramid-line-1">{getConciseUnitName()}</span>
                <span className="pyramid-line-2">Silchar Group</span>
                <span className="pyramid-line-3">NER Directorate</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Tier 2: Administrative Control Sub-Bar ───────────────── */}
        {user && (
          <nav className="admin-subbar" aria-label="Administrative Navigation Bar">
            <div className="container admin-subbar-inner">
              {/* Left: Hamburger Service Menu Trigger + Dashboard Title */}
              <div className="subbar-left">
                {isAdmin ? (
                  <div className="subbar-left-group">
                    <button
                      type="button"
                      className={`subbar-service-btn ${serviceDrawerOpen ? 'active' : ''}`}
                      onClick={() => setServiceDrawerOpen((prev) => !prev)}
                      aria-label="Open Operational Services Menu"
                      title="Open Unit Operations &amp; Management Services"
                    >
                      <span className="subbar-hamburger-icon" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                      </span>
                      <span className="subbar-btn-text">Services Menu</span>
                    </button>
                    <span className="subbar-divider" aria-hidden="true">|</span>
                    <Link to="/dashboard" className="subbar-title-link" title="Go to Administrative Dashboard Home">
                      Administrative Dashboard
                    </Link>
                  </div>
                ) : (
                  <div className="subbar-left-group">
                    <Link to="/dashboard" className="subbar-title-link" title="Go to Cadet Dashboard Home">
                      Cadet Dashboard
                    </Link>
                    <span className="subbar-divider" aria-hidden="true">•</span>
                    <span className="subbar-cadet-rank">{user?.rank || 'Cadet'}</span>
                  </div>
                )}
              </div>

              {/* Right: User Profile Icon & Dropdown Trigger */}
              <div className="subbar-right" ref={profileRef}>
                <button
                  type="button"
                  className={`subbar-profile-trigger ${profileDropdownOpen ? 'active' : ''}`}
                  onClick={() => setProfileDropdownOpen((prev) => !prev)}
                  aria-label="Officer Profile &amp; Account Settings"
                  aria-expanded={profileDropdownOpen}
                >
                  <div className="subbar-avatar-circle" style={{ overflow: 'hidden' }}>
                    {user?.photoUrl ? (
                      <img
                        src={user.photoUrl}
                        alt={user?.name || 'Officer'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', borderRadius: '50%' }}
                      />
                    ) : (
                      getInitials(user?.name)
                    )}
                  </div>
                  <div className="subbar-profile-meta">
                    <span className="subbar-profile-name">{user?.name || 'Officer'}</span>
                    <span className="subbar-profile-designation">
                      {user?.designation || getRoleLabel()}
                    </span>
                  </div>
                  <span className="subbar-chevron" aria-hidden="true">▾</span>
                </button>

                {/* Officer Profile Dropdown Card */}
                {profileDropdownOpen && (
                  <div className="profile-dropdown-card">
                    <div className="dropdown-user-header">
                      <div className="dropdown-avatar" style={{ overflow: 'hidden' }}>
                        {user?.photoUrl ? (
                          <img
                            src={user.photoUrl}
                            alt={user?.name || 'Officer'}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', borderRadius: '50%' }}
                          />
                        ) : (
                          getInitials(user?.name)
                        )}
                      </div>
                      <div className="dropdown-user-details">
                        <div className="dropdown-name">{user?.name}</div>
                        <div className="dropdown-designation">
                          {user?.designation || getRoleLabel()}
                        </div>
                        <div className="dropdown-submeta">
                          {isLeadAdmin ? '3AB & 62AB' : getConciseUnitName()}
                          {user?.regimentalNo && ` • ${user.regimentalNo.replace(/\//g, '')}`}
                        </div>
                      </div>
                    </div>

                    <div className="dropdown-links-list">
                      <Link
                        to="/dashboard"
                        className="dropdown-item"
                        onClick={() => setProfileDropdownOpen(false)}
                      >
                        <span className="dropdown-item-icon">🧭</span>
                        <span>Dashboard Home</span>
                      </Link>
                      {!isAdmin && (
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setShowCdtCard(true);
                            setProfileDropdownOpen(false);
                          }}
                        >
                          <span className="dropdown-item-icon">🪪</span>
                          <span>Cdt. ID-Card</span>
                        </button>
                      )}
                      {isAdmin && (
                        <Link
                          to="/dashboard/account#services"
                          className="dropdown-item"
                          onClick={() => setProfileDropdownOpen(false)}
                        >
                          <span className="dropdown-item-icon">🛡️</span>
                          <span>Allotted Services</span>
                        </Link>
                      )}
                      <Link
                        to={isAdmin ? '/dashboard/account' : '/dashboard/cadet/account'}
                        className="dropdown-item"
                        onClick={() => setProfileDropdownOpen(false)}
                      >
                        <span className="dropdown-item-icon">⚙️</span>
                        <span>Account &amp; Settings</span>
                      </Link>
                      <button
                        type="button"
                        className="dropdown-item dropdown-logout-btn"
                        onClick={handleLogout}
                      >
                        <span className="dropdown-item-icon">🚪</span>
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* ── Cadet 3D Flip ID Card Modal ──────────────────────────── */}
      {showCdtCard && (
        <CadetIdCardModal user={user} onClose={() => setShowCdtCard(false)} />
      )}

      {/* ── Left Slide-Over Drawer: Operational Services ─────────── */}
      {isAdmin && (
        <>
          <div
            className={`service-drawer-overlay ${serviceDrawerOpen ? 'open' : ''}`}
            onClick={() => setServiceDrawerOpen(false)}
            aria-hidden="true"
          />

          <aside
            className={`service-drawer ${serviceDrawerOpen ? 'open' : ''}`}
            aria-label="Operational Services Drawer"
          >
            <div className="drawer-header">
              <div className="drawer-header-title">
                <h2>Operational Services</h2>
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setServiceDrawerOpen(false)}
                aria-label="Close menu"
              >
                ✕
              </button>
            </div>

            <div className="drawer-content">
              {/* 01: Cadet Directory Hub */}
              {hasServiceAccess('cadets') && (
                <NavLink
                  to="/dashboard/cadets"
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">👥</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">Cadet Directory Hub</span>
                    <span className="drawer-item-sub">Central Master Records &amp; Intake</span>
                  </div>
                </NavLink>
              )}

              {/* 02: Attendance-Board */}
              {hasServiceAccess('attendance') && (
                <NavLink
                  to="/dashboard/attendance"
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">📋</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">Attendance-Board</span>
                    <span className="drawer-item-sub">Live Parades, Muster &amp; Unit Policy</span>
                  </div>
                </NavLink>
              )}

              {/* 03: Cdt. Intake & Selection */}
              {hasServiceAccess('selection') && (
                <NavLink
                  to="/dashboard/selection"
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">🎯</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">Cdt. Intake &amp; Selection</span>
                    <span className="drawer-item-sub">Annual Trials &amp; Rank Selection</span>
                  </div>
                </NavLink>
              )}

              {/* 04: Camp & Event */}
              {hasServiceAccess('camps_events') && (
                <NavLink
                  to="/dashboard/camps"
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">🏕️</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">Camp &amp; Event</span>
                    <span className="drawer-item-sub">Camps, Sarthi AI &amp; Squads</span>
                  </div>
                </NavLink>
              )}

              {/* 05: Learning & Training */}
              {hasServiceAccess('learning') && (
                <NavLink
                  to="/dashboard/learning"
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">📚</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">Learning &amp; Training</span>
                    <span className="drawer-item-sub">Syllabus, Notes &amp; Exam Prep</span>
                  </div>
                </NavLink>
              )}

              {/* 06: Gallery & Public Showcase (Left Sidebar Only) */}
              {hasServiceAccess('gallery') && (
                <NavLink
                  to="/admin/gallery"
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">🖼️</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">Gallery &amp; Reviews</span>
                    <span className="drawer-item-sub">Glimpses, Camps &amp; Testimonials</span>
                  </div>
                </NavLink>
              )}

              {/* 07: System Administration */}
              {(isLeadAdmin || isCTO || isSUOAdmin) && (
                <NavLink
                  to={isLeadAdmin || hasServiceAccess('vendors') ? '/dashboard/users' : '/dashboard/users?tab=officers'}
                  className={({ isActive }) => `drawer-primary-item ${isActive ? 'active' : ''}`}
                  onClick={closeAllMenus}
                >
                  <div className="drawer-item-icon">⚙️</div>
                  <div className="drawer-item-info">
                    <span className="drawer-item-title">System Administration</span>
                    <span className="drawer-item-sub">Vendors, Roles &amp; Handover</span>
                  </div>
                </NavLink>
              )}
            </div>

            <div className="drawer-footer">
              <span>Assam University Silchar • {getConciseUnitName()}</span>
            </div>
          </aside>
        </>
      )}
    </>
  );
}

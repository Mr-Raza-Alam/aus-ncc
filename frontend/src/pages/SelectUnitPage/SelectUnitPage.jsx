import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './SelectUnitPage.css';

export default function SelectUnitPage() {
  const navigate = useNavigate();

  useEffect(() => {
    try {
      sessionStorage.removeItem('aus_ncc_selected_unit');
    } catch {
      // ignore
    }
  }, []);

  const handleNavigate = (unitCode, doorType) => {
    try {
      sessionStorage.setItem('aus_ncc_selected_unit', unitCode);
    } catch {
      // ignore
    }
    if (doorType === 'admin') {
      navigate(`/login?unit=${unitCode}`);
    } else if (doorType === 'vendor') {
      navigate(`/vendor/login?unit=${unitCode}`);
    } else {
      navigate(`/login/cadet?unit=${unitCode}`);
    }
  };

  return (
    <div className="select-unit-page">
      {/* ── Fixed Institutional Topbar with Inverted Pyramid ── */}
      <InstitutionalTopbar />

      {/* ── Gateway Body ───────────────────────────────────── */}
      <main className="select-unit-main container">
        <div className="select-unit-header-card">
          <span className="select-badge">AUS-NCC Central Gateway</span>
          <h1>Select Your Battalion &amp; Access Door</h1>
          <p className="select-subtitle">
            Choose your assigned NCC battalion and proceed through the Admin Door or Cadet Door.
          </p>
        </div>

        <div className="battalion-gateway-grid">
          {/* ── Card 1: 3 Assam Bn NCC ─────────────────────── */}
          <div className="battalion-card">
            <div className="battalion-card-header">
              <span className="battalion-wing-pill pill-mixed">SD &amp; SW Co-ed</span>
            </div>

            <div className="battalion-card-body">
              <div className="battalion-icon-wrap">
                <span className="battalion-card-num">01</span>
              </div>
              <h2>3 Assam Bn NCC</h2>
              <p className="battalion-designation">
                Senior Division (Boys) &amp; Senior Wing (Girls)
              </p>
              <p className="battalion-desc">
                Catering to all enrolled undergraduate students of Assam University Silchar across Army Wing SD (Boys) and SW (Girls).
              </p>
            </div>

            <div className="battalion-card-footer">
              <div className="battalion-doors-group">
                <button
                  type="button"
                  className="btn-door btn-admin-door"
                  onClick={() => handleNavigate('3AB', 'admin')}
                >
                  <span className="door-title">Admin Door →</span>
                </button>
                <button
                  type="button"
                  className="btn-door btn-cadet-door"
                  onClick={() => handleNavigate('3AB', 'cadet')}
                >
                  <span className="door-title">Cadet Door →</span>
                </button>
                <button
                  type="button"
                  className="btn-door btn-vendor-door"
                  onClick={() => handleNavigate('3AB', 'vendor')}
                >
                  <span className="door-title">Vendor Door →</span>
                </button>
              </div>
            </div>
          </div>

          {/* ── Card 2: 62 Assam Bn NCC ─────────────────────── */}
          <div className="battalion-card">
            <div className="battalion-card-header">
              <span className="battalion-wing-pill pill-sw">SW Only (Girls)</span>
            </div>

            <div className="battalion-card-body">
              <div className="battalion-icon-wrap">
                <span className="battalion-card-num">02</span>
              </div>
              <h2>62 Assam Bn NCC</h2>
              <p className="battalion-designation">
                Senior Wing (Women Cadets Exclusively)
              </p>
              <p className="battalion-desc">
                Specialised dedicated women&apos;s wing battalion empowering female cadets of Assam University Silchar under Silchar Group HQ.
              </p>
            </div>

            <div className="battalion-card-footer">
              <div className="battalion-doors-group">
                <button
                  type="button"
                  className="btn-door btn-admin-door"
                  onClick={() => handleNavigate('62AB', 'admin')}
                >
                  <span className="door-title">Admin Door →</span>
                </button>
                <button
                  type="button"
                  className="btn-door btn-cadet-door"
                  onClick={() => handleNavigate('62AB', 'cadet')}
                >
                  <span className="door-title">Cadet Door →</span>
                </button>
                <button
                  type="button"
                  className="btn-door btn-vendor-door"
                  onClick={() => handleNavigate('62AB', 'vendor')}
                >
                  <span className="door-title">Vendor Door →</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="select-unit-footer-actions">
          <Link to="/" className="back-to-home-link">
            ← Return to Main Portal (AUS-NCC Home)
          </Link>
        </div>
      </main>
    </div>
  );
}

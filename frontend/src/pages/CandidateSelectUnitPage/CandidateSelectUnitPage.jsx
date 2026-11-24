import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import '../SelectUnitPage/SelectUnitPage.css';

export default function CandidateSelectUnitPage() {
  const navigate = useNavigate();

  useEffect(() => {
    try {
      sessionStorage.removeItem('aus_ncc_selected_unit');
    } catch {
      // ignore
    }
  }, []);

  const handleSelectUnit = (unitCode, action) => {
    try {
      sessionStorage.setItem('aus_ncc_selected_unit', unitCode);
    } catch {
      // ignore
    }
    if (action === 'register') {
      navigate(`/selection/register?unit=${unitCode}`);
    } else {
      navigate(`/selection/login?unit=${unitCode}`);
    }
  };

  return (
    <div className="select-unit-page">
      {/* ── Fixed Institutional Topbar with Inverted Pyramid ── */}
      <InstitutionalTopbar />

      {/* ── Gateway Body ───────────────────────────────────── */}
      <main className="select-unit-main container">
        <div className="select-unit-header-card">
          <span className="select-badge">New Cadet Enrollment Gateway</span>
          <h1>Select Your Battalion to Begin Enrollment</h1>
          <p className="select-subtitle">
            Choose the NCC battalion you wish to apply for at Assam University Silchar.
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
                Enrolling undergraduate students of Assam University Silchar across Army Wing Senior Division (SD) and Senior Wing (SW).
              </p>
            </div>

            <div className="battalion-card-footer">
              <button
                type="button"
                className="btn-door btn-admin-door"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => handleSelectUnit('3AB', 'register')}
              >
                <span className="door-title">Apply for 3 AB →</span>
              </button>
            </div>
          </div>

          {/* ── Card 2: 62 Assam Bn NCC ─────────────────────── */}
          <div className="battalion-card">
            <div className="battalion-card-header">
              <span className="battalion-wing-pill pill-sw">SW Only (Women Cadets)</span>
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
              <button
                type="button"
                className="btn-door btn-admin-door"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => handleSelectUnit('62AB', 'register')}
              >
                <span className="door-title">Apply for 62 AB →</span>
              </button>
            </div>
          </div>
        </div>

        <div className="select-unit-footer-actions">
          <Link to="/" className="btn-back-home">
            ← Back to AUS-NCC Home
          </Link>
        </div>
      </main>
    </div>
  );
}

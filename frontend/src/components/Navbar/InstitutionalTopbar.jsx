import { useState } from 'react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import './InstitutionalTopbar.css';

/**
 * InstitutionalTopbar
 * Fixed standard topbar component across all pages (Landing, Select Unit, Admin Door, Cadet Auth, Onboarding, etc.)
 *
 * Displays:
 *  - Left: Assam University Crest + Title ("AUS-NCC Portal", "Assam University Silchar")
 *  - Right: NCC Official Crest + Dynamic Inverted Pyramid Hierarchy:
 *      Line 1 (Top / Bold): "3 & 62 Assam Bn NCC" or selected unit ("3 Assam Bn NCC" / "62 Assam Bn NCC")
 *      Line 2 (Middle): "Silchar Group"
 *      Line 3 (Bottom): "NER Directorate"
 */
export default function InstitutionalTopbar({ unit: propUnit, isLanding = false }) {
  const [ausLogoError, setAusLogoError] = useState(false);
  const [nccLogoError, setNccLogoError] = useState(false);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const auth = useAuth?.() || {};

  // If on Landing Page or Gateway / Unit Selection pages, ALWAYS show 'ALL' (3 & 62 Assam Bn NCC)
  const isSelectionGateway =
    isLanding ||
    location.pathname === '/' ||
    location.pathname === '/entry-gate' ||
    location.pathname === '/login/select-unit' ||
    location.pathname === '/selection/select-unit';

  // Resolve active unit: prop > searchParams > sessionStorage > auth user/activeUnit > ALL
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const authUnit = auth.user ? (auth.isAdmin ? auth.activeUnit : auth.user?.unit) : null;
  const currentUnit = isSelectionGateway ? 'ALL' : (propUnit || queryUnit || sessionUnit || authUnit || 'ALL');

  const getUnitDisplayName = () => {
    if (currentUnit === '3AB') return '3 Assam Bn NCC';
    if (currentUnit === '62AB') return '62 Assam Bn NCC'; // strictly without 'Girls'
    return '3 & 62 Assam Bn NCC';
  };

  return (
    <header className="institutional-topbar">
      <div className="container institutional-topbar-inner">
        {/* Left: Assam University Crest & Portal Title */}
        <Link to="/" className="institutional-brand-link">
          {!ausLogoError && (
            <img
              src="/logos/aus_logo.jpg"
              alt="Assam University Crest"
              className="institutional-topbar-logo"
              onError={() => setAusLogoError(true)}
            />
          )}
          <div className="institutional-brand-text">
            <span className="institutional-title-main">AUS-NCC Portal</span>
            <span className="institutional-title-sub">Assam University Silchar</span>
          </div>
        </Link>

        {/* Right: NCC Crest + Inverted Pyramid Hierarchy */}
        <div className="institutional-topbar-right">
          {!nccLogoError && (
            <img
              src="/logos/Ncc_Logo.jpg"
              alt="NCC Official Crest"
              className="institutional-topbar-logo ncc-crest-img"
              onError={() => setNccLogoError(true)}
            />
          )}
          <div className="institutional-inverted-pyramid">
            <span className="pyramid-line-1">{getUnitDisplayName()}</span>
            <span className="pyramid-line-2">Silchar Group</span>
            <span className="pyramid-line-3">NER Directorate</span>
          </div>
        </div>
      </div>
    </header>
  );
}

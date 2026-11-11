import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './Navbar.css';

export default function CandidateNavbar({ candidate, onLogout }) {
  const [ausLogoError, setAusLogoError] = useState(false);
  const [nccLogoError, setNccLogoError] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = () => {
    if (onLogout) {
      onLogout();
    } else {
      localStorage.removeItem('aus_ncc_candidate_token');
      localStorage.removeItem('aus_ncc_candidate');
      navigate('/selection/login');
    }
  };

  const getInitials = (name) => {
    if (!name) return 'C';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <header className="institutional-header-wrapper">
      {/* Single-Tier Clean Institutional Topbar */}
      <div className="inst-topbar">
        <div className="container inst-topbar-inner">
          {/* Left: Assam University Silchar Branding */}
          <Link to="/" className="inst-brand-link">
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

          {/* Right: NCC Crest + Unit Name + Candidate Profile Box */}
          <div className="inst-topbar-right" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {!nccLogoError && (
                <img
                  src="/logos/Ncc_Logo.jpg"
                  alt="NCC Official Crest"
                  className="inst-logo-img ncc-crest-img"
                  onError={() => setNccLogoError(true)}
                />
              )}
              <span className="inst-unit-name">3 Assam Bn NCC</span>
            </div>

            <div
              style={{
                width: '1px',
                height: '28px',
                backgroundColor: '#e2e8f0',
                margin: '0 4px',
              }}
              aria-hidden="true"
            />

            {candidate ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '24px',
                  padding: '3px 8px 3px 4px',
                }}
              >
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    background: 'var(--navy, #1a237e)',
                    color: 'var(--gold, #ffc107)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.8rem',
                    fontWeight: '800',
                    letterSpacing: '0.5px',
                  }}
                  title={candidate.name}
                >
                  {getInitials(candidate.name)}
                </div>

                <span
                  style={{
                    fontSize: '0.88rem',
                    fontWeight: '600',
                    color: 'var(--navy, #1a237e)',
                    maxWidth: '130px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                  title={candidate.name}
                >
                  {candidate.name}
                </span>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="btn"
                  style={{
                    padding: '3px 10px',
                    minHeight: '26px',
                    fontSize: '0.78rem',
                    fontWeight: '600',
                    background: 'transparent',
                    border: '1px solid #cbd5e1',
                    borderRadius: '14px',
                    color: '#64748b',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#dc2626';
                    e.currentTarget.style.borderColor = '#dc2626';
                    e.currentTarget.style.background = '#fef2f2';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#64748b';
                    e.currentTarget.style.borderColor = '#cbd5e1';
                    e.currentTarget.style.background = 'transparent';
                  }}
                  title="Sign out of Candidate Portal"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Link
                  to="/"
                  style={{
                    fontSize: '0.84rem',
                    color: 'var(--navy, #1a237e)',
                    textDecoration: 'none',
                    fontWeight: '600',
                  }}
                >
                  ← Home
                </Link>
                <Link
                  to="/selection/login"
                  className="btn btn-primary"
                  style={{
                    padding: '4px 12px',
                    minHeight: '30px',
                    fontSize: '0.8rem',
                    borderRadius: '4px',
                    textDecoration: 'none',
                  }}
                >
                  Candidate Login
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

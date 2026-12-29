import React, { useState } from 'react';
import './CadetIdCardModal.css';

export default function CadetIdCardModal({ user, onClose }) {
  const [isFlipped, setIsFlipped] = useState(false);

  const name = user?.name || 'Cadet';
  const rank = user?.rank || 'Cadet';
  const regimentalNo = (user?.regimentalNo || '—').replace(/\//g, '');
  const department = user?.department || '—';
  const gender = user?.gender || (user?.unit === '62AB' ? 'SW' : 'SD');
  const wingLabel = gender === 'SW' ? 'Senior Wing (SW)' : 'Senior Division (SD)';
  const bloodGroup = user?.bloodGroup || '—';
  const unit = user?.unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const batch = user?.tenureBatch || '—';
  const phone = user?.emergencyContact?.phone || user?.phone || '—';
  const isAlumni = user?.status === 'alumni' || String(user?.year ?? '').toLowerCase() === 'alumni';
  const yearLabel =
    String(user?.year ?? '') === '1'
      ? '1st Year'
      : String(user?.year ?? '') === '2'
        ? '2nd Year'
        : String(user?.year ?? '') === '3'
          ? '3rd Year'
          : isAlumni
            ? 'Alumni'
            : '—';
  const statusLabel = isAlumni ? 'NCC Alumni' : 'Active Enrolled Cadet';

  const getInitials = (n) => {
    if (!n) return 'CD';
    const parts = n.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return n.slice(0, 2).toUpperCase();
  };

  return (
    <div className="cdt-card-modal-backdrop" onClick={onClose}>
      <div className="cdt-card-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="cdt-card-modal-header">
          <span className="cdt-card-modal-title">Official Cadet Identity Card</span>
          <button type="button" className="cdt-card-close-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="cdt-card-scene" onClick={() => setIsFlipped((prev) => !prev)}>
          <div className={`cdt-card-object ${isFlipped ? 'is-flipped' : ''}`}>
            {/* ── FRONT SIDE ─────────────────────────────────── */}
            <div className="cdt-card-face cdt-card-front">
              {/* NCC Tri-Color Top Ribbon */}
              <div className="ncc-tricolor-ribbon">
                <div className="tricolor-stripe red" />
                <div className="tricolor-stripe navy" />
                <div className="tricolor-stripe cyan" />
              </div>

              {/* Card Header */}
              <div className="cdt-front-header">
                <img src="/logos/aus_logo.jpg" alt="AUS Logo" className="cdt-card-aus-logo" />
                <div className="cdt-front-inst-meta">
                  <span className="inst-line-1">ASSAM UNIVERSITY SILCHAR</span>
                  <span className="inst-line-2">NATIONAL CADET CORPS &bull; {unit.toUpperCase()}</span>
                </div>
                <img src="/logos/Ncc_Logo.jpg" alt="NCC Logo" className="cdt-card-ncc-logo" />
              </div>

              {/* Card Body (Photo + Meta) */}
              <div className="cdt-front-body">
                <div className="cdt-photo-box">
                  {user?.photoUrl ? (
                    <img
                      src={user.photoUrl}
                      alt={`${name} passport`}
                      className="cdt-photo-avatar"
                      style={{ objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <div className="cdt-photo-avatar">{getInitials(name)}</div>
                  )}
                  <span className="cdt-photo-rank-tag">{rank}</span>
                </div>

                <div className="cdt-details-col">
                  <div className="cdt-detail-row">
                    <span className="cdt-lbl">NAME:</span>
                    <span className="cdt-val bold-name">{name.toUpperCase()}</span>
                  </div>
                  <div className="cdt-detail-row">
                    <span className="cdt-lbl">YEAR:</span>
                    <span className="cdt-val gold-accent">{yearLabel}</span>
                  </div>
                  <div className="cdt-detail-row">
                    <span className="cdt-lbl">WING:</span>
                    <span className="cdt-val">{wingLabel}</span>
                  </div>
                  <div className="cdt-detail-row">
                    <span className="cdt-lbl">DEPT:</span>
                    <span className="cdt-val dept-val">{department}</span>
                  </div>
                  <div className="cdt-detail-row">
                    <span className="cdt-lbl">BLOOD:</span>
                    <span className="cdt-val blood-tag">{bloodGroup}</span>
                  </div>
                </div>
              </div>

              {/* Aadhaar-Style Regimental Number Bottom Bar */}
              <div className="cdt-regt-security-bar">
                <span className="regt-caption">REGIMENTAL NO.</span>
                <span className="regt-number-digits">{regimentalNo}</span>
              </div>
            </div>

            {/* ── BACK SIDE ──────────────────────────────────── */}
            <div className="cdt-card-face cdt-card-back">
              {/* NCC Tri-Color Ribbon */}
              <div className="ncc-tricolor-ribbon">
                <div className="tricolor-stripe red" />
                <div className="tricolor-stripe navy" />
                <div className="tricolor-stripe cyan" />
              </div>

              <div className="cdt-back-header">
                <span className="cdt-back-watermark-title">OFFICIAL ENROLLMENT &amp; UNIT DETAILS</span>
              </div>

              <div className="cdt-back-body">
                <div className="back-data-grid">
                  <div className="back-item">
                    <span className="back-lbl">ENROLLMENT BATCH</span>
                    <span className="back-val">{batch}</span>
                  </div>
                  <div className="back-item">
                    <span className="back-lbl">GROUP HEADQUARTERS</span>
                    <span className="back-val">Silchar Group HQ</span>
                  </div>
                  <div className="back-item">
                    <span className="back-lbl">STATE DIRECTORATE</span>
                    <span className="back-val">NER Directorate (North East Region)</span>
                  </div>
                  <div className="back-item">
                    <span className="back-lbl">EMERGENCY CONTACT</span>
                    <span className="back-val">{phone}</span>
                  </div>
                </div>

                <div className="cdt-back-bottom-row">
                  <div className="back-item cdt-back-status-box">
                    <span className="back-lbl">CADET STATUS</span>
                    <span className="back-val status-val">{statusLabel}</span>
                  </div>

                  <div className="signature-box">
                    <div className="sig-image-slot" aria-label="CTO Signature Space" />
                    <div className="sig-rule">
                      <span className="sig-line">Care Taker Officer</span>
                      <span className="sig-title">{unit}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Institutional Motto Bar */}
              <div className="cdt-back-motto-bar">
                <span>UNITY AND DISCIPLINE &bull; एकता और अनुशासन</span>
              </div>
            </div>
          </div>
        </div>

        <div className="cdt-flip-hint">
          <span>&curarr; Tap / Click card to flip front &amp; back</span>
        </div>
      </div>
    </div>
  );
}

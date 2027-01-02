import { Link } from 'react-router-dom';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="portal-footer">
      <div className="container portal-footer-content">
        {/* ── Layer 1: Main 5-Column Content Deck (~75% visual weight) ── */}
        <div className="footer-layer-main">
          {/* Col 1: NCC Department */}
          <div className="footer-col footer-col-dept">
            <h4 className="footer-col-heading">AUS-NCC Dept.</h4>
            <p className="footer-dept-desc">
              National Cadet Corps training wing at Assam University, Silchar.
              Operating under 3 Assam Bn NCC (SD) &amp; 62 Assam Bn NCC (SW),
              Silchar Group HQ, NER Directorate.
            </p>
            <div className="footer-motto-pill">
              <span>Motto: Unity and Discipline</span>
            </div>
          </div>

          {/* Col 2: Battalion (Unit) */}
          <div className="footer-col">
            <h4 className="footer-col-heading">Battalion Units</h4>
            <ul className="footer-links-list">
              <li>
                <Link to="/unit/3AB" className="footer-link">
                  3 Assam Bn NCC
                </Link>
                <span className="footer-link-sub">SD &amp; SW • Army Wing</span>
              </li>
              <li>
                <Link to="/unit/62AB" className="footer-link">
                  62 Assam Bn NCC
                </Link>
                <span className="footer-link-sub">Senior Wing (SW) • Army</span>
              </li>
            </ul>
          </div>

          {/* Col 3: Ecosystem Links */}
          <div className="footer-col">
            <h4 className="footer-col-heading">Ecosystem Links</h4>
            <ul className="footer-links-list">
              <li>
                <Link to="/quick-links" className="footer-link">
                  Official Directory →
                </Link>
              </li>
              <li>
                <a
                  href="https://indiancc.nic.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  DG NCC Official Portal
                </a>
              </li>
              <li>
                <a
                  href="https://nccauto.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  DG NCC Enrollment (nccauto)
                </a>
              </li>
              <li>
                <a
                  href="https://joinindianarmy.nic.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  Join Indian Army (SSB)
                </a>
              </li>
              <li>
                <a
                  href="https://www.aus.ac.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  Assam University Portal
                </a>
              </li>
              <li>
                <Link to="/quick-links#sports" className="footer-link">
                  Assam &amp; National Sports
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Contact & Connect */}
          <div className="footer-col">
            <h4 className="footer-col-heading">Contact &amp; Connect</h4>
            <div className="footer-contact-block">
              <div className="footer-contact-item">
                <span className="contact-label">NCC Office:</span>
                <span className="contact-val">War Museum, Assam University</span>
              </div>
              <div className="footer-contact-item">
                <span className="contact-label">Official Email:</span>
                <code>aus_ncc@aus.ac.in</code>
              </div>
            </div>

            <div className="footer-social-section">
              <span className="social-heading">Social Handles:</span>
              <div className="footer-social-row">
                <a
                  href="https://www.instagram.com/aus.ncc.official/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="social-icon-btn"
                  title="AUS-NCC on Instagram (@aus.ncc.official)"
                  aria-label="AUS-NCC on Instagram"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                  </svg>
                </a>
                <a
                  href="https://x.com/AUSNCC_official"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="social-icon-btn"
                  title="AUS-NCC on X (@AUSNCC_official)"
                  aria-label="AUS-NCC on X"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path>
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Col 5: Portal & Governance */}
          <div className="footer-col">
            <h4 className="footer-col-heading">Portal &amp; Governance</h4>
            <ul className="footer-links-list">
              <li>
                <a href="/#about" className="footer-link">About the Portal</a>
              </li>
              <li>
                <Link to="/privacy-policy" className="footer-link">Privacy &amp; Policy</Link>
              </li>
              <li>
                <Link to="/terms-conditions" className="footer-link">Terms &amp; Conditions</Link>
              </li>
              <li>
                <Link to="/quick-links" className="footer-link">Cadet Resource Desk</Link>
              </li>
            </ul>
          </div>
        </div>

        {/* ── Layer 2: Utility & Attribution Bar (~25% visual weight) ── */}
        <div className="footer-layer-bottom">
          <div className="footer-dev-credit">
            Designed &amp; Developed by{' '}
            <a
              href="https://my-portfolio-pi-swart-947xng8qcb.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="dev-portfolio-link"
            >
              Raza Alam | Software Developer
            </a>
          </div>
          <div className="footer-copyright">
            © 2026-2027 National Cadet Corps Department, Assam University Silchar. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}

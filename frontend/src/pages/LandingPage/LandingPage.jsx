import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import selectionApi from '../../modules/selection/services/selectionApi';
import Footer from '../../components/Footer/Footer';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './LandingPage.css';

// ── Photographic Archive Data (4x3 Matrix) ──────────────────
const GLIMPSE_ITEMS = [
  // Row 1: [ g15, g17, g18 ]
  { id: 1, file: '/glimpses/g15.jpeg', title: 'NCC Assam University' },
  { id: 2, file: '/glimpses/g17.jpeg', title: 'NCC Assam University' },
  { id: 3, file: '/glimpses/g18.jpeg', title: 'NCC Assam University' },
  // Row 2: [ g3, g4, g19 ]
  { id: 4, file: '/glimpses/g3.jpeg', title: 'NCC Assam University' },
  { id: 5, file: '/glimpses/g4.jpeg', title: 'NCC Assam University' },
  { id: 6, file: '/glimpses/g19.jpeg', title: 'NCC Assam University' },
  // Row 3: [ g1, g2, g10 ]
  { id: 7, file: '/glimpses/g1.jpeg', title: 'NCC Assam University' },
  { id: 8, file: '/glimpses/g2.jpeg', title: 'NCC Assam University' },
  { id: 9, file: '/glimpses/g10.jpeg', title: 'NCC Assam University' },
  // Row 4: [ g14, g13, ncc_pic12 ]
  { id: 10, file: '/glimpses/g14.jpeg', title: 'NCC Assam University' },
  { id: 11, file: '/glimpses/g13.jpeg', title: 'NCC Assam University' },
  { id: 12, file: '/glimpses/ncc_pic12.jpeg', title: 'NCC Assam University' },
];

// ── Weekly Parade Routine Schedule ─────────────────────────
const PARADE_TIMETABLE = [
  {
    time: '06:00 AM - 06:45 AM',
    activity: 'Fall-in, Morning PT & Geofenced Attendance',
    focus: 'Physical fitness, attendance verification via digital geo-tagging and parade muster.',
  },
  {
    time: '06:45 AM - 08:15 AM',
    activity: 'Squad Drill & Ceremonial Arms Practice',
    focus: 'Foot drill, march past, salute with weapons, coordination and command delivery.',
  },
  {
    time: '08:15 AM - 09:00 AM',
    activity: 'Military Subject Instruction / Theory',
    focus: 'Map Reading, Field Craft/Battle Craft, Weapon Training theory, Military History.',
  },
  {
    time: '09:00 AM - 09:30 AM',
    activity: 'Unit Refreshment & Fellowship',
    focus: 'Nutritional replenishment and senior-junior camaraderie after drill session.',
  },
  {
    time: '09:30 AM - 10:00 AM',
    activity: 'Debriefing, Camp Announcements & Fall-Out',
    focus: 'CTO address, upcoming camp nominations, final inspection and dismissal.',
  },
];

// ── Popular Camps & Adventure Expeditions (6 Key Camps) ──────
const POPULAR_CAMPS = [
  {
    id: 'rdc',
    title: 'Republic Day Camp (RDC)',
    subtitle: 'Apex National Camp • New Delhi',
    desc: 'The pinnacle of NCC training held in New Delhi every January. Cadets compete for Prime Minister’s Rally, Kartavya Path March, and Youth Exchange Programme (YEP) selection.',
    badge: 'National Pride',
    img: '/glimpses/ncc_pic2.jpeg',
    gallery: ['/glimpses/ncc_pic2.jpeg', '/glimpses/ncc_pic1.jpeg'],
    purpose: 'Showcasing drill synchronisation, ceremonial guards for national dignitaries, and cultural heritage on Kartavya Path.',
    benefits: 'Direct edge in SSB Interviews, opportunity to represent India abroad via YEP, and Prime Minister banner recognition.'
  },
  {
    id: 'tsc',
    title: 'Thal Sainik Camp (TSC)',
    subtitle: 'Tactical Army Training • New Delhi',
    desc: 'Rigorous competition in obstacle crossing, map reading, judging distance, firing (.22 Deliberate & Snap), and tent pitching representing the Directorate.',
    badge: 'Combat Skills',
    img: '/glimpses/g9.jpeg',
    gallery: ['/glimpses/g9.jpeg', '/glimpses/g11.jpeg'],
    purpose: 'Fostering ground combat competence, obstacle negotiation, field craft, and marksmanship under simulated tactical conditions.',
    benefits: 'Specialist grading in firing & field craft, preferred consideration for Army attachment, and national medals.'
  },
  {
    id: 'alc',
    title: 'Advance Leadership Camp (ALC)',
    subtitle: 'Personality & SSB Prep',
    desc: 'Fosters officer-like qualities (OLQs), public speaking, group discussions, and psychological testing tailored for Services Selection Board clearance.',
    badge: 'Leadership',
    img: '/glimpses/g6.jpeg',
    gallery: ['/glimpses/g6.jpeg', '/glimpses/ncc_pic12.jpeg'],
    purpose: 'Intensive grooming in psychological batteries (TAT, WAT, SRT), group planning exercises (GPE), and commanding drill squads.',
    benefits: 'Comprehensive preparation for clearing SSB interviews for CDS, NDA, and NCC Special Entry Scheme.'
  },
  {
    id: 'attachment',
    title: 'IMA / OTA Attachment Camp',
    subtitle: 'Military Academy Immersion',
    desc: 'Live alongside gentleman cadets and regular Army regiments for 10-15 days to experience active operational routines, weaponry, and mess traditions.',
    badge: 'Army Life',
    img: '/glimpses/ncc_pic10.jpeg',
    gallery: ['/glimpses/ncc_pic10.jpeg', '/glimpses/g10.jpeg'],
    purpose: 'Exposing senior division cadets to actual pre-commission military training regimes and advanced combat simulators.',
    benefits: 'Firsthand insight into officer training academies, military discipline, and career pathways in the Armed Forces.'
  },
  {
    id: 'parajump',
    title: 'Paragliding & Para Jumping',
    subtitle: 'PTS Agra • Airborne Qualification',
    desc: 'Prestigious training at the Paratroopers Training School (PTS), Agra. Cadets complete 5 live parachute jumps to earn coveted Indian Army Para Wings.',
    badge: 'Adventure High',
    img: '/glimpses/g12.jpeg',
    gallery: ['/glimpses/g12.jpeg', '/glimpses/g13.jpeg'],
    purpose: 'Building extreme mental resilience, fearlessness, parachute flight handling, and emergency landing techniques.',
    benefits: 'Award of authorized Parachute Jump Wings badge worn on NCC drill uniform and supreme confidence.'
  },
  {
    id: 'trekking',
    title: 'Trekking & Mountaineering Camp',
    subtitle: 'Himalayan & River Expedition',
    desc: 'Expeditions across Himalayan terrains and basic/advanced mountaineering courses at premier institutes (HMI Darjeeling, NIM Uttarkashi).',
    badge: 'Expedition',
    img: '/glimpses/ncc_pic4.jpeg',
    gallery: ['/glimpses/ncc_pic4.jpeg', '/glimpses/ncc_pic11.jpeg'],
    purpose: 'Endurance marches, survival in high-altitude environments, rock climbing, and river crossing maneuvers.',
    benefits: 'Mountaineering certification recognized by national federations and high-altitude physical endurance.'
  },
];

// ── Cadet Reviews & Journey Testimonials ────────────────────
const CADET_REVIEWS = [
  {
    id: 1,
    name: 'SUO Bikram Debnath',
    rank: 'Senior Under Officer',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2024-25',
    comment: 'The portal brought 100% transparency to our parade muster. Tracking my drill percentage and camp eligibility from my phone gave me immense clarity before my \'C\' Certificate exam.',
    camp: 'RDC Attendee 2024',
  },
  {
    id: 2,
    name: 'JUO Ananya Sharma',
    rank: 'Junior Under Officer',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2025-26',
    comment: 'NCC transformed my confidence and public presence. The AUS-NCC digital setup ensures every female cadet receives official notifications and camp nominations seamlessly.',
    camp: 'TSC Firing Silver Medalist',
  },
  {
    id: 3,
    name: 'Sgt. Rohit Paul',
    rank: 'Sergeant',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2025-26',
    comment: 'Sunday morning PT followed by squad drill taught me time discipline. The online training resources and PYQs in the portal helped me prepare thoroughly for the B exam.',
    camp: 'Army Attachment (Assam Regt)',
  },
  {
    id: 4,
    name: 'Cdt. Priya Das',
    rank: 'Cadet',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2026-27',
    comment: 'Joining 62 Assam Bn NCC at Assam University was the best decision of my college life. The camaraderie, refreshment sessions, and parades create lifelong bonds.',
    camp: 'CATC Gold in Obstacle Course',
  },
];

function GlimpseCard({ item }) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="glimpse-item-card">
      {!imgError ? (
        <>
          <img
            src={item.file}
            alt={item.title || 'NCC Glimpse'}
            className="glimpse-img"
            onError={() => setImgError(true)}
          />
          {item.title && (
            <div className="glimpse-caption-overlay">
              <span className="glimpse-caption-title">{item.title}</span>
            </div>
          )}
        </>
      ) : (
        <div className="glimpse-fallback-placeholder">
          <div className="glimpse-ph-title">{item.title || 'NCC Glimpse'}</div>
        </div>
      )}
    </div>
  );
}

export default function LandingPage() {
  const vacPortalUrl = import.meta.env.VITE_VAC_PORTAL_URL || 'https://vac-ncc-portal.vercel.app/';
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);
  const [activeCampModal, setActiveCampModal] = useState(null);
  const [visibleCampsCount, setVisibleCampsCount] = useState(3);
  const [visibleGlimpsesCount, setVisibleGlimpsesCount] = useState(3);

  useEffect(() => {
    selectionApi
      .getPublicSettings('3AB', '2026-2027')
      .then((res) => {
        if (res.success && res.data) {
          setIsRegistrationOpen(Boolean(res.data.isRegistrationOpen));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      sessionStorage.removeItem('aus_ncc_selected_unit');
    } catch {
      // ignore
    }
  }, []);

  return (
    <div className="landing-page">
      {/* ── Fixed Institutional Topbar ──────────────────────── */}
      <InstitutionalTopbar isLanding={true} />

      {/* ── Institutional Horizontal Sub-Nav Bar ──────────── */}
      <nav className="landing-subnav" aria-label="Portal Navigation Bar">
        <div className="container landing-subnav-inner">
          <div className="subnav-links-left">
            <a href="#about" className="subnav-link">About AUS-NCC</a>
            <a href="#why-portal" className="subnav-link">Cadet Benefits</a>
            <a href="#timetable" className="subnav-link">Timetable</a>
            <a href="#refreshment" className="subnav-link">Refreshment</a>
            <a href="#camps" className="subnav-link">Camps &amp; Adventures</a>
            <a href="#glimpses" className="subnav-link">Photo Glimpses</a>
            <a href="#cadet-voices" className="subnav-link">Cadet Reviews</a>
          </div>

          <div className="subnav-links-right">
            {isRegistrationOpen ? (
              <Link
                to="/selection/select-unit"
                className="subnav-link"
                style={{ color: '#ffd700', fontWeight: '700' }}
              >
                ★ New Enrollment Gate
              </Link>
            ) : (
              <span
                className="subnav-link"
                style={{ color: '#94a3b8', fontSize: '0.85rem' }}
                title="Cadet enrollment window is currently closed"
              >
                ⛔ Enrollment Closed
              </span>
            )}
            <a
              href={vacPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="subnav-link subnav-vac-link"
              title="External Link to 6-Month Value Added Course Portal"
            >
              VAC Portal ↗
            </a>
          </div>
        </div>
      </nav>

      {/* ── Elevated Hero Card Container ──────────────────── */}
      <section className="landing-hero-container">
        <div className="container">
          <div className="hero-feature-card">
            <div className="hero-header-top">
              <h1>National Cadet Corps (NCC)</h1>
            </div>

            <div className="hero-face-clearance-window" aria-hidden="true" />

            <div className="hero-lower-content">
              <div className="hero-subtitle">
                Assam University Silchar • 3 Assam Bn NCC (SD) &amp; 62 Assam Bn NCC (SW)
              </div>
              <p className="hero-description">
                Official digital training and operational management platform for the National Cadet Corps 
                at Assam University Silchar. Streamlining verified parade muster, camp nomination rosters, 
                and cadet service excellence under <strong>3 Assam Bn NCC</strong> and <strong>62 Assam Bn NCC</strong>.
              </p>

              <div className="hero-action-row">
                <Link to="/entry-gate" className="hero-btn hero-btn-entry-gate">
                  Entry-Gate →
                </Link>
              </div>
            </div>
          </div>

          <div className="section-divider" />
        </div>
      </section>

      {/* ── Section 1: About AUS-NCC (50:50 CTO Demography) ──── */}
      <section id="about" className="landing-section landing-about-section">
        <div className="container">
          <div className="section-header-centered">
            <h2>About AUS-NCC &amp; Caretaker Officers</h2>
            <div className="section-header-underline" />
            <p className="section-header-desc">
              AUS-NCC is an institutional department of Assam University located at the War Museum, 
              governed by 3 &amp; 62 Assam Bn NCC of Silchar Group, NER Directorate.
            </p>
          </div>

          <div className="cto-split-grid">
            {/* Left Card: CTO Sir */}
            <div className="cto-demography-card">
              <div className="cto-card-header">
                <div className="cto-avatar-box">
                  <div className="cto-avatar-placeholder">CTO</div>
                </div>
                <div className="cto-title-block">
                  <span className="cto-unit-pill">3 Assam Bn NCC</span>
                  <h3 className="cto-name">Mr. Sangharsh Mishra</h3>
                </div>
              </div>
              <div className="cto-card-body">
                <p className="cto-bio">
                  Overseeing cadet training, military development, and institutional operations at Assam University. 
                  Facilitates weekly parades, weapon firing schedules with 3 Assam Bn, 
                  and delegations to prestigious camps including RDC, AAC, and national adventure courses.
                </p>
                <div className="cto-meta-grid">
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Department:</span>
                    <span className="meta-val">Department of Law</span>
                  </div>
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Designation:</span>
                    <span className="meta-val">Caretaker Officer</span>
                  </div>
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Cadets Wing:</span>
                    <span className="meta-val">SD &amp; SW</span>
                  </div>
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Office Venue:</span>
                    <span className="meta-val">War Museum, AU</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: CTO Ma'am */}
            <div className="cto-demography-card">
              <div className="cto-card-header">
                <div className="cto-avatar-box">
                  <div className="cto-avatar-placeholder sw-placeholder">CTO</div>
                </div>
                <div className="cto-title-block">
                  <span className="cto-unit-pill sw-pill">62 Assam Bn NCC</span>
                  <h3 className="cto-name">Dr. Deepshikha Bhattacharjee</h3>
                </div>
              </div>
              <div className="cto-card-body">
                <p className="cto-bio">
                  Leading female cadet empowerment, drill synchronisation, and academic integration 
                  at Assam University. Fosters self-defence competence, leadership seminars, and 
                  active participation in Thal Sainik Camps and national youth delegations.
                </p>
                <div className="cto-meta-grid">
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Department:</span>
                    <span className="meta-val">Department of Law</span>
                  </div>
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Designation:</span>
                    <span className="meta-val">Caretaker Officer</span>
                  </div>
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Cadets Wing:</span>
                    <span className="meta-val">Senior Wing (SW)</span>
                  </div>
                  <div className="cto-meta-item">
                    <span className="meta-lbl">Office Venue:</span>
                    <span className="meta-val">War Museum, AU</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 2: Why This Portal (Cadet Perspective) ──── */}
      <section id="why-portal" className="landing-section landing-benefits-section">
        <div className="container">
          <div className="section-header-centered">
            <h2>What This Portal Delivers for Every Cadet</h2>
            <div className="section-header-underline" />
            <p className="section-header-desc">
              Designed to solve administrative bottlenecks, eliminate lost paper roll-calls, 
              and empower cadets with instant visibility over their service record.
            </p>
          </div>

          <div className="benefits-grid">
            <div className="benefit-card">
              <div className="benefit-icon-badge">01</div>
              <h3>Real-Time Attendance Muster</h3>
              <p>
                Verify your parade attendance percentages instantly. No more end-of-year shockers; 
                ensure you maintain the mandatory 75% threshold for any Camp and B/C-certificate exam eligibility.
              </p>
            </div>

            <div className="benefit-card">
              <div className="benefit-icon-badge">02</div>
              <h3>Transparent Camp Nominations</h3>
              <p>
                Receive verified notification for upcoming camps (CATC, ATC, RDC, Army Attachment). 
                Track vacancy circulars and nomination rosters with total merit transparency.
              </p>
            </div>

            <div className="benefit-card">
              <div className="benefit-icon-badge">03</div>
              <h3>Learning &amp; Training Hub</h3>
              <p>
                Access structured syllabus notes, weapon drills theory, drill manuals, and previous 
                year question banks to acquire knowledge about NCC and secure an 'A' grade in your certificate examination.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: Weekly Parade Timetable ─────────────── */}
      <section id="timetable" className="landing-section landing-timetable-section">
        <div className="container">
          <div className="section-header-centered">
            <h2>Weekly Parade Timetable</h2>
            <div className="section-header-underline" />
            <p className="section-header-desc">
              Parades are conducted on designated days at the War Museum Ground, Assam University.
              Cadets must report promptly in full authorized turnout.
            </p>
          </div>

          <div className="timetable-container">
            <div className="timetable-meta-bar">
              <div><strong>Parade Days:</strong> Thursday &amp; Saturday</div>
              <div><strong>Reporting Time:</strong> 06:00 AM Sharp</div>
              <div><strong>Venue:</strong> War Museum Ground, Assam University</div>
              <div><strong>Attendance Criteria:</strong> 75% for B/C Exams</div>
            </div>

            {/* Common Uniform / Turnout Banner */}
            <div className="timetable-turnout-strip">
              <span className="turnout-label">Dress / Turnout &ndash;</span>
              <span className="turnout-items">Track-Suit, Beret, Belt, DMS / Sports Shoes</span>
            </div>

            <div className="table-responsive">
              <table className="timetable-table">
                <thead>
                  <tr>
                    <th>Timing</th>
                    <th>Activity &amp; Drill Order</th>
                    <th>Training Focus</th>
                  </tr>
                </thead>
                <tbody>
                  {PARADE_TIMETABLE.map((row, idx) => (
                    <tr key={idx}>
                      <td className="timetable-time-cell">{row.time}</td>
                      <td><strong>{row.activity}</strong></td>
                      <td className="timetable-focus-cell">{row.focus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 4: Refreshment & Fellowship ────────────── */}
      <section id="refreshment" className="landing-section landing-refreshment-section">
        <div className="container">
          <div className="section-header-centered">
            <h2>Post-Parade Refreshment &amp; Camaraderie</h2>
            <div className="section-header-underline" />
            <p className="section-header-desc">
              In NCC tradition, post-parade refreshment is more than nutrition — it is the golden 
              half-hour where rank barriers fade, seniors mentor juniors, and lifelong bonds are forged.
            </p>
          </div>

          <div className="refreshment-spotlight-card">
            <div className="refreshment-content-block">
              <h3>The Fellowship Tradition</h3>
              <p>
                After two hours of intense squad drill, physical conditioning, and arms inspection under 
                the morning sun, cadets gather for hot, hygienic post-parade nourishment. 
                This tradition instills mutual respect, team bonding, and unity across batches.
              </p>
              <div className="refreshment-features-row">
                <div className="ref-feat-item">
                  <span className="ref-feat-title">Nutritional Replenishment</span>
                  <span className="ref-feat-desc">Wholesome energy boost directly following demanding physical drill.</span>
                  <div className="ref-feat-proof-thumb">
                    <img src="/glimpses/ncc_pic12.jpeg" alt="Nutritional Refreshment Proof" />
                  </div>
                </div>
                <div className="ref-feat-item">
                  <span className="ref-feat-title">Mentorship Circle</span>
                  <span className="ref-feat-desc">Informal interactions between SUOs, UOs, and first-year recruits.</span>
                  <div className="ref-feat-proof-thumb">
                    <img src="/glimpses/ncc_pic11.jpeg" alt="Cadet Mentorship Circle" />
                  </div>
                </div>
                <div className="ref-feat-item">
                  <span className="ref-feat-title">Accountability</span>
                  <span className="ref-feat-desc">Every serving is verified against attendance to ensure orderly distribution.</span>
                  <div className="ref-feat-proof-thumb">
                    <img src="/glimpses/ncc_pic1.jpeg" alt="Roll-call & Distribution Muster" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 5: NCC Camps & Adventure Expeditions ────── */}
      <section id="camps" className="landing-section landing-camps-section">
        <div className="container">
          <div className="section-header-centered">
            <h2>NCC Camps &amp; Adventure Opportunities</h2>
            <div className="section-header-underline" />
            <p className="section-header-desc">
              National camps build resilience, outdoor survival, and character that distinguish NCC cadets.
              Click on any camp card to explore its detailed demography and training focus.
            </p>
          </div>

          <div className="camps-cards-grid">
            {POPULAR_CAMPS.slice(0, visibleCampsCount).map((camp) => (
              <div
                key={camp.id}
                className="camp-showcase-card clickable-camp-card"
                onClick={() => setActiveCampModal(camp)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveCampModal(camp);
                  }
                }}
              >
                <div className="camp-card-img-wrapper">
                  <img src={camp.img} alt={camp.title} className="camp-card-img" />
                  <span className="camp-badge-tag">{camp.badge}</span>
                </div>
                <div className="camp-card-body">
                  <span className="camp-card-sub">{camp.subtitle}</span>
                  <h3 className="camp-card-title">{camp.title}</h3>
                  <p className="camp-card-desc">{camp.desc}</p>
                  <span className="camp-click-hint">Click to view demography &amp; details →</span>
                </div>
              </div>
            ))}
          </div>

          {/* Section V See More Toggle */}
          <div className="glimpses-toggle-row">
            {visibleCampsCount < POPULAR_CAMPS.length ? (
              <button
                type="button"
                className="btn-glimpses-toggle"
                onClick={() => setVisibleCampsCount((prev) => Math.min(prev + 3, POPULAR_CAMPS.length))}
              >
                See More ↓
              </button>
            ) : (
              <button
                type="button"
                className="btn-glimpses-toggle"
                onClick={() => setVisibleCampsCount(3)}
              >
                Show Less ↑
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── Camp Demography Modal Popup ────────────────────── */}
      {activeCampModal && (
        <div
          className="camp-modal-backdrop"
          onClick={() => setActiveCampModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="camp-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="camp-modal-header">
              <div>
                <span className="camp-modal-badge">{activeCampModal.badge}</span>
                <h3 className="camp-modal-title">{activeCampModal.title}</h3>
                <span className="camp-modal-sub">{activeCampModal.subtitle}</span>
              </div>
              <button
                type="button"
                className="camp-modal-close-btn"
                onClick={() => setActiveCampModal(null)}
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="camp-modal-body">
              {/* Dual Image Snapshot Showcase */}
              <div className="camp-modal-gallery">
                {activeCampModal.gallery.map((imgSrc, i) => (
                  <div key={i} className="camp-modal-img-frame">
                    <img src={imgSrc} alt={`${activeCampModal.title} snap ${i + 1}`} />
                  </div>
                ))}
              </div>

              <div className="camp-modal-content-grid">
                <div className="camp-modal-block">
                  <h4 className="camp-modal-heading">Camp Overview &amp; Description</h4>
                  <p>{activeCampModal.desc}</p>
                </div>

                <div className="camp-modal-block">
                  <h4 className="camp-modal-heading">Training Purpose &amp; Activities</h4>
                  <p>{activeCampModal.purpose}</p>
                </div>

                <div className="camp-modal-block">
                  <h4 className="camp-modal-heading">Key Benefits &amp; Certification</h4>
                  <p>{activeCampModal.benefits}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Section 6: Photo Glimpses Grid (4x3 Matrix) ───── */}
      <section id="glimpses" className="landing-section landing-glimpses">
        <div className="container">
          <div className="section-header-centered">
            <h2>Glimpses of NCC at Assam University</h2>
            <div className="section-header-underline" />
          </div>

          <div className="glimpses-grid-3x3">
            {GLIMPSE_ITEMS.slice(0, visibleGlimpsesCount).map((item) => (
              <GlimpseCard key={item.id} item={item} />
            ))}
          </div>

          {/* See More / Show Less Toggle Button (Row by Row: 3 -> 6 -> 9 -> 12) */}
          <div className="glimpses-toggle-row">
            {visibleGlimpsesCount < GLIMPSE_ITEMS.length ? (
              <button
                type="button"
                className="btn-glimpses-toggle"
                onClick={() => setVisibleGlimpsesCount((prev) => Math.min(prev + 3, GLIMPSE_ITEMS.length))}
              >
                See More ↓
              </button>
            ) : (
              <button
                type="button"
                className="btn-glimpses-toggle"
                onClick={() => setVisibleGlimpsesCount(3)}
              >
                Show Less ↑
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── Section 7: Cadet Experiences & Reviews ─────────── */}
      <section id="cadet-voices" className="landing-section landing-voices-section">
        <div className="container">
          <div className="section-header-centered">
            <h2>Cadet Experiences &amp; Reviews</h2>
            <div className="section-header-underline" />
            <p className="section-header-desc">
              Hear directly from active and senior cadets about their transformation through AUS-NCC 
              and how digital management elevates their experience.
            </p>
          </div>

          <div className="cadet-voices-grid">
            {CADET_REVIEWS.map((rev) => (
              <div key={rev.id} className="voice-card">
                <div className="voice-card-top">
                  <span className="voice-unit-tag">{rev.unit}</span>
                  <span className="voice-camp-tag">{rev.camp}</span>
                </div>
                <p className="voice-quote">&ldquo;{rev.comment}&rdquo;</p>
                <div className="voice-author-block">
                  <div className="voice-avatar-circle">{rev.name.charAt(0)}</div>
                  <div className="voice-author-info">
                    <span className="voice-author-name">{rev.name}</span>
                    <span className="voice-author-rank">{rev.rank} • {rev.year}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="cadet-reviews-action-row">
            <Link to="/quick-links" className="btn-view-all-stories">
              View All Cadet Stories →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Expanded Institutional Footer ─────────────────── */}
      <Footer />
    </div>
  );
}

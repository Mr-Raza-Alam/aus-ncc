import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import selectionApi from '../../modules/selection/services/selectionApi';
import galleryApi from '../../modules/gallery/services/galleryApi';
import Footer from '../../components/Footer/Footer';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './LandingPage.css';

// ── Photographic Archive Data ────────────────────────────────
const GLIMPSE_ITEMS = [
  // Row 1: [ g15, g17, g18 ]
  { id: 1, file: '/glimpses/g15.jpeg', title: 'International Yoga Day' },
  { id: 2, file: '/glimpses/g17.jpeg', title: 'Guard of Honour (21 Jan 2024)' },
  { id: 3, file: '/glimpses/g18.jpeg', title: 'Sports: Tug of War' },
  // Row 2: [ g3, g4, g19 ]
  { id: 4, file: '/glimpses/g3.jpeg', title: '26 Jan 2026' },
  { id: 5, file: '/glimpses/g4.jpeg', title: '21 Jan 2026' },
  { id: 6, file: '/glimpses/g19.jpeg', title: 'SSB Guidance Briefing' },
  // Row 3: [ g1, g2, g10 ]
  { id: 7, file: '/glimpses/g1.jpeg', title: '15 Aug 2026' },
  { id: 8, file: '/glimpses/g2.jpeg', title: '15 Aug 2026' },
  { id: 9, file: '/glimpses/g10.jpeg', title: '26 Jan 2026' },
  // Row 4: [ g14, g13, ncc_pic12 ]
  { id: 10, file: '/glimpses/g14.jpeg', title: 'Rank Ceremony' },
  { id: 11, file: '/glimpses/g13.jpeg', title: 'Contingent (15 Aug 2026)' },
  { id: 12, file: '/glimpses/ncc_pic12.jpeg', title: 'Firing Practice' },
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
    img: '/glimpses/ncc_pic2.jpeg',
    gallery: ['/glimpses/ncc_pic2.jpeg', '/glimpses/ncc_pic1.jpeg'],
    socialLinks: { instagram: '', twitter: '' },
  },
  {
    id: 'tsc',
    title: 'Thal Sainik Camp (TSC)',
    subtitle: 'Tactical Army Training • New Delhi',
    desc: 'Rigorous competition in obstacle crossing, map reading, judging distance, firing (.22 Deliberate & Snap), and tent pitching representing the Directorate.',
    img: '/glimpses/g9.jpeg',
    gallery: ['/glimpses/g9.jpeg', '/glimpses/g11.jpeg'],
    socialLinks: { instagram: '', twitter: '' },
  },
  {
    id: 'alc',
    title: 'Advance Leadership Camp (ALC)',
    subtitle: 'Personality & SSB Prep',
    desc: 'Fosters officer-like qualities (OLQs), public speaking, group discussions, and psychological testing tailored for Services Selection Board clearance.',
    img: '/glimpses/g6.jpeg',
    gallery: ['/glimpses/g6.jpeg', '/glimpses/ncc_pic12.jpeg'],
    socialLinks: { instagram: '', twitter: '' },
  },
  {
    id: 'attachment',
    title: 'IMA / OTA Attachment Camp',
    subtitle: 'Military Academy Immersion',
    desc: 'Live alongside gentleman cadets and regular Army regiments for 10-15 days to experience active operational routines, weaponry, and mess traditions.',
    img: '/glimpses/ncc_pic10.jpeg',
    gallery: ['/glimpses/ncc_pic10.jpeg', '/glimpses/g10.jpeg'],
    socialLinks: { instagram: '', twitter: '' },
  },
  {
    id: 'parajump',
    title: 'Paragliding & Para Jumping',
    subtitle: 'PTS Agra • Airborne Qualification',
    desc: 'Prestigious training at the Paratroopers Training School (PTS), Agra. Cadets complete 5 live parachute jumps to earn coveted Indian Army Para Wings.',
    img: '/glimpses/g12.jpeg',
    gallery: ['/glimpses/g12.jpeg', '/glimpses/g13.jpeg'],
    socialLinks: { instagram: '', twitter: '' },
  },
  {
    id: 'trekking',
    title: 'Trekking & Mountaineering Camp',
    subtitle: 'Himalayan & River Expedition',
    desc: 'Expeditions across Himalayan terrains and basic/advanced mountaineering courses at premier institutes (HMI Darjeeling, NIM Uttarkashi).',
    img: '/glimpses/ncc_pic4.jpeg',
    gallery: ['/glimpses/ncc_pic4.jpeg', '/glimpses/ncc_pic11.jpeg'],
    socialLinks: { instagram: '', twitter: '' },
  },
];

// ── Cadet Reviews & Journey Testimonials (Shows up to 20 top reviews) ──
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
    comment: 'Morning PT followed by squad drill taught me time discipline. The online training resources and PYQs in the portal helped me prepare thoroughly for the B exam.',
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
  {
    id: 5,
    name: 'CPL Arnab Chakraborty',
    rank: 'Corporal',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2025-26',
    comment: 'Centralized camp notices and transparent merit nominations removed all confusion. Every cadet knows the selection criteria well before reporting day.',
    camp: 'EBSB National Integration',
  },
  {
    id: 6,
    name: 'LCPL Sneha Roy',
    rank: 'Lance Corporal',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2025-26',
    comment: 'From first-year trials with our Chest Number to tracking B-Cert study modules online, everything is organized in one clean institutional dashboard.',
    camp: 'ALC Guwahati',
  },
  {
    id: 7,
    name: 'Cdt. Gaurav Kalita',
    rank: 'Cadet',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2026-27',
    comment: 'Early 06:00 AM parades at War Museum Ground shaped my stamina and team spirit. Having instant access to mock tests makes B Certificate prep effortless.',
    camp: 'CATC Silchar',
  },
  {
    id: 8,
    name: 'Sgt. Poulomi Sen',
    rank: 'Sergeant',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2024-25',
    comment: 'Mentoring first-year SW cadets and coordinating Republic Day Guard of Honour rehearsals taught me leadership lessons no classroom textbook could offer.',
    camp: 'Guard of Honour Lead',
  },
];

const MAX_DISPLAYED_REVIEWS = 20;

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

function CtoAvatar({ src, alt, isSW = false, profileUrl }) {
  const [imgError, setImgError] = useState(false);

  const innerContent =
    !imgError && src ? (
      <img
        src={src}
        alt={alt}
        className="cto-avatar-img"
        onError={() => setImgError(true)}
      />
    ) : (
      <div className={`cto-avatar-placeholder ${isSW ? 'sw-placeholder' : ''}`}>CTO</div>
    );

  if (profileUrl) {
    return (
      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`cto-avatar-box cto-avatar-link ${isSW ? 'sw-frame' : ''}`}
        title={`View official profile record of ${alt}`}
        aria-label={`View official profile record of ${alt}`}
      >
        {innerContent}
      </a>
    );
  }

  return <div className={`cto-avatar-box ${isSW ? 'sw-frame' : ''}`}>{innerContent}</div>;
}

export default function LandingPage() {
  const vacPortalUrl = import.meta.env.VITE_VAC_PORTAL_URL || 'https://vac-ncc-portal.vercel.app/';
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);
  const [activeCampIndex, setActiveCampIndex] = useState(null);
  const [portalMenuOpen, setPortalMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live Gallery & Showcase data (falls back seamlessly to local arrays)
  const [liveGlimpses, setLiveGlimpses] = useState(GLIMPSE_ITEMS);
  const [liveCamps, setLiveCamps] = useState(POPULAR_CAMPS);
  const [liveReviews, setLiveReviews] = useState(CADET_REVIEWS);
  const [liveRefreshment, setLiveRefreshment] = useState({});

  useEffect(() => {
    let cancelled = false;
    galleryApi
      .getPublicShowcase()
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.glimpses) && data.glimpses.length > 0) setLiveGlimpses(data.glimpses);
        if (Array.isArray(data.camps)) setLiveCamps(data.camps);
        if (Array.isArray(data.reviews) && data.reviews.length > 0) setLiveReviews(data.reviews);
        if (Array.isArray(data.refreshment) && data.refreshment.length > 0) {
          const map = {};
          data.refreshment.forEach((item) => {
            if (item?.slotKey && item?.fileUrl) map[item.slotKey] = item.fileUrl;
          });
          setLiveRefreshment(map);
        }
      })
      .catch(() => {
        // Keep seamless fallback arrays if backend is unreachable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeCampModal = activeCampIndex !== null ? liveCamps[activeCampIndex] : null;

  const portalMenuRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const campsTrackRef = useRef(null);
  const reviewsTrackRef = useRef(null);

  const displayedReviews = liveReviews.slice(0, MAX_DISPLAYED_REVIEWS);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (portalMenuRef.current && !portalMenuRef.current.contains(e.target)) {
        setPortalMenuOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPortalMenuOpen(false);
        setMobileMenuOpen(false);
        setActiveCampIndex(null);
      } else if (e.key === 'ArrowLeft') {
        setActiveCampIndex((prev) =>
          prev === null ? null : (prev - 1 + liveCamps.length) % liveCamps.length
        );
      } else if (e.key === 'ArrowRight') {
        setActiveCampIndex((prev) =>
          prev === null ? null : (prev + 1) % liveCamps.length
        );
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [liveCamps.length]);

  const scrollTrack = (trackRef, direction) => {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({
      left: direction * 360,
      behavior: 'smooth',
    });
  };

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
      <nav className="landing-subnav" aria-label="Portal Navigation Bar" ref={mobileMenuRef}>
        <div className="container landing-subnav-inner">
          <button
            type="button"
            className="subnav-mobile-toggle"
            onClick={() => {
              setMobileMenuOpen((prev) => !prev);
              setPortalMenuOpen(false);
            }}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle section menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              {mobileMenuOpen ? (
                <>
                  <line x1="6" y1="6" x2="18" y2="18" />
                  <line x1="6" y1="18" x2="18" y2="6" />
                </>
              ) : (
                <>
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </>
              )}
            </svg>
            <span>Menu</span>
          </button>

          <div className="subnav-links-left">
            <a href="#about" className="subnav-link">About AUS-NCC</a>
            <a href="#glimpses" className="subnav-link">Photo Glimpses</a>
            <a href="#why-portal" className="subnav-link">Cadet Benefits</a>
            <a href="#timetable" className="subnav-link">Timetable</a>
            <a href="#refreshment" className="subnav-link">Refreshment</a>
            <a href="#camps" className="subnav-link">Camps &amp; Adventures</a>
            <a href="#cadet-voices" className="subnav-link">Cadet Reviews</a>
          </div>

          <div className="subnav-links-right" ref={portalMenuRef}>
            <div className="portal-access-dropdown">
              <button
                type="button"
                className={`portal-access-trigger ${portalMenuOpen ? 'open' : ''}`}
                onClick={() => setPortalMenuOpen((prev) => !prev)}
                aria-expanded={portalMenuOpen}
                aria-haspopup="true"
              >
                <span>Portal Access</span>
                <span className="portal-access-chevron" aria-hidden="true">▾</span>
              </button>

              {portalMenuOpen && (
                <div className="portal-access-menu" role="menu">
                  <Link
                    to="/entry-gate"
                    className="portal-menu-item"
                    role="menuitem"
                    onClick={() => setPortalMenuOpen(false)}
                  >
                    <span className="portal-menu-title">Login</span>
                    <span className="portal-menu-sub">Cadets, Officers &amp; Vendors</span>
                  </Link>

                  {isRegistrationOpen ? (
                    <Link
                      to="/selection/select-unit"
                      className="portal-menu-item"
                      role="menuitem"
                      onClick={() => setPortalMenuOpen(false)}
                    >
                      <span className="portal-menu-title">New Enrollment</span>
                      <span className="portal-menu-sub">1st-Year Intake Registration</span>
                    </Link>
                  ) : (
                    <div className="portal-menu-item disabled" role="menuitem" aria-disabled="true">
                      <span className="portal-menu-title">New Enrollment (Closed)</span>
                      <span className="portal-menu-sub">Registration window closed</span>
                    </div>
                  )}

                  <a
                    href={vacPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="portal-menu-item"
                    role="menuitem"
                    onClick={() => setPortalMenuOpen(false)}
                  >
                    <span className="portal-menu-title">NCC-VAC →</span>
                    <span className="portal-menu-sub">6-Month Value Added Course</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="subnav-mobile-drawer">
            <a href="#about" onClick={() => setMobileMenuOpen(false)}>About AUS-NCC</a>
            <a href="#glimpses" onClick={() => setMobileMenuOpen(false)}>Photo Glimpses</a>
            <a href="#why-portal" onClick={() => setMobileMenuOpen(false)}>Cadet Benefits</a>
            <a href="#timetable" onClick={() => setMobileMenuOpen(false)}>Timetable</a>
            <a href="#refreshment" onClick={() => setMobileMenuOpen(false)}>Refreshment</a>
            <a href="#camps" onClick={() => setMobileMenuOpen(false)}>Camps &amp; Adventures</a>
            <a href="#cadet-voices" onClick={() => setMobileMenuOpen(false)}>Cadet Reviews</a>
          </div>
        )}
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
                at Assam University Silchar. Streamlining verified parade muster, camp nominations, 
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
                <CtoAvatar
                  src="/logos/cto%20sir.jpg"
                  alt="Mr. Sangharsh Mishra"
                  profileUrl="https://www.aus.ac.in/law-department/wp-content/uploads/sites/14/2025/11/Sangharsh-Mishra-Bio-Data.pdf"
                />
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
                <CtoAvatar
                  src="/logos/cto%20maam.jpg"
                  alt="Dr. Deepshikha Bhattacharjee"
                  isSW={true}
                  profileUrl="https://www.aus.ac.in/law-department/wp-content/uploads/sites/14/2026/04/Deepshikha-B-CV-1.pdf"
                />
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

      {/* ── Photo Glimpses Horizontal Strip (Directly after About) ── */}
      <section id="glimpses" className="landing-section landing-glimpses">
        <div className="container">
          <div className="section-header-centered">
            <h2>Glimpses of NCC at Assam University</h2>
            <div className="section-header-underline" />
          </div>

          <div className="glimpses-marquee-viewport">
            <div className="glimpses-marquee-track">
              {[...liveGlimpses, ...liveGlimpses].map((item, idx) => (
                <div key={`${item.id}-${idx}`} className="glimpse-marquee-slide">
                  <GlimpseCard item={item} />
                </div>
              ))}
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
                Track vacancy circulars and camp nominations with total merit transparency.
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
                    <img src={liveRefreshment.nutrition || '/glimpses/ncc_pic12.jpeg'} alt="Nutritional Refreshment Proof" />
                  </div>
                </div>
                <div className="ref-feat-item">
                  <span className="ref-feat-title">Mentorship Circle</span>
                  <span className="ref-feat-desc">Informal interactions between SUOs, UOs, and first-year recruits.</span>
                  <div className="ref-feat-proof-thumb">
                    <img src={liveRefreshment.mentorship || '/glimpses/ncc_pic11.jpeg'} alt="Cadet Mentorship Circle" />
                  </div>
                </div>
                <div className="ref-feat-item">
                  <span className="ref-feat-title">Accountability</span>
                  <span className="ref-feat-desc">Every serving is verified against attendance to ensure orderly distribution.</span>
                  <div className="ref-feat-proof-thumb">
                    <img src={liveRefreshment.accountability || '/glimpses/ncc_pic1.jpeg'} alt="Roll-call & Distribution Muster" />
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

          <div className="camps-carousel-shell">
            <button
              type="button"
              className="carousel-nav-btn carousel-prev"
              onClick={() => scrollTrack(campsTrackRef, -1)}
              aria-label="Previous camps"
            >
              ‹
            </button>

            <div className="camps-horizontal-track" ref={campsTrackRef}>
              {liveCamps.length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '0.92rem', padding: '24px 0', margin: '0 auto' }}>
                  No camps published right now.
                </p>
              ) : liveCamps.map((camp, idx) => (
                <div
                  key={camp.id}
                  className="camp-showcase-card clickable-camp-card camp-carousel-card"
                  onClick={() => setActiveCampIndex(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveCampIndex(idx);
                    }
                  }}
                >
                  <div className="camp-card-img-wrapper">
                    <img src={camp.img} alt={camp.title} className="camp-card-img" />
                  </div>
                  <div className="camp-card-body">
                    <h3 className="camp-card-title">{camp.title}</h3>
                    <p className="camp-card-desc">{camp.desc}</p>
                    <div className="camp-click-me-wrap">
                      <span className="camp-click-me-pill">Click me</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="carousel-nav-btn carousel-next"
              onClick={() => scrollTrack(campsTrackRef, 1)}
              aria-label="Next camps"
            >
              ›
            </button>
          </div>
        </div>
      </section>

      {/* ── Camp Demography Modal Popup ────────────────────── */}
      {activeCampModal && (
        <div
          className="camp-modal-backdrop"
          onClick={() => setActiveCampIndex(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="camp-modal-stage" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="camp-modal-side-btn prev"
              onClick={() =>
                setActiveCampIndex(
                  (prev) => (prev - 1 + liveCamps.length) % liveCamps.length
                )
              }
              aria-label="Previous camp"
              title="Previous camp"
            >
              &lt;
            </button>

            <div className="camp-modal-card">
              <div className="camp-modal-header">
                <div>
                  <h3 className="camp-modal-title">{activeCampModal.title}</h3>
                  <span className="camp-modal-sub">{activeCampModal.subtitle}</span>
                </div>
                <div className="camp-modal-header-actions">
                  {activeCampModal.socialLinks?.instagram || activeCampModal.socialLinks?.twitter ? (
                    <div className="camp-social-icon-group">
                      <span className="camp-social-icon-label">View More:</span>
                      {activeCampModal.socialLinks.instagram && (
                        <a
                          href={activeCampModal.socialLinks.instagram}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="camp-social-icon-btn instagram"
                          title="View on Instagram"
                          aria-label="View on Instagram"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                          </svg>
                        </a>
                      )}
                      {activeCampModal.socialLinks.twitter && (
                        <a
                          href={activeCampModal.socialLinks.twitter}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="camp-social-icon-btn twitter"
                          title="View on X"
                          aria-label="View on X"
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                          </svg>
                        </a>
                      )}
                    </div>
                  ) : (
                    <span className="camp-social-coming-soon">
                      View More (Coming Soon)
                    </span>
                  )}
                  <button
                    type="button"
                    className="camp-modal-close-btn"
                    onClick={() => setActiveCampIndex(null)}
                    aria-label="Close modal"
                  >
                    ✕
                  </button>
                </div>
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
                    <h4 className="camp-modal-heading">Description</h4>
                    <p>{activeCampModal.desc}</p>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="camp-modal-side-btn next"
              onClick={() =>
                setActiveCampIndex((prev) => (prev + 1) % liveCamps.length)
              }
              aria-label="Next camp"
              title="Next camp"
            >
              &gt;
            </button>
          </div>
        </div>
      )}

      {/* ── Section 7: Cadet Experiences & Reviews (Horizontal Slider, up to 20) ── */}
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

          <div className="camps-carousel-shell voices-carousel-shell">
            <button
              type="button"
              className="carousel-nav-btn carousel-prev"
              onClick={() => scrollTrack(reviewsTrackRef, -1)}
              aria-label="Previous cadet reviews"
            >
              ‹
            </button>

            <div className="camps-horizontal-track voices-horizontal-track" ref={reviewsTrackRef}>
              {displayedReviews.map((rev) => (
                <article key={rev.id} className="voice-card voice-carousel-card">
                  <div>
                    <div className="voice-card-top">
                      <span className="voice-unit-tag">{rev.unit}</span>
                      <span className="voice-camp-tag">{rev.camp}</span>
                    </div>
                    <p className="voice-quote">&ldquo;{rev.comment}&rdquo;</p>
                  </div>
                  <div className="voice-author-block">
                    <div className="voice-avatar-circle">{rev.name.charAt(0)}</div>
                    <div className="voice-author-info">
                      <span className="voice-author-name">{rev.name}</span>
                      <span className="voice-author-rank">{rev.rank} • {rev.year}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <button
              type="button"
              className="carousel-nav-btn carousel-next"
              onClick={() => scrollTrack(reviewsTrackRef, 1)}
              aria-label="Next cadet reviews"
            >
              ›
            </button>
          </div>
        </div>
      </section>

      {/* ── Expanded Institutional Footer ─────────────────── */}
      <Footer />
    </div>
  );
}

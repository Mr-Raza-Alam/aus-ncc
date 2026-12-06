import { useParams, Link } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import Footer from '../../components/Footer/Footer';
import './UnitDetailPage.css';

const UNIT_DETAILS = {
  '3AB': {
    code: '3AB',
    name: '3 Assam Battalion NCC',
    wing: 'Senior Division (SD) — Army Wing',
    hq: 'Silchar Group Headquarters',
    directorate: 'North Eastern Region (NER) Directorate, Shillong',
    location: 'Assam University Campus & Silchar',
    co: {
      rank: 'Col',
      name: 'Commanding Officer, 3 Assam Bn NCC',
      role: 'Overall military training, arms supply, and battalion administration'
    },
    ao: {
      rank: 'Lt Col / Maj',
      name: 'Administrative Officer, 3 Assam Bn NCC',
      role: 'Logistical operations, accounts muster, and parade inspections'
    },
    cto: {
      name: 'Dr. C.B. Khobragade',
      designation: 'Caretaker Officer (CTO) — Senior Division',
      department: 'Assam University Silchar'
    },
    paradeVenue: 'Sports Complex / Main Parade Ground, Assam University, Silchar - 788011',
    description: '3 Assam Battalion NCC commands the Senior Division (SD) Army Wing cadets at Assam University. Rigorous military training including weapon handling (7.62mm SLR, .22 Rifle), map reading, field craft, and national camp delegations.',
    highlights: [
      'Weekly training parades held every Sunday at AU Main Ground',
      'Regular delegation to CATC, Army Attachment, and EBSB Camps',
      'Preparation for SSB Interview & \'B\' / \'C\' Certificate examinations'
    ]
  },
  '62AB': {
    code: '62AB',
    name: '62 Assam Bn NCC',
    wing: 'Senior Wing (SW) — Army Wing',
    hq: 'Silchar Group Headquarters',
    directorate: 'North Eastern Region (NER) Directorate, Shillong',
    location: 'Assam University Campus & Silchar',
    co: {
      rank: 'Col',
      name: 'Commanding Officer, 62 Assam Bn NCC',
      role: 'Overall command, female cadet mentorship, and training oversight'
    },
    ao: {
      rank: 'Lt Col / Maj',
      name: 'Administrative Officer, 62 Assam Bn NCC',
      role: 'Equipment, uniform management, and camp coordination'
    },
    cto: {
      name: 'Dr. (Mrs.) CTO Ma\'am',
      designation: 'Caretaker Officer (CTO) — Senior Wing',
      department: 'Assam University Silchar'
    },
    paradeVenue: 'Sports Complex / Main Parade Ground, Assam University, Silchar - 788011',
    description: '62 Assam Bn NCC commands the Senior Wing (SW) cadets at Assam University, empowering women cadets with tactical self-defence, parade synchronisation, firing competence, and prestigious national leadership exposures.',
    highlights: [
      'Comprehensive women cadet empowerment and physical conditioning',
      'Nomination track for Republic Day Camp (RDC) and Thal Sainik Camp (TSC)',
      'Leadership and disaster response training programs'
    ]
  }
};

export default function UnitDetailPage() {
  const { unitId } = useParams();
  const unitKey = unitId ? unitId.toUpperCase() : '3AB';
  const unit = UNIT_DETAILS[unitKey] || UNIT_DETAILS['3AB'];

  return (
    <div className="unit-detail-page">
      <InstitutionalTopbar isLanding={false} />

      <main className="container unit-detail-container">
        <div className="unit-nav-header">
          <Link to="/" className="back-link">← Return to AUS-NCC Home</Link>
          <div className="unit-switch-tabs">
            <Link
              to="/unit/3AB"
              className={`unit-tab-pill ${unit.code === '3AB' ? 'active' : ''}`}
            >
              3 Assam Bn NCC (SD)
            </Link>
            <Link
              to="/unit/62AB"
              className={`unit-tab-pill ${unit.code === '62AB' ? 'active' : ''}`}
            >
              62 Assam Bn NCC (SW)
            </Link>
          </div>
        </div>

        <div className="unit-hero-banner">
          <div className="unit-hero-badge">{unit.wing}</div>
          <h1>{unit.name}</h1>
          <p className="unit-hero-sub">{unit.description}</p>
        </div>

        <div className="unit-info-grid">
          {/* Card 1: Command Demography */}
          <div className="unit-info-card">
            <h2>Command &amp; Administration</h2>
            <div className="info-entry">
              <span className="entry-label">Commanding Officer:</span>
              <span className="entry-value">{unit.co.rank} {unit.co.name}</span>
              <p className="entry-sub">{unit.co.role}</p>
            </div>
            <div className="info-entry">
              <span className="entry-label">Administrative Officer:</span>
              <span className="entry-value">{unit.ao.rank} {unit.ao.name}</span>
              <p className="entry-sub">{unit.ao.role}</p>
            </div>
            <div className="info-entry">
              <span className="entry-label">Caretaker Officer (University):</span>
              <span className="entry-value">{unit.cto.name}</span>
              <p className="entry-sub">{unit.cto.designation} • {unit.cto.department}</p>
            </div>
          </div>

          {/* Card 2: Jurisdiction & Venue */}
          <div className="unit-info-card">
            <h2>Headquarters &amp; Training Venue</h2>
            <div className="info-entry">
              <span className="entry-label">Group Headquarters:</span>
              <span className="entry-value">{unit.hq}</span>
            </div>
            <div className="info-entry">
              <span className="entry-label">Directorate:</span>
              <span className="entry-value">{unit.directorate}</span>
            </div>
            <div className="info-entry">
              <span className="entry-label">Parade Ground &amp; Venue:</span>
              <span className="entry-value">{unit.paradeVenue}</span>
            </div>
            <div className="info-entry">
              <span className="entry-label">Key Highlights:</span>
              <ul className="unit-highlights-list">
                {unit.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

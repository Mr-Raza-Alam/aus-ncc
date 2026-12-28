import { useParams, useNavigate } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import Footer from '../../components/Footer/Footer';
import { goBackOrFallback } from '../../shared/utils/navigation';
import './UnitDetailPage.css';

const UNIT_DETAILS = {
  '3AB': {
    code: '3AB',
    name: '3 Assam Bn NCC',
    wing: 'Senior Division (SD) & Senior Wing (SW) — Army Wing',
    hq: 'Silchar Group Headquarters',
    directorate: 'North Eastern Region (NER) Directorate, Shillong',
    location: 'War Museum, Assam University Silchar',
    co: {
      rank: 'Col',
      name: 'Commanding Officer, 3 Assam Bn NCC',
      role: 'Overall military training, arms supply, and battalion administration',
    },
    ao: {
      rank: 'Lt Col / Maj',
      name: 'Administrative Officer, 3 Assam Bn NCC',
      role: 'Logistical operations, accounts muster, and parade inspections',
    },
    cto: {
      name: 'Mr. Sangharsh Mishra',
      designation: 'Caretaker Officer (CTO) — Department of Law',
      department: 'Assam University Silchar',
      profileUrl:
        'https://www.aus.ac.in/law-department/wp-content/uploads/sites/14/2025/11/Sangharsh-Mishra-Bio-Data.pdf',
    },
    paradeSchedule: 'Thursday & Saturday • 06:00 AM Sharp',
    paradeVenue: 'War Museum Ground, Assam University, Silchar - 788011',
    description:
      '3 Assam Battalion NCC oversees Senior Division (SD) & Senior Wing (SW) Army Wing training at Assam University Silchar — covering drill discipline, weapon handling (.22 Rifle, 7.62mm SLR), map reading, field craft, and B/C Certificate preparation.',
    highlights: [
      'Weekly morning training parades held every Thursday & Saturday at 06:00 AM',
      'Minimum 75% parade attendance required for B & C Certificate examinations',
      'Regular delegations to CATC, Army Attachment, RDC, and EBSB National Camps',
    ],
  },
  '62AB': {
    code: '62AB',
    name: '62 Assam Bn NCC',
    wing: 'Senior Wing (SW) — Women Cadets Army Wing',
    hq: 'Silchar Group Headquarters',
    directorate: 'North Eastern Region (NER) Directorate, Shillong',
    location: 'War Museum, Assam University Silchar',
    co: {
      rank: 'Col',
      name: 'Commanding Officer, 62 Assam Bn NCC',
      role: 'Overall command, women cadet mentorship, and training oversight',
    },
    ao: {
      rank: 'Lt Col / Maj',
      name: 'Administrative Officer, 62 Assam Bn NCC',
      role: 'Equipment, uniform management, and battalion camp coordination',
    },
    cto: {
      name: 'Dr. Deepshikha Bhattacharjee',
      designation: 'Caretaker Officer (CTO) — Department of Law',
      department: 'Assam University Silchar',
      profileUrl:
        'https://www.aus.ac.in/law-department/wp-content/uploads/sites/14/2026/04/Deepshikha-B-CV-1.pdf',
    },
    paradeSchedule: 'Thursday & Saturday • 06:00 AM Sharp',
    paradeVenue: 'War Museum Ground, Assam University, Silchar - 788011',
    description:
      '62 Assam Bn NCC commands the dedicated Senior Wing (SW) Army Wing unit at Assam University, empowering female cadets through tactical self-defence, parade synchronisation, firing practice, and national leadership opportunities.',
    highlights: [
      'Weekly morning training parades held every Thursday & Saturday at 06:00 AM',
      'Minimum 75% parade attendance required for B & C Certificate examinations',
      'Nomination pathway for Republic Day Camp (RDC), Thal Sainik Camp (TSC) & ALC',
    ],
  },
};

export default function UnitDetailPage() {
  const { unitId } = useParams();
  const navigate = useNavigate();
  const unitKey = unitId ? unitId.toUpperCase() : '3AB';
  const unit = UNIT_DETAILS[unitKey] || UNIT_DETAILS['3AB'];

  return (
    <div className="unit-detail-page">
      <InstitutionalTopbar unit={unit.code} />

      <main className="unit-detail-main">
        <div className="container unit-detail-container">
          <div className="unit-nav-header">
            <button
              type="button"
              className="back-link"
              onClick={() => goBackOrFallback(navigate, '/')}
            >
              ← Back
            </button>
          </div>

          <header className="unit-plain-header">
            <span className="unit-hero-badge">{unit.wing}</span>
            <h1>{unit.name}</h1>
            <p className="unit-hero-sub">{unit.description}</p>
          </header>

          <hr className="page-divider" />

          <div className="unit-info-grid">
            {/* Section 1: Command & Administration */}
            <section className="unit-info-section">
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
                {unit.cto.profileUrl && (
                  <a
                    href={unit.cto.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="back-link"
                    style={{ marginTop: '6px', display: 'inline-block', fontSize: '0.82rem' }}
                  >
                    View Official CTO Profile →
                  </a>
                )}
              </div>
            </section>

            {/* Section 2: Jurisdiction & Venue */}
            <section className="unit-info-section">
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
                <span className="entry-label">Parade Schedule:</span>
                <span className="entry-value">{unit.paradeSchedule}</span>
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
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

import { useNavigate } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import Footer from '../../components/Footer/Footer';
import { goBackOrFallback } from '../../shared/utils/navigation';
import './LegalPage.css';

const LEGAL_SECTIONS = {
  privacy: {
    tag: 'PORTAL GOVERNANCE & DATA PROTECTION',
    title: 'Privacy & Policy',
    updated: 'Assam University Silchar • AUS-NCC Digital Portal',
    intro:
      'Outlines how personal records are protected (Privacy) and how data is officially used, communicated, and retained (Policy) across 3 Assam Bn NCC and 62 Assam Bn NCC.',
    parts: [
      {
        partTitle: 'Privacy',
        items: [
          {
            heading: '1. Information Collected',
            body: 'Only essential academic and NCC fields are collected: Full Name, Regimental Number or University Admission Number, Department, Date of Birth, Blood Group, Guardian Contact, verified Email Address, Parade Attendance, Trial/Test Marks, and Camp Nominations.',
          },
          {
            heading: '2. Role-Based Confidentiality',
            body: 'Student profiles are strictly role-restricted. Cadets and Applicants can view only their own records; Caretaker Officers (CTOs) and authorized Admins access unit administration records; Refreshment Vendors see only parade headcount/billing figures and never personal cadet details.',
          },
          {
            heading: '3. Security & Zero Third-Party Sharing',
            body: 'All passwords and 4-digit OTP tokens are cryptographically hashed. Cadet and candidate data is never sold, rented, or shared with external third-party advertisers.',
          },
        ],
      },
      {
        partTitle: 'Policy',
        items: [
          {
            heading: '1. Strictly Institutional Purpose',
            body: 'Collected records are used solely for Assam University NCC administration — transparent parade musters, B/C Certificate eligibility verification, camp and rank nominations, refreshment ledger auditing, and 3 & 62 Assam Bn HQ document forwarding.',
          },
          {
            heading: '2. Email & OTP Communication Policy',
            body: 'Registered emails are used strictly for registration/password-reset verification OTPs, Chest Number or welcome confirmations, and official NCC notifications — never promotional mailings.',
          },
          {
            heading: '3. Retention, Alumni Archiving & Corrections',
            body: 'Upon completing the 3-year NCC tenure (1 April annual transition cycle), graduated cadets transition into read-only Alumni records so historical certification remains verifiable. Cadets may request correction of profile typos through their CTO/Admin.',
          },
        ],
      },
    ],
  },
  terms: {
    tag: 'PORTAL GOVERNANCE & CONDUCT',
    title: 'Terms & Conditions',
    updated: 'Assam University Silchar • AUS-NCC Digital Portal',
    intro:
      'Governs portal usage rules (Terms) and institutional eligibility, order precedence, and disciplinary authority (Conditions) for AUS-NCC users.',
    parts: [
      {
        partTitle: 'Terms',
        items: [
          {
            heading: '1. Authentic Identity & Authorized Access',
            body: 'Portal accounts are strictly restricted to bonafide AUS-NCC cadets, approved 1st-year applicants, authorized Officers/SUOs, and registered refreshment vendors. Falsifying Regimental Numbers, Admission Numbers, or identity credentials is strictly prohibited.',
          },
          {
            heading: '2. Account Responsibility & Parade Integrity',
            body: 'Users must safeguard their login credentials and report unauthorized access immediately. Live parade attendance codes and session check-ins may only be marked when physically present on Assam University Parade Ground in prescribed turnout; proxy attendance is banned.',
          },
          {
            heading: '3. Proper Platform Conduct',
            body: 'Users must not interfere with portal security, upload oversized/invalid files, or submit fabricated camp/achievement claims.',
          },
        ],
      },
      {
        partTitle: 'Conditions',
        items: [
          {
            heading: '1. Certification, Camp & Selection Prerequisites',
            body: 'Eligibility for B & C Certificate exams and national camps remains subject to 75%+ minimum parade attendance, camp completion rules, and approval by the Commanding Officer and Caretaker Officers. Trial scores alone do not constitute automatic entitlement.',
          },
          {
            heading: '2. Precedence of Official Battalion Orders',
            body: 'While the AUS-NCC Portal streamlines digital transparency, official DG NCC portal records (nccauto.gov.in) and signed orders of 3 Assam Bn NCC & 62 Assam Bn NCC take final precedence in the event of any discrepancy.',
          },
          {
            heading: '3. Disciplinary & Suspension Condition',
            body: 'Violation of NCC discipline, proxy attendance, or portal misuse authorizes the Caretaker Officer / Lead Admin to suspend account privileges or disqualify selection candidature.',
          },
        ],
      },
    ],
  },
};

export default function LegalPage({ type = 'privacy' }) {
  const navigate = useNavigate();
  const doc = LEGAL_SECTIONS[type] || LEGAL_SECTIONS.privacy;

  return (
    <div className="legal-page">
      <InstitutionalTopbar unit="ALL" />

      <main className="legal-page-main">
        <div className="container legal-page-container">
          <div className="legal-nav-header">
            <button
              type="button"
              className="back-link"
              onClick={() => goBackOrFallback(navigate, '/')}
            >
              ← Back
            </button>
          </div>

          <header className="legal-plain-header">
            <span className="legal-tag">{doc.tag}</span>
            <h1>{doc.title}</h1>
            <p className="legal-intro">{doc.intro}</p>
            <span className="legal-meta">{doc.updated}</span>
          </header>

          <hr className="legal-divider" />

          <div className="legal-parts-wrapper">
            {doc.parts.map((part, pIdx) => (
              <div key={pIdx} className="legal-part-group">
                <h2 className="legal-part-heading">{part.partTitle}</h2>
                <div className="legal-plain-list">
                  {part.items.map((section, idx) => (
                    <section key={idx} className="legal-section-block">
                      <h3>{section.heading}</h3>
                      <p>{section.body}</p>
                    </section>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

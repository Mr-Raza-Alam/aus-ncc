import { Link } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import Footer from '../../components/Footer/Footer';
import './QuickLinksPage.css';

const LINK_CATEGORIES = [
  {
    category: 'Official NCC & Armed Forces Headquarters',
    links: [
      { name: 'Directorate General NCC (DG NCC)', url: 'https://indiancc.nic.in', desc: 'Apex headquarters of National Cadet Corps, Ministry of Defence' },
      { name: 'NCC NER Directorate (North Eastern Region)', url: 'https://indiancc.nic.in', desc: 'Regional Directorate governing Assam, Meghalaya, Manipur, Nagaland, Tripura, Mizoram & Arunachal Pradesh' },
      { name: 'Indian Army Official Portal', url: 'https://indianarmy.nic.in', desc: 'Official gateway to the land component of Indian Armed Forces' },
      { name: 'Join Indian Army (Recruitment)', url: 'https://joinindianarmy.nic.in', desc: 'Official portal for officer and soldier entries (SSB, CDS, NCC Special Entry)' },
    ],
  },
  {
    category: 'Defence Career, Commissioning & SSB',
    links: [
      { name: 'NCC Special Entry Scheme (Indian Army)', url: 'https://joinindianarmy.nic.in', desc: 'Direct SSB interview entry for NCC \'C\' certificate holders with minimum \'B\' grade' },
      { name: 'Services Selection Board (SSB) Gateway', url: 'https://joinindianarmy.nic.in', desc: 'Comprehensive guide and call-up information for 5-day SSB interviews' },
      { name: 'Union Public Service Commission (UPSC - CDS / NDA)', url: 'https://upsc.gov.in', desc: 'National examination authority for Combined Defence Services and NDA entries' },
    ],
  },
  {
    category: 'University & Academic Integration',
    links: [
      { name: 'Assam University Silchar (Official Portal)', url: 'http://www.aus.ac.in', desc: 'Central University establishing 3 & 62 Assam Bn NCC department' },
      { name: 'NCC as General Elective (NEP 2020 / UGC Credit Framework)', url: 'https://www.ugc.gov.in', desc: 'University Grants Commission framework for NCC academic credits' },
    ],
  },
];

export default function QuickLinksPage() {
  return (
    <div className="quick-links-page">
      <InstitutionalTopbar isLanding={false} />
      
      <main className="container quick-links-container">
        <div className="quick-links-header">
          <Link to="/" className="back-link">← Return to AUS-NCC Home</Link>
          <span className="quick-links-tag">OFFICIAL RESOURCE DIRECTORY</span>
          <h1>Official Organization &amp; Examination Links</h1>
          <p className="quick-links-desc">
            Direct authenticated external references to Ministry of Defence portals, DG NCC guidelines, 
            Direct SSB interview entries, and university accreditation authorities.
          </p>
        </div>

        <div className="quick-links-grid">
          {LINK_CATEGORIES.map((cat, idx) => (
            <div key={idx} className="quick-links-group">
              <h2 className="group-title">{cat.category}</h2>
              <div className="links-list">
                {cat.links.map((item, lIdx) => (
                  <a
                    key={lIdx}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="quick-link-card"
                  >
                    <div className="link-card-body">
                      <div className="link-name-row">
                        <span className="link-name">{item.name}</span>
                        <span className="link-ext-icon">↗</span>
                      </div>
                      <p className="link-desc">{item.desc}</p>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}

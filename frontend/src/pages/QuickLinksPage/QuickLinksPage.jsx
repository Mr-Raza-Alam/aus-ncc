import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import Footer from '../../components/Footer/Footer';
import { goBackOrFallback } from '../../shared/utils/navigation';
import './QuickLinksPage.css';

const LINK_CATEGORIES = [
  {
    id: 'headquarters',
    category: 'Official NCC & Armed Forces Headquarters',
    links: [
      {
        name: 'Directorate General NCC (DG NCC)',
        url: 'https://indiancc.nic.in',
        desc: 'Apex headquarters of National Cadet Corps, Ministry of Defence',
      },
      {
        name: 'DG NCC Online Enrollment Portal (nccauto)',
        url: 'https://nccauto.gov.in',
        desc: 'National digital enrollment, cadet registration & ID management portal',
      },
      {
        name: 'Indian Army Official Portal',
        url: 'https://indianarmy.nic.in',
        desc: 'Official gateway to the land component of Indian Armed Forces',
      },
      {
        name: 'Join Indian Army (Recruitment & SSB)',
        url: 'https://joinindianarmy.nic.in',
        desc: 'Official portal for officer and soldier entries (SSB, CDS, NCC Special Entry)',
      },
      {
        name: 'NCC NER Directorate Official X (@nccner)',
        url: 'https://x.com/nccner',
        desc: 'Official updates, camps, and achievements across North Eastern Region NCC units',
      },
    ],
  },
  {
    id: 'defence-career',
    category: 'Defence Career, Commissioning & SSB',
    links: [
      {
        name: 'NCC Special Entry Scheme (Indian Army)',
        url: 'https://joinindianarmy.nic.in',
        desc: "Direct SSB interview entry for NCC 'C' certificate holders with minimum 'B' grade",
      },
      {
        name: 'Union Public Service Commission (UPSC - CDS / NDA)',
        url: 'https://upsc.gov.in',
        desc: 'National examination authority for Combined Defence Services and NDA entries',
      },
      {
        name: 'Indian Air Force (AFCAT / NCC Entry)',
        url: 'https://afcat.cdac.in',
        desc: 'Officer commissioning portal for Air Force Flying & Ground Duty branches',
      },
      {
        name: 'Indian Navy Officer Entry',
        url: 'https://www.joinindiannavy.gov.in',
        desc: 'Naval Academy & Direct Officer recruitment portal',
      },
    ],
  },
  {
    id: 'sports',
    category: 'Sports & Athletic Career Pathways (State & National)',
    links: [
      {
        name: 'Directorate of Sports & Youth Welfare, Assam',
        url: 'https://dsyw.assam.gov.in/',
        desc: 'Assam state sports talent trials, coaching camps, athlete scholarships & state awards',
      },
      {
        name: 'Khelo India Portal (Ministry of Youth Affairs & Sports)',
        url: 'https://kheloindia.gov.in/',
        desc: 'Khelo India University & Youth Games, talent identification and athlete scholarship support',
      },
      {
        name: 'Sports Authority of India (SAI)',
        url: 'https://sportsauthorityofindia.nic.in/',
        desc: 'National coaching centers, NSNIS programmes & national/armed forces sports merit pathways',
      },
      {
        name: 'Commonwealth Games 2030 (Ahmedabad) — Shooting & Core Sports',
        url: 'https://newsonair.gov.in/shooting-archery-badminton-squash-and-wrestling-to-return-to-commonwealth-games-2030-in-ahmedabad/',
        desc: 'Shooting, Archery, Badminton, Squash & Wrestling return for CWG 2030 in India — key pathway for NCC marksmen & athletes',
      },
    ],
  },
  {
    id: 'university',
    category: 'University & Academic Integration',
    links: [
      {
        name: 'Assam University Silchar (Official Portal)',
        url: 'https://www.aus.ac.in',
        desc: 'Central University establishing 3 & 62 Assam Bn NCC department',
      },
      {
        name: 'NCC as General Elective (NEP 2020 / UGC Credit Framework)',
        url: 'https://www.ugc.gov.in',
        desc: 'University Grants Commission framework for NCC academic credits',
      },
    ],
  },
];

export default function QuickLinksPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.replace('#', ''));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      window.scrollTo(0, 0);
    }
  }, [hash]);

  return (
    <div className="quick-links-page">
      <InstitutionalTopbar unit="ALL" />

      <main className="quick-links-main">
        <div className="container quick-links-container">
          <div className="quick-links-header">
            <button
              type="button"
              className="back-link"
              onClick={() => goBackOrFallback(navigate, '/')}
            >
              ← Back
            </button>
            <span className="quick-links-tag">OFFICIAL RESOURCE DIRECTORY</span>
            <h1>Official Organization, Defence &amp; Sports Links</h1>
            <p className="quick-links-desc">
              Authenticated external references for Ministry of Defence portals, DG NCC guidelines,
              SSB career entries, state/national sports avenues, and university academic credits.
            </p>
          </div>

          <hr className="quick-links-top-divider" />

          <div className="quick-links-plain-sections">
            {LINK_CATEGORIES.map((cat) => (
              <section key={cat.id} id={cat.id} className="quick-links-group">
                <h2 className="group-title">{cat.category}</h2>
                <ul className="links-list">
                  {cat.links.map((item, lIdx) => (
                    <li key={lIdx} className="quick-link-row">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="quick-link-anchor"
                      >
                        <div className="link-row-text">
                          <span className="link-name">{item.name}</span>
                          <p className="link-desc">{item.desc}</p>
                        </div>
                        <span className="link-ext-icon" aria-hidden="true">↗</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

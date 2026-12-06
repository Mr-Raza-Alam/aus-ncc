import React from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import './CadetHomeDashboardView.css';

export default function CadetHomeDashboardView() {
  const { user } = useAuth();
  const cadetName = user?.name || 'Cadet';
  const rank = user?.rank || 'Cadet';

  return (
    <div className="cadet-home-container">
      {/* ── 1. Welcome Salutation (Clean, institutional, zero redundant badges) ── */}
      <div className="cadet-salutation-card">
        <h1 className="cadet-salutation-title">
          Jai Hind, <span className="highlight-rank">{rank}</span> {cadetName}
        </h1>
        <p className="cadet-salutation-motto">
          Unity and Discipline &bull; एकता और अनुशासन
        </p>
      </div>

      {/* ── 2. Upcoming Class ─────────────────────────────────── */}
      <section className="cadet-home-section">
        <h2 className="section-title">Upcoming Class</h2>
        <div className="upcoming-class-card">
          <div className="upcoming-class-grid">
            <div className="upcoming-info-item">
              <span className="info-label">Fall-In Time</span>
              <span className="info-value highlight-gold">Thursday, 06:00 AM Sharp</span>
            </div>
            <div className="upcoming-info-item">
              <span className="info-label">Venue</span>
              <span className="info-value">War Museum Ground</span>
            </div>
            <div className="upcoming-info-item">
              <span className="info-label">Training Focus</span>
              <span className="info-value">Squad Drill &amp; Map Reading</span>
            </div>
            <div className="upcoming-info-item">
              <span className="info-label">Dress Code</span>
              <span className="info-value">Regular PT Attire (Track-Suit &amp; Beret)</span>
            </div>
          </div>
          <div className="upcoming-class-notice">
            <span className="notice-badge">Order</span>
            <span>All cadets must report 10 minutes prior (05:50 AM) for preliminary turnout inspection and GPS muster.</span>
          </div>
        </div>
      </section>

      {/* ── 3. Class Routine ──────────────────────────────────── */}
      <section className="cadet-home-section">
        <h2 className="section-title">Class Routine</h2>
        <div className="routine-card">
          <div className="routine-table-responsive">
            <table className="routine-table">
              <thead>
                <tr>
                  <th>Time Slot</th>
                  <th>Drill &amp; Training Activity</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="time-cell">06:00 AM &ndash; 06:45 AM</td>
                  <td><strong>Fall-in, Morning PT &amp; Digital Muster</strong> &mdash; Warm-up exercises, stamina running, and geo-verified attendance.</td>
                  <td>Parade Ground</td>
                </tr>
                <tr>
                  <td className="time-cell">06:45 AM &ndash; 08:15 AM</td>
                  <td><strong>Squad Drill &amp; Foot Movements</strong> &mdash; March past, squad synchronisation, turns, salutes, and arms inspection.</td>
                  <td>War Museum Arena</td>
                </tr>
                <tr>
                  <td className="time-cell">08:15 AM &ndash; 09:00 AM</td>
                  <td><strong>Military Subject Theory Class</strong> &mdash; Map Reading, Weapon Training basics, Field Craft &amp; Battle Craft lectures.</td>
                  <td>Training Hall</td>
                </tr>
                <tr>
                  <td className="time-cell">09:00 AM &ndash; 09:30 AM</td>
                  <td><strong>Nutritional Refreshment &amp; Mentorship</strong> &mdash; Supervised breakfast packets distribution and senior-cadet interaction.</td>
                  <td>Refreshment Point</td>
                </tr>
                <tr>
                  <td className="time-cell">09:30 AM &ndash; 10:00 AM</td>
                  <td><strong>Debriefing, Battalion Orders &amp; Dismissal</strong> &mdash; CTO address, camp circular updates, and official fall-out.</td>
                  <td>Parade Ground</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── 4. NCC Song (A-4 Sheet Format) ───────────────────── */}
      <section className="cadet-home-section">
        <h2 className="section-title">NCC Song</h2>
        <div className="ncc-song-sheet-wrapper">
          <div className="ncc-song-a4-sheet">
            <div className="a4-sheet-header">
              <span className="a4-header-top">NATIONAL CADET CORPS ANTHEM</span>
              <h3 className="a4-header-title">हम सब भारतीय हैं</h3>
              <span className="a4-header-sub">Official NCC Song &bull; Mandatory for all parades and ceremonial events</span>
              <div className="a4-header-divider" />
            </div>

            <div className="a4-lyrics-content">
              <div className="lyrics-stanza chorus">
                <p>हम सब भारतीय हैं, हम सब भारतीय हैं।</p>
                <p>अपनी मंज़िल एक है, हा हा हा एक है, हो हो हो एक है,</p>
                <p>हम सब भारतीय हैं।</p>
              </div>

              <div className="lyrics-stanza">
                <p>कश्मीर की धरती रानी है, सरताज हिमालय है,</p>
                <p>सदियों से हमने इसको अपने खून से सींचा है।</p>
                <p>देश की रक्षा की खातिर हम शमशीर उठा लेंगे,</p>
                <p>हम शमशीर उठा लेंगे।</p>
              </div>

              <div className="lyrics-stanza chorus">
                <p>बिखरे बिखरे तारे हैं हम, लेकिन झिलमिल एक हैं,</p>
                <p>हा हा हा एक हैं, हो हो हो एक हैं,</p>
                <p>हम सब भारतीय हैं।</p>
              </div>

              <div className="lyrics-stanza">
                <p>मंदिर, मस्जिद, गिरजाघरों में बांटे हैं भगवान को,</p>
                <p>लेकिन हमने दिल को एक रखा, हर इंसान को।</p>
                <p>नेक हैं हम, नेक हैं हम,</p>
                <p>हम सब भारतीय हैं, हम सब भारतीय हैं।</p>
              </div>
            </div>

            <div className="a4-sheet-footer">
              <span>National Cadet Corps &bull; Unity and Discipline &bull; एकता और अनुशासन</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Dress & Turnout ─────────────────────────────────── */}
      <section className="cadet-home-section">
        <h2 className="section-title">Dress &amp; Turnout</h2>
        <div className="turnout-cards-grid">
          {/* Attire 1: Regular PT */}
          <div className="turnout-card">
            <div className="turnout-card-header pt-header">
              <h3>Regular PT Attire</h3>
              <span className="turnout-tag">Weekly Physical Conditioning</span>
            </div>
            <div className="turnout-card-body">
              <ul className="turnout-items-list">
                <li>Institutional Navy Track-Suit (Ironed)</li>
                <li>Clean White / Black Sports Running Shoes</li>
                <li>Navy Blue Beret with Official NCC Crest</li>
                <li>Standard NCC Web Belt</li>
              </ul>
              <p className="turnout-occasion"><strong>Occasion:</strong> Morning stamina runs, physical conditioning drills, and obstacle negotiation training.</p>
            </div>
          </div>

          {/* Attire 2: Khaki Drill Uniform */}
          <div className="turnout-card">
            <div className="turnout-card-header drill-header">
              <h3>Khaki Drill Uniform</h3>
              <span className="turnout-tag">Standard Parade Turnout</span>
            </div>
            <div className="turnout-card-body">
              <ul className="turnout-items-list">
                <li>Ironed Khaki Shirt &amp; Trousers (Regulation Fit)</li>
                <li>Blue Beret with NCC Crest &amp; Unit Hackle</li>
                <li>Official Name Plate pinned on right chest</li>
                <li>Black Leather Belt with polished NCC Brass Buckle</li>
                <li>Black DMS Boots (Mirror Polished with black laces)</li>
              </ul>
              <p className="turnout-occasion"><strong>Occasion:</strong> Weapon handling, formal inspection roll-calls, battalion drills, and theory lectures.</p>
            </div>
          </div>

          {/* Attire 3: Ceremonial Turnout */}
          <div className="turnout-card">
            <div className="turnout-card-header ceremonial-header">
              <h3>Ceremonial Turnout</h3>
              <span className="turnout-tag">Guard of Honour &amp; VIP Events</span>
            </div>
            <div className="turnout-card-body">
              <ul className="turnout-items-list">
                <li>Full Khaki Drill Uniform with sharp center crease</li>
                <li>Authorized Red Scarf &amp; White Cross Web Belt</li>
                <li>White Drill Gloves &amp; Red Hackle</li>
                <li>Authorized Cadet Rank Chevrons on sleeves</li>
                <li>Mirror-shined DMS Boots &amp; Brass Badges</li>
              </ul>
              <p className="turnout-occasion"><strong>Occasion:</strong> Guard of Honour (GOH), Independence Day (15 Aug), Republic Day (26 Jan), and AU Foundation Day (21 Jan).</p>
            </div>
          </div>
        </div>

        <div className="turnout-inspection-box">
          <span className="inspection-title">Military Turnout Rule:</span>
          <span>Clean shave, regulated military haircut, trimmed nails, ironed uniform, and polished footwear are strictly inspected at 06:00 AM fall-in. Incomplete turnout invites dismissal from drill.</span>
        </div>
      </section>
    </div>
  );
}

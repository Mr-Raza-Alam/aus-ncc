/**
 * backend/seeds/seed-gallery.js
 *
 * 1. Uploads existing images from frontend/public/glimpses/ to Cloudflare R2
 *    under site-assets/glimpses/<filename>
 * 2. Seeds gallery_glimpses (12), gallery_camps (6), and gallery_reviews (8)
 *    using their live R2 public URLs (idempotent — skips if collection already has data).
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const { uploadFile, getPublicUrl } = require('../shared/storage');
const { GalleryGlimpse, GalleryCamp, GalleryReview } = require('../modules/gallery/gallery.model');

const GLIMPSES_DIR = path.resolve(__dirname, '..', '..', 'frontend', 'public', 'glimpses');

const SEED_GLIMPSES = [
  { file: 'g15.jpeg', title: 'International Yoga Day' },
  { file: 'g17.jpeg', title: 'Guard of Honour (21 Jan 2024)' },
  { file: 'g18.jpeg', title: 'Sports: Tug of War' },
  { file: 'g3.jpeg', title: '26 Jan 2026' },
  { file: 'g4.jpeg', title: '21 Jan 2026' },
  { file: 'g19.jpeg', title: 'SSB Guidance Briefing' },
  { file: 'g1.jpeg', title: '15 Aug 2026' },
  { file: 'g2.jpeg', title: '15 Aug 2026' },
  { file: 'g10.jpeg', title: '26 Jan 2026' },
  { file: 'g14.jpeg', title: 'Rank Ceremony' },
  { file: 'g13.jpeg', title: 'Contingent (15 Aug 2026)' },
  { file: 'ncc_pic12.jpeg', title: 'Firing Practice' },
];

const SEED_CAMPS = [
  {
    slug: 'rdc',
    title: 'Republic Day Camp (RDC)',
    subtitle: 'Apex National Camp • New Delhi',
    badge: 'National Pride',
    desc: 'The pinnacle of NCC training held in New Delhi every January. Cadets compete for Prime Minister’s Rally, Kartavya Path March, and Youth Exchange Programme (YEP) selection.',
    purpose: 'Showcasing drill synchronisation, ceremonial guards for national dignitaries, and cultural heritage on Kartavya Path.',
    benefits: 'Direct edge in SSB Interviews, opportunity to represent India abroad via YEP, and Prime Minister banner recognition.',
    coverFile: 'ncc_pic2.jpeg',
    galleryFiles: ['ncc_pic2.jpeg', 'ncc_pic1.jpeg'],
  },
  {
    slug: 'tsc',
    title: 'Thal Sainik Camp (TSC)',
    subtitle: 'Tactical Army Training • New Delhi',
    badge: 'Combat Skills',
    desc: 'Rigorous competition in obstacle crossing, map reading, judging distance, firing (.22 Deliberate & Snap), and tent pitching representing the Directorate.',
    purpose: 'Fostering ground combat competence, obstacle negotiation, field craft, and marksmanship under simulated tactical conditions.',
    benefits: 'Specialist grading in firing & field craft, preferred consideration for Army attachment, and national medals.',
    coverFile: 'g9.jpeg',
    galleryFiles: ['g9.jpeg', 'g11.jpeg'],
  },
  {
    slug: 'alc',
    title: 'Advance Leadership Camp (ALC)',
    subtitle: 'Personality & SSB Prep',
    badge: 'Leadership',
    desc: 'Fosters officer-like qualities (OLQs), public speaking, group discussions, and psychological testing tailored for Services Selection Board clearance.',
    purpose: 'Intensive grooming in psychological batteries (TAT, WAT, SRT), group planning exercises (GPE), and commanding drill squads.',
    benefits: 'Comprehensive preparation for clearing SSB interviews for CDS, NDA, and NCC Special Entry Scheme.',
    coverFile: 'g6.jpeg',
    galleryFiles: ['g6.jpeg', 'ncc_pic12.jpeg'],
  },
  {
    slug: 'attachment',
    title: 'IMA / OTA Attachment Camp',
    subtitle: 'Military Academy Immersion',
    badge: 'Army Life',
    desc: 'Live alongside gentleman cadets and regular Army regiments for 10-15 days to experience active operational routines, weaponry, and mess traditions.',
    purpose: 'Exposing senior division cadets to actual pre-commission military training regimes and advanced combat simulators.',
    benefits: 'Firsthand insight into officer training academies, military discipline, and career pathways in the Armed Forces.',
    coverFile: 'ncc_pic10.jpeg',
    galleryFiles: ['ncc_pic10.jpeg', 'g10.jpeg'],
  },
  {
    slug: 'parajump',
    title: 'Paragliding & Para Jumping',
    subtitle: 'PTS Agra • Airborne Qualification',
    badge: 'Adventure High',
    desc: 'Prestigious training at the Paratroopers Training School (PTS), Agra. Cadets complete 5 live parachute jumps to earn coveted Indian Army Para Wings.',
    purpose: 'Building extreme mental resilience, fearlessness, parachute flight handling, and emergency landing techniques.',
    benefits: 'Award of authorized Parachute Jump Wings badge worn on NCC drill uniform and supreme confidence.',
    coverFile: 'g12.jpeg',
    galleryFiles: ['g12.jpeg', 'g13.jpeg'],
  },
  {
    slug: 'trekking',
    title: 'Trekking & Mountaineering Camp',
    subtitle: 'Himalayan & River Expedition',
    badge: 'Expedition',
    desc: 'Expeditions across Himalayan terrains and basic/advanced mountaineering courses at premier institutes (HMI Darjeeling, NIM Uttarkashi).',
    purpose: 'Endurance marches, survival in high-altitude environments, rock climbing, and river crossing maneuvers.',
    benefits: 'Mountaineering certification recognized by national federations and high-altitude physical endurance.',
    coverFile: 'ncc_pic4.jpeg',
    galleryFiles: ['ncc_pic4.jpeg', 'ncc_pic11.jpeg'],
  },
];

const SEED_REVIEWS = [
  {
    name: 'SUO Bikram Debnath',
    rank: 'Senior Under Officer',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2024-25',
    camp: 'RDC Attendee 2024',
    comment: 'The portal brought 100% transparency to our parade muster. Tracking my drill percentage and camp eligibility from my phone gave me immense clarity before my C Certificate exam.',
  },
  {
    name: 'JUO Ananya Sharma',
    rank: 'Junior Under Officer',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2025-26',
    camp: 'TSC Firing Silver Medalist',
    comment: 'NCC transformed my confidence and public presence. The AUS-NCC digital setup ensures every female cadet receives official notifications and camp nominations seamlessly.',
  },
  {
    name: 'Sgt. Rohit Paul',
    rank: 'Sergeant',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2025-26',
    camp: 'Army Attachment (Assam Regt)',
    comment: 'Morning PT followed by squad drill taught me time discipline. The online training resources and PYQs in the portal helped me prepare thoroughly for the B exam.',
  },
  {
    name: 'Cdt. Priya Das',
    rank: 'Cadet',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2026-27',
    camp: 'CATC Gold in Obstacle Course',
    comment: 'Joining 62 Assam Bn NCC at Assam University was the best decision of my college life. The camaraderie, refreshment sessions, and parades create lifelong bonds.',
  },
  {
    name: 'CPL Arnab Chakraborty',
    rank: 'Corporal',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2025-26',
    camp: 'EBSB National Integration',
    comment: 'Centralized camp notices and transparent merit nominations removed all confusion. Every cadet knows the selection criteria well before reporting day.',
  },
  {
    name: 'LCPL Sneha Roy',
    rank: 'Lance Corporal',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2025-26',
    camp: 'ALC Guwahati',
    comment: 'From first-year trials with our Chest Number to tracking B-Cert study modules online, everything is organized in one clean institutional dashboard.',
  },
  {
    name: 'Cdt. Gaurav Kalita',
    rank: 'Cadet',
    unit: '3 Assam Bn NCC (SD)',
    year: 'Batch of 2026-27',
    camp: 'CATC Silchar',
    comment: 'Early 06:00 AM parades at War Museum Ground shaped my stamina and team spirit. Having instant access to mock tests makes B Certificate prep effortless.',
  },
  {
    name: 'Sgt. Poulomi Sen',
    rank: 'Sergeant',
    unit: '62 Assam Bn NCC (SW)',
    year: 'Batch of 2024-25',
    camp: 'Guard of Honour Lead',
    comment: 'Mentoring first-year SW cadets and coordinating Republic Day Guard of Honour rehearsals taught me leadership lessons no classroom textbook could offer.',
  },
];

async function uploadAssetsToR2() {
  if (!fs.existsSync(GLIMPSES_DIR)) {
    console.warn('[WARN] Local glimpses directory not found, skipping R2 upload.');
    return;
  }

  const files = fs.readdirSync(GLIMPSES_DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  let uploaded = 0;

  for (const file of files) {
    const filePath = path.join(GLIMPSES_DIR, file);
    const buffer = fs.readFileSync(filePath);
    const key = `site-assets/glimpses/${file}`;
    const ext = path.extname(file).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    await uploadFile(buffer, key, mime);
    uploaded++;
  }
  console.log(`[R2] Synced ${uploaded} image(s) to site-assets/glimpses/`);
}

async function seedGallery(shouldDisconnect = false) {
  if (mongoose.connection.readyState === 0) {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aus-ncc';
    await mongoose.connect(uri);
    console.log('[INFO] Connected to MongoDB for gallery seeding');
  }

  await uploadAssetsToR2();

  // Seed Glimpses only if empty
  const existingGlimpses = await GalleryGlimpse.countDocuments();
  if (existingGlimpses === 0) {
    await GalleryGlimpse.insertMany(
      SEED_GLIMPSES.map((g, idx) => {
        const r2Key = `site-assets/glimpses/${g.file}`;
        return {
          title: g.title,
          r2Key,
          fileUrl: getPublicUrl(r2Key),
          order: idx + 1,
          isVisible: true,
        };
      })
    );
    console.log(`[SEED] Inserted ${SEED_GLIMPSES.length} glimpse photos.`);
  } else {
    console.log(`[SEED] gallery_glimpses already has ${existingGlimpses} items (skipped).`);
  }

  // Seed Camps only if empty
  const existingCamps = await GalleryCamp.countDocuments();
  if (existingCamps === 0) {
    await GalleryCamp.insertMany(
      SEED_CAMPS.map((c, idx) => {
        const coverR2Key = `site-assets/glimpses/${c.coverFile}`;
        return {
          slug: c.slug,
          title: c.title,
          subtitle: c.subtitle,
          badge: c.badge,
          desc: c.desc,
          purpose: c.purpose,
          benefits: c.benefits,
          coverR2Key,
          coverUrl: getPublicUrl(coverR2Key),
          gallery: c.galleryFiles.map((f) => ({
            r2Key: `site-assets/glimpses/${f}`,
            fileUrl: getPublicUrl(`site-assets/glimpses/${f}`),
          })),
          socialLinks: { instagram: '', twitter: '' },
          order: idx + 1,
          isVisible: true,
        };
      })
    );
    console.log(`[SEED] Inserted ${SEED_CAMPS.length} camp cards.`);
  } else {
    console.log(`[SEED] gallery_camps already has ${existingCamps} items (skipped).`);
  }

  // Seed Reviews only if empty
  const existingReviews = await GalleryReview.countDocuments();
  if (existingReviews === 0) {
    await GalleryReview.insertMany(
      SEED_REVIEWS.map((r, idx) => ({
        ...r,
        status: 'featured',
        order: idx + 1,
      }))
    );
    console.log(`[SEED] Inserted ${SEED_REVIEWS.length} featured cadet reviews.`);
  } else {
    console.log(`[SEED] gallery_reviews already has ${existingReviews} items (skipped).`);
  }

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seedGallery(true).catch((err) => {
    console.error('[ERROR] Gallery seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seedGallery };

const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectDB } = require('../shared/db');
const Cadet = require('../modules/users/cadet.model');

/**
 * Clean 12-cadet seed for AUS-NCC Portal (official DG NCC no-slash format):
 *   - 3AB: 2 × 1st Year, 2 × 2nd Year, 2 × 3rd Year (6 cadets — SD & SW mixed)
 *   - 62AB: 2 × 1st Year, 2 × 2nd Year, 2 × 3rd Year (6 cadets — SW only)
 *
 * All records start unclaimed (`emailVerified: false`, `profileCompleted: false`, no email)
 * so you can test first-time Cadet Registration + Email OTP + Welcome Email for any year/unit.
 */
const SEED_CADETS = [
  // ── 3 Assam Bn NCC (3AB — SD & SW Mixed) ─────────────────────────────
  // 1st Year (2)
  { regimentalNo: 'AS2025SDA010501', name: 'Rohan Nath', rank: 'Cadet', year: 1, unit: '3AB', gender: 'SD' },
  { regimentalNo: 'AS2025SWA010502', name: 'Ananya Dey', rank: 'Cadet', year: 1, unit: '3AB', gender: 'SW' },
  // 2nd Year (2)
  { regimentalNo: 'AS2024SDA010587', name: 'Rahul Roy', rank: 'Cadet', year: 2, unit: '3AB', gender: 'SD' },
  { regimentalNo: 'AS2024SWA010588', name: 'Sneha Paul', rank: 'Cadet', year: 2, unit: '3AB', gender: 'SW' },
  // 3rd Year (2)
  { regimentalNo: 'AS2023SDA010586', name: 'Arjun Das', rank: 'Cadet', year: 3, unit: '3AB', gender: 'SD' },
  { regimentalNo: 'AS2023SWA010589', name: 'Meera Chakraborty', rank: 'Cadet', year: 3, unit: '3AB', gender: 'SW' },

  // ── 62 Assam Girls Bn NCC (62AB — SW Only) ───────────────────────────
  // 1st Year (2)
  { regimentalNo: 'AS2025SWA020501', name: 'Puja Saha', rank: 'Cadet', year: 1, unit: '62AB', gender: 'SW' },
  { regimentalNo: 'AS2025SWA020502', name: 'Ritu Barman', rank: 'Cadet', year: 1, unit: '62AB', gender: 'SW' },
  // 2nd Year (2)
  { regimentalNo: 'AS2024SWA020587', name: 'Priya Sharma', rank: 'Cadet', year: 2, unit: '62AB', gender: 'SW' },
  { regimentalNo: 'AS2024SWA020588', name: 'Kavita Biswas', rank: 'Cadet', year: 2, unit: '62AB', gender: 'SW' },
  // 3rd Year (2)
  { regimentalNo: 'AS2023SWA020586', name: 'Neha Choudhury', rank: 'Cadet', year: 3, unit: '62AB', gender: 'SW' },
  { regimentalNo: 'AS2023SWA020589', name: 'Tanvi Das', rank: 'Cadet', year: 3, unit: '62AB', gender: 'SW' },
];

async function seedCleanCadets() {
  await connectDB();

  // Clear all previous cadet records so only these 12 clean records remain
  const delRes = await Cadet.deleteMany({});
  console.log(`[SEED] Cleared ${delRes.deletedCount} old cadet record(s).`);

  for (const data of SEED_CADETS) {
    const created = await Cadet.create({
      ...data,
      roles: ['ncc-cdt'],
      status: 'active',
      password: 'Cadet@123', // hashed automatically by Cadet pre-save hook
      emailVerified: false,
      profileCompleted: false,
      mustChangePassword: true,
    });
    console.log(
      `[SEED] ${created.unit} | Yr ${created.year} | ${created.gender} | ${created.regimentalNo} | ${created.name} | Rank: ${created.rank}`
    );
  }

  // Ensure legacy unused `users` collection stays absent
  const collections = await mongoose.connection.db.listCollections({ name: 'users' }).toArray();
  if (collections.length > 0) {
    await mongoose.connection.db.dropCollection('users');
    console.log('[SEED] Dropped legacy unused `users` collection.');
  }

  console.log(`[SEED] Done! Exactly ${SEED_CADETS.length} clean cadet records are now in \`cadets\`.`);
  process.exit(0);
}

seedCleanCadets().catch((err) => {
  console.error('[SEED] Failed:', err.message);
  process.exit(1);
});

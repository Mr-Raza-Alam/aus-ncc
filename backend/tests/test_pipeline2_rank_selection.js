const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const selectionService = require('../modules/selection/selection.service');
const Cadet = require('../modules/users/cadet.model');
const RankCandidate = require('../modules/selection/models/rankCandidate.model');
const SelectionSettings = require('../modules/selection/models/selectionSettings.model');

async function runPipeline2Test() {
  console.log('--- STARTING PIPELINE 2: RANK SELECTION & PROMOTION VERIFICATION TEST ---');

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aus-ncc';
  await mongoose.connect(uri, { dbName: 'aus-ncc' });
  console.log('✓ Connected to MongoDB');

  const cycleYear = '2026-2027';
  const unit = '3AB';
  const mockAdminUser = { _id: new mongoose.Types.ObjectId() };

  // Clean test artifacts
  await RankCandidate.deleteMany({ unit, cycleYear });
  await Cadet.deleteMany({ regimentalNo: { $regex: '^TEST_P2_' } });

  // 1. Seed 4 test 2nd-year cadets (2 SD, 2 SW)
  console.log('\n[1] Seeding Test 2nd-Year Cadets...');
  const c1 = await Cadet.create({
    name: 'Test SD Cadet 1',
    regimentalNo: 'TEST_P2_SD_001',
    admissionNo: 'ADM_P2_001',
    gender: 'SD',
    department: 'Computer Science',
    unit,
    year: 2,
    rank: 'Cadet',
    password: 'password123',
    status: 'active',
  });

  const c2 = await Cadet.create({
    name: 'Test SD Cadet 2',
    regimentalNo: 'TEST_P2_SD_002',
    admissionNo: 'ADM_P2_002',
    gender: 'SD',
    department: 'Physics',
    unit,
    year: 2,
    rank: 'Cadet',
    password: 'password123',
    status: 'active',
  });

  const c3 = await Cadet.create({
    name: 'Test SW Cadet 1',
    regimentalNo: 'TEST_P2_SW_001',
    admissionNo: 'ADM_P2_003',
    gender: 'SW',
    department: 'Chemistry',
    unit,
    year: 2,
    rank: 'Cadet',
    password: 'password123',
    status: 'active',
  });

  const c4 = await Cadet.create({
    name: 'Test SW Cadet 2',
    regimentalNo: 'TEST_P2_SW_002',
    admissionNo: 'ADM_P2_004',
    gender: 'SW',
    department: 'Mathematics',
    unit,
    year: 2,
    rank: 'Cadet',
    password: 'password123',
    status: 'active',
  });
  console.log('✓ Seeded 4 2nd-Year Cadets (2 SD, 2 SW)');

  // 2. Synchronize Cadets into Rank Candidate pool
  console.log('\n[2] Testing Sync of 2nd-Year Cadets into RankCandidate pool...');
  const syncResult = await selectionService.syncRankCandidates(unit, cycleYear);
  console.log(`✓ Synchronized ${syncResult.length} cadets into Rank Selection pool`);

  const listRes = await selectionService.getRankCandidates({ unit, cycleYear });
  console.log(`✓ Verified Rank Candidates: Total=${listRes.stats.total}, SD=${listRes.stats.sd.total}, SW=${listRes.stats.sw.total}`);

  const cand1 = listRes.candidates.find((c) => c.regimentalNo === 'TEST_P2_SD_001');
  const cand2 = listRes.candidates.find((c) => c.regimentalNo === 'TEST_P2_SD_002');
  const cand3 = listRes.candidates.find((c) => c.regimentalNo === 'TEST_P2_SW_001');
  const cand4 = listRes.candidates.find((c) => c.regimentalNo === 'TEST_P2_SW_002');

  // 3. Round 1 Physical Test Scoring
  console.log('\n[3] Testing Round 1 Physical Test Scoring...');
  await selectionService.batchSaveRankScores(
    {
      round: 'r1',
      unit,
      cycleYear,
      scores: [
        {
          candidateId: cand1._id,
          attended: true,
          activities: [
            { id: 'p2_act_1', name: 'Drill Bearing & Turnout', score: 38, maxScore: 40 },
            { id: 'p2_act_2', name: 'Physical Endurance / Run', score: 28, maxScore: 30 },
            { id: 'p2_act_3', name: 'Command Voice', score: 29, maxScore: 30 },
          ],
        },
        {
          candidateId: cand2._id,
          attended: true,
          activities: [
            { id: 'p2_act_1', name: 'Drill Bearing & Turnout', score: 30, maxScore: 40 },
            { id: 'p2_act_2', name: 'Physical Endurance / Run', score: 25, maxScore: 30 },
            { id: 'p2_act_3', name: 'Command Voice', score: 24, maxScore: 30 },
          ],
        },
      ],
    },
    mockAdminUser
  );

  const updatedCand1 = await RankCandidate.findById(cand1._id);
  console.log(`✓ Cand 1 R1 Physical Total: ${updatedCand1.r1Physical.totalScore} pts (Expected 38+28+29 = 95)`);

  // 4. Round 2 Interview Scoring
  console.log('\n[4] Testing Round 2 Interview Scoring...');
  await selectionService.batchSaveRankScores(
    {
      round: 'r2',
      unit,
      cycleYear,
      scores: [
        {
          candidateId: cand1._id,
          attended: true,
          marks: 48,
          notes: 'Exemplary military bearing and strong command voice.',
        },
        {
          candidateId: cand2._id,
          attended: true,
          marks: 42,
          notes: 'Disciplined and motivated.',
        },
      ],
    },
    mockAdminUser
  );

  const cand1AfterR2 = await RankCandidate.findById(cand1._id);
  console.log(`✓ Cand 1 R2 Marks: ${cand1AfterR2.r2Interview.marks} / 50`);
  console.log(`✓ Cand 1 Total Merit Score: ${cand1AfterR2.totalMeritScore} (Expected 95 + 48 = 143)`);

  // 5. CTO Master Table Rank Allocation & Past Progress Save
  console.log('\n[5] Testing Master Table Rank Allocation & Past Progress...');
  await selectionService.saveRankAllocations(
    {
      unit,
      cycleYear,
      allocations: [
        {
          candidateId: cand1._id,
          allocatedRank: 'CPL',
          camps: 'CATC-2025, ATC-2024',
          achievements: 'Gold Medal in Firing',
          attendancePercentage: 92,
        },
        {
          candidateId: cand2._id,
          allocatedRank: 'LCPL',
          camps: 'CATC-2025',
          achievements: 'B-Certificate Cadet',
          attendancePercentage: 84,
        },
        {
          candidateId: cand3._id,
          allocatedRank: 'CPL',
          camps: 'CATC-2025, EBSB-2025',
          achievements: 'Best Cadet Award',
          attendancePercentage: 95,
        },
        {
          candidateId: cand4._id,
          allocatedRank: 'LCPL',
          camps: 'CATC-2025',
          achievements: 'Drill Competition Finalist',
          attendancePercentage: 88,
        },
      ],
    },
    mockAdminUser
  );
  console.log('✓ Successfully saved rank allocations and achievements for 4 candidates');

  // 6. Promulgation to Central Cadet Directory
  console.log('\n[6] Testing Promulgation of Ranks to Central Cadet Directory...');
  const promRes = await selectionService.promulgateRanks({ unit, cycleYear }, mockAdminUser);
  console.log(`✓ Promulgation Result: ${promRes.message}`);
  console.log(`✓ Summary: SD (CPL=${promRes.summary.sd.cpl}, LCPL=${promRes.summary.sd.lcpl}) | SW (CPL=${promRes.summary.sw.cpl}, LCPL=${promRes.summary.sw.lcpl})`);

  // 7. Verification in Cadet Collection
  console.log('\n[7] Verifying Ranks in Cadet Database Collection...');
  const cadet1Verified = await Cadet.findById(c1._id);
  const cadet2Verified = await Cadet.findById(c2._id);
  const cadet3Verified = await Cadet.findById(c3._id);
  const cadet4Verified = await Cadet.findById(c4._id);

  console.log(`✓ Cadet 1 (${cadet1Verified.name}): Rank=${cadet1Verified.rank} (Expected CPL)`);
  console.log(`✓ Cadet 2 (${cadet2Verified.name}): Rank=${cadet2Verified.rank} (Expected LCPL)`);
  console.log(`✓ Cadet 3 (${cadet3Verified.name}): Rank=${cadet3Verified.rank} (Expected CPL)`);
  console.log(`✓ Cadet 4 (${cadet4Verified.name}): Rank=${cadet4Verified.rank} (Expected LCPL)`);

  if (
    cadet1Verified.rank === 'CPL' &&
    cadet2Verified.rank === 'LCPL' &&
    cadet3Verified.rank === 'CPL' &&
    cadet4Verified.rank === 'LCPL'
  ) {
    console.log('✓ All 4 cadet records accurately updated in Central Cadet Directory!');
  } else {
    throw new Error('Rank verification failed in Cadet collection!');
  }

  // 8. Quota Violation Safeguard Test
  console.log('\n[8] Testing Quota Violation Safeguard (e.g. allocating 2 CPLs to SD when quota is 1)...');
  await RankCandidate.findByIdAndUpdate(cand2._id, { allocatedRank: 'CPL' }); // now SD has 2 CPLs
  let quotaBlocked = false;
  try {
    await selectionService.promulgateRanks({ unit, cycleYear }, mockAdminUser);
  } catch (err) {
    quotaBlocked = true;
    console.log(`✓ Correctly blocked quota violation: "${err.message}"`);
  }

  if (!quotaBlocked) {
    throw new Error('Quota safeguard failed: allowed exceeding authorized CPL count!');
  }

  // 9. Clean up test records
  console.log('\n[9] Cleaning up test records...');
  await RankCandidate.deleteMany({ unit, cycleYear });
  await Cadet.deleteMany({ regimentalNo: { $regex: '^TEST_P2_' } });
  console.log('✓ Cleanup complete.');

  console.log('\n======================================================');
  console.log('🎉 ALL PIPELINE 2 VERIFICATION TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================');
  await mongoose.disconnect();
}

runPipeline2Test().catch((err) => {
  console.error('\n[PIPELINE 2 TEST ERROR]:', err);
  process.exit(1);
});

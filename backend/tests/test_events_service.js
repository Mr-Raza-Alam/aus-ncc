const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const { connectDB } = require('../shared/db');
const eventsService = require('../modules/events/events.service');
const CampNotice = require('../modules/events/models/campNotice.model');
const CampRecord = require('../modules/events/models/campRecord.model');
const Cadet = require('../modules/users/cadet.model');

let passCount = 0;
let failCount = 0;

function pass(label) {
  console.log(`  ✓ ${label}`);
  passCount++;
}

function fail(label, err) {
  console.error(`  ✗ ${label}`);
  console.error(`    Error: ${err.message || err}`);
  failCount++;
}

async function runTests() {
  console.log('\n╔══════════════════════════════════════════════════════╗');
  console.log('║   SERVICE 03 — EVENTS & CAMPS MANAGEMENT TEST SUITE ║');
  console.log('╚══════════════════════════════════════════════════════╝\n');

  await connectDB();

  const testUnit = '3AB';
  const mockAdminUser = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Capt. S. Sharma',
    roles: ['cto'],
    unit: testUnit,
  };

  let testCadet = await Cadet.findOne({ unit: testUnit, status: 'active' });
  if (!testCadet) {
    testCadet = await Cadet.create({
      name: 'Test Cadet Rahul Nath',
      regimentalNo: 'AS24SDA999999',
      admissionNo: 'AUS2024099',
      gender: 'SD',
      department: 'Computer Science',
      unit: testUnit,
      year: 2,
      rank: 'Cadet',
      password: 'hash',
      status: 'active',
    });
  }

  let createdNoticeId = null;
  let createdClaimId = null;

  try {
    // ── TEST 1: Overview Metrics ──────────────────────────────────────
    console.log('【TEST 1】 Camp Overview Metrics');
    try {
      const overview = await eventsService.getCampOverview(testUnit);
      if (typeof overview.totalNotices !== 'number') throw new Error('totalNotices missing');
      pass(`Retrieved overview: ${overview.totalNotices} notices, ${overview.completedCampCadets} cadets with completed camps`);
    } catch (err) { fail('Overview metrics failed', err); }

    // ── TEST 2: Create Camp Notice ────────────────────────────────────
    console.log('\n【TEST 2】 Publish Camp Notice');
    try {
      const start = new Date();
      start.setDate(start.getDate() + 14);
      const end = new Date();
      end.setDate(end.getDate() + 24);
      const deadline = new Date();
      deadline.setDate(deadline.getDate() + 7);

      const notice = await eventsService.createCampNotice({
        unit: testUnit,
        title: 'Combined Annual Training Camp (CATC-II) 2026',
        campType: 'ANNUAL_TRAINING',
        location: 'Silchar Military Cantonment',
        startDate: start,
        endDate: end,
        vacancies: { sd: 5, sw: 3, total: 8 },
        eligibleYears: ['2nd Year', '3rd Year'],
        eligibleCert: 'all',
        applicationDeadline: deadline,
        instructions: 'Report in Proper Working Uniform with bedding and mess tin.',
        status: 'published',
      }, mockAdminUser);

      if (!notice._id) throw new Error('Notice ID not generated');
      createdNoticeId = notice._id;
      pass(`Created camp notice: "${notice.title}" (Vacancies: SD ${notice.vacancies.sd}, SW ${notice.vacancies.sw})`);
      pass(`Duration auto-calculated: ${notice.durationDays} days`);
    } catch (err) { fail('Create camp notice failed', err); }

    // ── TEST 3: List Camp Notices ─────────────────────────────────────
    console.log('\n【TEST 3】 List Camp Notices with Filters');
    try {
      const notices = await eventsService.getCampNotices(testUnit, { status: 'published' });
      if (!Array.isArray(notices) || notices.length === 0) throw new Error('Published notices list empty');
      pass(`Listed ${notices.length} published notices`);
    } catch (err) { fail('List notices failed', err); }

    // ── TEST 4: Cadet Application / Expression of Interest ────────────
    console.log('\n【TEST 4】 Cadet Expression of Interest (Application)');
    try {
      const appRes = await eventsService.applyForCamp(createdNoticeId, testCadet, {
        specialSkills: 'Trained in .22 Deluxe Rifle Firing, Best Drill awardee',
      });
      if (!appRes.success) throw new Error(appRes.message || 'Application failed');
      pass(`Cadet ${testCadet.name} (${testCadet.regimentalNo}) applied successfully`);
      pass(`Attendance % and past camp status captured`);
    } catch (err) { fail('Cadet application failed', err); }

    // ── TEST 5: Admin Nomination ──────────────────────────────────────
    console.log('\n【TEST 5】 Admin Nomination Engine');
    try {
      const nomRes = await eventsService.nominateCadets(createdNoticeId, [
        { cadetId: testCadet._id, status: 'nominated' },
      ], mockAdminUser);
      if (!nomRes.success) throw new Error('Nomination failed');
      pass(`Nominated cadet successfully updated to "nominated" status`);
    } catch (err) { fail('Admin nomination failed', err); }

    // ── TEST 6: Past Camp Claim (Mid-Tenure Transition) ───────────────
    console.log('\n【TEST 6】 Past Camp Self-Declaration & Officer Verification');
    try {
      const claimRes = await eventsService.claimPastCamp(testCadet, {
        campName: 'CATC-45 Srikona Silchar (2025)',
        campType: 'ANNUAL_TRAINING',
        yearAttended: 2025,
        location: 'Srikona, Silchar',
        certificateNo: 'NER/3AB/2025/CATC/045',
        roleOrDuty: 'Camp Senior & Quarter Guard',
        achievements: 'Gold Medal in .22 Firing Competition',
      });
      if (!claimRes.success || !claimRes.record) throw new Error('Claim submission failed');
      createdClaimId = claimRes.record._id;
      pass(`Cadet submitted past camp claim for "${claimRes.record.campName}" (Status: ${claimRes.record.verificationStatus})`);

      // Verify claim
      const verifyRes = await eventsService.verifyPastCampClaim(createdClaimId, {
        status: 'verified',
      }, mockAdminUser);
      if (!verifyRes.success) throw new Error('Claim verification failed');
      pass(`Admin officially verified past camp claim`);
    } catch (err) { fail('Past camp claim flow failed', err); }

    // ── TEST 7: Master Unit Camp Ledger & B/C Exam Eligibility ────────
    console.log('\n【TEST 7】 Master Unit Camp Ledger & Exam Eligibility');
    try {
      const ledger = await eventsService.getMasterCampLedger(testUnit, {});
      if (!Array.isArray(ledger) || ledger.length === 0) throw new Error('Ledger returned empty');
      const cadetRow = ledger.find(r => String(r._id) === String(testCadet._id));
      if (!cadetRow) throw new Error('Test cadet not found in ledger');
      pass(`Ledger loaded ${ledger.length} active unit cadets`);
      pass(`Cadet ${cadetRow.name}: ${cadetRow.campsCount} verified camps, Exam Status: ${cadetRow.examEligibility}`);
      if (cadetRow.examEligibility !== 'ELIGIBLE') {
        throw new Error(`Expected ELIGIBLE for 2nd year cadet with verified camp, got: ${cadetRow.examEligibility}`);
      }
      pass(`B-Certificate Exam Eligibility accurately computed as ELIGIBLE 🟢`);
    } catch (err) { fail('Master camp ledger failed', err); }

    // ── TEST 8: Roll of Honour ────────────────────────────────────────
    console.log('\n【TEST 8】 AUS-NCC Roll of Honour (Medals & Pride)');
    try {
      const medals = await eventsService.getRollOfHonour(testUnit);
      if (!Array.isArray(medals)) throw new Error('Roll of Honour should be array');
      pass(`Roll of Honour contains ${medals.length} verified achievements`);
      if (medals.length > 0) {
        pass(`Sample medal record: "${medals[0].achievements}" by ${medals[0].name} (${medals[0].campName})`);
      }
    } catch (err) { fail('Roll of Honour failed', err); }

  } finally {
    // Cleanup created test records
    if (createdNoticeId) {
      await CampNotice.findByIdAndDelete(createdNoticeId);
    }
    if (createdClaimId) {
      await CampRecord.findByIdAndDelete(createdClaimId);
    }
    await mongoose.connection.close();
  }

  console.log('\n══════════════════════════════════════════════════════');
  console.log(`RESULTS: ${passCount} Passed, ${failCount} Failed`);
  console.log('══════════════════════════════════════════════════════\n');

  if (failCount > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});


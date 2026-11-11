const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const selectionService = require('../modules/selection/selection.service');
const Applicant = require('../modules/selection/models/applicant.model');
const Cadet = require('../modules/users/cadet.model');

async function runSelectionPipelineTest() {
  console.log('--- STARTING SELECTION PIPELINE 1 VERIFICATION TEST ---');

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aus-ncc';
  await mongoose.connect(uri, { dbName: 'aus-ncc' });
  console.log('✓ Connected to MongoDB');

  const cycleYear = '2026-2027';
  const unit = '3AB';

  // Clean any old test artifacts
  try {
    await Applicant.collection.dropIndex('cycleYear_1_unit_1_chestNo_1');
  } catch (e) {}
  await Applicant.syncIndexes();

  await Applicant.deleteMany({ admissionNo: { $in: ['TEST_ADM_001', 'TEST_ADM_002'] } });
  await Cadet.deleteMany({ regimentalNo: { $in: ['AS26SDA999001', 'AS26SWA999002'] } });

  // 1. Candidate Registration
  console.log('\n[1] Testing Candidate Registration...');
  const reg1 = await selectionService.registerApplicant({
    name: 'Arup Kumar Das',
    admissionNo: 'TEST_ADM_001',
    email: 'arup.test@aus.ac.in',
    department: 'Computer Science & Engineering',
    password: 'password123',
    confirmPassword: 'password123',
    unit,
    cycleYear,
  });
  console.log(`✓ Registered candidate 1: ${reg1.applicant.name} (Status: ${reg1.applicant.status})`);

  const reg2 = await selectionService.registerApplicant({
    name: 'Priyanka Sen',
    admissionNo: 'TEST_ADM_002',
    email: 'priyanka.test@aus.ac.in',
    department: 'Life Science & Bioinformatics',
    password: 'password123',
    confirmPassword: 'password123',
    unit,
    cycleYear,
  });
  console.log(`✓ Registered candidate 2: ${reg2.applicant.name} (Status: ${reg2.applicant.status})`);

  // 2. Candidate Onboarding (Gender -> Wing & Sequential Chest Number)
  console.log('\n[2] Testing Candidate Onboarding & Sequential Chest No Allocation...');
  const onb1 = await selectionService.completeOnboarding(reg1.applicant._id, {
    gender: 'M',
    dob: '2005-04-15',
    bloodGroup: 'B+',
    guardianPhone: '9876543210',
  });
  console.log(`✓ Candidate 1 onboarded: Gender M -> Wing: ${onb1.wing}, Assigned Chest No: ${onb1.chestNo}`);
  if (!onb1.chestNo.startsWith('SD-')) throw new Error('Expected SD prefix for Male candidate');

  const onb2 = await selectionService.completeOnboarding(reg2.applicant._id, {
    gender: 'F',
    dob: '2006-08-22',
    bloodGroup: 'O+',
    guardianPhone: '9876543211',
  });
  console.log(`✓ Candidate 2 onboarded: Gender F -> Wing: ${onb2.wing}, Assigned Chest No: ${onb2.chestNo}`);
  if (!onb2.chestNo.startsWith('SW-')) throw new Error('Expected SW prefix for Female candidate');

  // 3. Single-Day Evaluation (Cutoff-Free)
  console.log('\n[3] Testing Cutoff-Free Single-Day Scoring (R1, R2, R3)...');
  await selectionService.saveApplicantRoundScore(reg1.applicant._id, {
    round: 'r1',
    scoreData: {
      runTime: '5m 32s',
      runScore: 30,
      pushups: 25,
      pushupsScore: 20,
      chinups: 8,
      chinupsScore: 15,
      situps: 35,
      situpsScore: 15,
    },
  });

  await selectionService.saveApplicantRoundScore(reg1.applicant._id, {
    round: 'r2',
    scoreData: {
      marks: 42,
      maxMarks: 50,
      evaluatorNote: 'Exceptional general knowledge and NCC history',
    },
  });

  const evaluatedApp1 = await selectionService.saveApplicantRoundScore(reg1.applicant._id, {
    round: 'r3',
    scoreData: {
      marks: 45,
      maxMarks: 50,
      personalityBearing: 15,
      communication: 15,
      nccKnowledgeMotivation: 15,
      evaluatorNote: 'High leadership potential, sharp bearing',
    },
  });

  console.log(`✓ Candidate 1 Scores: R1=${evaluatedApp1.r1Physical.totalScore}, R2=${evaluatedApp1.r2Written.marks}, R3=${evaluatedApp1.r3Interview.marks}`);
  console.log(`✓ Total Merit Score: ${evaluatedApp1.totalMeritScore} (Expected 80+42+45 = 167)`);
  if (evaluatedApp1.totalMeritScore !== 167) throw new Error('Total Merit Score calculation mismatch');

  // 4. CTO Decision in Master Merit Table
  console.log('\n[4] Testing CTO Master Decision (Status: Selected)...');
  const selectedApp1 = await selectionService.updateApplicantStatus(reg1.applicant._id, {
    status: 'selected',
  });
  console.log(`✓ Candidate 1 Status updated by CTO to: ${selectedApp1.status}`);

  // 5. Checkpoints: SUO physical receipt and Battalion HQ forward
  console.log('\n[5] Testing Checkpoints (SUO Physical Receipt & Bn Forward)...');
  const suoVerified = await selectionService.togglePhysicalFormSubmitted(reg1.applicant._id, {
    received: true,
  });
  console.log(`✓ SUO Physical Form Received: ${suoVerified.physicalFormSubmittedToSUO}`);

  const bnForwarded = await selectionService.togglePhysicalFormForwarded(reg1.applicant._id, {
    forwarded: true,
  });
  console.log(`✓ Dossier Forwarded to Bn HQ: ${bnForwarded.physicalFormForwardedToUnit}`);

  // 6. Stage 5 Graduation: Candidate self-submits Regimental Number received from DG NCC
  console.log('\n[6] Testing Regimental Number Verification & Auto-Graduation into Central Cadet Directory...');
  const graduationResult = await selectionService.submitRegimentalNo(reg1.applicant._id, {
    regimentalNo: 'AS26SDA999001',
  });
  console.log(`✓ Graduation Response: ${graduationResult.message}`);
  console.log(`✓ Enrolled Cadet ID: ${graduationResult.cadet._id}, Year: ${graduationResult.cadet.year}, Rank: ${graduationResult.cadet.rank}`);

  // 7. Verification in Central Cadet Directory
  const newCadet = await Cadet.findOne({ regimentalNo: 'AS26SDA999001' });
  if (!newCadet) throw new Error('New cadet not found in Central Cadet Directory!');
  console.log(`✓ Verified in Cadet Collection: Name=${newCadet.name}, Rank=${newCadet.rank}, Year=${newCadet.year}, Unit=${newCadet.unit}, Status=${newCadet.status}`);

  // Clean up test data
  console.log('\n[7] Cleaning up test records...');
  await Applicant.deleteMany({ admissionNo: { $in: ['TEST_ADM_001', 'TEST_ADM_002'] } });
  await Cadet.deleteMany({ regimentalNo: { $in: ['AS26SDA999001', 'AS26SWA999002'] } });
  console.log('✓ Test cleanup complete.');

  await mongoose.disconnect();
  console.log('\n======================================================');
  console.log('🎉 ALL PIPELINE 1 VERIFICATION TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================');
}

runSelectionPipelineTest().catch((err) => {
  console.error('[TEST ERROR]:', err);
  process.exit(1);
});


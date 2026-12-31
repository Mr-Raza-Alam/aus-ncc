const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Applicant = require('./models/applicant.model');
const SelectionSettings = require('./models/selectionSettings.model');
const RankCandidate = require('./models/rankCandidate.model');
const Cadet = require('../users/cadet.model');
const AttendanceRecord = require('../attendance/models/record.model');
const AttendanceSession = require('../attendance/models/session.model');
const { logAudit } = require('../../shared/audit');
const { uploadFile } = require('../../shared/storage');
const { issueOtp, verifyOtp } = require('../../shared/otp');
const { isStrongPassword, PASSWORD_RULE_MESSAGE } = require('../../shared/passwordRule');
const {
  sendOtpEmail,
  sendCandidateSelectionEmail,
  sendIntakeStatusBatchEmails,
  sendSuoMilestoneEmail,
  sendCadetStatusOrRankEmail,
  getUnitAdminEmails,
} = require('../../shared/mailer');

/**
 * Signs a JWT specifically for candidate/applicant sessions.
 */
function generateApplicantToken(applicant) {
  return jwt.sign(
    {
      id: applicant._id,
      userType: 'applicant',
      admissionNo: applicant.admissionNo,
      chestNo: applicant.chestNo,
      unit: applicant.unit,
      cycleYear: applicant.cycleYear,
    },
    process.env.JWT_SECRET,
    { expiresIn: '30d' }
  );
}

/**
 * Format date to DDMMYYYY for initial default cadet password
 */
function formatDOBPassword(dobDate) {
  if (!dobDate) return 'AusNcc@2026';
  const d = new Date(dobDate);
  if (isNaN(d.getTime())) return 'AusNcc@2026';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear());
  return `${day}${month}${year}`;
}

// -------------------------------------------------------------
// CANDIDATE WORKFLOW SERVICES
// -------------------------------------------------------------

/**
 * Step 0: Send 4-digit Email Verification OTP before Candidate Registration.
 * Enforces cross-unit duplicate check across the entire cycleYear.
 */
async function sendCandidateRegistrationOtp({
  name,
  admissionNo,
  email,
  unit = '3AB',
  cycleYear = '2026-2027',
}) {
  if (!admissionNo || !email) {
    const err = new Error('Admission No. and Email Address are required for verification.');
    err.statusCode = 400;
    throw err;
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanAdm = admissionNo.trim().toUpperCase();

  // Check if registrations are open for the selected unit
  const settings = await getSelectionSettings(unit, cycleYear);
  if (settings && settings.isRegistrationOpen === false) {
    const err = new Error('Enrollment registrations for this cycle are currently closed.');
    err.statusCode = 403;
    throw err;
  }

  // Cross-unit duplicate check across the entire cycleYear
  const existing = await Applicant.findOne({
    cycleYear,
    $or: [{ admissionNo: cleanAdm }, { email: cleanEmail }],
  });

  if (existing) {
    const existingUnitName = existing.unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
    if (existing.unit !== unit) {
      const err = new Error(
        `Admission No ${cleanAdm} / Email ${cleanEmail} is already registered under ${existingUnitName} for the ${cycleYear} cycle. Cross-unit registration is not allowed.`
      );
      err.statusCode = 409;
      throw err;
    }
    const err = new Error(
      existing.admissionNo === cleanAdm
        ? `Admission No ${cleanAdm} is already registered in the ${cycleYear} cycle.`
        : `Email ${cleanEmail} is already registered.`
    );
    err.statusCode = 409;
    throw err;
  }

  const { otp, expiresInMinutes } = await issueOtp({
    email: cleanEmail,
    purpose: 'candidate_register',
  });

  await sendOtpEmail({
    to: cleanEmail,
    name: name || 'Candidate',
    otp,
    purposeLabel: '1st-Year Candidate Registration',
  });

  return {
    message: `A 4-digit verification code has been sent to ${cleanEmail}.`,
    expiresInMinutes,
  };
}

/**
 * Step 1: Candidate Public Registration (requires verified 4-digit OTP)
 */
async function registerApplicant({
  name,
  admissionNo,
  email,
  dob,
  department,
  password,
  confirmPassword,
  otp,
  unit = '3AB',
  cycleYear = '2026-2027',
}) {
  if (!name || !admissionNo || !email || !department || !password) {
    const err = new Error('All registration fields are required.');
    err.statusCode = 400;
    throw err;
  }

  if (!otp) {
    const err = new Error('4-digit Email OTP is required to complete registration.');
    err.statusCode = 400;
    throw err;
  }

  if (password !== confirmPassword) {
    const err = new Error('Passwords do not match.');
    err.statusCode = 400;
    throw err;
  }

  if (!isStrongPassword(password)) {
    const err = new Error(PASSWORD_RULE_MESSAGE);
    err.statusCode = 400;
    throw err;
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanAdm = admissionNo.trim().toUpperCase();

  // Check if registrations are open
  const settings = await getSelectionSettings(unit, cycleYear);
  if (settings && settings.isRegistrationOpen === false) {
    const err = new Error('Enrollment registrations for this cycle are currently closed.');
    err.statusCode = 403;
    throw err;
  }

  // Cross-unit duplicate check across the entire cycleYear
  const existing = await Applicant.findOne({
    cycleYear,
    $or: [{ admissionNo: cleanAdm }, { email: cleanEmail }],
  });

  if (existing) {
    const existingUnitName = existing.unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
    if (existing.unit !== unit) {
      const err = new Error(
        `Admission No ${cleanAdm} / Email ${cleanEmail} is already registered under ${existingUnitName} for the ${cycleYear} cycle. Cross-unit registration is not allowed.`
      );
      err.statusCode = 409;
      throw err;
    }
    const err = new Error(
      existing.admissionNo === cleanAdm
        ? `Admission No ${cleanAdm} is already registered in the ${cycleYear} cycle.`
        : `Email ${cleanEmail} is already registered.`
    );
    err.statusCode = 409;
    throw err;
  }

  // Verify 4-digit OTP before creating the applicant
  await verifyOtp({
    email: cleanEmail,
    purpose: 'candidate_register',
    otp,
  });

  const applicantData = {
    name: name.trim(),
    admissionNo: cleanAdm,
    email: cleanEmail,
    emailVerified: true,
    department: department.trim(),
    password,
    unit,
    cycleYear,
    status: 'registered',
  };
  if (dob) {
    applicantData.dob = new Date(dob);
  }

  const applicant = await Applicant.create(applicantData);

  const token = generateApplicantToken(applicant);
  const applicantObj = applicant.toObject();
  delete applicantObj.password;

  return { applicant: applicantObj, token };
}

/**
 * Candidate Login
 */
async function loginApplicant({ identifier, password, unit = '3AB', cycleYear = '2026-2027' }) {
  if (!identifier || !password) {
    const err = new Error('Admission No / Email / Chest No and password are required.');
    err.statusCode = 400;
    throw err;
  }

  const clean = identifier.trim();
  const cleanUpper = clean.toUpperCase();
  const cleanLower = clean.toLowerCase();

  const applicant = await Applicant.findOne({
    unit,
    cycleYear,
    $or: [
      { email: cleanLower },
      { admissionNo: cleanUpper },
      { chestNo: cleanUpper },
    ],
  }).select('+password');

  if (!applicant) {
    const err = new Error('No registered candidate found with these credentials in this cycle.');
    err.statusCode = 401;
    throw err;
  }

  const isMatch = await applicant.comparePassword(password);
  if (!isMatch) {
    const err = new Error('Invalid credentials.');
    err.statusCode = 401;
    throw err;
  }

  const token = generateApplicantToken(applicant);
  const applicantObj = applicant.toObject();
  delete applicantObj.password;

  return { applicant: applicantObj, token };
}

/**
 * Step 1 (Candidate 2-Step Forgot Password):
 * Verifies Admission No / Chest No + Date of Birth and returns a short-lived resetToken.
 */
async function verifyCandidateForReset({ identifier, dob, unit = '3AB', cycleYear = '2026-2027' }) {
  const clean = String(identifier || '').trim();
  if (!clean) {
    const err = new Error('Admission No. or Chest No. is required.');
    err.statusCode = 400;
    err.field = 'identifier';
    throw err;
  }
  if (!dob) {
    const err = new Error('Date of Birth is required.');
    err.statusCode = 400;
    err.field = 'dob';
    throw err;
  }

  const cleanUpper = clean.toUpperCase();
  const cleanLower = clean.toLowerCase();

  const applicant = await Applicant.findOne({
    unit,
    cycleYear,
    $or: [
      { admissionNo: cleanUpper },
      { chestNo: cleanUpper },
      { email: cleanLower },
    ],
  });

  if (!applicant) {
    const err = new Error('No candidate record found matching this Admission No. or Chest No.');
    err.statusCode = 404;
    err.field = 'identifier';
    throw err;
  }

  if (!applicant.dob) {
    const err = new Error('Date of Birth is not recorded on this candidate profile. Please contact the Unit Admin.');
    err.statusCode = 400;
    err.field = 'dob';
    throw err;
  }

  const inputDate = new Date(dob);
  const recordDate = new Date(applicant.dob);
  const isDobMatch =
    !isNaN(inputDate.getTime()) &&
    !isNaN(recordDate.getTime()) &&
    inputDate.getUTCFullYear() === recordDate.getUTCFullYear() &&
    inputDate.getUTCMonth() === recordDate.getUTCMonth() &&
    inputDate.getUTCDate() === recordDate.getUTCDate();

  if (!isDobMatch) {
    const err = new Error('Incorrect Date of Birth. It does not match our record for this candidate.');
    err.statusCode = 401;
    err.field = 'dob';
    throw err;
  }

  const resetToken = jwt.sign(
    { id: applicant._id, purpose: 'candidate_pw_reset', unit: applicant.unit },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );

  return {
    resetToken,
    candidate: {
      name: applicant.name,
      admissionNo: applicant.admissionNo,
      chestNo: applicant.chestNo || '',
      unit: applicant.unit,
    },
  };
}

/**
 * Step 2 (Candidate 2-Step Forgot Password):
 * Updates candidate password using the short-lived resetToken.
 */
async function resetCandidatePasswordWithToken({ resetToken, newPassword }) {
  if (!resetToken) {
    const err = new Error('Verification session missing. Please verify your Admission/Chest No. and DOB again.');
    err.statusCode = 400;
    throw err;
  }
  if (!isStrongPassword(newPassword)) {
    const err = new Error(PASSWORD_RULE_MESSAGE);
    err.statusCode = 400;
    err.field = 'newPassword';
    throw err;
  }

  let decoded;
  try {
    decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
  } catch {
    const err = new Error('Verification expired. Please verify your details again.');
    err.statusCode = 401;
    throw err;
  }

  if (decoded.purpose !== 'candidate_pw_reset' || !decoded.id) {
    const err = new Error('Invalid verification token.');
    err.statusCode = 401;
    throw err;
  }

  const applicant = await Applicant.findById(decoded.id).select('+password');
  if (!applicant) {
    const err = new Error('Candidate record not found.');
    err.statusCode = 404;
    throw err;
  }

  applicant.password = newPassword;
  await applicant.save();

  return {
    message: 'Password updated successfully! Redirecting to Candidate Login…',
    unit: applicant.unit,
  };
}

/**
 * Candidate Password Reset via Admission No / Chest No + DOB Verification
 */
async function resetCandidatePassword({ identifier, dob, newPassword, unit = '3AB', cycleYear = '2026-2027' }) {
  if (!identifier || !dob || !newPassword) {
    const err = new Error('Student ID / Chest No, Date of Birth, and New Password are required.');
    err.statusCode = 400;
    throw err;
  }

  if (!isStrongPassword(newPassword)) {
    const err = new Error(PASSWORD_RULE_MESSAGE);
    err.statusCode = 400;
    throw err;
  }

  const clean = identifier.trim();
  const cleanUpper = clean.toUpperCase();
  const cleanLower = clean.toLowerCase();

  const applicant = await Applicant.findOne({
    unit,
    cycleYear,
    $or: [
      { admissionNo: cleanUpper },
      { chestNo: cleanUpper },
      { email: cleanLower },
    ],
  }).select('+password');

  if (!applicant) {
    const err = new Error('No candidate record found matching the provided Admission No or Chest No in this battalion.');
    err.statusCode = 404;
    throw err;
  }

  if (!applicant.dob) {
    const err = new Error('Date of Birth is not recorded on this candidate profile. Please contact the Unit Admin for assistance.');
    err.statusCode = 400;
    throw err;
  }

  const inputDate = new Date(dob);
  const recordDate = new Date(applicant.dob);

  const isDobMatch =
    inputDate.getUTCFullYear() === recordDate.getUTCFullYear() &&
    inputDate.getUTCMonth() === recordDate.getUTCMonth() &&
    inputDate.getUTCDate() === recordDate.getUTCDate();

  if (!isDobMatch) {
    const err = new Error('Date of Birth does not match institutional records for this candidate.');
    err.statusCode = 401;
    throw err;
  }

  applicant.password = newPassword;
  await applicant.save();

  return { message: 'Password updated successfully. You can now login with your new password.' };
}

/**
 * Step 2: Complete Candidate Onboarding & Assign Sequential Chest Number
 * Ground reality: Gender M -> SD (Senior Division), F -> SW (Senior Wing)
 * Sequential Chest No: C-001, C-002... C-300 (across unit & cycle)
 */
async function completeOnboarding(applicantId, { gender, dob, bloodGroup, guardianPhone }) {
  const applicant = await Applicant.findById(applicantId);
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  if (!['M', 'F'].includes(gender)) {
    const err = new Error("Gender must be 'M' (Male) or 'F' (Female).");
    err.statusCode = 400;
    throw err;
  }

  if (!dob || !bloodGroup || !guardianPhone) {
    const err = new Error('Date of Birth, Blood Group, and Guardian Contact are required.');
    err.statusCode = 400;
    throw err;
  }

  const wing = gender === 'M' ? 'SD' : 'SW';

  // If already assigned a chest number, preserve it
  if (!applicant.chestNo) {
    // Generate sequential candidate chest number (C-001 to C-300) across the unit & cycle
    const regex = /^C-(\d+)$/;
    const existingApplicants = await Applicant.find({
      unit: applicant.unit,
      cycleYear: applicant.cycleYear,
      chestNo: { $regex: regex },
    }).select('chestNo');

    let maxSeq = 0;
    existingApplicants.forEach((app) => {
      const match = app.chestNo?.match(regex);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    });

    const nextSeq = maxSeq + 1;
    const padded = String(nextSeq).padStart(3, '0');
    applicant.chestNo = `C-${padded}`;
  }

  applicant.gender = gender;
  applicant.wing = wing;
  applicant.dob = new Date(dob);
  applicant.bloodGroup = bloodGroup;
  applicant.guardianPhone = guardianPhone.trim();
  if (applicant.status === 'registered') {
    applicant.status = 'onboarded';
  }

  await applicant.save();

  // Await Chest Number & 5-Stage email before returning so Vercel serverless does not freeze mid-send (non-fatal on error)
  if (applicant.email) {
    try {
      await sendCandidateSelectionEmail({
        to: applicant.email,
        name: applicant.name,
        chestNo: applicant.chestNo,
        admissionNo: applicant.admissionNo,
        unit: applicant.unit,
        cycleYear: applicant.cycleYear,
      });
    } catch (mailErr) {
      console.error('[MAILER] Candidate selection email failed (non-blocking):', mailErr.message);
    }
  }

  const applicantObj = applicant.toObject();
  delete applicantObj.password;
  return applicantObj;
}

/**
 * Get Candidate Profile with Settings & Announcements
 */
async function getApplicantProfile(applicantId) {
  const applicant = await Applicant.findById(applicantId);
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  const settings = await getSelectionSettings(applicant.unit, applicant.cycleYear);

  const applicantObj = applicant.toObject();
  delete applicantObj.password;

  return {
    applicant: applicantObj,
    settings,
  };
}

/**
 * Helper: Fires the 3-milestone SUO alert (first / half / complete) EXACTLY ONCE per cycle.
 * Non-blocking: logs and swallows any mailer error so applicant/admin saves always succeed.
 */
async function checkAndSendSuoMilestone({
  unit,
  cycleYear = '2026-2027',
  stageKey, // 'offlineForm' | 'regNoSubmitted'
  stageLabel,
  submittedCount,
  totalCount,
}) {
  if (!totalCount || totalCount <= 0 || submittedCount <= 0) return null;

  let milestoneType = null;
  if (submittedCount >= totalCount) {
    milestoneType = 'complete';
  } else if (submittedCount >= Math.ceil(totalCount / 2) && totalCount >= 2) {
    milestoneType = 'half';
  } else if (submittedCount >= 1) {
    milestoneType = 'first';
  }
  if (!milestoneType) return null;

  const flagPath = `emailMilestones.${stageKey}.${milestoneType}`;
  // Atomic conditional set ensures each milestone fires only once even under concurrent requests
  const updated = await SelectionSettings.findOneAndUpdate(
    { unit, cycleYear, [flagPath]: { $ne: true } },
    { $set: { [flagPath]: true } },
    { new: true }
  );
  if (!updated) return null;

  try {
    const to = await getUnitAdminEmails(unit);
    await sendSuoMilestoneEmail({
      to,
      unit,
      cycleYear,
      stageLabel,
      submittedCount,
      totalCount,
      milestoneType,
    });
    return { sent: true, milestoneType, submittedCount, totalCount };
  } catch (err) {
    console.error(`[MAIL][CIS-MILESTONE][${stageKey}:${milestoneType}]`, err.message);
    return { sent: false, error: err.message };
  }
}

/**
 * CIS-01: Explicit admin trigger to send final enrollment status emails (BCC per status)
 */
async function notifyApplicantsStatus({ unit = '3AB', cycleYear = '2026-2027', statuses = [] }, user) {
  const allowed = ['selected', 'waiting_list', 'disqualified'];
  const targetStatuses = (Array.isArray(statuses) ? statuses : []).filter((s) => allowed.includes(s));
  if (targetStatuses.length === 0) {
    const err = new Error('Please select at least one status (Selected, Waiting List, or Not Selected).');
    err.statusCode = 400;
    throw err;
  }

  let totalSent = 0;
  let totalSkipped = 0;
  const breakdown = {};

  for (const status of targetStatuses) {
    const docs = await Applicant.find({ unit, cycleYear, status }).select('email').lean();
    const res = await sendIntakeStatusBatchEmails({
      unit,
      cycleYear,
      status,
      emails: docs.map((d) => d.email),
    });
    breakdown[status] = res;
    totalSent += res.sent;
    totalSkipped += res.skipped;
  }

  await logAudit({
    unit,
    action: 'SELECTION_STATUS_EMAIL_SENT',
    entity: 'Applicant',
    changedBy: user?._id,
    after: { targetStatuses, totalSent, totalSkipped },
    reason: `Admin sent enrollment status emails for [${targetStatuses.join(', ')}]: ${totalSent} sent, ${totalSkipped} skipped.`,
  });

  return { totalSent, totalSkipped, breakdown };
}

/**
 * Stage 5 Graduation: Candidate self-submits Regimental Number received from DG NCC.
 * Automatically validates and creates Cadet record in Central Cadet Directory Slot 1!
 */
async function submitRegimentalNo(applicantId, { regimentalNo }) {
  if (!regimentalNo || !regimentalNo.trim()) {
    const err = new Error('Valid permanent Regimental Number is required.');
    err.statusCode = 400;
    throw err;
  }

  const cleanRegNo = regimentalNo.trim().toUpperCase();

  const applicant = await Applicant.findById(applicantId);
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  if (applicant.status !== 'selected' && applicant.status !== 'enrolled') {
    const err = new Error(
      `Only candidates selected in merit list can activate their regimental enrollment (Current status: ${applicant.status}).`
    );
    err.statusCode = 403;
    throw err;
  }

  // Check if regimental number is already taken in Central Cadet Directory
  const existingCadet = await Cadet.findOne({
    unit: applicant.unit,
    regimentalNo: cleanRegNo,
  });

  if (existingCadet && String(existingCadet._id) !== String(applicant.enrolledCadetId)) {
    const err = new Error(
      `Regimental Number ${cleanRegNo} is already registered to cadet "${existingCadet.name}" in unit ${applicant.unit}.`
    );
    err.statusCode = 409;
    throw err;
  }

  let cadet = null;
  if (applicant.enrolledCadetId) {
    cadet = await Cadet.findById(applicant.enrolledCadetId);
  }

  const dobPassword = formatDOBPassword(applicant.dob);
  const settings = await getSelectionSettings(applicant.unit, applicant.cycleYear);
  const activeBatch = settings.cadetBatch || '2026-2029';
  const startYr = parseInt(activeBatch.split('-')[0], 10) || new Date().getFullYear();

  if (!cadet) {
    // Graduate into Central Cadet Directory (Slot 1: 1st Year Cadet)
    cadet = await Cadet.create({
      name: applicant.name,
      regimentalNo: cleanRegNo,
      admissionNo: applicant.admissionNo,
      department: applicant.department,
      gender: applicant.wing, // 'SD' or 'SW'
      bloodGroup: applicant.bloodGroup || 'O+',
      dob: applicant.dob,
      phone: applicant.guardianPhone || '',
      email: applicant.email,
      password: dobPassword, // initial DOB password
      roles: ['ncc-cdt'],
      rank: 'Cadet',
      unit: applicant.unit,
      year: 1, // Central Cadet Directory Slot 1
      enrollmentYear: startYr,
      tenureBatch: activeBatch,
      designation: `1st Year Cadet (${activeBatch})`,
      status: 'active',
      mustChangePassword: true,
      profileCompleted: true,
      emergencyContact: {
        name: 'Guardian',
        relation: 'Parent / Guardian',
        phone: applicant.guardianPhone || '',
      },
    });
  } else {
    // Update existing cadet record if needed
    cadet.regimentalNo = cleanRegNo;
    cadet.tenureBatch = activeBatch;
    await cadet.save();
  }

  applicant.regimentalNo = cleanRegNo;
  applicant.status = 'enrolled';
  applicant.enrolledCadetId = cadet._id;
  applicant.enrolledAt = new Date();
  await applicant.save();

  await logAudit({
    unit: applicant.unit,
    action: 'SELECTION_CADET_ENROLLED',
    entity: 'Applicant',
    entityId: applicant._id,
    changedBy: cadet._id,
    before: { status: 'selected' },
    after: { status: 'enrolled', regimentalNo: cleanRegNo, cadetId: cadet._id, tenureBatch: activeBatch },
    reason: `Candidate graduated into 1st Year Central Cadet Directory (${activeBatch}) with Regimental No: ${cleanRegNo}`,
  });

  // CIS-03: 3-milestone alert to common SUO/admin email (non-blocking)
  try {
    const [totalSelected, enrolledCount] = await Promise.all([
      Applicant.countDocuments({
        unit: applicant.unit,
        cycleYear: applicant.cycleYear,
        status: { $in: ['selected', 'enrolled'] },
      }),
      Applicant.countDocuments({
        unit: applicant.unit,
        cycleYear: applicant.cycleYear,
        regimentalNo: { $exists: true, $nin: [null, ''] },
      }),
    ]);
    await checkAndSendSuoMilestone({
      unit: applicant.unit,
      cycleYear: applicant.cycleYear,
      stageKey: 'regNoSubmitted',
      stageLabel: 'DG NCC Regimental Number Submitted',
      submittedCount: enrolledCount,
      totalCount: totalSelected,
    });
  } catch (mileErr) {
    console.error('[MAIL][CIS-03] Milestone check failed:', mileErr.message);
  }

  const applicantObj = applicant.toObject();
  delete applicantObj.password;

  return {
    applicant: applicantObj,
    cadet: {
      _id: cadet._id,
      name: cadet.name,
      regimentalNo: cadet.regimentalNo,
      year: cadet.year,
      tenureBatch: cadet.tenureBatch,
      rank: cadet.rank,
      unit: cadet.unit,
    },
    message: `Congratulations Cadet ${applicant.name}! You are officially enrolled in ${applicant.unit} NCC as a 1st-Year Cadet (${activeBatch})!`,
  };
}

// -------------------------------------------------------------
// ADMIN / OFFICER COMMAND SERVICES
// -------------------------------------------------------------

/**
 * Get selection settings for unit and cycleYear
 */
async function getSelectionSettings(unit = '3AB', cycleYear = '2026-2027') {
  let settings = await SelectionSettings.findOne({ unit, cycleYear });
  if (!settings) {
    settings = await SelectionSettings.create({
      unit,
      cycleYear,
      cadetBatch: '2026-2029',
      totalVacancy: 50,
      vacancies: { sd: 35, sw: 15 },
      r1Activities: [
        { id: 'act_pushups', name: 'Push-ups', maxScore: 10 },
        { id: 'act_situps', name: 'Chin-ups / Sit-ups', maxScore: 10 },
      ],
      r2MaxMarks: 50,
      r3MaxMarks: 50,
      isRegistrationOpen: true,
      nationalPortalUrl: 'https://nccauto.gov.in/enrolment',
      guidelines: '',
    });
  }
  return settings;
}

function sanitizeRunningStatuses(rawList) {
  if (!Array.isArray(rawList)) return ['Ex', 'G', 'S', 'F'];
  const cleaned = [];
  const seen = new Set();
  for (const item of rawList) {
    const val = String(item || '').trim();
    if (!val || seen.has(val.toLowerCase())) continue;
    seen.add(val.toLowerCase());
    cleaned.push(val);
  }
  return cleaned.length > 0 ? cleaned : ['Ex', 'G', 'S', 'F'];
}

function isFailRunningGrade(grade) {
  return /^f$/i.test(String(grade || '').trim());
}

/**
 * Publicly accessible settings for landing page and registration form
 */
async function getPublicSettings(unit = '3AB', cycleYear = '2026-2027') {
  const settings = await getSelectionSettings(unit, cycleYear);
  const totalVacancy =
    settings.totalVacancy ?? ((settings.vacancies?.sd || 0) + (settings.vacancies?.sw || 0) || 50);
  return {
    isRegistrationOpen: Boolean(settings.isRegistrationOpen),
    unit: settings.unit,
    cycleYear: settings.cycleYear,
    cadetBatch: settings.cadetBatch || '2026-2029',
    totalVacancy,
    vacancies: settings.vacancies,
    enrollmentFormUrl: settings.enrollmentFormUrl || '',
    enrollmentFormName: settings.enrollmentFormName || '',
    guidelines: settings.guidelines || '',
    r1RunningStatuses:
      Array.isArray(settings.r1RunningStatuses) && settings.r1RunningStatuses.length > 0
        ? settings.r1RunningStatuses
        : ['Ex', 'G', 'S', 'F'],
    r1Activities: settings.r1Activities || [],
    r2MaxMarks: settings.r2MaxMarks || 50,
    r3MaxMarks: settings.r3MaxMarks || 50,
  };
}

/**
 * Update selection settings
 */
async function updateSelectionSettings(unit = '3AB', cycleYear = '2026-2027', updates, user) {
  let settings = await SelectionSettings.findOne({ unit, cycleYear });
  if (!settings) {
    settings = new SelectionSettings({ unit, cycleYear });
  }

  if (updates.cadetBatch !== undefined) {
    settings.cadetBatch = updates.cadetBatch.trim();
  }
  if (updates.totalVacancy !== undefined) {
    settings.totalVacancy = Math.max(1, Number(updates.totalVacancy) || 50);
  }
  if (updates.vacancies) {
    settings.vacancies = {
      sd: Number(updates.vacancies.sd ?? settings.vacancies.sd),
      sw: Number(updates.vacancies.sw ?? settings.vacancies.sw),
    };
  }
  if (typeof updates.isRegistrationOpen === 'boolean') {
    settings.isRegistrationOpen = updates.isRegistrationOpen;
  }
  if (updates.enrollmentFormUrl !== undefined) {
    settings.enrollmentFormUrl = updates.enrollmentFormUrl;
  }
  if (updates.enrollmentFormName !== undefined) {
    settings.enrollmentFormName = updates.enrollmentFormName;
  }
  if (updates.nationalPortalUrl !== undefined) {
    settings.nationalPortalUrl = updates.nationalPortalUrl;
  }
  if (updates.guidelines !== undefined) {
    settings.guidelines = updates.guidelines;
  }
  if (Array.isArray(updates.r1RunningStatuses)) {
    settings.r1RunningStatuses = sanitizeRunningStatuses(updates.r1RunningStatuses);
  }
  if (Array.isArray(updates.r1Activities)) {
    settings.r1Activities = updates.r1Activities;
  }
  if (updates.r2MaxMarks !== undefined) {
    settings.r2MaxMarks = Number(updates.r2MaxMarks) || 50;
  }
  if (updates.r3MaxMarks !== undefined) {
    settings.r3MaxMarks = Number(updates.r3MaxMarks) || 50;
  }
  if (user && user._id) {
    settings.updatedBy = user._id;
  }

  await settings.save();

  await logAudit({
    unit,
    action: 'SELECTION_SETTINGS_UPDATED',
    entity: 'SelectionSettings',
    entityId: settings._id,
    changedBy: user?._id,
    after: settings.toObject(),
    reason: 'Updated selection cycle settings and vacancies',
  });

  return settings;
}

/**
 * Upload enrollment form PDF to storage / Cloudflare R2
 */
async function uploadEnrollmentFormPdf(fileBuffer, originalName, mimeType, unit = '3AB', cycleYear = '2026-2027', user) {
  const timestamp = Date.now();
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const key = `selection/forms/${unit}_${cycleYear}_${timestamp}_${safeName}`;

  const publicUrl = await uploadFile(fileBuffer, key, mimeType || 'application/pdf');

  const settings = await updateSelectionSettings(
    unit,
    cycleYear,
    {
      enrollmentFormUrl: publicUrl,
      enrollmentFormName: originalName,
    },
    user
  );

  return { publicUrl, settings };
}

/**
 * List applicants with filters: wing (SD/SW/All), status, search
 */
async function getApplicants({
  unit = '3AB',
  cycleYear = '2026-2027',
  wing,
  status,
  search,
  sort = '-totalMeritScore',
}) {
  const query = { unit, cycleYear };

  if (wing && wing !== 'ALL') {
    query.wing = wing;
  }

  if (status && status !== 'ALL') {
    query.status = status;
  }

  if (search && search.trim()) {
    const s = search.trim();
    query.$or = [
      { name: { $regex: s, $options: 'i' } },
      { admissionNo: { $regex: s, $options: 'i' } },
      { chestNo: { $regex: s, $options: 'i' } },
      { department: { $regex: s, $options: 'i' } },
    ];
  }

  const applicants = await Applicant.find(query).sort(sort).lean();

  // Compute merit ranks based on totalMeritScore descending
  let rank = 1;
  const ranked = applicants.map((app) => ({
    ...app,
    calculatedRank: rank++,
  }));

  return ranked;
}

/**
 * Save Single Round Score for an applicant (R1, R2, R3)
 */
async function saveApplicantRoundScore(applicantId, { round, scoreData }, user, effectiveUnit) {
  const applicant = await Applicant.findOne(
    effectiveUnit ? { _id: applicantId, unit: effectiveUnit } : { _id: applicantId }
  );
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  const beforeScores = {
    r1: applicant.r1Physical,
    r2: applicant.r2Written,
    r3: applicant.r3Interview,
    total: applicant.totalMeritScore,
  };

  if (round === 'r1') {
    const isAttended = scoreData.attended !== undefined ? Boolean(scoreData.attended) : true;
    const runningGrade = String(scoreData.runningGrade || '').trim();
    let actScores = scoreData.activityScores || {};
    let totalAct = 0;
    if (typeof actScores === 'object') {
      for (const val of Object.values(actScores)) {
        totalAct += Number(val || 0);
      }
    }

    const r1Total = !isAttended || isFailRunningGrade(runningGrade)
      ? 0
      : Number(scoreData.totalScore) >= 0
      ? Number(scoreData.totalScore)
      : totalAct;

    applicant.r1Physical = {
      attended: isAttended,
      runningGrade: isAttended ? runningGrade : '',
      activityScores: actScores,
      totalScore: r1Total,
      runTime: scoreData.runTime || '',
      runScore: Number(scoreData.runScore || 0),
      pushups: Number(scoreData.pushups || 0),
      pushupsScore: Number(scoreData.pushupsScore || 0),
      chinups: Number(scoreData.chinups || 0),
      chinupsScore: Number(scoreData.chinupsScore || 0),
      situps: Number(scoreData.situps || 0),
      situpsScore: Number(scoreData.situpsScore || 0),
      evaluatorNote: scoreData.evaluatorNote || '',
    };
  } else if (round === 'r2') {
    const isAttended = scoreData.attended !== undefined ? Boolean(scoreData.attended) : true;
    applicant.r2Written = {
      attended: isAttended,
      marks: !isAttended ? 0 : Number(scoreData.marks || 0),
      maxMarks: Number(scoreData.maxMarks || 50),
      evaluatorNote: scoreData.evaluatorNote || '',
    };
  } else if (round === 'r3') {
    const isAttended = scoreData.attended !== undefined ? Boolean(scoreData.attended) : true;
    applicant.r3Interview = {
      attended: isAttended,
      marks: !isAttended ? 0 : Number(scoreData.marks || 0),
      maxMarks: Number(scoreData.maxMarks || 50),
      personalityBearing: Number(scoreData.personalityBearing || 0),
      communication: Number(scoreData.communication || 0),
      nccKnowledgeMotivation: Number(scoreData.nccKnowledgeMotivation || 0),
      evaluatorNote: scoreData.evaluatorNote || '',
    };
  } else {
    const err = new Error("Round must be one of 'r1', 'r2', 'r3'.");
    err.statusCode = 400;
    throw err;
  }

  // Pre-save hook will update totalMeritScore
  await applicant.save();

  await logAudit({
    unit: applicant.unit,
    action: `SELECTION_SCORE_${round.toUpperCase()}_SAVED`,
    entity: 'Applicant',
    entityId: applicant._id,
    changedBy: user?._id || applicant._id,
    before: beforeScores,
    after: {
      r1: applicant.r1Physical,
      r2: applicant.r2Written,
      r3: applicant.r3Interview,
      total: applicant.totalMeritScore,
    },
    reason: `Recorded ${round.toUpperCase()} score for ${applicant.chestNo || applicant.name}`,
  });

  return applicant;
}

/**
 * Batch update round scores (for rapid spreadsheet-style entry)
 */
async function batchSaveRoundScores({ round, entries, unit = '3AB', cycleYear = '2026-2027' }, user) {
  if (!Array.isArray(entries)) {
    const err = new Error('Entries must be an array.');
    err.statusCode = 400;
    throw err;
  }

  const results = [];
  for (const entry of entries) {
    if (!entry.applicantId) continue;
    const applicant = await Applicant.findOne({
      _id: entry.applicantId,
      unit,
      cycleYear,
    });
    if (!applicant) continue;

    if (round === 'r1') {
      const isAttended = entry.attended !== undefined ? Boolean(entry.attended) : true;
      const runningGrade = String(entry.runningGrade || '').trim();
      let actScores = entry.activityScores || {};
      let totalAct = 0;
      if (typeof actScores === 'object') {
        for (const val of Object.values(actScores)) {
          totalAct += Number(val || 0);
        }
      }

      const r1Total = !isAttended || isFailRunningGrade(runningGrade)
        ? 0
        : Number(entry.totalScore) >= 0
        ? Number(entry.totalScore)
        : totalAct;

      applicant.r1Physical = {
        attended: isAttended,
        runningGrade: isAttended ? runningGrade : '',
        activityScores: actScores,
        totalScore: r1Total,
        runTime: entry.runTime || '',
        runScore: Number(entry.runScore || 0),
        pushups: Number(entry.pushups || 0),
        pushupsScore: Number(entry.pushupsScore || 0),
        chinups: Number(entry.chinups || 0),
        chinupsScore: Number(entry.chinupsScore || 0),
        situps: Number(entry.situps || 0),
        situpsScore: Number(entry.situpsScore || 0),
        evaluatorNote: entry.evaluatorNote || '',
      };
    } else if (round === 'r2') {
      const isAttended = entry.attended !== undefined ? Boolean(entry.attended) : true;
      applicant.r2Written = {
        attended: isAttended,
        marks: !isAttended ? 0 : Number(entry.marks || 0),
        maxMarks: Number(entry.maxMarks || 50),
        evaluatorNote: entry.evaluatorNote || '',
      };
    } else if (round === 'r3') {
      const isAttended = entry.attended !== undefined ? Boolean(entry.attended) : true;
      applicant.r3Interview = {
        attended: isAttended,
        marks: !isAttended ? 0 : Number(entry.marks || 0),
        maxMarks: Number(entry.maxMarks || 50),
        personalityBearing: Number(entry.personalityBearing || 0),
        communication: Number(entry.communication || 0),
        nccKnowledgeMotivation: Number(entry.nccKnowledgeMotivation || 0),
        evaluatorNote: entry.evaluatorNote || '',
      };
    }
    await applicant.save();
    results.push(applicant);
  }

  await logAudit({
    unit,
    action: `SELECTION_BATCH_${round.toUpperCase()}_SAVED`,
    entity: 'Applicant',
    changedBy: user?._id,
    reason: `Batch updated ${results.length} applicants for ${round.toUpperCase()}`,
  });

  return { updatedCount: results.length };
}

/**
 * CTO Master Table Action: Update candidate selection status
 * Status: 'selected' | 'waiting_list' | 'disqualified' | 'onboarded'
 */
async function updateApplicantStatus(applicantId, { status }, user, effectiveUnit) {
  const allowed = ['selected', 'waiting_list', 'disqualified', 'onboarded'];
  if (!allowed.includes(status)) {
    const err = new Error(`Status must be one of: ${allowed.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const applicant = await Applicant.findOne(
    effectiveUnit ? { _id: applicantId, unit: effectiveUnit } : { _id: applicantId }
  );
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  const prevStatus = applicant.status;
  applicant.status = status;
  await applicant.save();

  await logAudit({
    unit: applicant.unit,
    action: 'SELECTION_STATUS_CHANGE',
    entity: 'Applicant',
    entityId: applicant._id,
    changedBy: user?._id || applicant._id,
    before: { status: prevStatus },
    after: { status },
    reason: `CTO updated status of candidate ${applicant.chestNo || applicant.name} to ${status}`,
  });

  return applicant;
}

/**
 * Checkbox 1: SUO / Senior Cadets verify physical form submitted at NCC office
 */
async function togglePhysicalFormSubmitted(applicantId, { received }, user, effectiveUnit) {
  const applicant = await Applicant.findOne(
    effectiveUnit ? { _id: applicantId, unit: effectiveUnit } : { _id: applicantId }
  );
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  applicant.physicalFormSubmittedToSUO = Boolean(received);
  applicant.physicalFormSubmittedAt = received ? new Date() : null;
  applicant.physicalFormReceivedBy = received ? user?._id : null;
  await applicant.save();

  await logAudit({
    unit: applicant.unit,
    action: 'SELECTION_PHYSICAL_FORM_VERIFIED',
    entity: 'Applicant',
    entityId: applicant._id,
    changedBy: user?._id || applicant._id,
    after: {
      physicalFormSubmittedToSUO: applicant.physicalFormSubmittedToSUO,
      physicalFormSubmittedAt: applicant.physicalFormSubmittedAt,
    },
    reason: `Physical form receipt marked as ${received ? 'RECEIVED' : 'PENDING'} for ${applicant.chestNo || applicant.name}`,
  });

  // CIS-02: 3-milestone alert to common SUO/admin email (non-blocking)
  if (received) {
    try {
      const [totalSelected, submittedCount] = await Promise.all([
        Applicant.countDocuments({
          unit: applicant.unit,
          cycleYear: applicant.cycleYear,
          status: { $in: ['selected', 'enrolled'] },
        }),
        Applicant.countDocuments({
          unit: applicant.unit,
          cycleYear: applicant.cycleYear,
          status: { $in: ['selected', 'enrolled'] },
          physicalFormSubmittedToSUO: true,
        }),
      ]);
      await checkAndSendSuoMilestone({
        unit: applicant.unit,
        cycleYear: applicant.cycleYear,
        stageKey: 'offlineForm',
        stageLabel: 'Offline Enrollment Form Submitted to SUO',
        submittedCount,
        totalCount: totalSelected,
      });
    } catch (mileErr) {
      console.error('[MAIL][CIS-02] Milestone check failed:', mileErr.message);
    }
  }

  return applicant;
}

/**
 * Checkbox 2: Admin confirms dossier forwarded to 3 Assam Bn HQ
 */
async function togglePhysicalFormForwarded(applicantId, { forwarded }, user, effectiveUnit) {
  const applicant = await Applicant.findOne(
    effectiveUnit ? { _id: applicantId, unit: effectiveUnit } : { _id: applicantId }
  );
  if (!applicant) {
    const err = new Error('Applicant not found.');
    err.statusCode = 404;
    throw err;
  }

  applicant.physicalFormForwardedToUnit = Boolean(forwarded);
  applicant.physicalFormForwardedAt = forwarded ? new Date() : null;
  await applicant.save();

  await logAudit({
    unit: applicant.unit,
    action: 'SELECTION_DOSSIER_FORWARDED_UNIT',
    entity: 'Applicant',
    entityId: applicant._id,
    changedBy: user?._id || applicant._id,
    after: {
      physicalFormForwardedToUnit: applicant.physicalFormForwardedToUnit,
      physicalFormForwardedAt: applicant.physicalFormForwardedAt,
    },
    reason: `Physical form forward to Bn HQ marked as ${forwarded ? 'FORWARDED' : 'PENDING'} for ${applicant.chestNo || applicant.name}`,
  });

  return applicant;
}

/**
 * Bulk Checkbox 1: Mark/Unmark Physical Form Received for multiple applicants
 */
async function bulkTogglePhysicalFormSubmitted({ unit = '3AB', applicantIds, received }, user) {
  if (!Array.isArray(applicantIds) || applicantIds.length === 0) {
    return { modifiedCount: 0 };
  }
  const flag = Boolean(received);
  const res = await Applicant.updateMany(
    { _id: { $in: applicantIds }, unit },
    {
      $set: {
        physicalFormSubmittedToSUO: flag,
        physicalFormSubmittedAt: flag ? new Date() : null,
        physicalFormReceivedBy: flag ? user?._id || null : null,
      },
    }
  );

  await logAudit({
    unit,
    action: 'SELECTION_PHYSICAL_FORM_BULK_VERIFIED',
    entity: 'Applicant',
    changedBy: user?._id,
    after: { count: applicantIds.length, received: flag },
    reason: `Bulk marked Physical Form as ${flag ? 'RECEIVED' : 'PENDING'} for ${applicantIds.length} candidate(s)`,
  });

  // CIS-02: 3-milestone alert on bulk receive (non-blocking)
  if (flag) {
    try {
      const sample = await Applicant.findOne({ _id: { $in: applicantIds }, unit }).select('cycleYear').lean();
      const cycleYear = sample?.cycleYear || '2026-2027';
      const [totalSelected, submittedCount] = await Promise.all([
        Applicant.countDocuments({ unit, cycleYear, status: { $in: ['selected', 'enrolled'] } }),
        Applicant.countDocuments({
          unit,
          cycleYear,
          status: { $in: ['selected', 'enrolled'] },
          physicalFormSubmittedToSUO: true,
        }),
      ]);
      await checkAndSendSuoMilestone({
        unit,
        cycleYear,
        stageKey: 'offlineForm',
        stageLabel: 'Offline Enrollment Form Submitted to SUO',
        submittedCount,
        totalCount: totalSelected,
      });
    } catch (mileErr) {
      console.error('[MAIL][CIS-02][BULK] Milestone check failed:', mileErr.message);
    }
  }

  return { modifiedCount: res.modifiedCount ?? applicantIds.length };
}

/**
 * Bulk Checkbox 2: Mark/Unmark Dossier Forwarded to Bn HQ for multiple applicants
 */
async function bulkTogglePhysicalFormForwarded({ unit = '3AB', applicantIds, forwarded }, user) {
  if (!Array.isArray(applicantIds) || applicantIds.length === 0) {
    return { modifiedCount: 0 };
  }
  const flag = Boolean(forwarded);
  const res = await Applicant.updateMany(
    { _id: { $in: applicantIds }, unit },
    {
      $set: {
        physicalFormForwardedToUnit: flag,
        physicalFormForwardedAt: flag ? new Date() : null,
      },
    }
  );

  await logAudit({
    unit,
    action: 'SELECTION_DOSSIER_BULK_FORWARDED',
    entity: 'Applicant',
    changedBy: user?._id,
    after: { count: applicantIds.length, forwarded: flag },
    reason: `Bulk marked Bn Forwarded as ${flag ? 'FORWARDED' : 'PENDING'} for ${applicantIds.length} candidate(s)`,
  });

  return { modifiedCount: res.modifiedCount ?? applicantIds.length };
}

/**
 * Get summary stats for the selection cycle
 */
async function getSelectionStats(unit = '3AB', cycleYear = '2026-2027') {
  const settings = await getSelectionSettings(unit, cycleYear);

  const totalRegistered = await Applicant.countDocuments({ unit, cycleYear });
  const totalOnboarded = await Applicant.countDocuments({
    unit,
    cycleYear,
    status: { $ne: 'registered' },
  });

  const sdCount = await Applicant.countDocuments({ unit, cycleYear, wing: 'SD' });
  const swCount = await Applicant.countDocuments({ unit, cycleYear, wing: 'SW' });

  const selectedSD = await Applicant.countDocuments({
    unit,
    cycleYear,
    wing: 'SD',
    status: { $in: ['selected', 'enrolled'] },
  });
  const selectedSW = await Applicant.countDocuments({
    unit,
    cycleYear,
    wing: 'SW',
    status: { $in: ['selected', 'enrolled'] },
  });

  const waitingList = await Applicant.countDocuments({
    unit,
    cycleYear,
    status: 'waiting_list',
  });
  const disqualified = await Applicant.countDocuments({
    unit,
    cycleYear,
    status: 'disqualified',
  });
  const enrolled = await Applicant.countDocuments({
    unit,
    cycleYear,
    status: 'enrolled',
  });

  const physicalFormsReceived = await Applicant.countDocuments({
    unit,
    cycleYear,
    physicalFormSubmittedToSUO: true,
  });

  const dossiersForwarded = await Applicant.countDocuments({
    unit,
    cycleYear,
    physicalFormForwardedToUnit: true,
  });

  const totalVacancy =
    settings.totalVacancy ?? ((settings.vacancies?.sd || 0) + (settings.vacancies?.sw || 0) || 50);

  return {
    totalVacancy,
    vacancies: settings.vacancies,
    totalRegistered,
    totalOnboarded,
    wings: {
      sd: { total: sdCount, selected: selectedSD, vacancy: settings.vacancies.sd },
      sw: { total: swCount, selected: selectedSW, vacancy: settings.vacancies.sw },
    },
    statusCounts: {
      selected: selectedSD + selectedSW,
      waitingList,
      disqualified,
      enrolled,
      physicalFormsReceived,
      dossiersForwarded,
    },
    settings,
  };
}

// -------------------------------------------------------------
// PIPELINE 2: RANK SELECTION & PROMOTION (2ND YEAR CADETS)
// -------------------------------------------------------------

/**
 * Synchronize 2nd-year cadets from Central Cadet Directory into RankCandidate pool
 */
async function syncRankCandidates(unit = '3AB', cycleYear = '2026-2027') {
  const cadets = await Cadet.find({
    unit,
    year: { $in: [2, '2'] },
    status: 'active',
  });

  const settings = await getSelectionSettings(unit, cycleYear);
  const p2Activities = settings.p2R1Activities || [];

  const closedSessions = await AttendanceSession.find({ unit, status: 'closed' }).catch(() => []);
  const totalClosedSessions = closedSessions.length;
  const closedSessionIds = closedSessions.map((s) => s._id);

  for (const cadet of cadets) {
    let attdPct = null;
    if (totalClosedSessions > 0) {
      const attendedCount = await AttendanceRecord.countDocuments({
        unit,
        sessionId: { $in: closedSessionIds },
        userId: cadet._id,
        status: 'P',
      }).catch(() => 0);
      attdPct = Math.round((attendedCount / totalClosedSessions) * 100);
    }

    const cadetCamps = Array.isArray(cadet.camps) && cadet.camps.length > 0
      ? cadet.camps.join(', ')
      : (typeof cadet.camps === 'string' ? cadet.camps : '');

    const cadetAchievements = Array.isArray(cadet.achievements) && cadet.achievements.length > 0
      ? cadet.achievements.join(', ')
      : (typeof cadet.achievements === 'string' ? cadet.achievements : '');

    let rc = await RankCandidate.findOne({ cadetId: cadet._id, cycleYear });
    if (!rc) {
      await RankCandidate.create({
        cadetId: cadet._id,
        unit,
        cycleYear,
        regimentalNo: cadet.regimentalNo,
        name: cadet.name,
        gender: cadet.gender || 'SD',
        department: cadet.department || 'Undergraduate Department',
        admissionNo: cadet.admissionNo || '',
        currentRank: cadet.rank || 'Cadet',
        attendancePercentage: attdPct,
        camps: cadetCamps,
        achievements: cadetAchievements,
        allocatedRank: 'Cadet',
        r1Physical: {
          attended: false,
          activities: p2Activities.map((act) => ({
            id: act.id,
            name: act.name,
            score: 0,
            maxScore: act.maxScore || 25,
          })),
          totalScore: 0,
        },
        r2Interview: {
          attended: false,
          marks: 0,
          maxMarks: settings.p2R2MaxMarks || 50,
          notes: '',
        },
        totalMeritScore: 0,
      });
    } else {
      // Refresh live attendance percentage from Service 01 and cadet profile camps/achievements
      rc.attendancePercentage = attdPct;
      if (!rc.camps && cadetCamps) rc.camps = cadetCamps;
      if (!rc.achievements && cadetAchievements) rc.achievements = cadetAchievements;
      await rc.save();
    }
  }

  // Remove stale rank snapshots whose cadet is no longer an active 2nd-year cadet in this unit
  const activeCadetIds = cadets.map((c) => c._id);
  await RankCandidate.deleteMany({
    unit,
    cycleYear,
    ...(activeCadetIds.length > 0 ? { cadetId: { $nin: activeCadetIds } } : {}),
  });

  return RankCandidate.find({ unit, cycleYear }).sort({ totalMeritScore: -1 });
}

/**
 * Get Rank Candidates for Pipeline 2 with filters and quota statistics
 */
async function getRankCandidates({ unit = '3AB', cycleYear = '2026-2027', gender, search }) {
  const existingCount = await RankCandidate.countDocuments({ unit, cycleYear });
  if (existingCount === 0) {
    await syncRankCandidates(unit, cycleYear);
  }

  const query = { unit, cycleYear };
  if (gender && gender !== 'ALL') {
    query.gender = gender;
  }
  if (search && search.trim()) {
    query.$or = [
      { name: { $regex: search.trim(), $options: 'i' } },
      { regimentalNo: { $regex: search.trim(), $options: 'i' } },
      { department: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const candidates = await RankCandidate.find(query).sort({
    totalMeritScore: -1,
    attendancePercentage: -1,
  });

  const settings = await getSelectionSettings(unit, cycleYear);

  // Compute live quota counts
  const allCandidates = await RankCandidate.find({ unit, cycleYear });
  const sdAll = allCandidates.filter((c) => c.gender === 'SD');
  const swAll = allCandidates.filter((c) => c.gender === 'SW');

  const sdCplCount = sdAll.filter((c) => c.allocatedRank === 'CPL').length;
  const sdLcplCount = sdAll.filter((c) => c.allocatedRank === 'LCPL').length;
  const swCplCount = swAll.filter((c) => c.allocatedRank === 'CPL').length;
  const swLcplCount = swAll.filter((c) => c.allocatedRank === 'LCPL').length;

  const promulgatedCount = allCandidates.filter((c) => c.promulgated).length;

  return {
    candidates,
    stats: {
      total: allCandidates.length,
      sd: {
        total: sdAll.length,
        cplAllocated: sdCplCount,
        cplMax: settings.p2Quota?.sd?.cpl || 1,
        lcplAllocated: sdLcplCount,
        lcplMax: settings.p2Quota?.sd?.lcpl || 2,
      },
      sw: {
        total: swAll.length,
        cplAllocated: swCplCount,
        cplMax: settings.p2Quota?.sw?.cpl || 1,
        lcplAllocated: swLcplCount,
        lcplMax: settings.p2Quota?.sw?.lcpl || 2,
      },
      promulgatedCount,
    },
    settings,
  };
}

/**
 * Batch save Round 1 or Round 2 scores for Rank Candidates
 */
async function batchSaveRankScores({ round, scores, unit = '3AB', cycleYear = '2026-2027' }, user) {
  if (!Array.isArray(scores) || scores.length === 0) {
    const err = new Error('Scores array is required and must not be empty.');
    err.statusCode = 400;
    throw err;
  }

  const results = [];
  const settings = await getSelectionSettings(unit, cycleYear);

  for (const item of scores) {
    const candidate = await RankCandidate.findOne({ _id: item.candidateId, unit });
    if (!candidate) continue;

    if (round === 'r1') {
      candidate.r1Physical.attended = Boolean(item.attended);
      if (Array.isArray(item.activities)) {
        candidate.r1Physical.activities = item.activities.map((a) => ({
          id: a.id,
          name: a.name || 'Activity',
          score: candidate.r1Physical.attended
            ? Math.max(0, Math.min(Number(a.score) || 0, Number(a.maxScore) || 50))
            : 0,
          maxScore: Number(a.maxScore) || 25,
        }));
        candidate.r1Physical.totalScore = candidate.r1Physical.attended
          ? candidate.r1Physical.activities.reduce((sum, a) => sum + a.score, 0)
          : 0;
      }
      candidate.r1Physical.evaluatedAt = new Date();
    } else if (round === 'r2') {
      candidate.r2Interview.attended = Boolean(item.attended);
      const maxMarks = settings.p2R2MaxMarks || 50;
      candidate.r2Interview.marks = candidate.r2Interview.attended
        ? Math.max(0, Math.min(Number(item.marks) || 0, maxMarks))
        : 0;
      candidate.r2Interview.maxMarks = maxMarks;
      if (item.notes !== undefined) candidate.r2Interview.notes = item.notes;
      candidate.r2Interview.evaluatedAt = new Date();
    }

    // Consolidated Merit Total: R1 total + R2 marks
    const r1Pts = candidate.r1Physical?.attended ? candidate.r1Physical.totalScore : 0;
    const r2Pts = candidate.r2Interview?.attended ? candidate.r2Interview.marks : 0;
    candidate.totalMeritScore = r1Pts + r2Pts;

    if (user?._id && mongoose.isValidObjectId(user._id)) {
      candidate.updatedBy = user._id;
    }
    await candidate.save();
    results.push(candidate);
  }

  await logAudit({
    unit,
    action: `RANK_SELECTION_${round.toUpperCase()}_SCORES_SAVED`,
    entity: 'RankCandidate',
    changedBy: user?._id,
    after: { count: results.length, round },
    reason: `CTO Sir bulk saved ${round.toUpperCase()} scores for ${results.length} rank candidates`,
  });

  return { updatedCount: results.length };
}

/**
 * Save Rank Allocations and past track updates (Camps, Achievements) in Master Table
 */
async function saveRankAllocations({ allocations, unit = '3AB', cycleYear = '2026-2027' }, user) {
  if (!Array.isArray(allocations)) {
    const err = new Error('Allocations array is required.');
    err.statusCode = 400;
    throw err;
  }

  const results = [];
  for (const item of allocations) {
    const candidate = await RankCandidate.findOne({ _id: item.candidateId, unit });
    if (!candidate) continue;

    if (item.allocatedRank !== undefined) {
      candidate.allocatedRank = item.allocatedRank;
    }
    if (item.camps !== undefined) {
      candidate.camps = item.camps;
    }
    if (item.achievements !== undefined) {
      candidate.achievements = item.achievements;
    }
    if (item.attendancePercentage !== undefined) {
      candidate.attendancePercentage =
        item.attendancePercentage === null ? null : Number(item.attendancePercentage) || 0;
    }

    if (user?._id && mongoose.isValidObjectId(user._id)) {
      candidate.updatedBy = user._id;
    }
    await candidate.save();
    results.push(candidate);
  }

  await logAudit({
    unit,
    action: 'RANK_ALLOCATIONS_SAVED',
    entity: 'RankCandidate',
    changedBy: user?._id,
    after: { count: results.length },
    reason: `CTO Sir updated rank allocations & past progress for ${results.length} candidates`,
  });

  return { updatedCount: results.length };
}

/**
 * Pipeline 2 — 3rd-Year Direct Unit Rank Allotment
 * Lists active 3rd-year cadets directly from Central Cadet Directory.
 */
async function getThirdYearRankCadets({ unit = '3AB', search = '' }) {
  const query = {
    unit,
    status: 'active',
    year: { $in: [3, '3'] },
  };
  if (search && search.trim()) {
    const rx = new RegExp(search.trim(), 'i');
    query.$or = [{ name: rx }, { regimentalNo: rx }];
  }

  const cadets = await Cadet.find(query)
    .select('_id regimentalNo name rank gender department email')
    .sort({ regimentalNo: 1 })
    .lean();

  return cadets;
}

/**
 * Pipeline 2 — Promulgate 3rd-Year Direct Rank Allotments
 * Only updates cadets whose rank actually changed, and optionally emails only them.
 */
async function promulgateThirdYearRanks({ unit = '3AB', updates = [], notifyByEmail = false }, user) {
  const allowedRanks = new Set(['SUO', 'JUO', 'CSM', 'CQMS', 'SGT', 'CPL', 'LCPL', 'Cadet']);
  const cleanUpdates = (Array.isArray(updates) ? updates : []).filter(
    (u) => u && u.cadetId && allowedRanks.has(u.rank)
  );
  if (cleanUpdates.length === 0) {
    const err = new Error('No valid 3rd-year rank updates provided.');
    err.statusCode = 400;
    throw err;
  }

  const ids = cleanUpdates.map((u) => u.cadetId);
  const cadets = await Cadet.find({ _id: { $in: ids }, unit, year: { $in: [3, '3'] } });
  const cadetMap = new Map(cadets.map((c) => [String(c._id), c]));

  const changed = [];
  for (const item of cleanUpdates) {
    const cadet = cadetMap.get(String(item.cadetId));
    if (!cadet) continue;
    const prevRank = cadet.rank || 'Cadet';
    if (prevRank === item.rank) continue;

    cadet.rank = item.rank;
    await cadet.save();
    changed.push({
      cadetId: cadet._id,
      regimentalNo: cadet.regimentalNo,
      name: cadet.name,
      email: cadet.email,
      from: prevRank,
      to: item.rank,
    });
  }

  let emailNotification = null;
  if (notifyByEmail && changed.length > 0) {
    let sent = 0;
    let skipped = 0;
    for (const c of changed) {
      if (!c.email) {
        skipped += 1;
        continue;
      }
      try {
        await sendCadetStatusOrRankEmail({
          to: c.email,
          name: c.name,
          regimentalNo: c.regimentalNo,
          unit,
          changes: [{ label: '3rd-Year Rank Allotted', from: c.from, to: c.to }],
        });
        sent += 1;
      } catch (err) {
        console.error('[MAIL][RANK-3Y] Failed sending email:', err.message);
        skipped += 1;
      }
    }
    emailNotification = { sent, skipped };
  }

  if (changed.length > 0) {
    await logAudit({
      unit,
      action: 'RANK_3RD_YEAR_PROMULGATED',
      entity: 'Cadet',
      changedBy: user?._id,
      after: { changedCount: changed.length, changes: changed.map(({ regimentalNo, from, to }) => ({ regimentalNo, from, to })), emailNotification },
      reason: `Admin updated ${changed.length} 3rd-year rank allotment(s) via Rank Selection.`,
    });
  }

  return {
    updatedCount: changed.length,
    changes: changed.map(({ cadetId, regimentalNo, name, from, to }) => ({ cadetId, regimentalNo, name, from, to })),
    emailNotification,
  };
}

/**
 * Promulgate official ranks: updates Central Cadet Directory Cadet collection
 */
async function promulgateRanks({ unit = '3AB', cycleYear = '2026-2027', notifyByEmail = false }, user) {
  const candidates = await RankCandidate.find({ unit, cycleYear });
  if (candidates.length === 0) {
    const err = new Error('No rank candidates found to promulgate.');
    err.statusCode = 400;
    throw err;
  }

  const settings = await getSelectionSettings(unit, cycleYear);
  const sdAll = candidates.filter((c) => c.gender === 'SD');
  const swAll = candidates.filter((c) => c.gender === 'SW');

  const sdCpl = sdAll.filter((c) => c.allocatedRank === 'CPL').length;
  const sdLcpl = sdAll.filter((c) => c.allocatedRank === 'LCPL').length;
  const swCpl = swAll.filter((c) => c.allocatedRank === 'CPL').length;
  const swLcpl = swAll.filter((c) => c.allocatedRank === 'LCPL').length;

  const maxSdCpl = settings.p2Quota?.sd?.cpl || 1;
  const maxSdLcpl = settings.p2Quota?.sd?.lcpl || 2;
  const maxSwCpl = settings.p2Quota?.sw?.cpl || 1;
  const maxSwLcpl = settings.p2Quota?.sw?.lcpl || 2;

  if (sdCpl > maxSdCpl) {
    const err = new Error(`SD Corporal (CPL) allocation (${sdCpl}) exceeds authorized quota of ${maxSdCpl}.`);
    err.statusCode = 400;
    throw err;
  }
  if (sdLcpl > maxSdLcpl) {
    const err = new Error(`SD Lance Corporal (LCPL) allocation (${sdLcpl}) exceeds authorized quota of ${maxSdLcpl}.`);
    err.statusCode = 400;
    throw err;
  }
  if (swCpl > maxSwCpl) {
    const err = new Error(`SW Corporal (CPL) allocation (${swCpl}) exceeds authorized quota of ${maxSwCpl}.`);
    err.statusCode = 400;
    throw err;
  }
  if (swLcpl > maxSwLcpl) {
    const err = new Error(`SW Lance Corporal (LCPL) allocation (${swLcpl}) exceeds authorized quota of ${maxSwLcpl}.`);
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  const promotedCadetIds = [];
  for (const candidate of candidates) {
    candidate.promulgated = true;
    candidate.promulgatedAt = now;
    await candidate.save();

    // Promulgate into Central Cadet Directory
    await Cadet.findByIdAndUpdate(candidate.cadetId, {
      rank: candidate.allocatedRank,
    });
    if (candidate.allocatedRank && candidate.allocatedRank !== 'Cadet') {
      promotedCadetIds.push({ cadetId: candidate.cadetId, allocatedRank: candidate.allocatedRank });
    }
  }

  // CIS-04: Opt-in email ONLY to promoted 2nd-year cadets
  let emailNotification = null;
  if (notifyByEmail && promotedCadetIds.length > 0) {
    let sent = 0;
    let skipped = 0;
    try {
      const cadetDocs = await Cadet.find({
        _id: { $in: promotedCadetIds.map((p) => p.cadetId) },
      })
        .select('name email regimentalNo')
        .lean();
      const docMap = new Map(cadetDocs.map((d) => [String(d._id), d]));

      for (const item of promotedCadetIds) {
        const doc = docMap.get(String(item.cadetId));
        if (!doc?.email) {
          skipped += 1;
          continue;
        }
        try {
          await sendCadetStatusOrRankEmail({
            to: doc.email,
            name: doc.name,
            regimentalNo: doc.regimentalNo,
            unit,
            changes: [{ label: '2nd-Year Rank Promoted', from: 'Cadet', to: item.allocatedRank }],
          });
          sent += 1;
        } catch (err) {
          console.error('[MAIL][CIS-04] Failed sending rank mail:', err.message);
          skipped += 1;
        }
      }
      emailNotification = { sent, skipped };
    } catch (mailErr) {
      console.error('[MAIL][CIS-04] Rank email batch error:', mailErr.message);
      emailNotification = { sent, skipped: promotedCadetIds.length - sent, error: mailErr.message };
    }
  }

  await logAudit({
    unit,
    action: 'RANK_SELECTION_PROMULGATED',
    entity: 'RankCandidate',
    changedBy: user?._id,
    after: {
      totalCadets: candidates.length,
      promoted: {
        sd: { cpl: sdCpl, lcpl: sdLcpl },
        sw: { cpl: swCpl, lcpl: swLcpl },
      },
      emailNotification,
    },
    reason: `CTO Sir promulgated 2nd Year ranks into Central Cadet Directory (3AB: 1 CPL + 2 LCPL per wing)`,
  });

  return {
    promulgatedCount: candidates.length,
    summary: {
      sd: { cpl: sdCpl, lcpl: sdLcpl },
      sw: { cpl: swCpl, lcpl: swLcpl },
    },
    emailNotification,
    message: 'Official 2nd-Year ranks promulgated to Central Cadet Directory successfully!',
  };
}

/**
 * Update Pipeline 2 Settings (Activities, Max Marks, Quotas)
 */
async function updatePipeline2Settings(unit = '3AB', cycleYear = '2026-2027', updates, user) {
  const settings = await getSelectionSettings(unit, cycleYear);

  if (Array.isArray(updates.p2R1Activities)) {
    settings.p2R1Activities = updates.p2R1Activities;
  }
  if (updates.p2R2MaxMarks !== undefined) {
    settings.p2R2MaxMarks = Number(updates.p2R2MaxMarks) || 50;
  }
  if (updates.p2Quota) {
    settings.p2Quota = {
      sd: {
        cpl: Number(updates.p2Quota.sd?.cpl) || 1,
        lcpl: Number(updates.p2Quota.sd?.lcpl) || 2,
      },
      sw: {
        cpl: Number(updates.p2Quota.sw?.cpl) || 1,
        lcpl: Number(updates.p2Quota.sw?.lcpl) || 2,
      },
    };
  }

  await settings.save();

  await logAudit({
    unit,
    action: 'PIPELINE_2_SETTINGS_UPDATED',
    entity: 'SelectionSettings',
    entityId: settings._id,
    changedBy: user?._id,
    after: {
      p2R1Activities: settings.p2R1Activities,
      p2R2MaxMarks: settings.p2R2MaxMarks,
      p2Quota: settings.p2Quota,
    },
    reason: 'CTO Sir updated Pipeline 2 Rank Selection configuration',
  });

  return settings;
}

module.exports = {
  // Candidate actions
  sendCandidateRegistrationOtp,
  registerApplicant,
  loginApplicant,
  verifyCandidateForReset,
  resetCandidatePasswordWithToken,
  resetCandidatePassword,
  completeOnboarding,
  getApplicantProfile,
  submitRegimentalNo,

  // Admin actions (Pipeline 1)
  getSelectionSettings,
  getPublicSettings,
  updateSelectionSettings,
  uploadEnrollmentFormPdf,
  getApplicants,
  saveApplicantRoundScore,
  batchSaveRoundScores,
  updateApplicantStatus,
  notifyApplicantsStatus,
  togglePhysicalFormSubmitted,
  togglePhysicalFormForwarded,
  bulkTogglePhysicalFormSubmitted,
  bulkTogglePhysicalFormForwarded,
  getSelectionStats,

  // Admin actions (Pipeline 2)
  syncRankCandidates,
  getRankCandidates,
  batchSaveRankScores,
  saveRankAllocations,
  promulgateRanks,
  getThirdYearRankCadets,
  promulgateThirdYearRanks,
  updatePipeline2Settings,
};


const CampNotice = require('./models/campNotice.model');
const CampRecord = require('./models/campRecord.model');
const EventNotice = require('./models/eventNotice.model');
const EventSchedule = require('./models/eventSchedule.model');
const Cadet = require('../users/cadet.model');
const AttendanceSession = require('../attendance/models/session.model');
const AttendanceRecord = require('../attendance/models/record.model');
const { draftEventPlanViaAi, sanitizePrompt } = require('../../shared/ai');
const { logAudit } = require('../../shared/audit');
const { uploadFile } = require('../../shared/storage');
const { getUnitAdminEmails, sendActivityMilestoneEmail } = require('../../shared/mailer');

function pickMilestoneType(submittedCount, totalCount) {
  if (!totalCount || totalCount <= 0 || submittedCount <= 0) return null;
  if (submittedCount >= totalCount) return 'complete';
  if (totalCount >= 2 && submittedCount >= Math.ceil(totalCount / 2)) return 'half';
  if (submittedCount >= 1) return 'first';
  return null;
}

function mapEligibleYearNumbers(eligibleYears = []) {
  const nums = [];
  for (const label of eligibleYears || []) {
    const m = String(label || '').match(/([123])/);
    if (m) {
      const n = Number(m[1]);
      nums.push(n, String(n));
    }
  }
  return nums;
}

// ── Overview & Metrics ────────────────────────────────────────────────────────
async function getCampOverview(unit) {
  const [
    totalNotices,
    activeNotices,
    eligibleCadets,
    pendingPastClaimsCount,
    pendingFeedbackCount,
    activeCamps,
  ] = await Promise.all([
    CampNotice.countDocuments({ unit }),
    CampNotice.countDocuments({ unit, status: { $in: ['published', 'selection_closed', 'in_progress'] } }),
    Cadet.find({ unit, status: 'active', year: { $in: [2, 3, '2', '3'] } }).select('_id year').lean(),
    CampRecord.countDocuments({ unit, isPastCampClaim: true, verificationStatus: 'pending' }),
    CampRecord.countDocuments({ unit, isPastCampClaim: { $ne: true }, verificationStatus: 'pending' }),
    CampNotice.find({
      unit,
      status: { $in: ['published', 'selection_closed', 'in_progress'] },
    }).lean(),
  ]);

  const eligibleIds = eligibleCadets.map((c) => c._id);
  const verifiedRecords = eligibleIds.length > 0
    ? await CampRecord.find({
        unit,
        cadetId: { $in: eligibleIds },
        verificationStatus: 'verified',
      }).select('cadetId').lean()
    : [];

  // Count ONLY active 2nd & 3rd year cadets so KPI never drifts from Camp Records
  const cadetsWithCampsSet = new Set(verifiedRecords.map((r) => String(r.cadetId)));
  const completedByYear = { secondYear: 0, thirdYear: 0 };
  const pendingByYear = { secondYear: 0, thirdYear: 0 };

  eligibleCadets.forEach((c) => {
    const yr = Number(c.year);
    const hasCamp = cadetsWithCampsSet.has(String(c._id));
    if (yr === 2) {
      if (hasCamp) completedByYear.secondYear += 1;
      else pendingByYear.secondYear += 1;
    } else if (yr === 3) {
      if (hasCamp) completedByYear.thirdYear += 1;
      else pendingByYear.thirdYear += 1;
    }
  });

  const completedCount = completedByYear.secondYear + completedByYear.thirdYear;
  const pendingCampCount = pendingByYear.secondYear + pendingByYear.thirdYear;
  const totalActiveVacancies = activeCamps.reduce(
    (sum, c) => sum + (c.vacancies?.total || ((c.vacancies?.sd || 0) + (c.vacancies?.sw || 0)) || 0),
    0
  );

  return {
    totalNotices,
    activeNotices,
    totalCadets: eligibleCadets.length,
    completedCampCadets: completedCount,
    pendingCampCadets: pendingCampCount,
    completedByYear,
    pendingByYear,
    totalActiveVacancies,
    pendingPastClaimsCount,
    pendingFeedbackCount,
    pendingClaimsCount: pendingPastClaimsCount + pendingFeedbackCount,
  };
}

// Helper: auto-close camp voting if votingDeadline has passed
async function syncExpiredCampVoting(notices) {
  const list = Array.isArray(notices) ? notices : [notices];
  const now = new Date();
  const expiredIds = [];
  list.forEach((n) => {
    if (n && n.votingOpen && n.votingDeadline && now > new Date(n.votingDeadline)) {
      n.votingOpen = false;
      expiredIds.push(n._id);
    }
  });
  if (expiredIds.length > 0) {
    await CampNotice.updateMany(
      { _id: { $in: expiredIds } },
      { $set: { votingOpen: false } }
    );
  }
}

// ── Helper: Compute Cadet Drill Attendance % ─────────────────────────────────
async function computeCadetAttendancePercent(unit, cadetId) {
  try {
    const totalSessions = await AttendanceSession.countDocuments({ unit, status: 'closed' });
    if (totalSessions === 0) return null;
    const presentRecords = await AttendanceRecord.countDocuments({ unit, userId: cadetId, status: 'P' });
    return Math.round((presentRecords / totalSessions) * 100);
  } catch {
    return null;
  }
}

// ── Camp Notices CRUD ────────────────────────────────────────────────────────
async function createCampNotice(data, user) {
  const unit = data.unit || user.unit || '3AB';
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);

  const diffTime = Math.abs(end - start);
  const durationDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1 || 10;

  const isGirlsUnit = unit === '62AB';
  const rawSd = Number(data.vacancies?.sd || 0);
  const rawSw = Number(data.vacancies?.sw || 0);
  const rawTotal = Number(data.vacancies?.total || 0);
  const sdVac = isGirlsUnit ? 0 : Math.max(0, rawSd);
  const swVac = isGirlsUnit ? Math.max(0, rawSw || rawTotal) : Math.max(0, rawSw);
  const totalVac = isGirlsUnit ? swVac : Math.max(0, rawTotal || sdVac + swVac);

  const notice = await CampNotice.create({
    unit,
    title: data.title?.trim(),
    campType: data.campType || 'ANNUAL_TRAINING',
    location: data.location?.trim() || 'Silchar',
    startDate: start,
    endDate: end,
    durationDays,
    vacancies: {
      sd: sdVac,
      sw: swVac,
      total: totalVac,
    },
    eligibleYears: data.eligibleYears || ['2nd Year', '3rd Year'],
    eligibleCert: data.eligibleCert || 'all',
    applicationDeadline: data.applicationDeadline ? new Date(data.applicationDeadline) : null,
    votingOpen: false,
    votingDeadline: null,
    circularDocUrl: data.circularDocUrl || '',
    instructions: data.instructions || '',
    status: data.status || 'published',
    createdBy: user._id,
  });

  await logAudit({
    action: 'CAMP_NOTICE_CREATED',
    module: 'events',
    performedBy: user._id,
    unit,
    targetId: notice._id,
    targetCollection: 'camp_notices',
    after: { title: notice.title, campType: notice.campType },
  });

  return notice;
}

async function getCampNotices(unit, filters = {}) {
  const query = { unit };

  if (filters.status && filters.status !== 'all') {
    query.status = filters.status;
  }
  if (filters.campType && filters.campType !== 'all') {
    query.campType = filters.campType;
  }
  if (filters.search) {
    query.$or = [
      { title: { $regex: filters.search, $options: 'i' } },
      { location: { $regex: filters.search, $options: 'i' } },
    ];
  }

  const notices = await CampNotice.find(query).sort({ startDate: -1 }).lean();
  await syncExpiredCampVoting(notices);
  return notices;
}

async function getCampNoticeById(id, unit) {
  const notice = await CampNotice.findOne({ _id: id, unit }).lean();
  if (!notice) throw new Error('Camp notice not found.');
  await syncExpiredCampVoting([notice]);
  return notice;
}

async function updateCampNotice(id, data, user, effectiveUnit) {
  const unit = effectiveUnit || user.unit || '3AB';
  const notice = await CampNotice.findOne({ _id: id, unit });
  if (!notice) throw new Error('Camp notice not found.');

  const updateFields = [
    'title', 'campType', 'location', 'startDate', 'endDate',
    'eligibleYears', 'eligibleCert', 'applicationDeadline',
    'circularDocUrl', 'instructions', 'status',
  ];

  updateFields.forEach((field) => {
    if (data[field] !== undefined) {
      notice[field] = field === 'applicationDeadline'
        ? (data[field] ? new Date(data[field]) : null)
        : data[field];
    }
  });

  if (data.vacancies) {
    const isGirlsUnit = notice.unit === '62AB';
    const rawSd = Number(data.vacancies.sd || 0);
    const rawSw = Number(data.vacancies.sw || 0);
    const rawTotal = Number(data.vacancies.total || 0);
    const sd = isGirlsUnit ? 0 : Math.max(0, rawSd);
    const sw = isGirlsUnit ? Math.max(0, rawSw || rawTotal) : Math.max(0, rawSw);
    notice.vacancies = { sd, sw, total: isGirlsUnit ? sw : sd + sw };
  }

  if (notice.startDate && notice.endDate) {
    const start = new Date(notice.startDate);
    const end = new Date(notice.endDate);
    notice.durationDays = Math.ceil(Math.abs(end - start) / (1000 * 60 * 60 * 24)) + 1 || 10;
  }

  await notice.save();
  return notice;
}

async function updateCampVoting(campId, unit, payload = {}) {
  const notice = await CampNotice.findOne({ _id: campId, unit });
  if (!notice) {
    const err = new Error('Camp notice not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.votingDeadline !== undefined) {
    if (!payload.votingDeadline) {
      notice.votingDeadline = null;
    } else {
      const parsed = new Date(payload.votingDeadline);
      if (Number.isNaN(parsed.getTime())) {
        const err = new Error('Invalid voting closing date & time.');
        err.statusCode = 400;
        throw err;
      }
      notice.votingDeadline = parsed;
    }
  }

  if (payload.votingOpen !== undefined) {
    const wantOpen = Boolean(payload.votingOpen);
    if (wantOpen && notice.votingDeadline && new Date() > new Date(notice.votingDeadline)) {
      const err = new Error('Closing date & time is in the past. Update or clear it first.');
      err.statusCode = 400;
      throw err;
    }
    notice.votingOpen = wantOpen;
    if (wantOpen && notice.status === 'selection_closed') {
      notice.status = 'published';
    }
  }

  await notice.save();
  return notice.toObject();
}

async function deleteCampNotice(id, unit, user) {
  const notice = await CampNotice.findOneAndDelete({ _id: id, unit });
  if (!notice) throw new Error('Camp notice not found.');

  await logAudit({
    action: 'CAMP_NOTICE_DELETED',
    module: 'events',
    performedBy: user._id,
    unit,
    targetId: id,
    targetCollection: 'camp_notices',
  });

  return { message: 'Camp notice deleted successfully.' };
}

// ── Cadet Application / Expression of Interest ───────────────────────────────
async function applyForCamp(campId, cadetUser, applicationData = {}) {
  const unit = cadetUser.unit || '3AB';
  const notice = await CampNotice.findOne({ _id: campId, unit });
  if (!notice) throw new Error('Camp notice not found.');

  await syncExpiredCampVoting([notice]);

  if (notice.status !== 'published') {
    throw new Error('This camp is not currently open for applications.');
  }

  if (!notice.votingOpen) {
    throw new Error('Voting is not open for this camp right now.');
  }

  // Check deadline (new votingDeadline first, legacy applicationDeadline fallback)
  const activeDeadline = notice.votingDeadline || notice.applicationDeadline;
  if (activeDeadline && new Date() > new Date(activeDeadline)) {
    throw new Error('Voting deadline for this camp has passed.');
  }

  // Check if already applied
  const existingApplicant = notice.applicants.find(a => String(a.cadetId) === String(cadetUser._id));
  if (existingApplicant) {
    throw new Error('You have already applied for this camp.');
  }

  // Compute live parade attendance %
  const attendancePercent = await computeCadetAttendancePercent(unit, cadetUser._id);

  // Check if cadet already has verified past camps
  const pastCampsCount = await CampRecord.countDocuments({
    unit,
    cadetId: cadetUser._id,
    verificationStatus: 'verified',
  });

  const applicant = {
    cadetId: cadetUser._id,
    regimentalNo: cadetUser.regimentalNo || '',
    name: cadetUser.name || 'Cadet',
    rank: cadetUser.rank || 'Cadet',
    wing: cadetUser.gender === 'SW' ? 'SW' : 'SD',
    department: cadetUser.department || '',
    year: cadetUser.year || 2,
    status: 'applied',
    appliedAt: new Date(),
    specialSkills: applicationData.specialSkills || '',
    attendancePercent,
    hasAttendedPastCamp: pastCampsCount > 0,
  };

  notice.applicants.push(applicant);
  await notice.save();

  // 3-milestone alert (first / half / complete) to unit's active CTO & SUO
  try {
    const yearFilter = mapEligibleYearNumbers(notice.eligibleYears);
    const cadetQuery = { unit, status: 'active' };
    if (yearFilter.length > 0) cadetQuery.year = { $in: yearFilter };
    const totalCount = await Cadet.countDocuments(cadetQuery);
    const submittedCount = notice.applicants.length;
    const milestoneType = pickMilestoneType(submittedCount, totalCount);
    if (milestoneType) {
      const flagPath = `emailMilestones.${milestoneType}`;
      const locked = await CampNotice.findOneAndUpdate(
        { _id: notice._id, [flagPath]: { $ne: true } },
        { $set: { [flagPath]: true } },
        { new: true }
      );
      if (locked) {
        const recipients = await getUnitAdminEmails(unit);
        await sendActivityMilestoneEmail({
          to: recipients,
          unit,
          kind: 'camp',
          title: notice.title,
          submittedCount,
          totalCount,
          milestoneType,
        });
      }
    }
  } catch (mileErr) {
    console.error('[MAIL][CAMP-MILESTONE] Non-fatal alert error:', mileErr.message);
  }

  return {
    success: true,
    message: 'Your application for nomination has been submitted successfully!',
    applicant,
  };
}

// ── Admin Nomination Engine ──────────────────────────────────────────────────
async function nominateCadets(campId, nominations, adminUser) {
  const unit = adminUser.unit || '3AB';
  const notice = await CampNotice.findOne({ _id: campId, unit });
  if (!notice) throw new Error('Camp notice not found.');

  // nominations is array: [{ cadetId, status: 'nominated' | 'standby' | 'rejected' }]
  const nomMap = new Map(nominations.map(n => [String(n.cadetId), n.status]));

  notice.applicants.forEach((app) => {
    const targetStatus = nomMap.get(String(app.cadetId));
    if (targetStatus) {
      app.status = targetStatus;
    }
  });

  await notice.save();

  await logAudit({
    action: 'CAMP_CADETS_NOMINATED',
    module: 'events',
    performedBy: adminUser._id,
    unit,
    targetId: notice._id,
    targetCollection: 'camp_notices',
    metadata: { nominationCount: nominations.length },
  });

  return {
    success: true,
    message: 'Nomination decisions saved successfully!',
    notice,
  };
}

// ── Post-Camp Feedback & Achievements (Cadet & Admin) ────────────────────────
async function submitPostCampFeedback(campId, cadetUser, feedbackData) {
  const unit = cadetUser.unit || '3AB';
  const notice = await CampNotice.findOne({ _id: campId, unit });
  if (!notice) throw new Error('Camp notice not found.');

  const applicant = notice.applicants.find(a => String(a.cadetId) === String(cadetUser._id));
  if (!applicant) {
    throw new Error('You were not registered as an applicant for this camp.');
  }

  applicant.feedback = {
    attended: true,
    roleOrDuty: feedbackData.roleOrDuty || 'Cadet Participant',
    experience: feedbackData.experience || '',
    achievements: feedbackData.achievements || '',
    certificateNo: feedbackData.certificateNo || '',
    submittedAt: new Date(),
    verifiedByAdmin: false,
  };

  // Create a pending CampRecord so it appears in the Admin verification queue
  await CampRecord.findOneAndUpdate(
    { unit, cadetId: cadetUser._id, campNoticeId: notice._id },
    {
      unit,
      cadetId: cadetUser._id,
      regimentalNo: cadetUser.regimentalNo,
      name: cadetUser.name,
      wing: cadetUser.gender === 'SW' ? 'SW' : 'SD',
      department: cadetUser.department || '',
      year: cadetUser.year || 2,
      campName: notice.title,
      campType: notice.campType,
      yearAttended: new Date(notice.startDate).getFullYear() || new Date().getFullYear(),
      location: notice.location,
      datesRange: notice.duration || `${new Date(notice.startDate).toLocaleDateString()} to ${new Date(notice.endDate).toLocaleDateString()}`,
      certificateNo: feedbackData.certificateNo || '',
      roleOrDuty: feedbackData.roleOrDuty || 'Cadet',
      experience: feedbackData.experience || '',
      achievements: feedbackData.achievements || '',
      isPastCampClaim: false,
      verificationStatus: 'pending',
      campNoticeId: notice._id,
    },
    { upsert: true, new: true }
  );

  await notice.save();

  return {
    success: true,
    message: 'Post-camp feedback and achievements submitted for officer verification!',
  };
}

async function verifyPostCampFeedback(campId, cadetId, approvalData, adminUser) {
  const unit = adminUser.unit || '3AB';
  const notice = await CampNotice.findOne({ _id: campId, unit });
  if (!notice) throw new Error('Camp notice not found.');

  const applicant = notice.applicants.find(a => String(a.cadetId) === String(cadetId));
  if (!applicant) throw new Error('Applicant record not found.');

  const isApproved = approvalData.status === 'verified';

  if (isApproved) {
    applicant.status = 'attended';
    applicant.feedback.verifiedByAdmin = true;

    // Update CampRecord to verified
    await CampRecord.findOneAndUpdate(
      { unit, cadetId, campNoticeId: notice._id },
      {
        verificationStatus: 'verified',
        verifiedBy: adminUser._id,
        verifiedAt: new Date(),
      }
    );

    // Sync with Cadet profile camps and achievements arrays
    const cadet = await Cadet.findById(cadetId);
    if (cadet) {
      if (!cadet.camps.includes(notice.title)) {
        cadet.camps.push(notice.title);
      }
      if (applicant.feedback.achievements && !cadet.achievements.includes(applicant.feedback.achievements)) {
        cadet.achievements.push(applicant.feedback.achievements);
      }
      await cadet.save();
    }
  } else {
    applicant.status = 'absent';
    await CampRecord.findOneAndDelete({ unit, cadetId, campNoticeId: notice._id });
  }

  await notice.save();

  return {
    success: true,
    message: isApproved ? 'Camp completion and achievements officially verified!' : 'Camp attendance marked absent.',
  };
}

// ── Past Camp Self-Declaration (Mid-Tenure Transition) ────────────────────────
async function claimPastCamp(cadetUser, claimData) {
  const unit = cadetUser.unit || '3AB';

  const record = await CampRecord.create({
    unit,
    cadetId: cadetUser._id,
    regimentalNo: cadetUser.regimentalNo || '',
    name: cadetUser.name || 'Cadet',
    wing: cadetUser.gender === 'SW' ? 'SW' : 'SD',
    department: cadetUser.department || '',
    year: cadetUser.year || 2,
    campName: claimData.campName?.trim(),
    campType: claimData.campType || 'ANNUAL_TRAINING',
    yearAttended: Number(claimData.yearAttended) || (new Date().getFullYear() - 1),
    datesRange: claimData.datesRange?.trim() || '',
    location: claimData.location?.trim() || 'Silchar',
    certificateNo: claimData.certificateNo?.trim() || '',
    roleOrDuty: claimData.roleOrDuty?.trim() || 'Cadet',
    achievements: claimData.achievements?.trim() || '',
    experience: claimData.experience?.trim() || '',
    isPastCampClaim: true,
    verificationStatus: 'pending',
  });

  return {
    success: true,
    message: 'Past camp claim submitted! Admin will verify and update your B/C exam eligibility.',
    record,
  };
}

async function listPastCampClaims(unit, status = 'pending', cadetId = null) {
  const query = { unit };
  if (cadetId) {
    query.cadetId = cadetId;
  }
  if (status && status !== 'all') {
    query.verificationStatus = status;
  }
  return CampRecord.find(query).sort({ createdAt: -1 }).lean();
}

async function verifyPastCampClaim(claimId, approvalData, adminUser) {
  const unit = adminUser.unit || '3AB';
  const record = await CampRecord.findOne({ _id: claimId, unit });
  if (!record) throw new Error('Camp claim record not found.');

  const isApproved = approvalData.status === 'verified';
  record.verificationStatus = isApproved ? 'verified' : 'rejected';
  record.verifiedBy = adminUser._id;
  record.verifiedAt = new Date();
  if (approvalData.rejectionReason) record.rejectionReason = approvalData.rejectionReason;

  await record.save();

  if (isApproved) {
    const cadet = await Cadet.findById(record.cadetId);
    if (cadet) {
      if (!cadet.camps.includes(record.campName)) {
        cadet.camps.push(record.campName);
      }
      if (record.achievements && !cadet.achievements.includes(record.achievements)) {
        cadet.achievements.push(record.achievements);
      }
      await cadet.save();
    }
  }

  // Sync linked CampNotice applicant when verifying/rejecting a post-camp report
  if (record.campNoticeId) {
    const notice = await CampNotice.findOne({ _id: record.campNoticeId, unit });
    if (notice) {
      const applicant = (notice.applicants || []).find(
        (a) => String(a.cadetId) === String(record.cadetId)
      );
      if (applicant) {
        applicant.status = isApproved ? 'attended' : 'absent';
        if (applicant.feedback) {
          applicant.feedback.verifiedByAdmin = isApproved;
        }
        await notice.save();
      }
    }
  }

  await logAudit({
    action: isApproved ? 'PAST_CAMP_CLAIM_APPROVED' : 'PAST_CAMP_CLAIM_REJECTED',
    module: 'events',
    performedBy: adminUser._id,
    unit,
    targetId: record._id,
    targetCollection: 'camp_records',
    metadata: { cadetReg: record.regimentalNo, camp: record.campName },
  });

  return {
    success: true,
    message: isApproved ? 'Past camp verified and added to cadet profile!' : 'Past camp claim rejected.',
    record,
  };
}

// ── Master Unit Camp Ledger ──────────────────────────────────────────────────
async function getMasterCampLedger(unit, filters = {}) {
  // Camp eligibility strictly begins from 2nd year onwards (B & C cert aspirants)
  const cadetQuery = { unit, status: 'active', year: { $in: [2, 3, '2', '3'] } };

  if (filters.wing && filters.wing !== 'all') {
    cadetQuery.gender = filters.wing;
  }
  if (filters.year && filters.year !== 'all') {
    const yrMap = { '2': 2, '3': 3, '2nd Year': 2, '3rd Year': 3 };
    if (yrMap[filters.year]) {
      cadetQuery.year = yrMap[filters.year];
    }
  }
  if (filters.search) {
    cadetQuery.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { regimentalNo: { $regex: filters.search, $options: 'i' } },
      { department: { $regex: filters.search, $options: 'i' } },
    ];
  }

  const cadets = await Cadet.find(cadetQuery).sort({ year: -1, regimentalNo: 1 }).lean();
  const cadetIds = cadets.map(c => c._id);

  // Fetch all verified camp records for these cadets
  const verifiedRecords = await CampRecord.find({
    unit,
    cadetId: { $in: cadetIds },
    verificationStatus: 'verified',
  }).lean();

  const recordMap = new Map();
  verifiedRecords.forEach((r) => {
    const k = String(r.cadetId);
    if (!recordMap.has(k)) recordMap.set(k, []);
    recordMap.get(k).push(r);
  });

  // Assemble ledger rows
  const ledger = cadets.map((c) => {
    const records = recordMap.get(String(c._id)) || [];
    const campsCount = records.length;
    const campsNames = records.map(r => r.campName);
    const achievementsList = records.filter(r => r.achievements).map(r => r.achievements);

    // B/C Certificate Eligibility evaluation:
    // Rule: Cadets in 2nd or 3rd year MUST complete at least 1 camp
    const yr = Number(c.year) || 1;
    let examEligibility = 'NOT_APPLICABLE';
    if (yr === 2) {
      examEligibility = campsCount >= 1 ? 'ELIGIBLE' : 'PENDING_CAMP';
    } else if (yr === 3) {
      examEligibility = campsCount >= 1 ? 'ELIGIBLE' : 'PENDING_CAMP';
    }

    return {
      _id: c._id,
      regimentalNo: c.regimentalNo,
      name: c.name,
      rank: c.rank || 'Cadet',
      wing: c.gender === 'SW' ? 'SW' : 'SD',
      year: c.year,
      department: c.department || 'General',
      phone: c.phone || '',
      campsCount,
      camps: campsNames,
      campRecords: records,
      achievements: achievementsList,
      examEligibility,
    };
  });

  if (filters.eligibility && filters.eligibility !== 'all') {
    return ledger.filter(l => l.examEligibility === filters.eligibility);
  }

  return ledger;
}

// ── Roll of Honour (Prestigious Camps & Verified Awards) ─────────────────────
async function getRollOfHonour(unit) {
  const records = await CampRecord.find({
    unit,
    verificationStatus: 'verified',
    $or: [
      { campType: { $in: ['CENTRALLY_ORGANISED', 'ATTACHMENT', 'ADVENTURE', 'INTERNATIONAL'] } },
      { achievements: { $exists: true, $ne: '' } },
    ],
  })
    .sort({ yearAttended: -1, createdAt: -1 })
    .lean();

  return records;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ── INSTITUTIONAL EVENT MANAGEMENT & AI OPERATIONS ENGINE ────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

const NCC_EVENT_TEMPLATES = {
  NCC_DAY: {
    title: 'NCC Day Annual Celebration & Platoon Competitions',
    category: 'TRAINING_SPORTS',
    competitions: [
      'Squad Drill Competition (DST) - 12 Cadets Squad with Sentry & Marker',
      '.22 Rifle Weapon Stripping & Assembly Time Trial',
      'Military History & Rank Structure Quiz Championship',
      'Inter-Platoon Tug of War (SD & SW Combined)',
      'Platoon Volleyball Match (Best of 3 sets)',
      '100m Dash & 400m Relay',
    ],
    timeline: [
      '06:45 hrs - Cadets Assembly & Turnout Inspection at Netaji Subhash Ground',
      '07:30 hrs - Guard of Honour & National Salute to CTO Sir & Guest Dignitary',
      '08:00 hrs - Platoon March Past & Opening Drill Demonstration',
      '08:45 hrs - Inter-Section Drill Competition (DST)',
      '10:15 hrs - Military Quiz & Weapon Stripping Challenge',
      '11:15 hrs - Sports Arena: Tug of War & Volleyball Championship',
      '12:30 hrs - Prize Distribution, Rank Holder Felicitation & CTO Sir Address',
      '13:15 hrs - Special Refreshment & Bada Khana',
    ],
    duties: [
      'Parade Commander (SUO / UO)',
      'Contingent 2IC & Right Marker',
      'Guard of Honour Commander & 6 Guards',
      'Flag Pilot Escorts (2 Cadets)',
      'Ground Marking & Line Marshals (4 Cadets)',
      'Timekeeper & Scoreboard Committee (2 Cadets)',
      'First Aid & Water Station Team (2 Cadets)',
      'Media, Photography & Audio-Visual Lead (2 Cadets)',
      'Refreshment & Mess Distribution In-charge (4 Cadets)',
    ],
    dressCode: 'Uniform No. 1 (Khaki Drill, Beret with Red Hackle, Polished DM Boots, Belt & Lineyard) for Ceremonial; PT Tracksuit for Sports.',
    kitInstructions: 'Water bottle, polished belt & lineyard, crisp uniform turnout, trimmed haircut.',
    refreshmentsPlan: 'Breakfast: Boiled eggs/banana, fruit juice & sandwich; Lunch: Unit Bada Khana.',
  },
  INDEPENDENCE_DAY: {
    title: 'Independence Day Ceremonial Parade & Guard of Honour',
    category: 'CEREMONIAL',
    competitions: [
      'Ceremonial March Past Review',
      'Guard of Honour for Hon’ble Vice-Chancellor',
      'Patriotic Song & Cultural Presentation',
    ],
    timeline: [
      '06:15 hrs - Cadets Fall-in at AUS Central Ground & Final Turnout Inspection',
      '07:00 hrs - Guard of Honour Squad takes position at Administrative Building',
      '07:45 hrs - Arrival of Hon’ble Vice-Chancellor & National Salute',
      '08:00 hrs - Flag Hoisting Ceremony & National Anthem',
      '08:15 hrs - Ceremonial March Past by 3 Assam Bn SD & 62 Assam Girls Bn SW',
      '08:45 hrs - Vice-Chancellor’s Address & Commendation Distribution',
      '09:30 hrs - High Tea & Refreshments for Cadets',
    ],
    duties: [
      'Parade Commander (SUO)',
      'Guard Commander (UO)',
      'Guard of Honour Contingent (18 Cadets: 12 SD + 6 SW)',
      'National Flag Pilot Escorts (2 Senior Cadets)',
      'VIP Dais Escort & Usher Squad (4 Cadets)',
      'Sound & Bugle Call Support',
      'Refreshment Committee',
    ],
    dressCode: 'Uniform No. 1 (High Turnout: Starched Khaki, Hackle, White Gloves for Pilot, Polished Brassware & DM Boots).',
    kitInstructions: 'White cotton drill gloves for pilots, beret badge polished with Brasso, ironed uniform creases.',
    refreshmentsPlan: 'University high tea, sweet box and refreshment packets.',
  },
  REPUBLIC_DAY: {
    title: 'Republic Day Ceremonial Parade & Institutional Review',
    category: 'CEREMONIAL',
    competitions: [
      'Squad March Past Review',
      'National Anthem Contingent Salute',
      'University Dignitary Guard of Honour',
    ],
    timeline: [
      '06:15 hrs - Fall-in, Sizing & Squad Dressing',
      '07:15 hrs - Quarter Guard & Dais Inspection',
      '08:00 hrs - Flag Hoisting by Hon’ble Vice Chancellor',
      '08:15 hrs - March Past with Band Cadence',
      '09:00 hrs - Republic Day Address & Institutional Honors',
      '09:45 hrs - Refreshment Distribution',
    ],
    duties: [
      'Parade Commander',
      'Platoon Sizing Sergeant',
      'Guard of Honour Squad',
      'Dignitary Escort Team',
      'Stage & Protocol Support',
    ],
    dressCode: 'Uniform No. 1 Ceremonial (Complete Accoutrements, Creased Drill, DM Boots).',
    kitInstructions: 'Uniform No. 1 full set, clean beret with red hackle, black belt with polished buckle.',
    refreshmentsPlan: 'Institutional morning breakfast pack & hot tea.',
  },
  CONVOCATION_GUARD: {
    title: 'University Convocation Guard of Honour & VIP Protocol',
    category: 'PROTOCOL',
    competitions: ['VIP Ceremonial Quarter Guard', 'Convocation Academic Procession Pilot Escort'],
    timeline: [
      '07:00 hrs - Sizing & Turnout Drill at Main Auditorium Gate',
      '08:30 hrs - Guard Positioned for Governor / Chancellor / Chief Guest',
      '09:30 hrs - Rashtriya Salute / General Salute on VIP Arrival',
      '10:00 hrs - Piloting the Chancellor Academic Procession into Convocation Hall',
      '13:30 hrs - Departure Salute & Debriefing',
    ],
    duties: [
      'Quarter Guard Commander',
      '6 Sentry Guards (Selected based on 80%+ Drill Attendance)',
      '2 Procession Pilots (Sword / Cane Turnout)',
      'Auditorium Door Sentry & Security Liaison',
    ],
    dressCode: 'Crisp Uniform No. 1 with White Gloves, Red Scarf/Lineyard, Mirror-shined DM Boots.',
    kitInstructions: 'White gloves, ceremonial lineyard, mirror-finish boot polish, beret with fresh hackle.',
    refreshmentsPlan: 'Convocation VIP lunch and refreshment pack.',
  },
  SWACHH_BHARAT: {
    title: 'Swachh Bharat Abhiyan & Puneet Sagar Campus Drive',
    category: 'SSCD',
    competitions: ['Cleanliness Zone Clearance Challenge', 'Plastic Waste Segregation Drive', 'Anti-Pollution Poster Drive'],
    timeline: [
      '06:45 hrs - Assembly & Briefing on Waste Segregation & Safety',
      '07:15 hrs - Division into 4 Zone Squads (Central Library, Hostels, Lake Area, Main Gate)',
      '07:30 hrs - Intensive Cleanliness & Plastic Retrieval Drive',
      '10:00 hrs - Weighing & Segregation of Collected Waste (Handover to Municipal Van)',
      '10:45 hrs - Swachhata Pledge & Certificate of Appreciation',
      '11:15 hrs - Refreshments & Sanitization',
    ],
    duties: [
      'Zone Captains (4 UOs / Sergeants)',
      'Safety, Gloves & Mask Logistics Lead',
      'Waste Weighing & Record Keeping In-charge',
      'Media, Geo-tag Photography & Documentation Lead',
      'Refreshments & First Aid Team',
    ],
    dressCode: 'AUS-NCC PT Tracksuit / Unit Polo T-Shirt with Cap & Gloves.',
    kitInstructions: 'Rubber gloves, reusable water bottle, sports shoes, cap.',
    refreshmentsPlan: 'Energy drinks (ORS/Glucose), bananas and biscuits.',
  },
  BLOOD_DONATION: {
    title: 'Mega Blood Donation Camp (Life Saver AUS-NCC)',
    category: 'SSCD',
    competitions: ['Donor Mobilization Drive', 'Peer Awareness Campaign'],
    timeline: [
      '08:30 hrs - Setup of Donation Beds & Medical Team Reception (Silchar Medical College)',
      '09:15 hrs - Inauguration by CTO Sir & University Medical Officer',
      '09:30 hrs - Donor Registration, Blood Pressure & Hemoglobin Screening',
      '10:00 to 14:00 hrs - Continuous Voluntary Blood Donation',
      '14:15 hrs - Distribution of Donor Badges, Refreshment Packs & Certificates',
      '15:00 hrs - Handover of Blood Units to Blood Bank & Final Count',
    ],
    duties: [
      'Registration & Consent Desk Lead',
      'Donor Care & Recovery Attendants (4 Cadets)',
      'Doctor & Nursing Staff Liaison',
      'Certificate & Badge Distribution Team',
      'Juice, Glucose & Biscuit Station In-charge',
    ],
    dressCode: 'Clean Working Uniform or Official NCC Tracksuit.',
    kitInstructions: 'Writing clipboard, pen, volunteer badge.',
    refreshmentsPlan: 'Fruit juice, milk, fruits and glucose for all donor cadets.',
  },
  FIRING_RANGE_DAY: {
    title: '.22 Deluxe Rifle Range Firing Practice & Best Firer Test',
    category: 'TRAINING_SPORTS',
    competitions: ['Grouping Capacity Test (100m)', 'Application Firing (.22 Deluxe Rifle)', 'Best Marksman Trophy'],
    timeline: [
      '06:30 hrs - Weapon Requisition & Range Safety Briefing',
      '07:15 hrs - Butt Party & Target Setup at Range Grounds',
      '07:45 hrs - Relay 1: Lying Position Practice (5 rounds)',
      '09:30 hrs - Relay 2: Application Scoring (5 rounds)',
      '11:30 hrs - Target Scoring & Best Firer Tabulation',
      '12:30 hrs - Weapon Cleaning, Inspection & Armory Return',
    ],
    duties: [
      'Range Safety Officer (CTO Sir)',
      'Firing Point Commander (SUO)',
      'Ammunition & Magazine In-charge (2 Cadets)',
      'Butt Party & Target Markers (4 Cadets)',
      'Range Sentry & Red Flag Guards (2 Cadets)',
    ],
    dressCode: 'Field Training Khaki Uniform with Combat Boots.',
    kitInstructions: 'Earplugs, water bottle, ground sheet.',
    refreshmentsPlan: 'Energy biscuits, bananas and electrolyte solution.',
  },
};

// ── AI Planning & Strategy Engine ───────────────────────────────────────────
async function generateAIEventPlan({ eventKey, eventName, promptType, customPrompt, currentPlan }) {
  let matchedKey = eventKey?.toUpperCase();
  if (!matchedKey || !NCC_EVENT_TEMPLATES[matchedKey]) {
    const keys = Object.keys(NCC_EVENT_TEMPLATES);
    matchedKey = keys.find(k => (eventName || '').toUpperCase().includes(k)) || 'NCC_DAY';
  }

  const template = NCC_EVENT_TEMPLATES[matchedKey] || NCC_EVENT_TEMPLATES.NCC_DAY;
  const safeCustom = sanitizePrompt(customPrompt || '', 400);

  // Try live Sarthi AI if configured, else fall back cleanly to baseline templates
  const aiRes = await draftEventPlanViaAi({
    eventName: eventName || template.title,
    category: template.category,
    promptType: promptType || 'comprehensive',
    customPrompt: safeCustom,
    currentPlan: currentPlan || null,
  });

  if (aiRes && aiRes.plan) {
    const p = aiRes.plan;
    const duties = Array.isArray(p.taskSegments) && p.taskSegments.length > 0
      ? p.taskSegments.map((s) => `${s.segmentName} (Lead: ${s.leadRole}, Volunteers: ${s.volunteerCount || 4})`)
      : template.duties;

    return {
      success: true,
      provider: aiRes.provider,
      promptType: promptType || 'comprehensive',
      eventTitle: p.eventTitle || template.title,
      category: template.category,
      activities: Array.isArray(p.activities) ? p.activities : template.competitions,
      logisticsItems: Array.isArray(p.logisticsItems) ? p.logisticsItems : [],
      taskSegments: Array.isArray(p.taskSegments) ? p.taskSegments : [],
      competitions: Array.isArray(p.activities) ? p.activities : template.competitions,
      timeline: Array.isArray(p.timeline) ? p.timeline : template.timeline,
      schedule: Array.isArray(p.timeline) ? p.timeline : template.timeline,
      dutyAppointments: duties,
      dressCode: p.dressCode || template.dressCode,
      kitInstructions: p.kitInstructions || template.kitInstructions,
      refreshmentsPlan: p.refreshmentsPlan || template.refreshmentsPlan,
      contingencyPlan: p.contingencyPlan || 'Shift ceremony to AUS Indoor Gymnasium in case of rain.',
      replySummary: p.replySummary || '',
      recommendations: {
        competitions: Array.isArray(p.activities) ? p.activities : template.competitions,
        innovativeIdeasThisYear: Array.isArray(p.logisticsItems) ? p.logisticsItems : [],
      },
    };
  }

  if (promptType === 'ideation') {
    return {
      success: true,
      provider: 'local_fallback',
      promptType: 'ideation',
      eventTitle: template.title,
      recommendations: {
        focus: 'High-energy Cadet Engagement & Platoon Spirit',
        competitions: template.competitions,
        innovativeIdeasThisYear: [
          'Introduce Inter-Platoon Trophy for Combined Drill & Sports Performance.',
          'Special Felicitation Ceremony for University Ex-Rank Holders & Camp Achievers.',
          'Live Display Board showcasing cadet photos and achievements for visiting students.',
          'Peer Knowledge Challenge: Cadets quiz junior cadets on NCC General knowledge.',
        ],
        estimatedCadetStrength: '60 to 75 Cadets (SD & SW)',
      },
    };
  }

  if (promptType === 'timeline') {
    return {
      success: true,
      provider: 'local_fallback',
      promptType: 'timeline',
      eventTitle: template.title,
      schedule: template.timeline,
      contingencyPlan: 'In case of inclement weather, shift sports and ceremony to AUS Indoor Gymnasium.',
    };
  }

  if (promptType === 'duties') {
    return {
      success: true,
      provider: 'local_fallback',
      promptType: 'duties',
      eventTitle: template.title,
      dutyAppointments: template.duties,
      dressCode: template.dressCode,
      kitInstructions: template.kitInstructions,
      refreshmentsPlan: template.refreshmentsPlan,
    };
  }

  // Comprehensive Plan fallback
  return {
    success: true,
    provider: 'local_fallback',
    promptType: 'comprehensive',
    eventTitle: template.title,
    category: template.category,
    competitions: template.competitions,
    timeline: template.timeline,
    dutyAppointments: template.duties,
    dressCode: template.dressCode,
    kitInstructions: template.kitInstructions,
    refreshmentsPlan: template.refreshmentsPlan,
    customNotes: safeCustom ? `Tailored for: ${safeCustom}` : '',
  };
}

// ── Event Notice CRUD & Operational Workflow ─────────────────────────────────

async function syncExpiredVoting(event) {
  if (
    event &&
    event.votingOpen &&
    event.votingDeadline &&
    new Date() > new Date(event.votingDeadline)
  ) {
    event.votingOpen = false;
    await event.save();
  }
  return event;
}

async function getInstitutionalEvents({ status, eventType }) {
  // Institutional campus events are shared across 3AB and 62AB
  const query = {};
  if (status && status !== 'all') query.status = status;
  if (eventType && eventType !== 'all') query.eventType = eventType;
  const list = await EventNotice.find(query).sort({ date: -1 });
  const now = new Date();
  for (const evt of list) {
    if (evt.votingOpen && evt.votingDeadline && now > new Date(evt.votingDeadline)) {
      evt.votingOpen = false;
      await evt.save();
    }
  }
  return list.map((e) => e.toObject());
}

async function getInstitutionalEventById(eventId) {
  const event = await EventNotice.findOne({ _id: eventId });
  if (!event) throw new Error('Event circular not found.');
  await syncExpiredVoting(event);
  return event.toObject();
}

async function getEventCalendar({ unit = '3AB', year }) {
  const currentYear = Number(year) || new Date().getFullYear();
  const startOfYear = new Date(currentYear, 0, 1);
  const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59);

  const [institutionalEvents, camps] = await Promise.all([
    EventNotice.find({
      date: { $gte: startOfYear, $lte: endOfYear },
    }).lean(),
    CampNotice.find({
      unit,
      startDate: { $gte: startOfYear, $lte: endOfYear },
    }).lean(),
  ]);

  const calendarItems = [];

  institutionalEvents.forEach(e => {
    calendarItems.push({
      id: e._id,
      title: e.title,
      itemType: 'event',
      category: e.eventType,
      date: e.date,
      endDate: e.endDate || e.date,
      venue: e.venue,
      dressCode: e.dressCode,
      status: e.status,
      volunteersCount: (e.volunteers || []).length,
      nominatedCount: (e.volunteers || []).filter(v => v.status === 'nominated').length,
    });
  });

  camps.forEach(c => {
    calendarItems.push({
      id: c._id,
      title: c.title,
      itemType: 'camp',
      category: c.campType,
      date: c.startDate,
      endDate: c.endDate,
      venue: c.location,
      status: c.status,
      vacancies: c.vacancies?.total || 0,
      applicantsCount: (c.applicants || []).length,
    });
  });

  // Sort chronologically
  calendarItems.sort((a, b) => new Date(a.date) - new Date(b.date));
  return calendarItems;
}

async function createEventDraft(payload, user) {
  const unit = payload.unit || user.unit || '3AB';
  const event = await EventNotice.create({
    unit,
    title: payload.title.trim(),
    eventType: payload.eventType || 'CEREMONIAL',
    date: new Date(payload.date),
    endDate: payload.endDate ? new Date(payload.endDate) : undefined,
    reportingTime: payload.reportingTime || '06:45 AM',
    venue: payload.venue || 'Netaji Subhash Ground, Assam University Silchar',
    dressCode: payload.dressCode || 'Uniform No. 1 (Khaki Drill + Beret & Red Hackle + Polished DM Boots)',
    kitInstructions: payload.kitInstructions || 'Water bottle, polished belt & lineyard, crisp uniform turnout.',
    refreshmentsPlan: payload.refreshmentsPlan || 'Official breakfast & energy drink arranged at AUS-NCC Platoon HQ.',
    agenda: Array.isArray(payload.agenda) ? payload.agenda : (payload.agenda ? [payload.agenda] : []),
    availableRoles: Array.isArray(payload.availableRoles) && payload.availableRoles.length > 0
      ? payload.availableRoles
      : [
          'Contingent Drill Squad',
          'Guard of Honour Sentry',
          'Flag Pilot Escort',
          'Tug of War Competitor',
          'Sports & Volleyball Team',
          'Quiz & Debate Team',
          'First Aid & Water Station',
          'Media & Photography Lead',
          'Mess & Refreshment In-charge',
        ],
    status: 'draft',
    aiPlanData: payload.aiPlanData || null,
    createdBy: user._id,
  });

  await logAudit({
    action: 'EVENT_DRAFT_CREATED',
    module: 'events',
    performedBy: user._id,
    unit,
    targetId: event._id,
    targetCollection: 'event_notices',
    metadata: { title: event.title, date: event.date },
  });

  return event;
}

async function updateEventDraft(eventId, payload, user) {
  const unit = user.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId, unit });
  if (!event) throw new Error('Event circular not found.');

  if (payload.title) event.title = payload.title.trim();
  if (payload.eventType) event.eventType = payload.eventType;
  if (payload.date) event.date = new Date(payload.date);
  if (payload.endDate) event.endDate = new Date(payload.endDate);
  if (payload.reportingTime) event.reportingTime = payload.reportingTime;
  if (payload.venue) event.venue = payload.venue;
  if (payload.dressCode) event.dressCode = payload.dressCode;
  if (payload.kitInstructions) event.kitInstructions = payload.kitInstructions;
  if (payload.refreshmentsPlan) event.refreshmentsPlan = payload.refreshmentsPlan;
  if (Array.isArray(payload.agenda)) event.agenda = payload.agenda;
  if (Array.isArray(payload.availableRoles)) event.availableRoles = payload.availableRoles;
  if (payload.aiPlanData) event.aiPlanData = payload.aiPlanData;

  await event.save();
  return event;
}

async function approveAndPublishEvent(eventId, user) {
  const unit = user.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId, unit });
  if (!event) throw new Error('Event circular not found.');

  event.status = 'approved_published';
  event.approvedBy = user._id;
  event.approvedAt = new Date();
  await event.save();

  await logAudit({
    action: 'EVENT_APPROVED_PUBLISHED',
    module: 'events',
    performedBy: user._id,
    unit,
    targetId: event._id,
    targetCollection: 'event_notices',
    metadata: { title: event.title },
  });

  return event;
}

async function volunteerForEvent(eventId, cadetUser, rolePreference) {
  const unit = cadetUser.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId });
  if (!event) throw new Error('Event circular not found.');

  await syncExpiredVoting(event);
  if (event.status !== 'approved_published') {
    throw new Error('This event is not open for role voting.');
  }
  if (!event.votingOpen) {
    throw new Error('Role voting is currently closed for this event.');
  }

  const existing = (event.volunteers || []).find(v => String(v.cadetId) === String(cadetUser._id));
  if (existing) {
    throw new Error('You have already volunteered for this event.');
  }

  // Fetch live drill attendance %
  const attendancePercent = await computeCadetAttendancePercent(unit, cadetUser._id);

  const volunteer = {
    cadetId: cadetUser._id,
    regimentalNo: cadetUser.regimentalNo || '',
    name: cadetUser.name || 'Cadet',
    rank: cadetUser.rank || 'Cadet',
    year: cadetUser.year || 1,
    wing: cadetUser.gender === 'SW' ? 'SW' : 'SD',
    unit,
    phone: cadetUser.phone || '',
    rolePreference: rolePreference || 'General Volunteer',
    assignedRole: '',
    status: 'applied',
    attendancePercent,
    appliedAt: new Date(),
  };

  event.volunteers.push(volunteer);
  await event.save();

  // Unit-scoped 3-milestone alert (first / half / complete) to voting cadet's active CTO & SUO
  try {
    const totalCount = await Cadet.countDocuments({ unit, status: 'active' });
    const submittedCount = event.volunteers.filter((v) => (v.unit || event.unit) === unit).length;
    const milestoneType = pickMilestoneType(submittedCount, totalCount);
    if (milestoneType) {
      const flagPath = `emailMilestones.${unit}.${milestoneType}`;
      const locked = await EventNotice.findOneAndUpdate(
        { _id: event._id, [flagPath]: { $ne: true } },
        { $set: { [flagPath]: true } },
        { new: true }
      );
      if (locked) {
        const recipients = await getUnitAdminEmails(unit);
        await sendActivityMilestoneEmail({
          to: recipients,
          unit,
          kind: 'event',
          title: event.title,
          submittedCount,
          totalCount,
          milestoneType,
        });
      }
    }
  } catch (mileErr) {
    console.error('[MAIL][EVENT-MILESTONE] Non-fatal alert error:', mileErr.message);
  }

  return {
    success: true,
    message: 'Your volunteering request has been registered with the Unit!',
    volunteer,
  };
}

async function nominateEventSquad(eventId, nominations, adminUser) {
  const unit = adminUser.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId, unit });
  if (!event) throw new Error('Event circular not found.');

  // nominations: array of { cadetId, status: 'confirmed' | 'pending' | 'rejected' | 'nominated', assignedRole, rollCall }
  const nomMap = new Map(nominations.map(n => [String(n.cadetId), n]));

  event.volunteers.forEach(v => {
    const dec = nomMap.get(String(v.cadetId));
    if (dec) {
      if (dec.status) v.status = dec.status;
      if (dec.assignedRole !== undefined) v.assignedRole = dec.assignedRole;
      if (dec.rollCall !== undefined) v.rollCall = dec.rollCall;
    }
  });

  await event.save();

  await logAudit({
    action: 'EVENT_SQUAD_NOMINATED',
    module: 'events',
    performedBy: adminUser._id,
    unit,
    targetId: event._id,
    targetCollection: 'event_notices',
    metadata: { count: nominations.length },
  });

  return event;
}

async function updateEventRoles(eventId, roleQuotas, adminUser) {
  const unit = adminUser.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId, unit });
  if (!event) throw new Error('Event circular not found.');

  if (Array.isArray(roleQuotas)) {
    event.roleQuotas = roleQuotas.map(r => ({
      roleName: String(r.roleName).trim(),
      neededStrength: Number(r.neededStrength) || 1,
    }));
    event.availableRoles = event.roleQuotas.map(r => r.roleName);
  }

  await event.save();
  return event;
}

async function updateReportingTimeAndNotify(eventId, reportingTime, adminUser) {
  const unit = adminUser.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId, unit });
  if (!event) throw new Error('Event circular not found.');

  event.reportingTime = reportingTime;
  event.reportingTimeNotified = true;
  await event.save();

  await logAudit({
    action: 'EVENT_REPORTING_TIME_SET',
    module: 'events',
    performedBy: adminUser._id,
    unit,
    targetId: event._id,
    targetCollection: 'event_notices',
    metadata: { reportingTime },
  });

  return event;
}

async function markEventAttendance(eventId, attendanceRecords, adminUser) {
  const unit = adminUser.unit || '3AB';
  const event = await EventNotice.findOne({ _id: eventId, unit });
  if (!event) throw new Error('Event circular not found.');

  // attendanceRecords: [{ cadetId, rollCall: 'present' | 'absent' | 'none', status: 'attended' | 'absent' }]
  const attMap = new Map(attendanceRecords.map(a => [String(a.cadetId), a]));

  event.volunteers.forEach(v => {
    const st = attMap.get(String(v.cadetId));
    if (st) {
      if (st.rollCall) {
        v.rollCall = st.rollCall;
        if (st.rollCall === 'present') v.status = 'attended';
        else if (st.rollCall === 'absent') v.status = 'absent';
      }
      if (st.status) v.status = st.status;
    }
  });

  await event.save();

  return {
    success: true,
    message: 'Event roll call attendance updated successfully!',
  };
}

async function updateEventVoting(eventId, payload = {}) {
  const event = await EventNotice.findById(eventId);
  if (!event) {
    const err = new Error('Event not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.votingDeadline !== undefined) {
    if (!payload.votingDeadline) {
      event.votingDeadline = null;
    } else {
      const parsed = new Date(payload.votingDeadline);
      if (Number.isNaN(parsed.getTime())) {
        const err = new Error('Invalid voting deadline.');
        err.statusCode = 400;
        throw err;
      }
      event.votingDeadline = parsed;
    }
  }

  if (payload.votingOpen !== undefined) {
    const wantOpen = Boolean(payload.votingOpen);
    if (wantOpen && event.votingDeadline && new Date() > new Date(event.votingDeadline)) {
      const err = new Error('Voting deadline is in the past. Update or clear the deadline first.');
      err.statusCode = 400;
      throw err;
    }
    event.votingOpen = wantOpen;
  }

  await event.save();
  return event.toObject();
}

async function uploadEventMomentPhoto(eventId, fileBuffer, mimeType = 'image/jpeg') {
  const event = await EventNotice.findById(eventId);
  if (!event) {
    const err = new Error('Event not found.');
    err.statusCode = 404;
    throw err;
  }

  const currentPhotos = Array.isArray(event.dossier?.photos) ? event.dossier.photos : [];
  if (currentPhotos.length >= 2) {
    const err = new Error('Maximum 2 moment photos are allowed per event.');
    err.statusCode = 400;
    throw err;
  }

  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const key = `events/moments/${eventId}_${Date.now()}.${ext}`;
  const photoUrl = await uploadFile(fileBuffer, key, mimeType);

  if (!event.dossier) event.dossier = {};
  event.dossier.photos = [...currentPhotos, photoUrl];
  event.markModified('dossier');
  await event.save();

  return { photoUrl, photos: event.dossier.photos };
}

async function saveEventDossier(eventId, dossierPayload, adminUser) {
  const event = await EventNotice.findById(eventId);
  if (!event) throw new Error('Event circular not found.');

  const isAlreadyCompleted = event.status === 'completed';
  const computedSD = (event.volunteers || []).filter(
    (v) => (v.rollCall === 'present' || v.status === 'attended') && v.wing === 'SD'
  ).length;
  const computedSW = (event.volunteers || []).filter(
    (v) => (v.rollCall === 'present' || v.status === 'attended') && v.wing === 'SW'
  ).length;

  const turnoutSD =
    dossierPayload.turnoutSD !== undefined && dossierPayload.turnoutSD !== ''
      ? Number(dossierPayload.turnoutSD)
      : isAlreadyCompleted
      ? (event.dossier?.turnoutSD || 0)
      : computedSD;
  const turnoutSW =
    dossierPayload.turnoutSW !== undefined && dossierPayload.turnoutSW !== ''
      ? Number(dossierPayload.turnoutSW)
      : isAlreadyCompleted
      ? (event.dossier?.turnoutSW || 0)
      : computedSW;
  const totalTurnout = turnoutSD + turnoutSW;

  const incomingMetrics = dossierPayload.impactMetrics;
  const parsedMetrics = Array.isArray(incomingMetrics)
    ? incomingMetrics.map((m) => String(m).trim()).filter(Boolean)
    : typeof incomingMetrics === 'string' && incomingMetrics.trim()
    ? incomingMetrics.split(',').map((m) => m.trim()).filter(Boolean)
    : (event.dossier?.impactMetrics || []);

  const incomingPhotos = Array.isArray(dossierPayload.photos)
    ? dossierPayload.photos.slice(0, 2)
    : (event.dossier?.photos || []);

  event.dossier = {
    turnoutSD,
    turnoutSW,
    totalTurnout,
    dignitaries: Array.isArray(dossierPayload.dignitaries)
      ? dossierPayload.dignitaries
      : (event.dossier?.dignitaries || []),
    impactMetrics: parsedMetrics,
    photos: incomingPhotos,
    momentsLink:
      dossierPayload.momentsLink !== undefined
        ? String(dossierPayload.momentsLink || '').trim()
        : (event.dossier?.momentsLink || ''),
    summary:
      dossierPayload.summary !== undefined
        ? String(dossierPayload.summary || '').trim()
        : (event.dossier?.summary || ''),
    completedAt: event.dossier?.completedAt || new Date(),
    completedBy: event.dossier?.completedBy || adminUser._id,
  };

  event.status = 'completed';
  event.votingOpen = false;
  event.markModified('dossier');
  await event.save();

  await logAudit({
    action: isAlreadyCompleted ? 'EVENT_HIGHLIGHTS_UPDATED' : 'EVENT_COMPLETED',
    module: 'events',
    performedBy: adminUser._id,
    unit: adminUser.unit || event.unit,
    targetId: event._id,
    targetCollection: 'event_notices',
    metadata: { totalTurnout },
  });

  return event.toObject();
}

async function deleteCompletedEventsByYear(year) {
  const numericYear = Number(year);
  if (!Number.isInteger(numericYear) || numericYear < 2000 || numericYear > 2100) {
    const err = new Error('Please provide a valid year.');
    err.statusCode = 400;
    throw err;
  }
  const start = new Date(Date.UTC(numericYear, 0, 1, 0, 0, 0));
  const end = new Date(Date.UTC(numericYear, 11, 31, 23, 59, 59, 999));
  const result = await EventNotice.deleteMany({
    status: 'completed',
    date: { $gte: start, $lte: end },
  });
  return { deletedCount: result.deletedCount || 0, year: numericYear };
}

async function deleteEvent(eventId, adminUser) {
  const unit = adminUser.unit || '3AB';
  const event = await EventNotice.findOneAndDelete({ _id: eventId, unit });
  if (!event) throw new Error('Event not found.');
  return { success: true, message: 'Event notice removed.' };
}

// ── Event Settings / Annual Event Calendar Catalog ───────────────────────────
// Starter catalog seeded once per unit (all real celebrating dates — zero undated entries).
const STARTER_EVENT_CATALOG = [
  // National Days (CEREMONIAL) — unique dated entries (1 per date; NCC Day kept on 16-04)
  { key: 'ARMY_DAY', title: 'Indian Army Day', category: 'CEREMONIAL', month: 1, day: 15, repeatYearly: true, description: 'Parade, weapon awareness, and military history lecture.' },
  { key: 'PARAKRAM_DIWAS', title: 'Parakram Diwas', category: 'CEREMONIAL', month: 1, day: 23, repeatYearly: true, description: 'Netaji Subhas Chandra Bose Jayanti — debate, patriotic march, and leadership session.' },
  { key: 'REPUBLIC_DAY', title: 'Republic Day Parade', category: 'CEREMONIAL', month: 1, day: 26, repeatYearly: true, description: 'Ceremonial parade & national flag salute at university ground.' },
  { key: 'MARTYRS_DAY', title: "Martyrs' Day (Gandhi)", category: 'CEREMONIAL', month: 1, day: 30, repeatYearly: true, description: 'Two-minute silence, wreath laying, peace march, and patriotic lecture.' },
  { key: 'PULWAMA_DAY', title: "Pulwama Martyrs' Day", category: 'CEREMONIAL', month: 2, day: 14, repeatYearly: true, description: 'Candlelight tribute, wreath laying, and two-minute silence.' },
  { key: 'SHAHEED_DIWAS', title: 'Shaheed Diwas', category: 'CEREMONIAL', month: 3, day: 23, repeatYearly: true, description: 'Homage to Bhagat Singh, Rajguru, and Sukhdev.' },
  { key: 'JALLIANWALA_DAY', title: "Jallianwala Bagh Martyrs' Day", category: 'CEREMONIAL', month: 4, day: 13, repeatYearly: true, description: 'Tribute ceremony, patriotic speech, and two-minute silence.' },
  { key: 'AMBEDKAR_JAYANTI', title: 'Dr. B. R. Ambedkar Jayanti', category: 'CEREMONIAL', month: 4, day: 14, repeatYearly: true, description: 'Constitution awareness programme and Preamble reading.' },
  { key: 'KARGIL_VIJAY', title: 'Kargil Vijay Diwas', category: 'CEREMONIAL', month: 7, day: 26, repeatYearly: true, description: 'Wreath laying & homage to armed forces heroes.' },
  { key: 'INDEPENDENCE_DAY', title: 'Independence Day Parade', category: 'CEREMONIAL', month: 8, day: 15, repeatYearly: true, description: 'Ceremonial March Past & Guard of Honour for Hon’ble VC.' },
  { key: 'UNITY_DAY', title: 'National Unity Day', category: 'CEREMONIAL', month: 10, day: 31, repeatYearly: true, description: 'Rashtriya Ekta Diwas pledge and unity march.' },
  { key: 'INTEGRATION_DAY', title: 'National Integration Day', category: 'CEREMONIAL', month: 11, day: 1, repeatYearly: true, description: 'National Integration Pledge, cultural exchange, and unity march.' },
  { key: 'CONSTITUTION_DAY', title: 'Constitution Day', category: 'CEREMONIAL', month: 11, day: 26, repeatYearly: true, description: 'Preamble reading & constitutional awareness session.' },
  { key: 'FLAG_DAY', title: 'Armed Forces Flag Day', category: 'CEREMONIAL', month: 12, day: 7, repeatYearly: true, description: 'Flag Day tribute ceremony and veteran interaction.' },
  { key: 'VIJAY_DIWAS', title: 'Vijay Diwas', category: 'CEREMONIAL', month: 12, day: 16, repeatYearly: true, description: '1971 Indo-Pak War victory homage and military history lecture.' },
  // GOH & Duty (PROTOCOL)
  { key: 'FOUNDATION_DAY', title: 'AUS Foundation Day (GOH)', category: 'PROTOCOL', month: 1, day: 21, repeatYearly: true, description: 'Annual Guard of Honour for the Chancellor Sir, Assam University Silchar.' },
  // SSCD
  { key: 'YOUTH_DAY', title: 'National Youth Day', category: 'SSCD', month: 1, day: 12, repeatYearly: true, description: 'Swami Vivekananda Jayanti — youth leadership workshop, yoga, and speech competition.' },
  { key: 'EARTH_DAY', title: 'Earth Day', category: 'SSCD', month: 4, day: 22, repeatYearly: true, description: 'Tree plantation, cleanliness drive, and plastic-free campus pledge.' },
  { key: 'TREE_PLANTATION', title: 'Tree Plantation Drive', category: 'SSCD', month: 6, day: 5, repeatYearly: true, description: 'World Environment Day campus plantation drive.' },
  { key: 'BLOOD_DONATION', title: 'Blood Donation Camp', category: 'SSCD', month: 6, day: 14, repeatYearly: true, description: 'Voluntary blood donor mobilization with hospital team.' },
  { key: 'YOGA_DAY', title: 'International Yoga Day', category: 'SSCD', month: 6, day: 21, repeatYearly: true, description: 'Mass yoga protocol demonstration & wellness drive.' },
  { key: 'HEART_DAY', title: 'World Heart Day', category: 'SSCD', month: 9, day: 29, repeatYearly: true, description: 'Fitness run, yoga session, and cardiovascular awareness lecture.' },
  { key: 'SWACHH_BHARAT', title: 'Swachh Bharat', category: 'SSCD', month: 10, day: 2, repeatYearly: true, description: 'Campus cleanliness drive & Puneet Sagar Abhiyan.' },
  // Unit & Training (TRAINING_SPORTS)
  { key: 'NCC_DAY', title: 'NCC Day', category: 'TRAINING_SPORTS', month: 4, day: 16, repeatYearly: true, description: 'Annual NCC Day celebration, drill review, and unit activities.' },
  { key: 'SPORTS_DAY', title: 'National Sports Day', category: 'TRAINING_SPORTS', month: 8, day: 29, repeatYearly: true, description: 'Sports competitions, endurance run, obstacle course, and PT events.' },
];

const VALID_EVENT_CATEGORIES = ['CEREMONIAL', 'PROTOCOL', 'SSCD', 'TRAINING_SPORTS'];

function parseCatalogDate(dateStr, repeatYearly) {
  const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    const err = new Error('Please choose a valid event date.');
    err.statusCode = 400;
    throw err;
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    const err = new Error('Invalid calendar date selected.');
    err.statusCode = 400;
    throw err;
  }
  return { month, day, year: repeatYearly ? null : year };
}

function makeEventKey(title) {
  return String(title || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'CUSTOM_EVENT';
}

async function ensureStarterCatalog(unit) {
  const existing = await EventSchedule.countDocuments({ unit });
  if (existing === 0) {
    await EventSchedule.insertMany(
      STARTER_EVENT_CATALOG.map((item) => ({
        ...item,
        unit,
        year: null,
      }))
    );
  }
}

async function listEventCatalog(unit) {
  await ensureStarterCatalog(unit);
  return EventSchedule.find({ unit })
    .sort({ month: 1, day: 1, title: 1 })
    .lean();
}

async function createEventCatalogItem(unit, payload, user) {
  const title = String(payload?.title || '').trim();
  const category = String(payload?.category || '').trim();
  const repeatYearly = payload?.repeatYearly !== undefined ? Boolean(payload.repeatYearly) : true;
  const description = String(payload?.description || '').trim();

  if (!title) {
    const err = new Error('Event title is required.');
    err.statusCode = 400;
    throw err;
  }
  if (!VALID_EVENT_CATEGORIES.includes(category)) {
    const err = new Error('Invalid event category.');
    err.statusCode = 400;
    throw err;
  }

  const { month, day, year } = parseCatalogDate(payload?.date, repeatYearly);

  const created = await EventSchedule.create({
    unit,
    key: payload?.key ? String(payload.key).trim() : makeEventKey(title),
    title,
    category,
    month,
    day,
    year,
    repeatYearly,
    description,
    createdBy: user?._id || null,
  });

  return created.toObject();
}

async function updateEventCatalogItem(id, unit, payload) {
  const item = await EventSchedule.findOne({ _id: id, unit });
  if (!item) {
    const err = new Error('Event schedule item not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload?.title !== undefined) {
    const title = String(payload.title || '').trim();
    if (!title) {
      const err = new Error('Event title is required.');
      err.statusCode = 400;
      throw err;
    }
    item.title = title;
  }
  if (payload?.category !== undefined) {
    const category = String(payload.category || '').trim();
    if (!VALID_EVENT_CATEGORIES.includes(category)) {
      const err = new Error('Invalid event category.');
      err.statusCode = 400;
      throw err;
    }
    item.category = category;
  }
  if (payload?.description !== undefined) {
    item.description = String(payload.description || '').trim();
  }

  const nextRepeatYearly =
    payload?.repeatYearly !== undefined ? Boolean(payload.repeatYearly) : item.repeatYearly;
  item.repeatYearly = nextRepeatYearly;

  if (payload?.date !== undefined) {
    const { month, day, year } = parseCatalogDate(payload.date, nextRepeatYearly);
    item.month = month;
    item.day = day;
    item.year = year;
  } else if (nextRepeatYearly) {
    item.year = null;
  } else if (!item.year) {
    item.year = new Date().getFullYear();
  }

  await item.save();
  return item.toObject();
}

async function deleteEventCatalogItem(id, unit) {
  const deleted = await EventSchedule.findOneAndDelete({ _id: id, unit }).lean();
  if (!deleted) {
    const err = new Error('Event schedule item not found.');
    err.statusCode = 404;
    throw err;
  }
  return { deletedId: deleted._id, title: deleted.title };
}

module.exports = {
  getCampOverview,
  createCampNotice,
  getCampNotices,
  getCampNoticeById,
  updateCampNotice,
  updateCampVoting,
  deleteCampNotice,
  applyForCamp,
  nominateCadets,
  submitPostCampFeedback,
  verifyPostCampFeedback,
  claimPastCamp,
  listPastCampClaims,
  verifyPastCampClaim,
  getMasterCampLedger,
  getRollOfHonour,
  // Event Operations & AI Planning
  generateAIEventPlan,
  getInstitutionalEvents,
  getInstitutionalEventById,
  getEventCalendar,
  createEventDraft,
  updateEventDraft,
  approveAndPublishEvent,
  volunteerForEvent,
  nominateEventSquad,
  updateEventRoles,
  updateReportingTimeAndNotify,
  markEventAttendance,
  updateEventVoting,
  uploadEventMomentPhoto,
  saveEventDossier,
  deleteCompletedEventsByYear,
  deleteEvent,
  listEventCatalog,
  createEventCatalogItem,
  updateEventCatalogItem,
  deleteEventCatalogItem,
};



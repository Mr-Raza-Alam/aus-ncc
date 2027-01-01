const { parse } = require('csv-parse/sync');
const Admin = require('../users/admin.model');
const Cadet = require('../users/cadet.model');
const AttendanceSession = require('./models/session.model');
const AttendanceRecord = require('./models/record.model');
const RefreshmentBill = require('./models/bill.model');
const RefreshmentPayment = require('./models/payment.model');
const AttendanceSettings = require('./models/settings.model');
const { logAudit } = require('../../shared/audit');
const { uploadFile } = require('../../shared/storage');
const { sendPromotionBatchEmails } = require('../../shared/mailer');
const {
  calculateHaversineDistance,
  getISTDateString,
  formatISTDateTime,
} = require('./attendance.utils');

const AUS_CAMPUS_CENTER = { lat: 24.6865, lng: 92.7483 };
const MAX_CAMPUS_RADIUS_METERS = 4000; // 4 km normal campus zone; beyond requires admin confirmation + reason
const OFF_CAMPUS_MIN_REASON_LENGTH = 5;

function evaluateOffCampusVenue(lat, lng, { offCampusConfirmed = false, offCampusReason = '' } = {}) {
  const distFromCampus = calculateHaversineDistance(
    lat,
    lng,
    AUS_CAMPUS_CENTER.lat,
    AUS_CAMPUS_CENTER.lng
  );
  const distanceKm = Number((distFromCampus / 1000).toFixed(1));
  if (distFromCampus <= MAX_CAMPUS_RADIUS_METERS) {
    return { isOffCampus: false, distanceKm, reason: '' };
  }

  const cleanReason = String(offCampusReason || '').trim();
  if (!offCampusConfirmed || cleanReason.length < OFF_CAMPUS_MIN_REASON_LENGTH) {
    const error = new Error(
      !offCampusConfirmed
        ? `This venue (${lat.toFixed(4)}, ${lng.toFixed(4)}) is ${distanceKm} km from Assam University Campus. Please confirm off-campus authorization and provide a short reason (min ${OFF_CAMPUS_MIN_REASON_LENGTH} characters).`
        : `Please enter a short reason (min ${OFF_CAMPUS_MIN_REASON_LENGTH} characters) for this venue ${distanceKm} km from Assam University Campus.`
    );
    error.status = 400;
    error.code = 'OFF_CAMPUS_CONFIRMATION_REQUIRED';
    error.distanceKm = distanceKm;
    throw error;
  }

  return { isOffCampus: true, distanceKm, reason: cleanReason };
}

// ── 1. Settings Helper ──────────────────────────────────────────────
function getTrainingYearSessionFilter(unit, settings) {
  const filter = { unit, status: 'closed' };
  if (settings?.lastPromotionAt) {
    filter.closedAt = { $gte: settings.lastPromotionAt };
  }
  return filter;
}

function normalizeTargetYears(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [1, 2, 3];
  const valid = [...new Set(raw.map((y) => Number(y)).filter((y) => [1, 2, 3].includes(y)))].sort();
  return valid.length > 0 ? valid : [1, 2, 3];
}

function sessionIncludesYear(session, year) {
  const y = Number(year);
  if (![1, 2, 3].includes(y)) return true;
  return normalizeTargetYears(session?.targetYears).includes(y);
}

// NCC training year starts on 1 April (Apr-Dec = YYYY, Jan-Mar = YYYY - 1)
function getTrainingYearStart(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().getUTCFullYear();
  // Shift to IST (+5:30) so 1 April midnight IST matches cleanly
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth(); // 0 = Jan, 3 = Apr
  return month >= 3 ? year : year - 1;
}

function getCadetStartTrainingYear(cadet) {
  const currentTY = getTrainingYearStart(new Date());
  const numYr = Number(cadet?.year);
  if ([1, 2, 3].includes(numYr)) {
    return currentTY - (numYr - 1);
  }
  if (cadet?.alumniAt) {
    // Promoted to alumni after 31 March; final active year was the preceding training year
    return getTrainingYearStart(cadet.alumniAt) - 3;
  }
  const match = String(cadet?.regimentalNo || '').match(/^[A-Z]{2}(\d{4})/i);
  if (match) return Number(match[1]);
  return currentTY - 2;
}

function isSessionInCadetTenure(session, cadet) {
  const sDate = session?.closedAt || session?.startTime || session?.date;
  const sTY = getTrainingYearStart(sDate);
  const startTY = getCadetStartTrainingYear(cadet);
  const cadetYrAtSession = sTY - startTY + 1;
  if (cadetYrAtSession < 1 || cadetYrAtSession > 3) return false;
  return sessionIncludesYear(session, cadetYrAtSession);
}

async function getActiveYearsForUnit(unit) {
  const rawYears = await Cadet.distinct('year', {
    unit,
    status: 'active',
    roles: 'ncc-cdt',
    year: { $in: [1, 2, 3, '1', '2', '3'] },
  });
  const nums = [...new Set(rawYears.map((y) => Number(y)).filter((y) => [1, 2, 3].includes(y)))].sort();
  return nums.length > 0 ? nums : [1, 2, 3];
}

async function finalizeClosedSession(
  session,
  { closedAt = new Date(), declaredPresentCount, sessionCategory, nerUploaded = false, changedBy = null, autoClosed = false } = {}
) {
  if (sessionCategory) {
    session.sessionCategory = sessionCategory;
  }
  session.status = 'closed';
  session.closedAt = closedAt;
  if (session.sessionCategory === 'refreshment' && nerUploaded) {
    session.nerUploaded = true;
    if (!session.nerUploadedAt) session.nerUploadedAt = new Date();
  }
  const years = normalizeTargetYears(session.targetYears);
  const [totalStrength, actualPresentCount] = await Promise.all([
    Cadet.countDocuments({ unit: session.unit, status: 'active', year: { $in: years } }),
    AttendanceRecord.countDocuments({ sessionId: session._id, status: 'P' }),
  ]);
  session.totalStrength = totalStrength;

  if (declaredPresentCount !== undefined && declaredPresentCount !== null) {
    session.declaredPresentCount = Number(declaredPresentCount);
  } else {
    session.declaredPresentCount = actualPresentCount;
  }

  await session.save();

  const typeLabel = session.sessionCategory === 'refreshment' ? 'R-day' : 'N-day';
  await logAudit({
    unit: session.unit,
    action: 'ATTENDANCE_SESSION_CLOSE',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy: changedBy || session.openedBy,
    reason: `${autoClosed ? 'Auto-closed' : 'Closed'} session (${typeLabel}). Present: ${actualPresentCount} / ${totalStrength}.`,
  });

  return { session, actualPresentCount, declaredPresentCount: session.declaredPresentCount };
}

async function getOrCreateSettings(unit) {
  let settings = await AttendanceSettings.findOne({ unit });
  if (!settings) {
    settings = await AttendanceSettings.create({
      unit,
      minAttendancePercent: 75,
      geofenceRadiusMeters: 100,
      attendanceWindowMinutes: 30,
      classDays: ['Wednesday', 'Saturday'],
      nerPortalUrl: 'https://nerdashboard.com/',
    });
  }
  return settings;
}

// ── 2. Roster Batch CSV Import (Slot-Enforced) ───────────────────────
const ALLOWED_RANKS = ['SUO', 'JUO', 'CSM', 'CQMS', 'SGT', 'CPL', 'LCPL', 'Cadet'];

function normalizeRank(rawRank) {
  const cleaned = String(rawRank || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const map = {
    suo: 'SUO',
    juo: 'JUO',
    csm: 'CSM',
    cqms: 'CQMS',
    sgt: 'SGT',
    sergeant: 'SGT',
    cpl: 'CPL',
    corporal: 'CPL',
    lcpl: 'LCPL',
    'l/cpl': 'LCPL',
    'lance corporal': 'LCPL',
    lancecorporal: 'LCPL',
    cadet: 'Cadet',
    cdt: 'Cadet',
  };
  return map[cleaned] || 'Cadet';
}

function parseDOB(raw) {
  if (!raw) return null;
  const str = String(raw).trim();

  // Check DDMMYYYY
  if (/^\d{8}$/.test(str)) {
    const d = parseInt(str.substring(0, 2), 10);
    const m = parseInt(str.substring(2, 4), 10) - 1;
    const y = parseInt(str.substring(4, 8), 10);
    const date = new Date(Date.UTC(y, m, d));
    return isNaN(date.getTime()) ? null : date;
  }

  // Check DD/MM/YYYY or DD-MM-YYYY
  const parts = str.split(/[/.-]/);
  if (parts.length === 3) {
    let d, m, y;
    if (parts[0].length === 4) {
      // YYYY-MM-DD
      y = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10) - 1;
      d = parseInt(parts[2], 10);
    } else {
      // DD-MM-YYYY
      d = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10) - 1;
      y = parseInt(parts[2], 10);
    }
    const date = new Date(Date.UTC(y, m, d));
    return isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDOBToPassword(dobDate) {
  if (!dobDate) return '15082005';
  const d = String(dobDate.getUTCDate()).padStart(2, '0');
  const m = String(dobDate.getUTCMonth() + 1).padStart(2, '0');
  const y = dobDate.getUTCFullYear();
  return `${d}${m}${y}`;
}

async function validateAndImportRosterCSV({
  fileBuffer,
  slotYear,
  targetUnit,
  changedBy,
  dryRun = false,
}) {
  const records = parse(fileBuffer, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const validRows = [];
  const rejectedRows = [];
  const seenRegNosInFile = new Set();

  for (let idx = 0; idx < records.length; idx++) {
    const row = records[idx];
    const rowNum = idx + 2; // Accounting for 1-based header

    // 1. Regimental Number Check & Normalization (strict no-slash/no-space format, e.g. AS2023SDA010586)
    const rawRegNo = String(row.regimentalNo || row.regimental_no || row.regt_no || '').trim();
    const regimentalNo = rawRegNo.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!regimentalNo) {
      rejectedRows.push({ row: rowNum, regimentalNo: '', reason: 'Regimental number is missing.' });
      continue;
    }
    if (!/^[A-Z]{2}\d{4}[A-Z]{2,4}\d+$/.test(regimentalNo)) {
      rejectedRows.push({
        row: rowNum,
        regimentalNo: rawRegNo,
        reason: `Invalid regimental number format '${rawRegNo}'. Expected format like AS2023SDA010586.`,
      });
      continue;
    }

    if (seenRegNosInFile.has(regimentalNo)) {
      rejectedRows.push({ row: rowNum, regimentalNo, reason: 'Duplicate regimental number in the same CSV file.' });
      continue;
    }
    seenRegNosInFile.add(regimentalNo);

    // 2. Unit Validation
    const rowUnit = (row.unit || targetUnit || '').trim().toUpperCase();
    if (rowUnit && targetUnit && rowUnit !== targetUnit) {
      rejectedRows.push({ row: rowNum, regimentalNo, reason: `Unit '${rowUnit}' does not match target unit '${targetUnit}'.` });
      continue;
    }
    const finalUnit = targetUnit || rowUnit;

    // 3. Year Column vs Slot Enforce Rule (strict 1/2/3 or 1st/2nd/3rd)
    if (row.year !== undefined && String(row.year).trim() !== '') {
      const rawYearStr = String(row.year).trim().toLowerCase();
      const yearMatch = rawYearStr.match(/^(1|2|3)(st|nd|rd)?$/);
      if (!yearMatch) {
        rejectedRows.push({
          row: rowNum,
          regimentalNo,
          reason: `Invalid year value '${row.year}'. Use 1, 2, or 3 (or 1st, 2nd, 3rd).`,
        });
        continue;
      }
      const rowYearNum = parseInt(yearMatch[1], 10);
      if (rowYearNum !== slotYear) {
        rejectedRows.push({
          row: rowNum,
          regimentalNo,
          reason: `Year column (${rowYearNum}) contradicts the upload slot (${slotYear}).`,
        });
        continue;
      }
    }

    // 4. Rank Validation & Normalization (aligns with Rank Selection codes)
    const rank = normalizeRank(row.rank);

    // 5. DOB Parseability
    const dobRaw = row.dob || row.date_of_birth || row.DOB || '2005-08-15';
    const dob = parseDOB(dobRaw);
    if (!dob) {
      rejectedRows.push({ row: rowNum, regimentalNo, reason: `Invalid date of birth format: '${dobRaw}'.` });
      continue;
    }

    // 6. Name
    const name = (row.name || row.cadet_name || '').trim();
    if (!name) {
      rejectedRows.push({ row: rowNum, regimentalNo, reason: 'Cadet name is missing.' });
      continue;
    }

    // 7. Gender derivation (62AB is strictly SW girls; 3AB supports both SD & SW)
    let gender = (row.gender || '').trim().toUpperCase();
    if (finalUnit === '62AB') {
      gender = 'SW'; // 62 Assam Bn is exclusively Senior Wing (Female)
    } else if (!['SD', 'SW'].includes(gender)) {
      gender = regimentalNo.includes('SWA') ? 'SW' : 'SD';
    }

    validRows.push({
      name,
      regimentalNo,
      department: (row.department || row.dept || '').trim(),
      rank,
      unit: finalUnit,
      dob,
      phone: (row.phone || '').trim(),
      email: (row.email || '').trim().toLowerCase() || undefined,
      gender,
      year: slotYear,
      initialPassword: formatDOBToPassword(dob),
    });
  }

  // If dryRun, return validation summary
  if (dryRun) {
    return {
      slotYear,
      totalRows: records.length,
      validCount: validRows.length,
      rejectedCount: rejectedRows.length,
      validRows: validRows.slice(0, 10), // Sample
      rejectedRows,
    };
  }

  // Execute Upsert on { unit, regimentalNo }
  let insertedCount = 0;
  let updatedCount = 0;

  for (const item of validRows) {
    const existing = await Cadet.findOne({ unit: item.unit, regimentalNo: item.regimentalNo });
    if (existing) {
      existing.name = item.name;
      existing.department = item.department || existing.department;
      existing.rank = item.rank;
      existing.dob = item.dob;
      existing.phone = item.phone || existing.phone;
      if (item.email) existing.email = item.email;
      existing.gender = item.gender;
      existing.year = item.year;
      existing.status = 'active';
      await existing.save();
      updatedCount++;
    } else {
      await Cadet.create({
        name: item.name,
        regimentalNo: item.regimentalNo,
        department: item.department,
        rank: item.rank,
        unit: item.unit,
        dob: item.dob,
        phone: item.phone,
        email: item.email,
        gender: item.gender,
        year: item.year,
        password: item.initialPassword, // Hashed by Cadet model pre-save hook
        mustChangePassword: true,
        status: 'active',
        roles: ['ncc-cdt'],
      });
      insertedCount++;
    }
  }

  // Roster imported into central cadets collection (no session audit clutter)
  return {
    slotYear,
    totalRows: records.length,
    validCount: validRows.length,
    rejectedCount: rejectedRows.length,
    insertedCount,
    updatedCount,
    rejectedRows,
  };
}

// ── 3. Session Operations (State Machine Gatekeeper) ─────────────────
async function openAttendanceSession({
  unit,
  venue,
  sessionType = 'Ground Drill / Practical Parade',
  sessionCategory = 'casual',
  targetYears,
  declaredPresentCount = 0,
  offCampusConfirmed = false,
  offCampusReason = '',
  openedBy,
}) {
  // 1. Campus zone check: <= 4 km proceeds silently; > 4 km requires explicit confirmation + reason (audited)
  const offCampusCheck = evaluateOffCampusVenue(venue.lat, venue.lng, {
    offCampusConfirmed,
    offCampusReason,
  });

  // Check if session is already open
  const existingOpen = await AttendanceSession.findOne({ unit, status: 'open' });
  if (existingOpen) {
    // If expired, auto-close cleanly saving X & Y
    if (new Date() > existingOpen.endTime) {
      await finalizeClosedSession(existingOpen, {
        closedAt: existingOpen.endTime,
        autoClosed: true,
      });
    } else {
      return {
        alreadyOpen: true,
        session: existingOpen,
      };
    }
  }

  const settings = await getOrCreateSettings(unit);
  const now = new Date();
  const windowMins = settings.attendanceWindowMinutes || 30;
  const radius = venue?.radiusMeters || settings.geofenceRadiusMeters || 100;
  const normalizedYears =
    Array.isArray(targetYears) && targetYears.length > 0
      ? normalizeTargetYears(targetYears)
      : await getActiveYearsForUnit(unit);

  const session = await AttendanceSession.create({
    unit,
    date: getISTDateString(now),
    sessionType,
    targetYears: normalizedYears,
    sessionCategory: sessionCategory === 'refreshment' ? 'refreshment' : 'casual',
    startTime: now,
    endTime: new Date(now.getTime() + windowMins * 60 * 1000),
    venue: {
      lat: venue.lat,
      lng: venue.lng,
      radiusMeters: radius,
      name: venue.name || 'Assam University Parade Ground',
    },
    openedBy,
    openedAt: now,
    status: 'open',
    declaredPresentCount: Number(declaredPresentCount) || 0,
    nerUploaded: false,
  });

  await logAudit({
    unit,
    action: 'ATTENDANCE_SESSION_OPEN',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy: openedBy,
    reason: `Opened ${sessionType} session for Year(s) ${normalizedYears.join(', ')} at (${venue.lat}, ${venue.lng}) with radius ${radius}m for ${windowMins} minutes.${offCampusCheck.isOffCampus ? ` [OFF-CAMPUS CONFIRMED: ${offCampusCheck.distanceKm} km from AUS Campus — Reason: ${offCampusCheck.reason}]` : ''}`,
  });

  return { alreadyOpen: false, session };
}

async function uploadSessionPhoto({ sessionId, unit, fileBuffer, coords, user }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) {
    throw new Error('Attendance session not found.');
  }

  const key = `attendance/${unit}/session_${sessionId}_${Date.now()}.jpg`;
  const photoUrl = await uploadFile(fileBuffer, key, 'image/jpeg');

  session.photoUrl = photoUrl;
  if (coords && coords.lat && coords.lng) {
    session.photoCoords = { lat: coords.lat, lng: coords.lng };
  }
  session.photoCapturedAt = new Date();
  await session.save();

  await logAudit({
    unit,
    action: 'ATTENDANCE_PHOTO_CAPTURE',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy: user._id,
    reason: 'Geo-tagged parade group photo uploaded to Cloudflare R2.',
  });

  return session;
}

async function closeAttendanceSession({ sessionId, unit, user, declaredPresentCount, sessionCategory = 'casual', nerUploaded = false }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) {
    throw new Error('Attendance session not found.');
  }

  return finalizeClosedSession(session, {
    closedAt: new Date(),
    declaredPresentCount,
    sessionCategory: sessionCategory || session.sessionCategory || 'casual',
    nerUploaded: Boolean(nerUploaded),
    changedBy: user._id,
    autoClosed: false,
  });
}

async function updateSessionCategory({ sessionId, unit, user, sessionCategory }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) throw new Error('Session not found.');

  session.sessionCategory = sessionCategory;
  if (sessionCategory !== 'refreshment') {
    session.nerUploaded = false;
  }
  await session.save();
  return session;
}

async function extendAttendanceSession({ sessionId, unit, user, extensionMinutes = 5 }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit, status: 'open' });
  if (!session) {
    throw new Error('Active session not found or already closed.');
  }

  const currentEnd = new Date(session.endTime);
  session.endTime = new Date(currentEnd.getTime() + extensionMinutes * 60 * 1000);
  await session.save();

  await logAudit({
    unit,
    action: 'ATTENDANCE_SESSION_EXTEND',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy: user._id,
    reason: `Session check-in window extended by ${extensionMinutes} minutes. New closure time: ${formatISTDateTime(session.endTime)}.`,
  });

  return session;
}

async function markNERUploaded({ sessionId, unit, user, nerRefNo = '' }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) {
    throw new Error('Session not found.');
  }

  session.nerUploaded = true;
  session.nerUploadedAt = new Date();
  if (nerRefNo) session.nerRefNo = nerRefNo;
  await session.save();

  await logAudit({
    unit,
    action: 'NER_UPLOAD_CONFIRMED',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy: user._id,
    reason: `Confirmed attendance & refreshment proof submitted to NER Directorate Portal.${nerRefNo ? ` Ref No: ${nerRefNo}` : ''}`,
  });

  return session;
}

async function getActiveSession(unit, requestingUser = null) {
  const session = await AttendanceSession.findOne({ unit, status: 'open' })
    .populate('openedBy', 'name designation');

  if (!session) return null;

  // Auto-close cleanly when the configured timer expires
  if (new Date() > session.endTime) {
    await finalizeClosedSession(session, {
      closedAt: session.endTime,
      autoClosed: true,
    });
    return null;
  }

  // Regular cadets outside this session's targetYears don't see a check-in button
  const roles = Array.isArray(requestingUser?.roles) ? requestingUser.roles : [];
  const isOfficer =
    roles.includes('lead_admin') ||
    roles.includes('cto') ||
    roles.includes('suo') ||
    requestingUser?.rank === 'SUO';
  if (requestingUser && !isOfficer && !sessionIncludesYear(session, requestingUser.year)) {
    return null;
  }

  const targetYears = normalizeTargetYears(session.targetYears);
  const requestingUserId = requestingUser?._id || null;
  const isExpired = false;

  const [presentCount, totalCadets, myRecord] = await Promise.all([
    AttendanceRecord.countDocuments({ sessionId: session._id, status: 'P' }),
    Cadet.countDocuments({ unit, status: 'active', year: { $in: targetYears } }),
    requestingUserId
      ? AttendanceRecord.findOne({
          sessionId: session._id,
          userId: requestingUserId,
          status: 'P',
        })
          .select('markedAt markedVia')
          .lean()
      : null,
  ]);

  const recentRecords = await AttendanceRecord.find({ sessionId: session._id })
    .sort({ markedAt: -1 })
    .limit(10)
    .populate('userId', 'name regimentalNo rank');

  return {
    ...session.toObject(),
    targetYears,
    presentCount,
    totalCadets,
    recentRecords,
    isExpired,
    alreadyMarked: Boolean(myRecord),
    myMarkedAt: myRecord?.markedAt || null,
  };
}

async function getSessionLiveRoster({ sessionId, unit }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit })
    .select('_id status targetYears')
    .lean();
  if (!session) {
    const err = new Error('Session not found in this unit.');
    err.statusCode = 404;
    throw err;
  }

  const targetYears = normalizeTargetYears(session.targetYears);
  const [cadets, records] = await Promise.all([
    Cadet.find({ unit, status: 'active', roles: 'ncc-cdt', year: { $in: targetYears } })
      .select('regimentalNo name year')
      .sort({ year: 1, regimentalNo: 1 })
      .lean(),
    AttendanceRecord.find({ sessionId: session._id, unit })
      .select('userId status markedVia markedAt')
      .lean(),
  ]);

  const recMap = new Map(records.map((r) => [String(r.userId), r]));
  let presentCount = 0;

  const roster = cadets.map((c) => {
    const rec = recMap.get(String(c._id));
    const status = rec?.status === 'P' ? 'P' : 'A';
    if (status === 'P') presentCount += 1;
    return {
      userId: c._id,
      regimentalNo: c.regimentalNo,
      name: c.name,
      year: c.year,
      status,
      markedVia: rec?.markedVia || null,
      markedAt: rec?.markedAt || null,
    };
  });

  return {
    sessionId: session._id,
    totalCadets: roster.length,
    presentCount,
    absentCount: Math.max(0, roster.length - presentCount),
    roster,
  };
}

async function getLatestClosedSession(unit) {
  const session = await AttendanceSession.findOne({ unit, status: 'closed' })
    .sort({ closedAt: -1 })
    .populate('openedBy', 'name rank designation');

  if (!session) return null;

  const actualPresentCount = await AttendanceRecord.countDocuments({
    sessionId: session._id,
    status: 'P',
  });
  const totalCadets = await Cadet.countDocuments({ unit, status: 'active' });

  return {
    session,
    actualPresentCount,
    declaredPresentCount: session.declaredPresentCount || actualPresentCount,
    totalCadets,
  };
}

// ── 4. Marking Attendance (Cadet Geofencing + Manual Fallback) ──────
const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{12,128}$/;

async function markCadetAttendanceGeo({ user, coords, deviceId }) {
  const { unit, _id: userId } = user;
  const rawDeviceId = deviceId !== undefined && deviceId !== null ? String(deviceId).trim() : '';
  let cleanDeviceId = null;
  if (rawDeviceId) {
    if (!DEVICE_ID_PATTERN.test(rawDeviceId)) {
      const error = new Error('Invalid device identifier. Please refresh the page and try again.');
      error.status = 400;
      throw error;
    }
    cleanDeviceId = rawDeviceId;
  }

  // Rule 1: An open session exists for the cadet's unit
  const session = await AttendanceSession.findOne({ unit, status: 'open' });
  if (!session) {
    const error = new Error('No active attendance session.');
    error.status = 409;
    throw error;
  }

  // Rule 1b: Cadet's year must be targeted by this session
  if (!sessionIncludesYear(session, user.year)) {
    const targetYears = normalizeTargetYears(session.targetYears);
    const error = new Error(`This attendance session is only for Year ${targetYears.join(', ')} cadets.`);
    error.status = 403;
    throw error;
  }

  // Rule 2: Current time is inside the window
  const now = new Date();
  if (now > session.endTime) {
    await finalizeClosedSession(session, {
      closedAt: session.endTime,
      autoClosed: true,
    });
    const error = new Error('Attendance session window has closed.');
    error.status = 409;
    throw error;
  }

  // Validate GPS coordinates present
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) {
    const error = new Error('GPS location unavailable. Please enable device location.');
    error.status = 400;
    throw error;
  }

  // Reject very weak/coarse GPS readings (> 200m accuracy) so hostel/cell-tower fixes cannot mark attendance
  const rawAccuracy = Number(coords.accuracy);
  const hasAccuracy = Number.isFinite(rawAccuracy) && rawAccuracy > 0;
  if (hasAccuracy && rawAccuracy > 200) {
    const roundedAcc = Math.round(rawAccuracy);
    const error = new Error(
      `GPS signal is too weak (±${roundedAcc}m). Step into open sky and retry, or report to your SUO / CTO.`
    );
    error.status = 400;
    error.accuracy = roundedAcc;
    throw error;
  }

  // Rule 3: Distance from venue <= radiusMeters + bounded GPS drift grace (Haversine)
  const distance = calculateHaversineDistance(
    coords.lat,
    coords.lng,
    session.venue.lat,
    session.venue.lng
  );

  const allowedRadius = session.venue.radiusMeters || 100;
  // Allow up to 35m drift grace ONLY when the device reports a reasonably sharp fix (<= 80m)
  const driftGrace = hasAccuracy && rawAccuracy <= 80 ? Math.min(rawAccuracy, 35) : 0;
  if (distance > allowedRadius + driftGrace) {
    const accNote = hasAccuracy ? ` (GPS ±${Math.round(rawAccuracy)}m)` : '';
    const guidance =
      hasAccuracy && rawAccuracy > 80
        ? ' Weak GPS fix — step into open sky and retry, or report to your SUO / CTO.'
        : '';
    const error = new Error(
      `Outside class area. You are ${Math.round(distance)}m away from parade venue${accNote} (allowed radius: ${allowedRadius}m).${guidance}`
    );
    error.status = 400;
    error.distance = Math.round(distance);
    error.allowedRadius = allowedRadius;
    error.accuracy = hasAccuracy ? Math.round(rawAccuracy) : null;
    throw error;
  }

  // Rule 4: One device = one cadet per session (blocks logout -> login buddy proxy on the same browser)
  const handleDeviceProxyConflict = async (existingRec) => {
    const existingLabel = existingRec?.userId
      ? `${existingRec.userId.regimentalNo || existingRec.userId._id} (${existingRec.userId.name || 'Cadet'})`
      : 'another cadet';
    await logAudit({
      unit,
      action: 'ATTENDANCE_PROXY_BLOCKED',
      entity: 'AttendanceSession',
      entityId: session._id,
      changedBy: userId,
      reason: `Blocked same-device mark attempt by ${user.regimentalNo || userId} (${user.name || 'Cadet'}) — device already marked ${existingLabel} in this session.`,
    });
    const error = new Error(
      'This device has already been used to mark another cadet in this session. Each cadet must mark from their own phone.'
    );
    error.status = 409;
    error.code = 'DEVICE_ALREADY_USED';
    throw error;
  };

  if (cleanDeviceId) {
    const existingByDevice = await AttendanceRecord.findOne({
      sessionId: session._id,
      deviceId: cleanDeviceId,
      userId: { $ne: userId },
    }).populate('userId', 'regimentalNo name');
    if (existingByDevice) {
      await handleDeviceProxyConflict(existingByDevice);
    }
  }

  // Pass -> Upsert record
  const updateFields = {
    sessionId: session._id,
    userId,
    unit,
    status: 'P',
    markedVia: 'geo',
    markedAt: now,
    gpsCoords: {
      lat: coords.lat,
      lng: coords.lng,
      accuracy: hasAccuracy ? Math.round(rawAccuracy) : null,
      distanceMeters: Math.round(distance),
    },
  };
  if (cleanDeviceId) {
    updateFields.deviceId = cleanDeviceId;
  }

  let record;
  try {
    record = await AttendanceRecord.findOneAndUpdate(
      { sessionId: session._id, userId },
      { $set: updateFields },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (err) {
    if (err && err.code === 11000 && cleanDeviceId) {
      const existingByDevice = await AttendanceRecord.findOne({
        sessionId: session._id,
        deviceId: cleanDeviceId,
        userId: { $ne: userId },
      }).populate('userId', 'regimentalNo name');
      if (existingByDevice) {
        await handleDeviceProxyConflict(existingByDevice);
      }
    }
    throw err;
  }

  return {
    record,
    session,
    distanceMeters: Math.round(distance),
    accuracyMeters: hasAccuracy ? Math.round(rawAccuracy) : null,
    driftGraceMeters: Math.round(driftGrace),
  };
}

async function manualMarkAttendance({ sessionId, userId, status = 'P', reason = 'GPS failure fallback', markedBy, unit }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) {
    throw new Error('Attendance session not found.');
  }

  const targetCadet = await Cadet.findOne({ _id: userId, unit });
  if (!targetCadet) {
    throw new Error('Cadet not found in this unit.');
  }

  const record = await AttendanceRecord.findOneAndUpdate(
    { sessionId: session._id, userId },
    {
      sessionId: session._id,
      userId,
      unit,
      status: status.toUpperCase() === 'A' ? 'A' : 'P',
      markedVia: 'manual',
      markedAt: new Date(),
      markedBy,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await logAudit({
    unit,
    action: 'ATTENDANCE_MANUAL_OVERRIDE',
    entity: 'AttendanceRecord',
    entityId: record._id,
    changedBy: markedBy,
    reason: `Manually marked cadet ${targetCadet.regimentalNo} (${targetCadet.name}) as ${record.status}. Reason: ${reason}`,
  });

  return record;
}

// ── 5. Analytics & Reports ──────────────────────────────────────────
async function getCadetPersonalAttendance(user, { showAll = false, scope = 'current', viewYear = null } = {}) {
  const { _id: userId, unit } = user;
  const [settings, cadetDoc] = await Promise.all([
    getOrCreateSettings(unit),
    Cadet.findById(userId).select('status year alumniAt attendanceHistoryClearedAt').lean(),
  ]);

  const isAlumni =
    cadetDoc?.status === 'alumni' ||
    cadetDoc?.year === 'alumni' ||
    user.status === 'alumni' ||
    user.year === 'alumni';

  const currentCadetYear = isAlumni ? null : ([1, 2, 3].includes(Number(cadetDoc?.year ?? user.year)) ? Number(cadetDoc?.year ?? user.year) : 1);

  const rawViewYear = viewYear !== null && viewYear !== undefined && viewYear !== '' ? String(viewYear).toLowerCase() : null;
  let resolvedView = 'current';
  if (rawViewYear === 'all') {
    resolvedView = 'all';
  } else if (['1', '2', '3'].includes(rawViewYear)) {
    const requestedYr = Number(rawViewYear);
    if (isAlumni || requestedYr <= currentCadetYear) {
      resolvedView = requestedYr;
    }
  } else if (isAlumni || scope === 'all') {
    resolvedView = 'all';
  }

  const isViewingCurrentYear = !isAlumni && (resolvedView === 'current' || resolvedView === currentCadetYear);
  const sessionQuery = isViewingCurrentYear
    ? getTrainingYearSessionFilter(unit, settings)
    : { unit, status: 'closed' };

  const allSessions = await AttendanceSession.find(sessionQuery).sort({ startTime: -1 });
  const alumniAtMs = isAlumni && cadetDoc?.alumniAt ? new Date(cadetDoc.alumniAt).getTime() : null;
  const cadetInfo = {
    year: cadetDoc?.year ?? user.year,
    alumniAt: cadetDoc?.alumniAt || user.alumniAt,
    regimentalNo: user.regimentalNo,
  };
  const startTY = getCadetStartTrainingYear(cadetInfo);

  const sessions = allSessions.filter((s) => {
    if (alumniAtMs && new Date(s.closedAt || s.startTime).getTime() > alumniAtMs) return false;
    if (isViewingCurrentYear) {
      return sessionIncludesYear(s, currentCadetYear);
    }
    if (resolvedView === 'all') {
      return isSessionInCadetTenure(s, cadetInfo);
    }
    const sDate = s.closedAt || s.startTime || s.date;
    const cadetYrAtSession = getTrainingYearStart(sDate) - startTY + 1;
    return cadetYrAtSession === resolvedView && sessionIncludesYear(s, resolvedView);
  });
  const totalSessionsCount = sessions.length;
  const sessionIds = sessions.map((s) => s._id);

  const records = sessionIds.length
    ? await AttendanceRecord.find({
        unit,
        userId,
        sessionId: { $in: sessionIds },
        status: 'P',
      })
    : [];

  const presentCount = records.length;
  const tenurePercentage = totalSessionsCount === 0 ? null : Math.round((presentCount / totalSessionsCount) * 100);

  // Recent history mapping
  const recordMap = new Map();
  records.forEach((r) => recordMap.set(String(r.sessionId), r));

  const clearedAt = cadetDoc?.attendanceHistoryClearedAt
    ? new Date(cadetDoc.attendanceHistoryClearedAt)
    : null;
  const clearedAtMs = clearedAt ? clearedAt.getTime() : null;

  const fullHistory = sessions.map((s) => {
    const rec = recordMap.get(String(s._id));
    return {
      sessionId: s._id,
      date: s.date,
      startTime: s.startTime,
      status: rec ? 'P' : 'A', // Missing record treated as A
      markedVia: rec ? rec.markedVia : null,
      markedAt: rec ? rec.markedAt : null,
      venueName: s.venue.name,
    };
  });

  const visibleHistory =
    !showAll && clearedAtMs
      ? fullHistory.filter((item) => {
          const t = new Date(item.markedAt || item.startTime || item.date).getTime();
          return !Number.isNaN(t) && t > clearedAtMs;
        })
      : fullHistory;

  const hiddenHistoryCount = clearedAtMs
    ? fullHistory.filter((item) => {
        const t = new Date(item.markedAt || item.startTime || item.date).getTime();
        return Number.isNaN(t) || t <= clearedAtMs;
      }).length
    : 0;

  return {
    cadet: {
      name: user.name,
      regimentalNo: user.regimentalNo,
      year: user.year,
      rank: user.rank,
      unit: user.unit,
    },
    totalSessionsHeld: totalSessionsCount,
    attendedCount: presentCount,
    tenurePercentage,
    minAttendancePercent: settings.minAttendancePercent,
    isEligible: tenurePercentage === null ? true : tenurePercentage >= settings.minAttendancePercent,
    isAlumni,
    currentCadetYear,
    viewYear: resolvedView === 'current' ? currentCadetYear : resolvedView,
    scope: resolvedView === 'all' ? 'all' : 'current',
    attendanceHistoryClearedAt: clearedAt,
    hiddenHistoryCount,
    history: visibleHistory,
  };
}

async function clearMyAttendanceHistoryView(userId) {
  const now = new Date();
  await Cadet.findByIdAndUpdate(userId, { $set: { attendanceHistoryClearedAt: now } });
  return { attendanceHistoryClearedAt: now };
}

async function restoreMyAttendanceHistoryView(userId) {
  await Cadet.findByIdAndUpdate(userId, { $set: { attendanceHistoryClearedAt: null } });
  return { attendanceHistoryClearedAt: null };
}

async function getUnitAttendanceReports({ unit, year, search, scope = 'current' }) {
  const settings = await getOrCreateSettings(unit);
  const useAllTenure = scope === 'all';

  const cadetQuery = { unit, status: 'active', roles: 'ncc-cdt' };
  if (year && year !== 'all') {
    cadetQuery.year = isNaN(Number(year)) ? year : Number(year);
  }
  if (search) {
    cadetQuery.$or = [
      { name: new RegExp(search, 'i') },
      { regimentalNo: new RegExp(search, 'i') },
      { department: new RegExp(search, 'i') },
    ];
  }

  const cadets = await Cadet.find(cadetQuery).sort({ year: 1, regimentalNo: 1 });
  const sessions = await AttendanceSession.find(
    useAllTenure ? { unit, status: 'closed' } : getTrainingYearSessionFilter(unit, settings)
  );
  const totalSessionsCount = sessions.length;

  const sessionIds = sessions.map((s) => s._id);
  const records = sessionIds.length
    ? await AttendanceRecord.find({
        unit,
        sessionId: { $in: sessionIds },
        status: 'P',
      }).lean()
    : [];

  const presentSessionSetByUser = new Map();
  records.forEach((r) => {
    const uId = String(r.userId);
    if (!presentSessionSetByUser.has(uId)) presentSessionSetByUser.set(uId, new Set());
    presentSessionSetByUser.get(uId).add(String(r.sessionId));
  });

  // Per-year uniform denominator Y (resets on 1 April promotion; handles Oct 1st-year arrival & special parades)
  const yearTotals = {
    1: sessions.filter((s) => (useAllTenure ? isSessionInCadetTenure(s, { year: 1 }) : sessionIncludesYear(s, 1))).length,
    2: sessions.filter((s) => (useAllTenure ? isSessionInCadetTenure(s, { year: 2 }) : sessionIncludesYear(s, 2))).length,
    3: sessions.filter((s) => (useAllTenure ? isSessionInCadetTenure(s, { year: 3 }) : sessionIncludesYear(s, 3))).length,
  };

  const report = cadets.map((c) => {
    const eligibleSessions = useAllTenure
      ? sessions.filter((s) => isSessionInCadetTenure(s, c))
      : sessions.filter((s) => sessionIncludesYear(s, c.year));
    const eligibleSet = new Set(eligibleSessions.map((s) => String(s._id)));
    const userPresentSet = presentSessionSetByUser.get(String(c._id)) || new Set();
    let attended = 0;
    userPresentSet.forEach((sid) => {
      if (eligibleSet.has(sid)) attended += 1;
    });
    const cadetTotal = eligibleSessions.length;
    const percentage = cadetTotal === 0 ? null : Math.round((attended / cadetTotal) * 100);
    return {
      userId: c._id,
      name: c.name,
      regimentalNo: c.regimentalNo,
      year: c.year,
      rank: c.rank,
      gender: c.gender,
      department: c.department,
      attended,
      totalSessionsHeld: cadetTotal,
      percentage,
      isFlagged: percentage !== null && percentage < settings.minAttendancePercent,
    };
  });

  return {
    unit,
    scope: useAllTenure ? 'all' : 'current',
    totalSessionsHeld: totalSessionsCount,
    yearTotals,
    minAttendancePercent: settings.minAttendancePercent,
    cadetCount: cadets.length,
    report,
  };
}

/**
 * Inline Report Adjustment: Adjust a cadet's attended parade count across closed sessions.
 * Keeps AttendanceRecord, Reports, Export CSV, and Cadet History 100% consistent.
 */
async function adjustCadetAttendanceCount({ unit, userId, targetAttended, changedBy }) {
  const cadet = await Cadet.findOne({ _id: userId, unit });
  if (!cadet) {
    const err = new Error('Cadet not found in this unit.');
    err.statusCode = 404;
    throw err;
  }

  const settings = await getOrCreateSettings(unit);
  const allYearSessions = await AttendanceSession.find(
    getTrainingYearSessionFilter(unit, settings)
  )
    .sort({ startTime: -1, createdAt: -1 })
    .lean();
  const closedSessions = allYearSessions.filter((s) => sessionIncludesYear(s, cadet.year));
  const totalSessionsHeld = closedSessions.length;

  const target = Math.floor(Number(targetAttended));
  if (Number.isNaN(target) || target < 0 || target > totalSessionsHeld) {
    const err = new Error(`Parades attended must be between 0 and ${totalSessionsHeld}.`);
    err.statusCode = 400;
    throw err;
  }

  const sessionIds = closedSessions.map((s) => s._id);
  const presentRecords = await AttendanceRecord.find({
    unit,
    userId: cadet._id,
    sessionId: { $in: sessionIds },
    status: 'P',
  }).lean();

  const presentSet = new Set(presentRecords.map((r) => String(r.sessionId)));
  const currentAttended = presentSet.size;
  const delta = target - currentAttended;

  if (delta > 0) {
    const toMarkPresent = closedSessions
      .filter((s) => !presentSet.has(String(s._id)))
      .slice(0, delta);

    for (const s of toMarkPresent) {
      await AttendanceRecord.findOneAndUpdate(
        { sessionId: s._id, userId: cadet._id },
        {
          $set: {
            unit,
            status: 'P',
            markedVia: 'manual',
            markedBy: changedBy,
            markedAt: new Date(),
            manualReason: 'Admin report count adjustment',
          },
        },
        { upsert: true, new: true }
      );
    }
  } else if (delta < 0) {
    const toMarkAbsent = closedSessions
      .filter((s) => presentSet.has(String(s._id)))
      .slice(0, Math.abs(delta));

    for (const s of toMarkAbsent) {
      await AttendanceRecord.findOneAndUpdate(
        { sessionId: s._id, userId: cadet._id },
        {
          $set: {
            unit,
            status: 'A',
            markedVia: 'manual',
            markedBy: changedBy,
            markedAt: new Date(),
            manualReason: 'Admin report count adjustment',
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  if (delta !== 0) {
    await logAudit({
      unit,
      action: 'ATTENDANCE_MANUAL_OVERRIDE',
      entity: 'AttendanceRecord',
      entityId: cadet._id,
      changedBy,
      before: { attended: currentAttended },
      after: { attended: target, totalSessionsHeld },
      reason: `Adjusted parade count for ${cadet.regimentalNo} (${cadet.name}) from ${currentAttended} to ${target} / ${totalSessionsHeld}.`,
    });
  }

  const percentage = totalSessionsHeld === 0 ? null : Math.round((target / totalSessionsHeld) * 100);
  const isFlagged = percentage !== null && percentage < settings.minAttendancePercent;

  return {
    userId: cadet._id,
    attended: target,
    totalSessionsHeld,
    percentage,
    isFlagged,
  };
}

// ── 6. Refreshment Ledger ───────────────────────────────────────────
async function uploadRefreshmentBill({ unit, sessionId, date, vendorName, amount, fileBuffer, uploadedBy }) {
  const key = `refreshment/${unit}/bill_${Date.now()}.jpg`;
  const billImageUrl = await uploadFile(fileBuffer, key, 'image/jpeg');

  const bill = await RefreshmentBill.create({
    unit,
    sessionId: sessionId || null,
    date: date ? new Date(date) : new Date(),
    vendorName: vendorName.trim(),
    amount: Number(amount),
    billImageUrl,
    uploadedBy,
    uploadedAt: new Date(),
  });

  await logAudit({
    unit,
    action: 'REFRESHMENT_BILL_UPLOAD',
    entity: 'RefreshmentBill',
    entityId: bill._id,
    changedBy: uploadedBy,
    reason: `Uploaded refreshment bill from vendor '${vendorName}' for Rs. ${amount}.`,
  });

  return bill;
}

async function recordRefreshmentPayment({ unit, direction, amount, date, reference, recordedBy }) {
  const payment = await RefreshmentPayment.create({
    unit,
    direction,
    amount: Number(amount),
    date: date ? new Date(date) : new Date(),
    reference: (reference || '').trim(),
    recordedBy,
    recordedAt: new Date(),
  });

  await logAudit({
    unit,
    action: 'REFRESHMENT_PAYMENT_RECORD',
    entity: 'RefreshmentPayment',
    entityId: payment._id,
    changedBy: recordedBy,
    reason: `Recorded money ${direction.toUpperCase()}: Rs. ${amount}. Ref: ${reference || 'N/A'}.`,
  });

  return payment;
}

async function getRefreshmentLedger(unit) {
  const bills = await RefreshmentBill.find({ unit }).sort({ date: -1 }).populate('uploadedBy', 'name rank');
  const payments = await RefreshmentPayment.find({ unit }).sort({ date: -1 }).populate('recordedBy', 'name rank designation');
  const sessions = await AttendanceSession.find({ unit, sessionCategory: 'refreshment', status: 'closed' })
    .sort({ date: -1, closedAt: -1 })
    .populate('openedBy', 'name rank');

  const totalBilled = bills.reduce((sum, b) => sum + (b.amount || 0), 0);
  const totalReceived = payments
    .filter((p) => p.direction === 'in')
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalPaid = payments
    .filter((p) => p.direction === 'out')
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  const outstandingToVendor = Math.max(0, totalBilled - totalPaid);
  const balanceInHand = totalReceived - totalPaid;

  return {
    unit,
    summary: {
      totalBilled,
      totalReceived,
      totalPaid,
      outstandingToVendor,
      balanceInHand,
    },
    bills,
    payments,
    sessions,
  };
}

async function generateSessionNERCSV({ sessionId, unit }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) throw new Error('Session not found.');

  const records = await AttendanceRecord.find({ sessionId: session._id, status: 'P' })
    .populate('userId', 'name regimentalNo rank department year unit')
    .sort({ 'userId.year': 1, 'userId.regimentalNo': 1 });

  const headers = ['Sl_No', 'Regimental_No', 'Cadet_Name', 'Rank', 'Unit', 'Department', 'Year', 'Status', 'Marked_Time_IST', 'Verification_Mode'];
  const rows = records.map((r, idx) => [
    idx + 1,
    `"${r.userId?.regimentalNo || 'N/A'}"`,
    `"${r.userId?.name || 'N/A'}"`,
    `"${r.userId?.rank || 'CDT'}"`,
    `"${r.userId?.unit || unit}"`,
    `"${r.userId?.department || 'N/A'}"`,
    r.userId?.year || 1,
    'PRESENT',
    `"${formatISTDateTime(r.markedAt)}"`,
    `"${r.source === 'gps' ? 'Mobile Geofence GPS' : 'Physical Roll Call Fallback'}"`,
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
}

// ── 7. Yearly Promotion (1 April) ───────────────────────────────────
async function previewYearlyPromotion(unit) {
  const cadets = await Cadet.find({ unit, status: 'active', roles: 'ncc-cdt' });

  const preview = {
    firstToSecond: [],
    secondToThird: [],
    thirdToAlumni: [],
  };

  cadets.forEach((c) => {
    if (c.year === 1 || c.year === '1') {
      preview.firstToSecond.push({ id: c._id, name: c.name, regimentalNo: c.regimentalNo, from: 1, to: 2 });
    } else if (c.year === 2 || c.year === '2') {
      preview.secondToThird.push({ id: c._id, name: c.name, regimentalNo: c.regimentalNo, from: 2, to: 3 });
    } else if (c.year === 3 || c.year === '3') {
      preview.thirdToAlumni.push({ id: c._id, name: c.name, regimentalNo: c.regimentalNo, from: 3, to: 'alumni' });
    }
  });

  return {
    unit,
    counts: {
      firstToSecond: preview.firstToSecond.length,
      secondToThird: preview.secondToThird.length,
      thirdToAlumni: preview.thirdToAlumni.length,
      totalAffected: preview.firstToSecond.length + preview.secondToThird.length + preview.thirdToAlumni.length,
    },
    preview,
  };
}

async function executeYearlyPromotion({ unit, changedBy, excludedIds = [], notifyByEmail = false }) {
  const preview = await previewYearlyPromotion(unit);
  const excludedSet = new Set((Array.isArray(excludedIds) ? excludedIds : []).map((id) => String(id)));

  // Filter out unchecked / ineligible cadets
  const thirdIds = preview.preview.thirdToAlumni
    .filter((c) => !excludedSet.has(String(c.id)))
    .map((c) => c.id);
  if (thirdIds.length > 0) {
    await Cadet.updateMany(
      { _id: { $in: thirdIds }, unit },
      { $set: { year: 'alumni', status: 'alumni', alumniAt: new Date() } }
    );
  }

  // 2. Move Year 2 to Year 3
  const secondIds = preview.preview.secondToThird
    .filter((c) => !excludedSet.has(String(c.id)))
    .map((c) => c.id);
  if (secondIds.length > 0) {
    await Cadet.updateMany({ _id: { $in: secondIds }, unit }, { $set: { year: 3 } });
  }

  // 3. Move Year 1 to Year 2
  const firstIds = preview.preview.firstToSecond
    .filter((c) => !excludedSet.has(String(c.id)))
    .map((c) => c.id);
  if (firstIds.length > 0) {
    await Cadet.updateMany({ _id: { $in: firstIds }, unit }, { $set: { year: 2 } });
  }

  const promotedTotal = firstIds.length + secondIds.length + thirdIds.length;
  const retainedCount = preview.counts.totalAffected - promotedTotal;

  // Start fresh training year for Ref. Record & Attendance Report
  await AttendanceSettings.findOneAndUpdate(
    { unit },
    { $set: { lastPromotionAt: new Date() } },
    { upsert: true }
  );

  // CDH-02: Optional non-blocking BCC batch emails per cohort
  let emailNotification = null;
  if (notifyByEmail && promotedTotal > 0) {
    try {
      const [firstDocs, secondDocs, thirdDocs] = await Promise.all([
        firstIds.length > 0 ? Cadet.find({ _id: { $in: firstIds }, unit }).select('email').lean() : [],
        secondIds.length > 0 ? Cadet.find({ _id: { $in: secondIds }, unit }).select('email').lean() : [],
        thirdIds.length > 0 ? Cadet.find({ _id: { $in: thirdIds }, unit }).select('email').lean() : [],
      ]);
      emailNotification = await sendPromotionBatchEmails({
        unit,
        cohorts: {
          firstToSecond: firstDocs.map((d) => d.email),
          secondToThird: secondDocs.map((d) => d.email),
          thirdToAlumni: thirdDocs.map((d) => d.email),
        },
      });
    } catch (mailErr) {
      console.error('[MAIL][CDH-02] Failed to send promotion batch emails:', mailErr.message);
      emailNotification = { sent: 0, skipped: promotedTotal, error: mailErr.message };
    }
  }

  await logAudit({
    unit,
    action: 'YEARLY_PROMOTION_EXECUTE',
    entity: 'Cadet',
    changedBy,
    reason: `Annual 1 April promotion executed. 1st->2nd: ${firstIds.length}, 2nd->3rd: ${secondIds.length}, 3rd->Alumni: ${thirdIds.length}. Retained: ${retainedCount}.`,
  });

  return {
    success: true,
    promotedCounts: {
      firstToSecond: firstIds.length,
      secondToThird: secondIds.length,
      thirdToAlumni: thirdIds.length,
      totalAffected: promotedTotal,
      retainedCount,
    },
    emailNotification,
  };
}

// ── 8. Settings ────────────────────────────────────────────────────
async function updateSettings({ unit, updateData, changedBy }) {
  const settings = await getOrCreateSettings(unit);

  if (updateData.minAttendancePercent !== undefined) {
    settings.minAttendancePercent = Number(updateData.minAttendancePercent);
  }
  if (updateData.geofenceRadiusMeters !== undefined) {
    const rad = Number(updateData.geofenceRadiusMeters);
    if (Number.isNaN(rad) || rad < 20 || rad > 500) {
      throw new Error('Geofence range must be between 20 and 500 meters.');
    }
    settings.geofenceRadiusMeters = rad;
  }
  if (updateData.defaultVenueName !== undefined) {
    const vName = String(updateData.defaultVenueName || '').trim();
    if (!vName) {
      throw new Error('Training Venue name cannot be empty.');
    }
    settings.defaultVenueName = vName;
  }
  if (updateData.defaultVenueLat !== undefined) {
    const lat = Number(updateData.defaultVenueLat);
    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      throw new Error('Valid latitude is required.');
    }
    settings.defaultVenueLat = lat;
  }
  if (updateData.defaultVenueLng !== undefined) {
    const lng = Number(updateData.defaultVenueLng);
    if (Number.isNaN(lng) || lng < -180 || lng > 180) {
      throw new Error('Valid longitude is required.');
    }
    settings.defaultVenueLng = lng;
  }
  if (updateData.attendanceWindowMinutes !== undefined) {
    const mins = Number(updateData.attendanceWindowMinutes);
    if (Number.isNaN(mins) || mins < 5 || mins > 240) {
      throw new Error('Auto-close timer must be between 5 and 240 minutes.');
    }
    settings.attendanceWindowMinutes = mins;
  }
  if (updateData.classDays) {
    settings.classDays = Array.isArray(updateData.classDays) ? updateData.classDays : [updateData.classDays];
  }
  if (updateData.nerPortalUrl !== undefined) {
    settings.nerPortalUrl = updateData.nerPortalUrl;
  }

  let offCampusCheck = { isOffCampus: false, distanceKm: 0, reason: '' };
  const coordsUpdated = updateData.defaultVenueLat !== undefined || updateData.defaultVenueLng !== undefined;
  if (coordsUpdated && Number.isFinite(settings.defaultVenueLat) && Number.isFinite(settings.defaultVenueLng)) {
    offCampusCheck = evaluateOffCampusVenue(settings.defaultVenueLat, settings.defaultVenueLng, {
      offCampusConfirmed: Boolean(updateData.offCampusConfirmed),
      offCampusReason: updateData.offCampusReason,
    });
  }

  await settings.save();

  await logAudit({
    unit,
    action: 'ATTENDANCE_SETTINGS_UPDATE',
    entity: 'AttendanceSettings',
    entityId: settings._id,
    changedBy,
    reason: `Updated attendance policy: Min ${settings.minAttendancePercent}%, Radius ${settings.geofenceRadiusMeters}m, Window ${settings.attendanceWindowMinutes}m.${offCampusCheck.isOffCampus ? ` [OFF-CAMPUS VENUE SAVED: ${offCampusCheck.distanceKm} km from AUS Campus — Reason: ${offCampusCheck.reason}]` : ''}`,
  });

  return settings;
}

async function getSessionHistory(unit) {
  const settings = await getOrCreateSettings(unit);
  const [sessions, currentTotalStrength] = await Promise.all([
    AttendanceSession.find(getTrainingYearSessionFilter(unit, settings))
      .sort({ date: -1, closedAt: -1 })
      .lean(),
    Cadet.countDocuments({ unit, status: 'active' }),
  ]);

  const sessionIds = sessions.map((s) => s._id);
  const counts = sessionIds.length
    ? await AttendanceRecord.aggregate([
        { $match: { sessionId: { $in: sessionIds }, status: 'P' } },
        { $group: { _id: '$sessionId', count: { $sum: 1 } } },
      ])
    : [];
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return sessions.map((s) => {
    const actualPresent = countMap.get(String(s._id)) || 0;
    const presentCount = s.manualPresentOverride
      ? (s.declaredPresentCount ?? 0)
      : (actualPresent || s.declaredPresentCount || 0);
    const totalStrength = s.totalStrength > 0 ? s.totalStrength : currentTotalStrength;
    return {
      _id: s._id,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      closedAt: s.closedAt,
      venueName: s.venue?.name || 'Assam University Parade Ground',
      targetYears: normalizeTargetYears(s.targetYears),
      sessionCategory: s.sessionCategory || 'casual',
      typeLabel: s.sessionCategory === 'refreshment' ? 'R-day' : 'N-day',
      presentCount,
      totalStrength,
      photoUrl: s.photoUrl || null,
      coords: s.photoCoords || s.venue || null,
      nerUploaded: Boolean(s.nerUploaded),
      nerRefNo: s.nerRefNo || '',
    };
  });
}

async function updateSessionStrength({ sessionId, unit, presentCount, changedBy }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit, status: 'closed' });
  if (!session) {
    const err = new Error('Closed session not found.');
    err.statusCode = 404;
    throw err;
  }

  const maxStrength = session.totalStrength > 0
    ? session.totalStrength
    : await Cadet.countDocuments({
        unit,
        status: 'active',
        year: { $in: normalizeTargetYears(session.targetYears) },
      });
  const target = Math.floor(Number(presentCount));
  if (Number.isNaN(target) || target < 0 || target > maxStrength) {
    const err = new Error(`Present strength must be between 0 and ${maxStrength}.`);
    err.statusCode = 400;
    throw err;
  }

  session.declaredPresentCount = target;
  session.manualPresentOverride = true;
  if (!session.totalStrength || session.totalStrength <= 0) {
    session.totalStrength = maxStrength;
  }
  await session.save();

  await logAudit({
    unit,
    action: 'ATTENDANCE_SESSION_STRENGTH_EDIT',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy,
    reason: `Updated P-Strength for ${session.date} to ${target} / ${session.totalStrength}.`,
  });

  return {
    _id: session._id,
    presentCount: target,
    totalStrength: session.totalStrength,
  };
}

async function deleteAttendanceSession({ sessionId, unit, changedBy }) {
  const session = await AttendanceSession.findOne({ _id: sessionId, unit });
  if (!session) {
    const err = new Error('Session not found in this unit.');
    err.statusCode = 404;
    throw err;
  }

  await AttendanceRecord.deleteMany({ sessionId: session._id, unit });
  await AttendanceSession.deleteOne({ _id: session._id, unit });

  await logAudit({
    unit,
    action: 'ATTENDANCE_SESSION_DELETE',
    entity: 'AttendanceSession',
    entityId: session._id,
    changedBy,
    reason: `Deleted session (${session.date}, ${session.sessionCategory === 'refreshment' ? 'R-day' : 'N-day'}).`,
  });

  return { deletedId: session._id, date: session.date };
}

module.exports = {
  getOrCreateSettings,
  getActiveYearsForUnit,
  validateAndImportRosterCSV,
  openAttendanceSession,
  extendAttendanceSession,
  uploadSessionPhoto,
  closeAttendanceSession,
  updateSessionCategory,
  markNERUploaded,
  generateSessionNERCSV,
  getActiveSession,
  getSessionLiveRoster,
  getLatestClosedSession,
  getSessionHistory,
  updateSessionStrength,
  deleteAttendanceSession,
  markCadetAttendanceGeo,
  manualMarkAttendance,
  getCadetPersonalAttendance,
  clearMyAttendanceHistoryView,
  restoreMyAttendanceHistoryView,
  getUnitAttendanceReports,
  adjustCadetAttendanceCount,
  uploadRefreshmentBill,
  recordRefreshmentPayment,
  getRefreshmentLedger,
  previewYearlyPromotion,
  executeYearlyPromotion,
  updateSettings,
};

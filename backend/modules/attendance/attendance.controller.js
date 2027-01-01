const attendanceService = require('./attendance.service');
const Cadet = require('../users/cadet.model');
const { GalleryReview } = require('../gallery/gallery.model');
const { sendCadetStatusOrRankEmail } = require('../../shared/mailer');

// Helper to determine effective target unit from req.unitFilter or req.user.unit
function getTargetUnit(req) {
  if (req.user?.roles?.includes('lead_admin')) {
    return req.headers['x-active-unit'] || req.query.unit || req.body.unit || req.user.unit || '3AB';
  }
  return req.user.unit;
}

// ── 1. Roster Endpoints ─────────────────────────────────────────────
async function importRoster(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'CSV file is required.' });
    }

    const slotYear = parseInt(req.body.year, 10);
    if (![1, 2, 3].includes(slotYear)) {
      return res.status(400).json({ success: false, message: 'Valid slot year (1, 2, or 3) is required.' });
    }

    const dryRun = req.query.dryRun === 'true' || req.body.dryRun === 'true';
    const targetUnit = getTargetUnit(req);

    const result = await attendanceService.validateAndImportRosterCSV({
      fileBuffer: req.file.buffer,
      slotYear,
      targetUnit,
      changedBy: req.user._id,
      dryRun,
    });

    res.json({
      success: true,
      data: result,
      message: dryRun
        ? `Validated ${slotYear}-year CSV: ${result.validCount} valid, ${result.rejectedCount} rejected.`
        : `Successfully imported ${slotYear}-year cadets: ${result.insertedCount} inserted, ${result.updatedCount} updated.`,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to import roster.' });
  }
}

async function getRoster(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { year, rank, status = 'active', search } = req.query;

    const query = { unit: targetUnit };
    if (status && status !== 'all') query.status = status;
    if (year && year !== 'all') query.year = isNaN(Number(year)) ? year : Number(year);
    if (rank && rank !== 'all') {
      const rankAliases = {
        SGT: ['SGT', 'Sergeant'],
        CPL: ['CPL', 'Corporal'],
        LCPL: ['LCPL', 'Lance Corporal'],
      };
      query.rank = rankAliases[rank] ? { $in: rankAliases[rank] } : rank;
    }
    if (search) {
      query.$or = [
        { name: new RegExp(search, 'i') },
        { regimentalNo: new RegExp(search, 'i') },
        { department: new RegExp(search, 'i') },
      ];
    }

    const cadets = await Cadet.find(query).sort({ year: 1, regimentalNo: 1 });
    res.json({ success: true, count: cadets.length, data: cadets });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch roster.' });
  }
}

async function getAlumni(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { search, batch } = req.query;

    const query = {
      unit: targetUnit,
      $or: [{ status: 'alumni' }, { year: 'alumni' }],
    };

    if (batch && batch !== 'all') {
      query.tenureBatch = batch;
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      query.$and = [
        { $or: [{ name: rx }, { regimentalNo: rx }, { department: rx }] },
      ];
    }

    const alumni = await Cadet.find(query)
      .select('regimentalNo name rank department phone email tenureBatch achievements camps year status')
      .sort({ tenureBatch: -1, regimentalNo: 1 })
      .lean();

    const cadetIds = alumni.map((a) => a._id);
    const reviews = cadetIds.length
      ? await GalleryReview.find({ submittedByCadetId: { $in: cadetIds } })
          .select('submittedByCadetId achievement')
          .lean()
      : [];
    const selMap = new Map(
      reviews
        .filter((r) => r.achievement)
        .map((r) => [String(r.submittedByCadetId), r.achievement])
    );

    const enriched = alumni.map((a) => ({
      ...a,
      serviceSelection: selMap.get(String(a._id)) || '',
    }));

    res.json({ success: true, count: enriched.length, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch alumni.' });
  }
}

async function updateCadet(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { userId } = req.params;
    const { regimentalNo, name, rank, department, phone, year, status, emergencyContact, notifyByEmail } = req.body;

    const cadet = await Cadet.findOne({ _id: userId, unit: targetUnit });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found in this unit.' });
    }

    const prevRank = cadet.rank;
    const prevStatus = cadet.status;

    if (regimentalNo !== undefined) {
      const cleanReg = String(regimentalNo || '').trim();
      if (!cleanReg) {
        return res.status(400).json({ success: false, message: 'Regimental No. cannot be empty.' });
      }
      if (cleanReg !== cadet.regimentalNo) {
        const duplicate = await Cadet.findOne({
          _id: { $ne: cadet._id },
          unit: targetUnit,
          regimentalNo: cleanReg,
        }).select('_id');
        if (duplicate) {
          return res.status(409).json({
            success: false,
            message: `Regimental No. "${cleanReg}" already exists in this unit.`,
          });
        }
        cadet.regimentalNo = cleanReg;
      }
    }
    if (name !== undefined) {
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Cadet name cannot be empty.' });
      }
      cadet.name = cleanName;
    }
    if (rank) cadet.rank = rank;
    if (department !== undefined) cadet.department = String(department || '').trim();
    if (phone !== undefined) cadet.phone = String(phone || '').trim();
    if (year !== undefined) {
      const yr = String(year).trim();
      if (yr === 'alumni') {
        cadet.year = 'alumni';
      } else {
        const numYr = Number(yr);
        if (![1, 2, 3].includes(numYr)) {
          return res.status(400).json({ success: false, message: 'Year must be 1, 2, 3, or alumni.' });
        }
        cadet.year = numYr;
      }
    }
    if (status) {
      if (!['active', 'suspended', 'alumni'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid status value.' });
      }
      cadet.status = status;
      if (status === 'alumni' && !cadet.alumniAt) {
        cadet.alumniAt = new Date();
      }
      if (status === 'alumni') {
        cadet.year = 'alumni';
      }
    }
    if (emergencyContact) cadet.emergencyContact = emergencyContact;

    await cadet.save();

    // CDH-01: Opt-in non-blocking notification when Rank or Status changes
    let emailNotification = null;
    if (notifyByEmail) {
      const changes = [];
      if (rank && rank !== prevRank) {
        changes.push({ label: 'Service Rank', from: prevRank, to: rank });
      }
      if (status && status !== prevStatus) {
        changes.push({ label: 'Enrollment Status', from: prevStatus, to: status });
      }

      if (changes.length > 0 && cadet.email) {
        try {
          await sendCadetStatusOrRankEmail({
            to: cadet.email,
            name: cadet.name,
            regimentalNo: cadet.regimentalNo,
            unit: targetUnit,
            changes,
          });
          emailNotification = { sent: true, to: cadet.email };
        } catch (mailErr) {
          console.error('[MAIL][CDH-01] Failed to send cadet update email:', mailErr.message);
          emailNotification = { sent: false, error: mailErr.message };
        }
      } else if (changes.length > 0) {
        emailNotification = { sent: false, skipped: true, reason: 'No email on file for this cadet.' };
      }
    }

    res.json({ success: true, message: 'Cadet details updated.', data: cadet, emailNotification });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to update cadet.' });
  }
}

async function deleteCadet(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { userId } = req.params;
    const deleted = await Cadet.findOneAndDelete({ _id: userId, unit: targetUnit });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Cadet not found in this unit.' });
    }
    res.json({ success: true, message: `Cadet "${deleted.name}" removed from directory.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to delete cadet.' });
  }
}

// ── 2. Session Endpoints ────────────────────────────────────────────
async function openSession(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const {
      venue,
      sessionType,
      sessionCategory,
      targetYears,
      declaredPresentCount,
      offCampusConfirmed,
      offCampusReason,
    } = req.body;

    if (!venue || !Number.isFinite(venue.lat) || !Number.isFinite(venue.lng)) {
      return res.status(400).json({ success: false, message: 'Valid venue coordinates (lat, lng) are required.' });
    }

    const result = await attendanceService.openAttendanceSession({
      unit: targetUnit,
      venue,
      sessionType,
      sessionCategory,
      targetYears,
      declaredPresentCount,
      offCampusConfirmed: Boolean(offCampusConfirmed),
      offCampusReason,
      openedBy: req.user._id,
    });

    if (result.alreadyOpen) {
      return res.status(200).json({
        success: true,
        alreadyOpen: true,
        message: 'A training session is already open for this unit.',
        data: result.session,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Training attendance session opened successfully.',
      data: result.session,
    });
  } catch (err) {
    res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Failed to open session.',
      ...(err.code ? { code: err.code } : {}),
      ...(err.distanceKm !== undefined ? { distanceKm: err.distanceKm } : {}),
    });
  }
}

async function extendSession(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const { extensionMinutes = 5 } = req.body;

    const session = await attendanceService.extendAttendanceSession({
      sessionId: id,
      unit: targetUnit,
      user: req.user,
      extensionMinutes: Number(extensionMinutes) || 5,
    });

    res.json({
      success: true,
      message: `Session check-in window extended by ${extensionMinutes} minutes.`,
      data: session,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to extend session.' });
  }
}

async function uploadPhoto(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Photo file is required.' });
    }

    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const coords = req.body.coords ? JSON.parse(req.body.coords) : null;

    const session = await attendanceService.uploadSessionPhoto({
      sessionId: id,
      unit: targetUnit,
      fileBuffer: req.file.buffer,
      coords,
      user: req.user,
    });

    res.json({
      success: true,
      message: 'Geo-tagged training photo uploaded successfully.',
      data: session,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to upload photo.' });
  }
}

async function closeSession(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const { declaredPresentCount, sessionCategory, nerUploaded } = req.body;

    const result = await attendanceService.closeAttendanceSession({
      sessionId: id,
      unit: targetUnit,
      user: req.user,
      declaredPresentCount,
      sessionCategory,
      nerUploaded: Boolean(nerUploaded),
    });

    res.json({
      success: true,
      message: 'Session closed.',
      data: result,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to close session.' });
  }
}

async function updateSessionCategory(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const { sessionCategory } = req.body;

    if (!['casual', 'refreshment'].includes(sessionCategory)) {
      return res.status(400).json({ success: false, message: 'Invalid session category. Must be casual or refreshment.' });
    }

    const session = await attendanceService.updateSessionCategory({
      sessionId: id,
      unit: targetUnit,
      user: req.user,
      sessionCategory,
    });

    res.json({
      success: true,
      message: `Session category updated to ${sessionCategory}.`,
      data: session,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to update session category.' });
  }
}

async function markNERDone(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const { nerRefNo } = req.body;

    const session = await attendanceService.markNERUploaded({
      sessionId: id,
      unit: targetUnit,
      user: req.user,
      nerRefNo,
    });

    res.json({
      success: true,
      message: 'NER Directorate portal submission marked as completed.',
      data: session,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to confirm NER upload.' });
  }
}

async function downloadNERCSV(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;

    const csvData = await attendanceService.generateSessionNERCSV({
      sessionId: id,
      unit: targetUnit,
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=NER_MusterRoll_${targetUnit}_${id}.csv`);
    res.send(csvData);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to generate NER CSV.' });
  }
}

async function getActiveSession(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const session = await attendanceService.getActiveSession(targetUnit, req.user);

    res.json({
      success: true,
      data: session, // null if no active session
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to check active session.' });
  }
}

async function getSessionLiveRoster(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const data = await attendanceService.getSessionLiveRoster({
      sessionId: id,
      unit: targetUnit,
    });
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to load live roster.',
    });
  }
}

async function getLatestClosedSession(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const report = await attendanceService.getLatestClosedSession(targetUnit);

    res.json({
      success: true,
      data: report,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch latest session report.' });
  }
}

// ── 3. Marking Endpoints ────────────────────────────────────────────
async function markAttendance(req, res) {
  try {
    const { coords, deviceId } = req.body;
    const result = await attendanceService.markCadetAttendanceGeo({
      user: req.user,
      coords,
      deviceId,
    });

    res.json({
      success: true,
      message: 'Attendance verified and recorded successfully.',
      data: result,
    });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({
      success: false,
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      distance: err.distance,
      allowedRadius: err.allowedRadius,
      accuracy: err.accuracy,
    });
  }
}

async function manualMark(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { sessionId, userId, status, reason } = req.body;

    if (!sessionId || !userId) {
      return res.status(400).json({ success: false, message: 'sessionId and userId are required.' });
    }

    const record = await attendanceService.manualMarkAttendance({
      sessionId,
      userId,
      status: status || 'P',
      reason,
      markedBy: req.user._id,
      unit: targetUnit,
    });

    res.json({
      success: true,
      message: 'Cadet attendance marked manually.',
      data: record,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to record manual mark.' });
  }
}

// ── 4. Reports & History ────────────────────────────────────────────
async function getMyAttendance(req, res) {
  try {
    const showAll = req.query.showAll === 'true' || req.query.showAll === '1';
    const scope = req.query.scope === 'all' ? 'all' : 'current';
    const viewYear = req.query.viewYear || null;
    const result = await attendanceService.getCadetPersonalAttendance(req.user, {
      showAll,
      scope,
      viewYear,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load attendance history.' });
  }
}

async function clearMyAttendanceHistory(req, res) {
  try {
    const result = await attendanceService.clearMyAttendanceHistoryView(req.user._id);
    res.json({ success: true, message: 'Parade history view cleared. Official records remain safe.', data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to clear history view.' });
  }
}

async function restoreMyAttendanceHistory(req, res) {
  try {
    const result = await attendanceService.restoreMyAttendanceHistoryView(req.user._id);
    res.json({ success: true, message: 'Full parade history restored.', data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to restore history view.' });
  }
}

async function updateSessionStrength(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const { presentCount } = req.body || {};

    const session = await attendanceService.updateSessionStrength({
      sessionId: id,
      unit: targetUnit,
      presentCount,
      changedBy: req.user._id,
    });

    res.json({
      success: true,
      message: 'Session present strength updated.',
      data: session,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update session strength.',
    });
  }
}

async function deleteSession(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { id } = req.params;
    const data = await attendanceService.deleteAttendanceSession({
      sessionId: id,
      unit: targetUnit,
      changedBy: req.user._id,
    });
    res.json({ success: true, message: 'Session removed.', data });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to delete session.',
    });
  }
}

async function getSessionHistory(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const sessions = await attendanceService.getSessionHistory(targetUnit);
    res.json({ success: true, data: sessions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load session history.' });
  }
}

async function getUnitReports(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { year, search } = req.query;
    const scope = req.query.scope === 'all' ? 'all' : 'current';

    const result = await attendanceService.getUnitAttendanceReports({
      unit: targetUnit,
      year,
      search,
      scope,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load reports.' });
  }
}

async function adjustAttendanceCount(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { userId } = req.params;
    const { attended } = req.body || {};

    const result = await attendanceService.adjustCadetAttendanceCount({
      unit: targetUnit,
      userId,
      targetAttended: attended,
      changedBy: req.user._id,
    });

    res.json({
      success: true,
      message: 'Parades attended updated.',
      data: result,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ success: false, message: err.message || 'Failed to update parade count.' });
  }
}

async function exportReports(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { year } = req.query;
    const scope = req.query.scope === 'all' ? 'all' : 'current';

    const result = await attendanceService.getUnitAttendanceReports({
      unit: targetUnit,
      year,
      scope,
    });

    // Format as CSV
    const rows = [
      ['Regimental No', 'Name', 'Year', 'Rank', 'Gender', 'Department', 'Attended', 'Total Held', 'Percentage (%)', 'Eligible (<75% Flag)'],
    ];

    result.report.forEach((r) => {
      rows.push([
        r.regimentalNo,
        `"${r.name}"`,
        r.year,
        r.rank,
        r.gender,
        `"${r.department || ''}"`,
        r.attended,
        r.totalSessionsHeld,
        r.percentage === null ? '—' : `${r.percentage}%`,
        r.percentage === null ? 'NO CLASSES YET' : r.isFlagged ? 'INELIGIBLE (<75%)' : 'ELIGIBLE',
      ]);
    });

    const scopeTag = scope === 'all' ? 'All_Tenure' : 'Current_Year';
    const csvContent = rows.map((e) => e.join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=NCC_${targetUnit}_Attendance_${scopeTag}.csv`);
    res.send(csvContent);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to export reports.' });
  }
}

// ── 5. Refreshment Endpoints ────────────────────────────────────────
async function uploadBill(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Bill receipt image is required.' });
    }

    const targetUnit = getTargetUnit(req);
    const { vendorName, amount, date, sessionId } = req.body;

    if (!vendorName || !amount) {
      return res.status(400).json({ success: false, message: 'Vendor name and bill amount are required.' });
    }

    const bill = await attendanceService.uploadRefreshmentBill({
      unit: targetUnit,
      sessionId,
      date,
      vendorName,
      amount,
      fileBuffer: req.file.buffer,
      uploadedBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: 'Refreshment vendor bill uploaded successfully.',
      data: bill,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to upload bill.' });
  }
}

async function recordPayment(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { direction, amount, date, reference } = req.body;

    if (!direction || !amount || !['in', 'out'].includes(direction)) {
      return res.status(400).json({ success: false, message: "Valid direction ('in' or 'out') and amount are required." });
    }

    const payment = await attendanceService.recordRefreshmentPayment({
      unit: targetUnit,
      direction,
      amount,
      date,
      reference,
      recordedBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: `Money ${direction.toUpperCase()} recorded successfully.`,
      data: payment,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to record payment.' });
  }
}

async function getLedger(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const ledger = await attendanceService.getRefreshmentLedger(targetUnit);

    res.json({ success: true, data: ledger });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load ledger.' });
  }
}

// ── 6. Promotion (1 April) ──────────────────────────────────────────
async function previewPromotion(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const preview = await attendanceService.previewYearlyPromotion(targetUnit);

    res.json({ success: true, data: preview });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to generate promotion preview.' });
  }
}

async function executePromotion(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const { excludedIds, notifyByEmail } = req.body || {};
    const result = await attendanceService.executeYearlyPromotion({
      unit: targetUnit,
      changedBy: req.user._id,
      excludedIds: Array.isArray(excludedIds) ? excludedIds : [],
      notifyByEmail: Boolean(notifyByEmail),
    });

    res.json({
      success: true,
      message: '1 April Annual Cadet Promotion executed successfully.',
      data: result,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to execute promotion.' });
  }
}

// ── 7. Settings ────────────────────────────────────────────────────
async function getSettings(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const [settings, activeYears] = await Promise.all([
      attendanceService.getOrCreateSettings(targetUnit),
      attendanceService.getActiveYearsForUnit(targetUnit),
    ]);
    res.json({
      success: true,
      data: { ...(settings.toObject ? settings.toObject() : settings), activeYears },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load settings.' });
  }
}

async function updateSettings(req, res) {
  try {
    const targetUnit = getTargetUnit(req);
    const settings = await attendanceService.updateSettings({
      unit: targetUnit,
      updateData: req.body,
      changedBy: req.user._id,
    });

    res.json({ success: true, message: 'Attendance settings updated.', data: settings });
  } catch (err) {
    res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Failed to update settings.',
      ...(err.code ? { code: err.code } : {}),
      ...(err.distanceKm !== undefined ? { distanceKm: err.distanceKm } : {}),
    });
  }
}

module.exports = {
  importRoster,
  getRoster,
  getAlumni,
  updateCadet,
  deleteCadet,
  openSession,
  extendSession,
  uploadPhoto,
  closeSession,
  updateSessionCategory,
  markNERDone,
  downloadNERCSV,
  getActiveSession,
  getSessionLiveRoster,
  getLatestClosedSession,
  getSessionHistory,
  updateSessionStrength,
  deleteSession,
  markAttendance,
  manualMark,
  getMyAttendance,
  clearMyAttendanceHistory,
  restoreMyAttendanceHistory,
  getUnitReports,
  adjustAttendanceCount,
  exportReports,
  uploadBill,
  recordPayment,
  getLedger,
  previewPromotion,
  executePromotion,
  getSettings,
  updateSettings,
};

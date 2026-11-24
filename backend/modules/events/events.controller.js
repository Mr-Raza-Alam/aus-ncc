const eventsService = require('./events.service');

// ── Overview ─────────────────────────────────────────────────────────────────
async function getOverview(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const data = await eventsService.getCampOverview(unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Camp Notices ─────────────────────────────────────────────────────────────
async function listNotices(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { status, campType, search } = req.query;
    const data = await eventsService.getCampNotices(unit, { status, campType, search });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function getNoticeDetails(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { id } = req.params;
    const data = await eventsService.getCampNoticeById(id, unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function createNotice(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const data = await eventsService.createCampNotice({ ...req.body, unit }, req.user);
    res.status(201).json({
      success: true,
      message: 'Camp notice published successfully!',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateNotice(req, res, next) {
  try {
    const { id } = req.params;
    const data = await eventsService.updateCampNotice(id, req.body, req.user);
    res.json({
      success: true,
      message: 'Camp notice updated.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteNotice(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { id } = req.params;
    const result = await eventsService.deleteCampNotice(id, unit, req.user);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

// ── Cadet Application / Expression of Interest ───────────────────────────────
async function applyForCamp(req, res, next) {
  try {
    const { id } = req.params;
    const result = await eventsService.applyForCamp(id, req.user, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

// ── Admin Nomination ─────────────────────────────────────────────────────────
async function nominateCadets(req, res, next) {
  try {
    const { id } = req.params;
    const { nominations } = req.body; // array: [{ cadetId, status }]
    if (!Array.isArray(nominations)) {
      return res.status(400).json({ success: false, message: 'Nominations must be an array.' });
    }
    const result = await eventsService.nominateCadets(id, nominations, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Post-Camp Feedback & Verification ────────────────────────────────────────
async function submitFeedback(req, res, next) {
  try {
    const { id } = req.params;
    const result = await eventsService.submitPostCampFeedback(id, req.user, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function verifyFeedback(req, res, next) {
  try {
    const { id, cadetId } = req.params;
    const result = await eventsService.verifyPostCampFeedback(id, cadetId, req.body, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Past Camp Claims ─────────────────────────────────────────────────────────
async function claimPastCamp(req, res, next) {
  try {
    const result = await eventsService.claimPastCamp(req.user, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function listClaims(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { status } = req.query;
    const roles = Array.isArray(req.user.roles) ? req.user.roles : [req.user.role || 'ncc-cdt'];
    const isOfficer = roles.includes('lead_admin') || roles.includes('cto') || req.user.rank === 'SUO';
    const cadetId = isOfficer ? null : req.user._id;

    const data = await eventsService.listPastCampClaims(unit, status, cadetId);
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function verifyClaim(req, res, next) {
  try {
    const { id } = req.params;
    const result = await eventsService.verifyPastCampClaim(id, req.body, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Master Unit Camp Ledger ──────────────────────────────────────────────────
async function getLedger(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { wing, year, eligibility, search } = req.query;
    const data = await eventsService.getMasterCampLedger(unit, { wing, year, eligibility, search });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

// ── Roll of Honour ───────────────────────────────────────────────────────────
async function getRollOfHonour(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const data = await eventsService.getRollOfHonour(unit);
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// ── Institutional Events & AI Planning Operations ────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

async function getCalendar(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const year = req.query.year || new Date().getFullYear();
    const data = await eventsService.getEventCalendar({ unit, year });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function listInstitutionalEvents(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { status, eventType } = req.query;
    const data = await eventsService.getInstitutionalEvents({ unit, status, eventType });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function getInstitutionalEventDetails(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { id } = req.params;
    const data = await eventsService.getInstitutionalEventById(id, unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function createInstitutionalEventDraft(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const data = await eventsService.createEventDraft({ ...req.body, unit }, req.user);
    res.status(201).json({
      success: true,
      message: 'Event draft created successfully. Review and publish when ready.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateInstitutionalEventDraft(req, res, next) {
  try {
    const { id } = req.params;
    const data = await eventsService.updateEventDraft(id, req.body, req.user);
    res.json({
      success: true,
      message: 'Event configuration updated.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function approveAndPublishEvent(req, res, next) {
  try {
    const { id } = req.params;
    const data = await eventsService.approveAndPublishEvent(id, req.user);
    res.json({
      success: true,
      message: 'Event circular approved and broadcasted to cadet notice boards!',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function volunteerForEvent(req, res, next) {
  try {
    const { id } = req.params;
    const { rolePreference } = req.body;
    const result = await eventsService.volunteerForEvent(id, req.user, rolePreference);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function nominateEventSquad(req, res, next) {
  try {
    const { id } = req.params;
    const { nominations } = req.body; // array: [{ cadetId, status, assignedRole }]
    if (!Array.isArray(nominations)) {
      return res.status(400).json({ success: false, message: 'Nominations must be an array.' });
    }
    const data = await eventsService.nominateEventSquad(id, nominations, req.user);
    res.json({
      success: true,
      message: 'Squad duty assignments saved and published to cadet orders.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateEventRoles(req, res, next) {
  try {
    const { id } = req.params;
    const { roleQuotas } = req.body;
    const data = await eventsService.updateEventRoles(id, roleQuotas, req.user);
    res.json({
      success: true,
      message: 'Event roles and required strength saved successfully!',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function setReportingTime(req, res, next) {
  try {
    const { id } = req.params;
    const { reportingTime } = req.body;
    const data = await eventsService.updateReportingTimeAndNotify(id, reportingTime, req.user);
    res.json({
      success: true,
      message: 'Reporting time updated and notified to selected cadets!',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function markEventAttendance(req, res, next) {
  try {
    const { id } = req.params;
    const { attendanceRecords } = req.body;
    const result = await eventsService.markEventAttendance(id, attendanceRecords, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function saveEventDossier(req, res, next) {
  try {
    const { id } = req.params;
    const data = await eventsService.saveEventDossier(id, req.body, req.user);
    res.json({
      success: true,
      message: 'Event dossier and NAAC archive saved successfully!',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteInstitutionalEvent(req, res, next) {
  try {
    const { id } = req.params;
    const result = await eventsService.deleteEvent(id, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function generateAIEventPlan(req, res, next) {
  try {
    const { eventKey, eventName, promptType, customPrompt } = req.body;
    const data = await eventsService.generateAIEventPlan({ eventKey, eventName, promptType, customPrompt });
    res.json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  listNotices,
  getNoticeDetails,
  createNotice,
  updateNotice,
  deleteNotice,
  applyForCamp,
  nominateCadets,
  submitFeedback,
  verifyFeedback,
  claimPastCamp,
  listClaims,
  verifyClaim,
  getLedger,
  getRollOfHonour,
  // Institutional Events & AI Planning
  getCalendar,
  listInstitutionalEvents,
  getInstitutionalEventDetails,
  createInstitutionalEventDraft,
  updateInstitutionalEventDraft,
  approveAndPublishEvent,
  volunteerForEvent,
  nominateEventSquad,
  updateEventRoles,
  setReportingTime,
  markEventAttendance,
  saveEventDossier,
  deleteInstitutionalEvent,
  generateAIEventPlan,
};


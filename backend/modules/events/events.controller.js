const eventsService = require('./events.service');
const CampNotice = require('./models/campNotice.model');
const Cadet = require('../users/cadet.model');
const { sendCampOrEventNoticeEmail, sendCampNominationEmail } = require('../../shared/mailer');

function formatNoticeDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

// ── Overview ─────────────────────────────────────────────────────────────────
async function getOverview(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const data = await eventsService.getCampOverview(unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Camp Notices ─────────────────────────────────────────────────────────────
async function listNotices(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { status, campType, search } = req.query;
    const data = await eventsService.getCampNotices(unit, { status, campType, search });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function getNoticeDetails(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { id } = req.params;
    const data = await eventsService.getCampNoticeById(id, unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function createNotice(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { notifyByEmail = false } = req.body || {};
    const data = await eventsService.createCampNotice({ ...req.body, unit }, req.user);

    let emailNotification = null;
    if (notifyByEmail) {
      try {
        const cadets = await Cadet.find({
          unit,
          status: 'active',
          year: { $in: [2, 3, '2', '3'] },
        })
          .select('email')
          .lean();
        const dateLabel = [formatNoticeDate(data.startDate), formatNoticeDate(data.endDate)]
          .filter(Boolean)
          .join(' to ');
        emailNotification = await sendCampOrEventNoticeEmail({
          kind: 'camp',
          unit,
          title: data.title,
          dateLabel,
          venue: data.location || data.venue || '',
          summary: (data.description || '').slice(0, 260),
          emails: cadets.map((c) => c.email),
        });
      } catch (mailErr) {
        console.error('[MAIL][CAMP-NOTICE] Failed sending camp notice email:', mailErr.message);
        emailNotification = { sent: 0, skipped: 0, error: mailErr.message };
      }
    }

    res.status(201).json({
      success: true,
      message: emailNotification && !emailNotification.error
        ? `Camp notice published & emailed to ${emailNotification.sent} cadet(s)${emailNotification.skipped ? ` (${emailNotification.skipped} skipped)` : ''}!`
        : 'Camp notice published successfully!',
      data,
      emailNotification,
    });
  } catch (err) {
    next(err);
  }
}

async function updateNotice(req, res, next) {
  try {
    const { id } = req.params;
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const data = await eventsService.updateCampNotice(id, req.body, req.user, unit);
    res.json({
      success: true,
      message: 'Camp notice updated.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateCampVoting(req, res, next) {
  try {
    const { id } = req.params;
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { votingOpen, votingDeadline, notifyByEmail = false } = req.body || {};

    const data = await eventsService.updateCampVoting(id, unit, { votingOpen, votingDeadline });

    let emailNotification = null;
    if (notifyByEmail && data.votingOpen) {
      try {
        const cadets = await Cadet.find({
          unit,
          status: 'active',
          year: { $in: [2, 3, '2', '3'] },
        })
          .select('email')
          .lean();
        const dateLabel = [formatNoticeDate(data.startDate), formatNoticeDate(data.endDate)]
          .filter(Boolean)
          .join(' to ');
        const closeNote = data.votingDeadline
          ? ` Voting closes on ${new Date(data.votingDeadline).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}.`
          : '';
        emailNotification = await sendCampOrEventNoticeEmail({
          kind: 'camp',
          unit,
          title: `Voting Open: ${data.title}`,
          dateLabel,
          venue: data.location || '',
          summary: `Interest voting is now open on the portal.${closeNote}`.trim(),
          emails: cadets.map((c) => c.email),
        });
      } catch (mailErr) {
        console.error('[MAIL][CAMP-VOTING] Failed sending voting open email:', mailErr.message);
        emailNotification = { sent: 0, skipped: 0, error: mailErr.message };
      }
    }

    res.json({
      success: true,
      data,
      emailNotification,
      message: data.votingOpen ? 'Voting opened.' : 'Voting closed.',
    });
  } catch (err) {
    next(err);
  }
}

async function deleteNotice(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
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
    const { nominations, notifyByEmail = false } = req.body; // array: [{ cadetId, status }]
    if (!Array.isArray(nominations)) {
      return res.status(400).json({ success: false, message: 'Nominations must be an array.' });
    }
    const result = await eventsService.nominateCadets(id, nominations, req.user);

    let emailNotification = null;
    if (notifyByEmail) {
      const nominatedIds = nominations
        .filter((n) => n && n.status === 'nominated' && n.cadetId)
        .map((n) => n.cadetId);

      if (nominatedIds.length > 0) {
        try {
          const [notice, cadets] = await Promise.all([
            CampNotice.findById(id).lean(),
            Cadet.find({ _id: { $in: nominatedIds } }).select('email').lean(),
          ]);
          if (notice) {
            const dateLabel = [formatNoticeDate(notice.startDate), formatNoticeDate(notice.endDate)]
              .filter(Boolean)
              .join(' to ');
            emailNotification = await sendCampNominationEmail({
              unit: notice.unit,
              title: notice.title,
              dateLabel,
              location: notice.location || '',
              instructions: notice.instructions || '',
              circularDocUrl: notice.circularDocUrl || '',
              emails: cadets.map((c) => c.email),
            });
          }
        } catch (mailErr) {
          console.error('[MAIL][CAMP-NOMINATE] Failed sending nomination email:', mailErr.message);
          emailNotification = { sent: 0, skipped: 0, error: mailErr.message };
        }
      }
    }

    res.json({ ...result, emailNotification });
  } catch (err) {
    next(err);
  }
}

async function markCampFormSubmitted(req, res, next) {
  try {
    const { id } = req.params;
    const { submitted = true } = req.body || {};
    const cadetId = req.user?._id;

    const notice = await CampNotice.findById(id);
    if (!notice) {
      return res.status(404).json({ success: false, message: 'Camp notice not found.' });
    }

    const entry = (notice.applicants || []).find(
      (a) => String(a.cadetId) === String(cadetId)
    );
    if (!entry) {
      return res.status(404).json({ success: false, message: 'You have not applied for this camp.' });
    }
    if (!['nominated', 'attended'].includes(entry.status)) {
      return res.status(400).json({
        success: false,
        message: 'Camp form checkbox is only available after you are selected/nominated.',
      });
    }

    entry.isCampFormSubmitted = Boolean(submitted);
    await notice.save();

    res.json({
      success: true,
      message: entry.isCampFormSubmitted
        ? 'Offline camp form marked as submitted to SUO.'
        : 'Offline camp form marked as pending.',
      data: { isCampFormSubmitted: entry.isCampFormSubmitted },
    });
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
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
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
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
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
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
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
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const year = req.query.year || new Date().getFullYear();
    const data = await eventsService.getEventCalendar({ unit, year });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function listInstitutionalEvents(req, res, next) {
  try {
    const { status, eventType } = req.query;
    const data = await eventsService.getInstitutionalEvents({ status, eventType });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function getInstitutionalEventDetails(req, res, next) {
  try {
    const { id } = req.params;
    const data = await eventsService.getInstitutionalEventById(id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function createInstitutionalEventDraft(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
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
    const { notifyByEmail = false } = req.body || {};
    const data = await eventsService.approveAndPublishEvent(id, req.user);

    let emailNotification = null;
    if (notifyByEmail) {
      try {
        // Institutional events are shared across both 3AB & 62AB (all active years)
        const cadets = await Cadet.find({ status: 'active' }).select('email').lean();
        const dateLabel = formatNoticeDate(data.eventDate || data.startDate);
        emailNotification = await sendCampOrEventNoticeEmail({
          kind: 'event',
          unit: 'SHARED',
          title: data.title,
          dateLabel,
          venue: data.venue || '',
          summary: (data.description || data.summary || '').slice(0, 260),
          emails: cadets.map((c) => c.email),
        });
      } catch (mailErr) {
        console.error('[MAIL][EVENT-NOTICE] Failed sending event notice email:', mailErr.message);
        emailNotification = { sent: 0, skipped: 0, error: mailErr.message };
      }
    }

    res.json({
      success: true,
      message: emailNotification && !emailNotification.error
        ? `Event published & emailed to ${emailNotification.sent} cadet(s)${emailNotification.skipped ? ` (${emailNotification.skipped} skipped)` : ''}!`
        : 'Event circular approved and broadcasted to cadet notice boards!',
      data,
      emailNotification,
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
      message: 'Past event highlights saved successfully.',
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

async function updateEventVoting(req, res, next) {
  try {
    const data = await eventsService.updateEventVoting(req.params.id, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function uploadEventMomentPhoto(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file provided.' });
    }
    const data = await eventsService.uploadEventMomentPhoto(
      req.params.id,
      req.file.buffer,
      req.file.mimetype || 'image/jpeg'
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function deleteCompletedEventsByYear(req, res, next) {
  try {
    const data = await eventsService.deleteCompletedEventsByYear(req.params.year);
    res.json({
      success: true,
      data,
      message: `Removed ${data.deletedCount} completed event(s) from ${data.year}.`,
    });
  } catch (err) {
    next(err);
  }
}

async function generateAIEventPlan(req, res, next) {
  try {
    const { eventKey, eventName, promptType, customPrompt, currentPlan } = req.body;
    const data = await eventsService.generateAIEventPlan({ eventKey, eventName, promptType, customPrompt, currentPlan });
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// ── Event Settings / Annual Calendar Catalog ─────────────────────────────────
async function listEventCatalog(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user.unit || '3AB';
    const data = await eventsService.listEventCatalog(unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function createEventCatalogItem(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user.unit || '3AB';
    const data = await eventsService.createEventCatalogItem(unit, req.body, req.user);
    res.status(201).json({ success: true, data, message: 'Event added to calendar settings.' });
  } catch (err) {
    next(err);
  }
}

async function updateEventCatalogItem(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user.unit || '3AB';
    const data = await eventsService.updateEventCatalogItem(req.params.id, unit, req.body);
    res.json({ success: true, data, message: 'Event updated.' });
  } catch (err) {
    next(err);
  }
}

async function deleteEventCatalogItem(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user.unit || '3AB';
    const data = await eventsService.deleteEventCatalogItem(req.params.id, unit);
    res.json({ success: true, data, message: 'Event removed from calendar settings.' });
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
  updateCampVoting,
  deleteNotice,
  applyForCamp,
  nominateCadets,
  markCampFormSubmitted,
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
  updateEventVoting,
  uploadEventMomentPhoto,
  saveEventDossier,
  deleteCompletedEventsByYear,
  deleteInstitutionalEvent,
  generateAIEventPlan,
  listEventCatalog,
  createEventCatalogItem,
  updateEventCatalogItem,
  deleteEventCatalogItem,
};


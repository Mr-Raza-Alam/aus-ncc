const crypto = require('crypto');
const mongoose = require('mongoose');
const Admin = require('./admin.model');
const { AuditLog, logAudit } = require('../../shared/audit');
const { SERVICE_KEYS } = require('../../shared/rbac');
const {
  sendAdminInviteEmail,
  sendHandoverReceiptEmail,
} = require('../../shared/mailer');

const DEFAULT_OFFICER_SERVICES = ['cadets', 'attendance', 'camps_events', 'learning', 'gallery'];

const SAFE_PROJECTION =
  'name email roles unit designation photoUrl permissions permissionsConfigured status mustChangePassword inviteSent inviteSentAt handoverAllowed handoverEnabledAt handedOverFrom handedOverTo firstLoginAt createdAt updatedAt';

/**
 * Generates a cryptographically random 10-character temporary password
 * containing uppercase, lowercase, digits, and a symbol.
 */
function generateTempPassword(length = 10) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '#@!$%&';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  while (chars.length < length) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function sanitizeServiceList(input) {
  if (!Array.isArray(input)) return [];
  const valid = new Set(SERVICE_KEYS);
  return [...new Set(input.filter((k) => valid.has(k)))];
}

function formatISTDateTime(date = new Date()) {
  const d = new Date(date);
  const dd = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(d)
    .replace(/\//g, '-');
  const tt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  return `${dd} · ${tt} IST`;
}

function formatOfficerDoc(doc) {
  if (!doc) return null;
  const roles = Array.isArray(doc.roles) ? doc.roles : [];
  const isLead = roles.includes('lead_admin');
  const effectivePermissions = isLead
    ? [...SERVICE_KEYS]
    : !doc.permissionsConfigured && roles.includes('cto') && (!doc.permissions || doc.permissions.length === 0)
    ? [...SERVICE_KEYS]
    : Array.isArray(doc.permissions)
    ? doc.permissions
    : [];

  return {
    ...doc,
    effectivePermissions,
    primaryRole: isLead ? 'lead_admin' : roles.includes('cto') ? 'cto' : 'suo',
  };
}

/**
 * GET /api/users/admins
 * Lead Admin only — lists all officer accounts across both units.
 */
async function listAdmins(req, res) {
  try {
    const docs = await Admin.find({})
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .populate('handedOverTo', 'name email unit roles status inviteSent')
      .sort({ createdAt: 1 })
      .lean();

    // Sort Lead Admin first, then active/pending, then suspended
    const rankOrder = { lead_admin: 0, cto: 1, suo: 2 };
    const statusOrder = { active: 0, pending: 1, suspended: 2 };
    const sorted = docs
      .map(formatOfficerDoc)
      .sort((a, b) => {
        if (a.primaryRole === 'lead_admin' && b.primaryRole !== 'lead_admin') return -1;
        if (b.primaryRole === 'lead_admin' && a.primaryRole !== 'lead_admin') return 1;
        const sd = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
        if (sd !== 0) return sd;
        if (a.unit !== b.unit) return a.unit.localeCompare(b.unit);
        return (rankOrder[a.primaryRole] ?? 9) - (rankOrder[b.primaryRole] ?? 9);
      });

    return res.status(200).json({ success: true, data: sorted });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/users/admins/me
 * Read-only self view for CTO / SUO / Lead Admin inside Role Management.
 */
async function getMyAdminRecord(req, res) {
  try {
    const doc = await Admin.findById(req.user._id)
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .populate('handedOverTo', 'name email unit roles status inviteSent')
      .lean();

    if (!doc) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }

    return res.status(200).json({ success: true, data: formatOfficerDoc(doc) });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/users/admins
 * Lead Admin only — creates a new CTO or SUO account with random 10-char temp password.
 */
async function createAdmin(req, res) {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const unit = req.body?.unit === '62AB' ? '62AB' : req.body?.unit === '3AB' ? '3AB' : null;
    const role = req.body?.role === 'suo' ? 'suo' : req.body?.role === 'cto' ? 'cto' : null;
    const designation = String(req.body?.designation || '').trim();

    if (!name || !email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'Valid name and email are required.' });
    }
    if (!unit) {
      return res.status(400).json({ success: false, message: 'Please select a valid unit (3AB or 62AB).' });
    }
    if (!role) {
      return res.status(400).json({ success: false, message: 'Role must be CTO or SUO.' });
    }

    const existing = await Admin.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ success: false, message: 'An officer account with this email already exists.' });
    }

    const permissions = Array.isArray(req.body?.permissions)
      ? sanitizeServiceList(req.body.permissions)
      : [...DEFAULT_OFFICER_SERVICES];

    const sendInviteNow = Boolean(req.body?.sendInvite);
    const tempPassword = generateTempPassword(10);

    const created = await Admin.create({
      name,
      email,
      password: tempPassword,
      unit,
      roles: [role],
      designation: designation || (role === 'suo' ? 'Senior Under Officer (SUO)' : 'Caretaker Officer (CTO)'),
      permissions,
      permissionsConfigured: true,
      status: 'pending',
      mustChangePassword: true,
      inviteSent: false,
      inviteSentAt: null,
      profileCompleted: true,
      handoverAllowed: false,
    });

    let emailSent = false;
    let emailError = null;
    if (sendInviteNow) {
      try {
        await sendAdminInviteEmail({ to: email, name, tempPassword, unit, role });
        created.inviteSent = true;
        created.inviteSentAt = new Date();
        await created.save();
        emailSent = true;
      } catch (mailErr) {
        emailSent = false;
        emailError = mailErr.message;
        console.error('[MAILER] Admin invite failed:', mailErr.message);
      }
    }

    await logAudit({
      action: 'CREATE_OFFICER',
      entity: 'Admin',
      entityId: created._id,
      changedBy: req.user._id,
      unit,
      after: { name, email, unit, roles: [role], permissions, status: 'pending', inviteSent: created.inviteSent },
      metadata: { emailSent, draft: !sendInviteNow },
      ip: req.ip,
    });

    const fresh = await Admin.findById(created._id).select(SAFE_PROJECTION).lean();
    return res.status(201).json({
      success: true,
      data: formatOfficerDoc(fresh),
      emailSent: sendInviteNow ? emailSent : null,
      emailError,
      message: !sendInviteNow
        ? `Officer saved as draft (${email}). Review details and click Send Invite when ready.`
        : emailSent
        ? `Officer created and invitation emailed to ${email}.`
        : `Officer saved, but invitation email could not be sent: ${emailError}`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * PATCH /api/users/admins/:id/access
 * Lead Admin only — updates service access checkboxes.
 */
async function updateAdminAccess(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const officer = await Admin.findById(req.params.id);
    if (!officer) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }
    if (officer.roles?.includes('lead_admin')) {
      return res.status(400).json({ success: false, message: 'Lead Admin always retains all services.' });
    }

    const beforePerms = [...(officer.permissions || [])];
    const permissions = sanitizeServiceList(req.body?.permissions);
    officer.permissions = permissions;
    officer.permissionsConfigured = true;
    await officer.save();

    await logAudit({
      action: 'UPDATE_OFFICER_ACCESS',
      entity: 'Admin',
      entityId: officer._id,
      changedBy: req.user._id,
      unit: officer.unit,
      before: { permissions: beforePerms },
      after: { permissions },
      ip: req.ip,
    });

    const fresh = await Admin.findById(officer._id)
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .populate('handedOverTo', 'name email unit roles status inviteSent')
      .lean();

    return res.status(200).json({
      success: true,
      data: formatOfficerDoc(fresh),
      message: 'Service access updated.',
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * PATCH /api/users/admins/:id/status
 * Lead Admin only — suspend or reactivate an officer account.
 */
async function updateAdminStatus(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const nextStatus = req.body?.status;
    if (nextStatus !== 'active' && nextStatus !== 'suspended') {
      return res.status(400).json({ success: false, message: 'Status must be active or suspended.' });
    }

    const officer = await Admin.findById(req.params.id);
    if (!officer) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }
    if (officer.roles?.includes('lead_admin') || String(officer._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'Cannot suspend a Lead Admin account.' });
    }

    const beforeStatus = officer.status;
    officer.status = nextStatus === 'active' && !officer.firstLoginAt ? 'pending' : nextStatus;
    if (nextStatus === 'suspended') {
      officer.handoverAllowed = false;
    }
    await officer.save();

    await logAudit({
      action: nextStatus === 'suspended' ? 'SUSPEND_OFFICER' : 'REACTIVATE_OFFICER',
      entity: 'Admin',
      entityId: officer._id,
      changedBy: req.user._id,
      unit: officer.unit,
      before: { status: beforeStatus },
      after: { status: officer.status },
      ip: req.ip,
    });

    const fresh = await Admin.findById(officer._id)
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .populate('handedOverTo', 'name email unit roles status inviteSent')
      .lean();

    return res.status(200).json({
      success: true,
      data: formatOfficerDoc(fresh),
      message: `Officer account is now ${fresh.status}.`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * PATCH /api/users/admins/:id/handover-permission
 * Lead Admin only — toggles whether the officer sees the Handover button on their own row.
 */
async function setHandoverPermission(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const allow = Boolean(req.body?.allow);
    const officer = await Admin.findById(req.params.id).populate('handedOverTo', 'status name email');
    if (!officer) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }
    if (officer.roles?.includes('lead_admin')) {
      return res.status(400).json({ success: false, message: 'Handover toggle is not applicable to Lead Admin.' });
    }
    if (allow && officer.status === 'suspended') {
      return res.status(400).json({ success: false, message: 'Cannot enable handover on a suspended account.' });
    }
    if (allow && officer.handedOverTo && officer.handedOverTo.status === 'pending') {
      return res.status(400).json({
        success: false,
        message: 'A handover invite is already pending for this account. Cancel it first to re-enable.',
      });
    }

    officer.handoverAllowed = allow;
    officer.handoverEnabledBy = allow ? req.user._id : null;
    officer.handoverEnabledAt = allow ? new Date() : null;
    await officer.save();

    await logAudit({
      action: allow ? 'ENABLE_HANDOVER' : 'DISABLE_HANDOVER',
      entity: 'Admin',
      entityId: officer._id,
      changedBy: req.user._id,
      unit: officer.unit,
      after: { handoverAllowed: allow },
      ip: req.ip,
    });

    const fresh = await Admin.findById(officer._id)
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .populate('handedOverTo', 'name email unit roles status inviteSent')
      .lean();

    return res.status(200).json({
      success: true,
      data: formatOfficerDoc(fresh),
      message: allow
        ? `Handover enabled for ${officer.name}.`
        : `Handover disabled for ${officer.name}.`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/users/admins/:id/handover
 * Self-handover (when handoverAllowed is true) or Lead Admin handover.
 * Unit, Role, and Service Access are strictly locked & inherited from the outgoing officer.
 */
async function submitHandover(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const isLead = req.user.roles?.includes('lead_admin');
    const isSelf = String(req.user._id) === String(req.params.id);

    if (!isLead && !isSelf) {
      return res.status(403).json({ success: false, message: 'You can only submit handover for your own account.' });
    }

    const outgoing = await Admin.findById(req.params.id).populate('handedOverTo', 'status name email');
    if (!outgoing) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }
    if (outgoing.roles?.includes('lead_admin')) {
      return res.status(400).json({ success: false, message: 'Cannot hand over a Lead Admin account here.' });
    }
    if (outgoing.status === 'suspended') {
      return res.status(400).json({ success: false, message: 'Cannot hand over a suspended account.' });
    }
    if (!isLead && !outgoing.handoverAllowed) {
      return res.status(403).json({
        success: false,
        message: 'Handover is not enabled on your account. Please contact Lead Admin first.',
      });
    }
    if (outgoing.handedOverTo && outgoing.handedOverTo.status === 'pending') {
      return res.status(409).json({
        success: false,
        message: `A handover invite is already pending for ${outgoing.handedOverTo.email}.`,
      });
    }

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!name || !email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'Valid incoming officer name and email are required.' });
    }

    const existing = await Admin.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ success: false, message: 'An officer account with this email already exists.' });
    }

    const inheritedRole = outgoing.roles?.includes('suo') ? 'suo' : 'cto';
    const inheritedPermissions =
      !outgoing.permissionsConfigured && inheritedRole === 'cto' && (!outgoing.permissions || outgoing.permissions.length === 0)
        ? [...SERVICE_KEYS]
        : sanitizeServiceList(outgoing.permissions);

    const tempPassword = generateTempPassword(10);
    const sendInviteNow = isLead && Boolean(req.body?.sendInvite);

    const incoming = await Admin.create({
      name,
      email,
      password: tempPassword,
      unit: outgoing.unit,
      roles: [inheritedRole],
      designation:
        outgoing.designation ||
        (inheritedRole === 'suo' ? 'Senior Under Officer (SUO)' : 'Caretaker Officer (CTO)'),
      permissions: inheritedPermissions,
      permissionsConfigured: true,
      status: 'pending',
      mustChangePassword: true,
      inviteSent: false,
      inviteSentAt: null,
      profileCompleted: true,
      handoverAllowed: false,
      handedOverFrom: outgoing._id,
    });

    outgoing.handoverAllowed = false;
    outgoing.handedOverTo = incoming._id;
    await outgoing.save();

    const submittedAtLabel = formatISTDateTime(new Date());

    let emailSent = false;
    let emailError = null;
    if (sendInviteNow) {
      try {
        await sendAdminInviteEmail({
          to: email,
          name,
          tempPassword,
          unit: outgoing.unit,
          role: inheritedRole,
        });
        incoming.inviteSent = true;
        incoming.inviteSentAt = new Date();
        await incoming.save();
        emailSent = true;
      } catch (mailErr) {
        emailSent = false;
        emailError = mailErr.message;
        console.error('[MAILER] Handover invite email failed:', mailErr.message);
      }
    }

    // Await handover receipt email before returning so Vercel serverless does not freeze mid-send (non-fatal on error)
    try {
      await sendHandoverReceiptEmail({
        unit: outgoing.unit,
        role: inheritedRole,
        outgoingName: outgoing.name,
        outgoingEmail: outgoing.email,
        incomingName: name,
        incomingEmail: email,
        submittedAtLabel,
        requiresApproval: !sendInviteNow,
      });
    } catch (mailErr) {
      console.error('[MAILER] Handover receipt email failed:', mailErr.message);
    }

    await logAudit({
      action: 'INITIATE_HANDOVER',
      entity: 'Admin',
      entityId: incoming._id,
      changedBy: req.user._id,
      unit: outgoing.unit,
      metadata: {
        outgoingId: outgoing._id,
        outgoingEmail: outgoing.email,
        incomingEmail: email,
        role: inheritedRole,
        emailSent,
        requiresApproval: !sendInviteNow,
      },
      ip: req.ip,
    });

    const freshIncoming = await Admin.findById(incoming._id)
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .lean();
    const freshOutgoing = await Admin.findById(outgoing._id)
      .select(SAFE_PROJECTION)
      .populate('handedOverFrom', 'name email unit roles status')
      .populate('handedOverTo', 'name email unit roles status inviteSent')
      .lean();

    return res.status(201).json({
      success: true,
      data: {
        incoming: formatOfficerDoc(freshIncoming),
        outgoing: formatOfficerDoc(freshOutgoing),
      },
      emailSent: sendInviteNow ? emailSent : null,
      emailError,
      message: !sendInviteNow
        ? `Handover submitted for Lead Admin approval (${email}). No invitation email has been sent yet; your account stays active until Lead Admin approves and they sign in.`
        : emailSent
        ? `Handover submitted. Invitation sent to ${email} and receipt sent to Lead Admin.`
        : `Handover saved, but invitation email failed: ${emailError}.`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/users/admins/:id/cancel-handover
 * Lead Admin only — cancels a pending incoming handover (e.g. email typo) and clears outgoing link.
 */
async function cancelPendingHandover(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const target = await Admin.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }

    // Allow passing either the outgoing officer ID or the pending incoming officer ID
    let incoming = null;
    let outgoing = null;

    if (target.status === 'pending' && target.handedOverFrom) {
      incoming = target;
      outgoing = await Admin.findById(target.handedOverFrom);
    } else if (target.handedOverTo) {
      outgoing = target;
      incoming = await Admin.findById(target.handedOverTo);
    }

    if (!incoming || incoming.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'No pending handover found to cancel.' });
    }

    await Admin.deleteOne({ _id: incoming._id });
    if (outgoing) {
      outgoing.handedOverTo = null;
      await outgoing.save();
    }

    await logAudit({
      action: 'CANCEL_HANDOVER',
      entity: 'Admin',
      entityId: incoming._id,
      changedBy: req.user._id,
      unit: incoming.unit,
      metadata: {
        cancelledEmail: incoming.email,
        outgoingId: outgoing?._id,
      },
      ip: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: `Cancelled pending handover invite for ${incoming.email}.`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/users/admins/:id/resend-invite
 * Lead Admin only — generates a fresh 10-char temp password and resends invite for pending officers.
 */
async function resendAdminInvite(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const officer = await Admin.findById(req.params.id).select('+password');
    if (!officer) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }
    if (officer.roles?.includes('lead_admin')) {
      return res.status(400).json({ success: false, message: 'Cannot resend invite for Lead Admin.' });
    }
    if (officer.status === 'suspended') {
      return res.status(400).json({ success: false, message: 'Reactivate this account before sending an invite.' });
    }

    const wasAlreadySent = officer.inviteSent !== false;
    const tempPassword = generateTempPassword(10);
    officer.password = tempPassword;
    officer.mustChangePassword = true;

    const role = officer.roles?.includes('suo') ? 'suo' : 'cto';
    await sendAdminInviteEmail({
      to: officer.email,
      name: officer.name,
      tempPassword,
      unit: officer.unit,
      role,
    });

    officer.inviteSent = true;
    officer.inviteSentAt = new Date();
    await officer.save();

    await logAudit({
      action: wasAlreadySent ? 'RESEND_OFFICER_INVITE' : 'SEND_OFFICER_INVITE',
      entity: 'Admin',
      entityId: officer._id,
      changedBy: req.user._id,
      unit: officer.unit,
      metadata: { email: officer.email },
      ip: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: wasAlreadySent
        ? `Fresh temporary password emailed to ${officer.email}.`
        : `Invitation email sent to ${officer.email}.`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/users/admins/audit-logs
 * Lead Admin only — returns latest 100 role/system audit entries.
 */
async function listAuditLogs(req, res) {
  try {
    const logs = await AuditLog.find({})
      .sort({ changedAt: -1 })
      .limit(100)
      .lean();

    const actorIds = [...new Set(logs.map((l) => String(l.changedBy || '')).filter((id) => mongoose.Types.ObjectId.isValid(id)))];
    const admins = actorIds.length
      ? await Admin.find({ _id: { $in: actorIds } }).select('name email roles').lean()
      : [];
    const actorMap = new Map(admins.map((a) => [String(a._id), a]));

    const enriched = logs.map((l) => {
      const actor = actorMap.get(String(l.changedBy || ''));
      return {
        ...l,
        actorName: actor ? actor.name : null,
        actorEmail: actor ? actor.email : null,
      };
    });

    return res.status(200).json({ success: true, data: enriched });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * PATCH /api/users/admins/me/profile
 * Allows an authenticated admin (Lead Admin / CTO / SUO) to update only their own Name and Designation.
 */
async function updateMyAdminProfile(req, res) {
  try {
    const update = {};
    if (req.body?.name !== undefined) {
      const cleanName = String(req.body.name).trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Name cannot be empty.' });
      }
      update.name = cleanName;
    }
    if (req.body?.designation !== undefined) {
      update.designation = String(req.body.designation).trim().slice(0, 80);
    }

    const updated = await Admin.findByIdAndUpdate(
      req.user._id,
      { $set: update },
      { new: true, runValidators: true }
    )
      .select(SAFE_PROJECTION)
      .lean();

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }

    return res.status(200).json({
      success: true,
      data: formatOfficerDoc(updated),
      message: 'Account profile updated.',
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * PATCH /api/users/admins/:id
 * Lead Admin only — edits officer name, email, and (for non-Lead officers) unit & role.
 */
async function updateAdmin(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const officer = await Admin.findById(req.params.id);
    if (!officer) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }

    const isLeadTarget = officer.roles?.includes('lead_admin');
    const before = {
      name: officer.name,
      email: officer.email,
      unit: officer.unit,
      roles: officer.roles,
    };

    if (req.body?.name !== undefined) {
      const cleanName = String(req.body.name).trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Officer name cannot be empty.' });
      }
      officer.name = cleanName;
    }

    if (req.body?.email !== undefined) {
      const cleanEmail = String(req.body.email).trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
      }
      const existing = await Admin.findOne({ email: cleanEmail, _id: { $ne: officer._id } });
      if (existing) {
        return res.status(409).json({ success: false, message: `Email ${cleanEmail} is already assigned to another officer.` });
      }
      officer.email = cleanEmail;
    }

    if (!isLeadTarget) {
      if (req.body?.unit !== undefined) {
        if (!['3AB', '62AB'].includes(req.body.unit)) {
          return res.status(400).json({ success: false, message: 'Unit must be 3AB or 62AB.' });
        }
        officer.unit = req.body.unit;
      }
      if (req.body?.role !== undefined) {
        if (!['cto', 'suo'].includes(req.body.role)) {
          return res.status(400).json({ success: false, message: 'Role must be cto or suo.' });
        }
        officer.roles = [req.body.role];
        officer.designation = req.body.role === 'suo' ? 'Senior Under Officer' : 'Care Taker Officer';
      }
    }

    await officer.save();

    await logAudit({
      action: 'UPDATE_OFFICER',
      entity: 'Admin',
      entityId: officer._id,
      changedBy: req.user._id,
      unit: officer.unit,
      before,
      after: {
        name: officer.name,
        email: officer.email,
        unit: officer.unit,
        roles: officer.roles,
      },
      ip: req.ip,
    });

    return res.status(200).json({
      success: true,
      data: formatOfficerDoc(officer),
      message: `Updated officer details for ${officer.name}.`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

/**
 * DELETE /api/users/admins/:id
 * Lead Admin only — permanently removes a non-Lead officer account (active, pending, or suspended).
 */
async function deleteAdmin(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid officer ID.' });
    }
    const officer = await Admin.findById(req.params.id);
    if (!officer) {
      return res.status(404).json({ success: false, message: 'Officer account not found.' });
    }
    if (String(officer._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
    }
    if (officer.roles?.includes('lead_admin')) {
      return res.status(400).json({ success: false, message: 'Lead Admin accounts cannot be deleted.' });
    }

    // Clear dangling handover links on paired officer accounts
    if (officer.handedOverFrom) {
      await Admin.updateOne({ _id: officer.handedOverFrom }, { $set: { handedOverTo: null } });
    }
    if (officer.handedOverTo) {
      await Admin.updateOne({ _id: officer.handedOverTo }, { $set: { handedOverFrom: null } });
    }

    await Admin.deleteOne({ _id: officer._id });

    await logAudit({
      action: 'DELETE_OFFICER',
      entity: 'Admin',
      entityId: officer._id,
      changedBy: req.user._id,
      unit: officer.unit,
      metadata: {
        deletedName: officer.name,
        deletedEmail: officer.email,
        deletedRole: officer.roles?.[0] || 'cto',
        deletedStatus: officer.status,
      },
      ip: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: `Removed officer account ${officer.name} (${officer.email}).`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

module.exports = {
  listAdmins,
  getMyAdminRecord,
  updateMyAdminProfile,
  createAdmin,
  updateAdmin,
  deleteAdmin,
  updateAdminAccess,
  updateAdminStatus,
  setHandoverPermission,
  submitHandover,
  cancelPendingHandover,
  resendAdminInvite,
  listAuditLogs,
};

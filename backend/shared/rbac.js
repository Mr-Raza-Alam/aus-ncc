const jwt = require('jsonwebtoken');
const Admin = require('../modules/users/admin.model');
const Cadet = require('../modules/users/cadet.model');

/**
 * authenticate — verifies the Bearer JWT from the Authorization header,
 * loads the full Admin or Cadet document, and attaches it to `req.user`.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res
        .status(401)
        .json({ success: false, message: 'Authentication required. No token provided.' });
    }

    const token = authHeader.split(' ')[1];

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid or expired token.' });
    }

    let user = null;
    let userType = decoded.userType;

    if (userType === 'admin') {
      user = await Admin.findById(decoded.id);
    } else if (userType === 'cadet') {
      user = await Cadet.findById(decoded.id);
    } else {
      // Graceful fallback for tokens without explicit userType
      user = await Admin.findById(decoded.id);
      if (user) {
        userType = 'admin';
      } else {
        user = await Cadet.findById(decoded.id);
        if (user) userType = 'cadet';
      }
    }

    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: 'User belonging to this token no longer exists.' });
    }

    if (user.status === 'suspended') {
      return res
        .status(403)
        .json({ success: false, message: 'Account suspended. Contact your CTO.' });
    }

    req.user = user;
    req.userType =
      userType ||
      (user.roles?.includes('lead_admin') ||
      user.roles?.includes('cto') ||
      user.roles?.includes('suo')
        ? 'admin'
        : 'cadet');
    next();
  } catch (err) {
    return res
      .status(500)
      .json({ success: false, message: 'Authentication error.' });
  }
}

/**
 * authorize — role-based gate.
 * Usage: `authorize('lead_admin', 'cto')`
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, message: 'Authentication required.' });
    }

    const hasRole = req.user.roles?.some((r) => roles.includes(r));
    if (!hasRole) {
      return res
        .status(403)
        .json({ success: false, message: 'You do not have permission to perform this action.' });
    }

    next();
  };
}

/**
 * authorizePermission — fine-grained permission gate.
 * Lead admin and CTO bypass this check entirely.
 */
function authorizePermission(...permissions) {
  return (req, res, next) => {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, message: 'Authentication required.' });
    }

    const bypassRoles = ['lead_admin', 'cto'];
    if (req.user.roles?.some((r) => bypassRoles.includes(r))) {
      return next();
    }

    const hasPermission = req.user.permissions?.some((p) => permissions.includes(p));
    if (!hasPermission) {
      return res
        .status(403)
        .json({ success: false, message: 'You do not have the required permission.' });
    }

    next();
  };
}

/**
 * requireLeadOrCTO — gates access to Lead Admin or CTO only.
 */
function requireLeadOrCTO(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  const roles = Array.isArray(req.user.roles)
    ? req.user.roles
    : req.user.role
    ? [req.user.role]
    : [];
  const isLead = roles.includes('lead_admin');
  const isCTO = roles.includes('cto');
  if (!isLead && !isCTO) {
    return res.status(403).json({ success: false, message: 'CTO or Lead Admin access required.' });
  }
  next();
}

const SERVICE_KEYS = [
  'cadets',
  'attendance',
  'selection',
  'camps_events',
  'learning',
  'vendors',
  'gallery',
];

function userHasServiceAccess(user, serviceKey) {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (roles.includes('lead_admin')) return true;

  // Promoted Cadet SUOs keep operational access (permissions[] applies to Admin officer accounts)
  const isOfficer = roles.includes('cto') || roles.includes('suo');
  if (!isOfficer) return user.rank === 'SUO';

  // Existing legacy CTO accounts created before Role Management keep access until Lead Admin edits them
  if (!user.permissionsConfigured && roles.includes('cto') && (!user.permissions || user.permissions.length === 0)) {
    return true;
  }

  return Array.isArray(user.permissions) && user.permissions.includes(serviceKey);
}

/**
 * requireServiceAccess — enforces the Lead Admin Service Access checklist on officer accounts.
 * Accepts one or more service keys (passes if the officer holds ANY of them).
 * Lead Admin always bypasses; promoted Cadet SUOs continue working uninterrupted.
 */
function requireServiceAccess(...serviceKeys) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (req.userType === 'cadet' && req.user.rank === 'SUO') {
      return next();
    }
    const allowed = serviceKeys.some((key) => userHasServiceAccess(req.user, key));
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this service. Contact Lead Admin.',
      });
    }
    next();
  };
}

/**
 * requireSUOOrAbove — gates access to Senior Under Officer (SUO), CTO, or Lead Admin.
 * Supports both separate Admin SUO accounts (`roles: ['suo']`) and promoted Cadet SUOs (`rank === 'SUO'`).
 */
function requireSUOOrAbove(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  const roles = Array.isArray(req.user.roles)
    ? req.user.roles
    : req.user.role
    ? [req.user.role]
    : [];
  const isLead = roles.includes('lead_admin');
  const isCTO = roles.includes('cto');
  const isSUOAdmin = roles.includes('suo');
  const isSUOCadet = req.user.rank === 'SUO';

  if (!isLead && !isCTO && !isSUOAdmin && !isSUOCadet) {
    return res
      .status(403)
      .json({ success: false, message: 'SUO, CTO, or Lead Admin authorization required.' });
  }
  next();
}

/**
 * scopeToUnit — sets `req.unitFilter` and `req.effectiveUnit` based on the user's unit.
 * For lead_admin, respects the `x-active-unit` header or defaults to user's unit.
 */
function scopeToUnit(req, res, next) {
  if (!req.user) {
    return res
      .status(401)
      .json({ success: false, message: 'Authentication required.' });
  }

  if (req.user.roles?.includes('lead_admin')) {
    const activeUnit = req.headers['x-active-unit'];
    req.unitFilter = activeUnit ? { unit: activeUnit } : {};
    req.effectiveUnit = activeUnit || req.user.unit || '3AB';
  } else {
    req.unitFilter = { unit: req.user.unit };
    req.effectiveUnit = req.user.unit;
  }

  next();
}

module.exports = {
  SERVICE_KEYS,
  authenticate,
  authorize,
  authorizePermission,
  userHasServiceAccess,
  requireServiceAccess,
  requireLeadOrCTO,
  requireSUOOrAbove,
  scopeToUnit,
};

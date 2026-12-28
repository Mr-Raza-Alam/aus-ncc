const TOKEN_KEY = 'aus_ncc_token';
const USER_KEY = 'aus_ncc_user';
const ACTIVE_UNIT_KEY = 'aus_ncc_active_unit';
const SELECTED_UNIT_SESSION_KEY = 'aus_ncc_selected_unit';

const PUBLIC_AUTH_URL_FRAGMENTS = [
  '/auth/login',
  '/auth/cadet-register',
  '/auth/forgot-password',
];

const PROTECTED_PATH_PREFIXES = ['/dashboard', '/onboarding', '/change-password'];

// In-memory snapshot of the session this tab is currently displaying.
let expectedToken = null;
let expectedUnit = null;
let redirecting = false;

export function isProtectedPath(pathname = window.location.pathname) {
  return PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isPublicAuthUrl(url = '') {
  return PUBLIC_AUTH_URL_FRAGMENTS.some((fragment) => url.includes(fragment));
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredActiveUnit() {
  return localStorage.getItem(ACTIVE_UNIT_KEY);
}

export function getExpectedToken() {
  return expectedToken;
}

export function getExpectedUnit() {
  return expectedUnit;
}

export function setExpectedSession(token, unit = null) {
  expectedToken = token || null;
  if (unit !== undefined) {
    expectedUnit = unit || null;
  }
  redirecting = false;
}

export function clearExpectedSession() {
  expectedToken = null;
  expectedUnit = null;
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ACTIVE_UNIT_KEY);
  try {
    sessionStorage.removeItem(SELECTED_UNIT_SESSION_KEY);
  } catch {
    // ignore storage access errors
  }
  clearExpectedSession();
}

/**
 * Triggers a clean reload/redirect when localStorage auth no longer matches this tab.
 * Returns true if a redirect was initiated.
 */
export function redirectForSessionChange(newToken) {
  if (redirecting) return true;
  if (typeof window === 'undefined') return false;

  const onProtected = isProtectedPath(window.location.pathname);

  if (!newToken) {
    clearExpectedSession();
    if (onProtected) {
      redirecting = true;
      window.location.replace('/entry-gate');
      return true;
    }
    return false;
  }

  // Switched to a different account in another tab
  redirecting = true;
  expectedToken = newToken;
  window.location.replace(onProtected ? '/dashboard' : window.location.href);
  return true;
}

/**
 * Shared Axios request-interceptor helper:
 * 1. Prevents stale UI tabs from firing API requests under another tab's token.
 * 2. Attaches Authorization Bearer token and (optionally) x-active-unit.
 */
export function applyAuthHeaders(config, { includeActiveUnit = true } = {}) {
  const url = config?.url || '';
  if (isPublicAuthUrl(url)) {
    return config;
  }

  const storedToken = getStoredToken();

  // Guard: if this tab is bound to a session token and another tab swapped or cleared it,
  // abort before the request leaves the browser so stale UI never acts as the wrong user.
  if (expectedToken !== null && storedToken !== expectedToken) {
    redirectForSessionChange(storedToken);
    const err = new Error('Session changed in another tab. Syncing…');
    err.code = 'ERR_CANCELED';
    err.isSessionMismatch = true;
    throw err;
  }

  if (storedToken) {
    config.headers.Authorization = `Bearer ${storedToken}`;
  }

  if (includeActiveUnit) {
    const activeUnit = getStoredActiveUnit();
    if (activeUnit) {
      config.headers['x-active-unit'] = activeUnit;
    }
  }

  return config;
}

export const AUTH_STORAGE_KEYS = {
  TOKEN_KEY,
  USER_KEY,
  ACTIVE_UNIT_KEY,
};

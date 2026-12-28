const IST_TIMEZONE = 'Asia/Kolkata';
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Formats a date or YYYY-MM-DD string strictly as "dd-mm-yyyy" in IST.
 * Pure YYYY-MM-DD strings are rearranged without timezone shifting.
 */
export function formatDateIST(input, fallback = '—') {
  if (!input) return fallback;
  const raw = typeof input === 'string' ? input.trim() : input;
  if (typeof raw === 'string') {
    const match = raw.match(ISO_DATE_RE);
    if (match) {
      return `${match[3]}-${match[2]}-${match[1]}`;
    }
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(d)
    .replace(/\//g, '-');
}

/**
 * Formats a timestamp strictly as 12-hour Indian clock "hh:mm AM/PM" in IST.
 */
export function formatTimeIST(input, fallback = '') {
  if (!input) return fallback;
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(d)
    .toUpperCase();
}

/**
 * Formats a timestamp strictly as "dd-mm-yyyy, hh:mm AM/PM" in IST.
 */
export function formatDateTimeIST(input, fallback = '—') {
  if (!input) return fallback;
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${formatDateIST(d)}, ${formatTimeIST(d)}`;
}

/**
 * Returns today's date in IST as "YYYY-MM-DD" (safe for <input type="date"> and API keys).
 */
export function getTodayISTIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

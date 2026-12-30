export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@_#$!%*&-])[A-Za-z\d@_#$!%*&-]{8,}$/;

export const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol (@ _ # $ ! % * & -).';

export const OTP_VALIDITY_SECONDS = 5 * 60;

export function formatCountdown(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

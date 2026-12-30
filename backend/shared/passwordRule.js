const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@_#$!%*&-])[A-Za-z\d@_#$!%*&-]{8,}$/;

const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol (@ _ # $ ! % * & -).';

function isStrongPassword(value) {
  return STRONG_PASSWORD_REGEX.test(String(value || ''));
}

module.exports = {
  STRONG_PASSWORD_REGEX,
  PASSWORD_RULE_MESSAGE,
  isStrongPassword,
};

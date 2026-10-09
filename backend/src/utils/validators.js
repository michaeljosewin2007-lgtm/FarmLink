function isEmail(str) {
  return typeof str === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str.trim());
}

function isNonEmptyString(str) {
  return typeof str === 'string' && str.trim().length > 0;
}

function isPositiveNumber(num) {
  const n = Number(num);
  return !isNaN(n) && n > 0;
}

module.exports = { isEmail, isNonEmptyString, isPositiveNumber };

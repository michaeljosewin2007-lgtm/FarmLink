const { verifyToken } = require('../utils/jwt');
const db = require('../database/db');

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const payload = verifyToken(token);
    const user = db.prepare('SELECT id, email, role, is_active, is_suspended FROM users WHERE id = ?').get(payload.userId);
    if (!user) return res.status(401).json({ error: 'Invalid session. Please log in again.' });
    if (user.is_suspended) return res.status(403).json({ error: 'Your account has been suspended.' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    const user = db.prepare('SELECT id, email, role, is_active, is_suspended FROM users WHERE id = ?').get(payload.userId);
    if (user && !user.is_suspended) req.user = user;
  } catch (err) {
    // ignore invalid token for optional auth
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

module.exports = { authRequired, optionalAuth, requireRole };

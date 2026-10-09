const jwt = require('jsonwebtoken');

const DEVELOPMENT_JWT_SECRET = 'farmlink_jwt_secret_dev_key_2026_super_secure';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
    throw new Error('JWT_SECRET must contain at least 32 characters in production.');
  }
  return secret || DEVELOPMENT_JWT_SECRET;
}

function signToken(payload) {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

module.exports = { signToken, verifyToken, getJwtSecret };

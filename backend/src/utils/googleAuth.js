const db = require('../database/db');
const { signToken } = require('./jwt');
const { OAuth2Client } = require('google-auth-library');

const MAX_ONBOARDING_TOKEN_AGE_MS = 10 * 60 * 1000;

function getOAuthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  return new OAuth2Client(clientId);
}

async function verifyGoogleIdToken(idToken) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error('Google OAuth not configured. Set GOOGLE_CLIENT_ID.');
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({ idToken, audience: clientId });
  const payload = ticket.getPayload();
  if (!payload || !payload.email || !payload.email_verified) {
    throw new Error('Google email not verified.');
  }
  if (payload.aud !== clientId) throw new Error('Token audience mismatch.');
  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase().trim(),
    name: payload.name || payload.email.split('@')[0],
    picture: payload.picture || null,
    emailVerified: payload.email_verified,
  };
}

// Short-lived onboarding JWT (does NOT grant app access)
function signOnboardingToken({ email, googleId, name, picture }) {
  const secret = process.env.JWT_SECRET || 'farmlink_jwt_secret_dev_key_2026_super_secure';
  const jwt = require('jsonwebtoken');
  return jwt.sign(
    { purpose: 'google_onboarding', email, googleId, name, picture },
    secret,
    { expiresIn: '10m' }
  );
}

function verifyOnboardingToken(token) {
  const secret = process.env.JWT_SECRET || 'farmlink_jwt_secret_dev_key_2026_super_secure';
  const jwt = require('jsonwebtoken');
  const payload = jwt.verify(token, secret);
  if (payload.purpose !== 'google_onboarding') throw new Error('Invalid onboarding token.');
  return payload;
}

function issueJwtForUser(user) {
  const dbUser = db.prepare('SELECT id, email, role, is_suspended FROM users WHERE id = ?').get(user.id);
  if (!dbUser) throw new Error('User not found');
  if (dbUser.is_suspended) throw new Error('Account suspended');
  const token = signToken({ userId: dbUser.id, role: dbUser.role });
  // inline publicUser to avoid circular dep
  let profile = null;
  if (dbUser.role === 'FARMER') profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(dbUser.id);
  else if (dbUser.role === 'BUYER') profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(dbUser.id);
  return {
    token,
    user: { id: dbUser.id, email: dbUser.email, role: dbUser.role, isSuspended: !!dbUser.is_suspended, profile: profile || null },
  };
}

function isAdminEmail(email) {
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  if (!adminEmail) return false;
  return email.toLowerCase().trim() === adminEmail;
}

function ensureProfileForRole(userId, role, fullName, picture) {
  if (role === 'FARMER') {
    const existing = db.prepare('SELECT id FROM farmer_profiles WHERE user_id = ?').get(userId);
    if (!existing) db.prepare('INSERT INTO farmer_profiles (user_id, full_name, profile_photo_url) VALUES (?,?,?)').run(userId, fullName, picture || null);
  } else if (role === 'BUYER') {
    const existing = db.prepare('SELECT id FROM buyer_profiles WHERE user_id = ?').get(userId);
    if (!existing) db.prepare('INSERT INTO buyer_profiles (user_id, full_name, profile_photo_url) VALUES (?,?,?)').run(userId, fullName, picture || null);
  }
}

module.exports = {
  getOAuthClient,
  verifyGoogleIdToken,
  signOnboardingToken,
  verifyOnboardingToken,
  issueJwtForUser,
  isAdminEmail,
  ensureProfileForRole,
};

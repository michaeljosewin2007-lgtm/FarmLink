const bcrypt = require('bcryptjs');
const db = require('../database/db');
const { signToken } = require('../utils/jwt');
const { isEmail, isNonEmptyString } = require('../utils/validators');
const { verifyGoogleIdToken, signOnboardingToken, verifyOnboardingToken, issueJwtForUser, isAdminEmail, ensureProfileForRole } = require('../utils/googleAuth');
const { asyncHandler } = require('../utils/asyncHandler');

async function profileForUser(user) {
  if (user.role === 'FARMER') {
    return db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(user.id);
  }
  if (user.role === 'BUYER') {
    return db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(user.id);
  }
  return null;
}

async function publicUser(user) {
  const profile = await profileForUser(user);
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    isSuspended: !!user.is_suspended,
    profile: profile || null,
  };
}

async function register(req, res) {
  const { email, password, role, fullName } = req.body;

  if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (!isNonEmptyString(password) || password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  if (!['FARMER', 'BUYER'].includes(role))
    return res.status(400).json({ error: 'Please choose whether you are a Farmer or a Buyer.' });
  if (!isNonEmptyString(fullName)) return res.status(400).json({ error: 'Please enter your full name.' });

  const passwordHash = bcrypt.hashSync(password, 10);
  const user = await db.withTransaction(async (tx) => {
    const existing = await tx.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (existing) return null;
    const info = await tx.prepare('INSERT INTO users (email, password_hash, role, auth_provider) VALUES (?, ?, ?, ?)')
      .run(email.toLowerCase().trim(), passwordHash, role, 'LOCAL');
    const userId = info.lastInsertRowid;
    if (role === 'FARMER') {
      await tx.prepare('INSERT INTO farmer_profiles (user_id, full_name) VALUES (?, ?)').run(userId, fullName.trim());
    } else {
      await tx.prepare('INSERT INTO buyer_profiles (user_id, full_name) VALUES (?, ?)').run(userId, fullName.trim());
    }
    return tx.prepare('SELECT id, email, role, is_suspended FROM users WHERE id = ?').get(userId);
  });
  if (!user) return res.status(409).json({ error: 'An account with this email already exists. Try logging in instead.' });
  const token = signToken({ userId: user.id, role: user.role });
  res.status(201).json({ token, user: await publicUser(user) });
}

async function login(req, res) {
  const { email, password } = req.body;
  if (!isEmail(email) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'Please enter both email and password.' });
  }
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  if (user.is_suspended) {
    return res.status(403).json({ error: 'Your account has been suspended. Contact support for help.' });
  }
  const token = signToken({ userId: user.id, role: user.role });
  res.json({ token, user: await publicUser(user) });
}

async function me(req, res) {
  const user = await db.prepare('SELECT id, email, role, is_suspended FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: await publicUser(user) });
}

// POST /api/auth/google/verify  { id_token }
// Verifies Google ID token server-side. Either logs in existing user or returns onboarding_token for new users.
async function googleVerify(req, res) {
  const { id_token } = req.body;
  if (!id_token) return res.status(400).json({ error: 'Missing Google token.' });
  let g;
  try {
    g = await verifyGoogleIdToken(id_token);
  } catch (err) {
    return res.status(401).json({ error: err.message || 'Google authentication failed.' });
  }
  let user = await db.prepare('SELECT * FROM users WHERE google_id = ?').get(g.googleId);
  if (user) {
    if (user.is_suspended) return res.status(403).json({ error: 'Your account has been suspended.' });
    if (isAdminEmail(g.email) && user.role !== 'ADMIN') {
      await db.prepare("UPDATE users SET role = 'ADMIN', email = ?, google_picture = ? WHERE id = ?").run(g.email, g.picture, user.id);
      user = await db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    }
    return res.json({ ...(await issueJwtForUser(user)), isNewUser: false });
  }
  user = await db.prepare('SELECT * FROM users WHERE email = ?').get(g.email);
  if (user) {
    if (user.is_suspended) return res.status(403).json({ error: 'Your account has been suspended.' });
    await db.prepare('UPDATE users SET google_id = ?, auth_provider = ?, google_picture = ? WHERE id = ?')
      .run(g.googleId, user.google_id ? user.auth_provider : 'GOOGLE', g.picture, user.id);
    if (isAdminEmail(g.email) && user.role !== 'ADMIN') {
      await db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(user.id);
      user = await db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    }
    return res.json({ ...(await issueJwtForUser(user)), isNewUser: false, linked: true });
  }
  if (isAdminEmail(g.email)) {
    const info = await db.prepare('INSERT INTO users (email, password_hash, role, google_id, auth_provider, google_picture) VALUES (?,?,?,?,?,?)')
      .run(g.email, '__google_oauth_no_password__', 'ADMIN', g.googleId, 'GOOGLE', g.picture);
    const newUser = await db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json({ ...(await issueJwtForUser(newUser)), isNewUser: true });
  }
  const onboarding_token = signOnboardingToken({ email: g.email, googleId: g.googleId, name: g.name, picture: g.picture });
  return res.json({ needsOnboarding: true, onboarding_token, email: g.email, name: g.name });
}

// POST /api/auth/google/complete  { onboarding_token, role: FARMER|BUYER }
async function googleComplete(req, res) {
  const { onboarding_token, role } = req.body;
  if (!onboarding_token) return res.status(400).json({ error: 'Missing onboarding token.' });
  if (!['FARMER', 'BUYER'].includes(role)) return res.status(400).json({ error: 'Please choose Farmer or Buyer.' });
  let payload;
  try { payload = verifyOnboardingToken(onboarding_token); } catch (e) { return res.status(401).json({ error: 'Invalid or expired onboarding session. Please sign in with Google again.' }); }
  const email = payload.email.toLowerCase().trim();
  const googleId = payload.googleId;
  const name = payload.name;
  const picture = payload.picture || null;
  // Double-check ADMIN_EMAIL server-side — never allow frontend to choose ADMIN
  if (isAdminEmail(email)) {
    return res.status(403).json({ error: 'Admin accounts are created automatically. Please sign in with Google again.' });
  }
  // Race check: if user appeared meanwhile
  let existing = await db.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId);
  if (existing) {
    const result = await issueJwtForUser(existing);
    return res.json(result);
  }
  existing = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) {
    await db.prepare('UPDATE users SET google_id = ?, auth_provider = ?, google_picture = ? WHERE id = ?').run(googleId, existing.google_id ? existing.auth_provider : 'GOOGLE', picture, existing.id);
    const result = await issueJwtForUser(existing);
    return res.json({ ...result, linked: true });
  }
  const info = await db.prepare('INSERT INTO users (email, password_hash, role, google_id, auth_provider, google_picture) VALUES (?,?,?,?,?,?)')
    .run(email, '__google_oauth_no_password__', role, googleId, 'GOOGLE', picture);
  const userId = info.lastInsertRowid;
  await ensureProfileForRole(userId, role, name, picture);
  const newUser = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const result = await issueJwtForUser(newUser);
  res.status(201).json(result);
}

// GET /api/auth/google/config  -> { clientId } (public Client ID only, for GIS init)
function googleConfig(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID || null;
  res.json({ clientId, configured: !!clientId });
}

module.exports = {
  register: asyncHandler(register),
  login: asyncHandler(login),
  me: asyncHandler(me),
  publicUser,
  googleVerify: asyncHandler(googleVerify),
  googleComplete: asyncHandler(googleComplete),
  googleConfig,
};

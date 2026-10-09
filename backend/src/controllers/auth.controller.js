const bcrypt = require('bcryptjs');
const db = require('../database/db');
const { signToken } = require('../utils/jwt');
const { isEmail, isNonEmptyString } = require('../utils/validators');
const { verifyGoogleIdToken, signOnboardingToken, verifyOnboardingToken, issueJwtForUser, isAdminEmail, ensureProfileForRole } = require('../utils/googleAuth');

function profileForUser(user) {
  if (user.role === 'FARMER') {
    return db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(user.id);
  }
  if (user.role === 'BUYER') {
    return db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(user.id);
  }
  return null;
}

function publicUser(user) {
  const profile = profileForUser(user);
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    isSuspended: !!user.is_suspended,
    profile: profile || null,
  };
}

function register(req, res) {
  const { email, password, role, fullName } = req.body;

  if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (!isNonEmptyString(password) || password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  if (!['FARMER', 'BUYER'].includes(role))
    return res.status(400).json({ error: 'Please choose whether you are a Farmer or a Buyer.' });
  if (!isNonEmptyString(fullName)) return res.status(400).json({ error: 'Please enter your full name.' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (existing) return res.status(409).json({ error: 'An account with this email already exists. Try logging in instead.' });

  const passwordHash = bcrypt.hashSync(password, 10);

  const insertUser = db.prepare('INSERT INTO users (email, password_hash, role, auth_provider) VALUES (?, ?, ?, ?)');
  const info = insertUser.run(email.toLowerCase().trim(), passwordHash, role, 'LOCAL');
  const userId = info.lastInsertRowid;

  if (role === 'FARMER') {
    db.prepare('INSERT INTO farmer_profiles (user_id, full_name) VALUES (?, ?)').run(userId, fullName.trim());
  } else {
    db.prepare('INSERT INTO buyer_profiles (user_id, full_name) VALUES (?, ?)').run(userId, fullName.trim());
  }

  const user = db.prepare('SELECT id, email, role, is_suspended FROM users WHERE id = ?').get(userId);
  const token = signToken({ userId: user.id, role: user.role });
  res.status(201).json({ token, user: publicUser(user) });
}

function login(req, res) {
  const { email, password } = req.body;
  if (!isEmail(email) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'Please enter both email and password.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  if (user.is_suspended) {
    return res.status(403).json({ error: 'Your account has been suspended. Contact support for help.' });
  }
  const token = signToken({ userId: user.id, role: user.role });
  res.json({ token, user: publicUser(user) });
}

function me(req, res) {
  const user = db.prepare('SELECT id, email, role, is_suspended FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
}

// POST /api/auth/google/verify  { id_token }
// Verifies Google ID token server-side. Either logs in existing user or returns onboarding_token for new users.
async function googleVerify(req, res) {
  const { id_token } = req.body;
  if (!id_token) return res.status(400).json({ error: 'Missing Google token.' });
  try {
    const g = await verifyGoogleIdToken(id_token);
    // 1) Existing user by google_id
    let user = db.prepare('SELECT * FROM users WHERE google_id = ?').get(g.googleId);
    if (user) {
      if (user.is_suspended) return res.status(403).json({ error: 'Your account has been suspended.' });
      // Ensure email sync and ADMIN promotion if ADMIN_EMAIL matches (server-side only)
      if (isAdminEmail(g.email) && user.role !== 'ADMIN') {
        db.prepare("UPDATE users SET role = 'ADMIN', email = ?, google_picture = ? WHERE id = ?").run(g.email, g.picture, user.id);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      }
      const result = issueJwtForUser(user);
      return res.json({ ...result, isNewUser: false });
    }
    // 2) Existing user by verified email -> link Google identity (prevent duplicate)
    user = db.prepare('SELECT * FROM users WHERE email = ?').get(g.email);
    if (user) {
      if (user.is_suspended) return res.status(403).json({ error: 'Your account has been suspended.' });
      db.prepare('UPDATE users SET google_id = ?, auth_provider = ?, google_picture = ? WHERE id = ?').run(g.googleId, user.google_id ? user.auth_provider : 'GOOGLE', g.picture, user.id);
      // ADMIN promotion if matches
      if (isAdminEmail(g.email) && user.role !== 'ADMIN') {
        db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(user.id);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      }
      const result = issueJwtForUser(user);
      return res.json({ ...result, isNewUser: false, linked: true });
    }
    // 3) New Google user -> ADMIN auto if ADMIN_EMAIL, else onboarding required
    if (isAdminEmail(g.email)) {
      const info = db.prepare('INSERT INTO users (email, password_hash, role, google_id, auth_provider, google_picture) VALUES (?,?,?,?,?,?)')
        .run(g.email, '__google_oauth_no_password__', 'ADMIN', g.googleId, 'GOOGLE', g.picture);
      const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      const result = issueJwtForUser(newUser);
      return res.status(201).json({ ...result, isNewUser: true });
    }
    // Non-admin new user -> issue onboarding token, frontend must POST /auth/google/complete with FARMER/BUYER
    const onboarding_token = signOnboardingToken({ email: g.email, googleId: g.googleId, name: g.name, picture: g.picture });
    return res.json({ needsOnboarding: true, onboarding_token, email: g.email, name: g.name });
  } catch (err) {
    return res.status(401).json({ error: err.message || 'Google authentication failed.' });
  }
}

// POST /api/auth/google/complete  { onboarding_token, role: FARMER|BUYER }
function googleComplete(req, res) {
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
  let existing = db.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId);
  if (existing) {
    const result = issueJwtForUser(existing);
    return res.json(result);
  }
  existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) {
    db.prepare('UPDATE users SET google_id = ?, auth_provider = ?, google_picture = ? WHERE id = ?').run(googleId, existing.google_id ? existing.auth_provider : 'GOOGLE', picture, existing.id);
    const result = issueJwtForUser(existing);
    return res.json({ ...result, linked: true });
  }
  const info = db.prepare('INSERT INTO users (email, password_hash, role, google_id, auth_provider, google_picture) VALUES (?,?,?,?,?,?)')
    .run(email, '__google_oauth_no_password__', role, googleId, 'GOOGLE', picture);
  const userId = info.lastInsertRowid;
  ensureProfileForRole(userId, role, name, picture);
  const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const result = issueJwtForUser(newUser);
  res.status(201).json(result);
}

// GET /api/auth/google/config  -> { clientId } (public Client ID only, for GIS init)
function googleConfig(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID || null;
  res.json({ clientId, configured: !!clientId });
}

module.exports = { register, login, me, publicUser, googleVerify, googleComplete, googleConfig };

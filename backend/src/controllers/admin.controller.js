const db = require('../database/db');
const { createNotification } = require('../utils/notify');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

async function stats(req, res) {
  const totalFarmers = (await db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'FARMER'").get()).c;
  const totalBuyers = (await db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'BUYER'").get()).c;
  const activeListings = (await db.prepare("SELECT COUNT(*) c FROM crop_listings WHERE status = 'ACTIVE'").get()).c;
  const activeRequirements = (await db.prepare("SELECT COUNT(*) c FROM buyer_requirements WHERE status = 'ACTIVE'").get()).c;
  const pendingFarmerVerifications = (await db.prepare("SELECT COUNT(*) c FROM farmer_profiles WHERE verification_status = 'PENDING_VERIFICATION'").get()).c;
  const pendingBuyerVerifications = (await db.prepare("SELECT COUNT(*) c FROM buyer_profiles WHERE verification_status = 'PENDING_VERIFICATION'").get()).c;
  const reportedListings = (await db.prepare("SELECT COUNT(*) c FROM reports WHERE status = 'OPEN'").get()).c;
  const completedConnections = (await db.prepare("SELECT COUNT(*) c FROM inquiries WHERE status = 'COMPLETED'").get()).c;
  const totalInquiries = (await db.prepare('SELECT COUNT(*) c FROM inquiries').get()).c;

  const mostSearchedCrops = await db.prepare(`
    SELECT crop_name, COUNT(*) as listing_count FROM crop_listings GROUP BY crop_name ORDER BY listing_count DESC LIMIT 5
  `).all();
  const mostActiveLocations = await db.prepare(`
    SELECT location, COUNT(*) as listing_count FROM crop_listings GROUP BY location ORDER BY listing_count DESC LIMIT 5
  `).all();

  res.json({
    totalFarmers, totalBuyers, activeListings, activeRequirements,
    pendingVerifications: pendingFarmerVerifications + pendingBuyerVerifications,
    reportedListings, completedConnections, totalInquiries,
    mostSearchedCrops, mostActiveLocations,
  });
}

async function listUsers(req, res) {
  const { role, verification } = req.query;
  let farmers = await db.prepare(`
    SELECT fp.*, u.email, u.is_suspended, 'FARMER' as role FROM farmer_profiles fp JOIN users u ON u.id = fp.user_id
  `).all();
  let buyers = await db.prepare(`
    SELECT bp.*, u.email, u.is_suspended, 'BUYER' as role FROM buyer_profiles bp JOIN users u ON u.id = bp.user_id
  `).all();
  let all = [...farmers, ...buyers];
  if (role) all = all.filter((u) => u.role === role);
  if (verification) all = all.filter((u) => u.verification_status === verification);
  res.json({ users: all });
}

async function verifyFarmer(req, res) {
  const { status } = req.body;
  if (!['UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED'].includes(status)) return res.status(400).json({ error: 'Invalid verification status.' });
  const profile = await db.prepare('SELECT * FROM farmer_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Farmer not found.' });
  await db.prepare('UPDATE farmer_profiles SET verification_status = ? WHERE id = ?').run(status, profile.id);
  if (status === 'VERIFIED') {
    await createNotification(profile.user_id, 'VERIFIED', 'Your account has been verified', 'Your farmer profile has been verified.', '/farmer/profile');
  }
  res.json({ success: true });
}

async function verifyBuyer(req, res) {
  const { status } = req.body;
  if (!['UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED'].includes(status)) return res.status(400).json({ error: 'Invalid verification status.' });
  const profile = await db.prepare('SELECT * FROM buyer_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Buyer not found.' });
  await db.prepare('UPDATE buyer_profiles SET verification_status = ? WHERE id = ?').run(status, profile.id);
  if (status === 'VERIFIED') {
    await createNotification(profile.user_id, 'VERIFIED', 'Your account has been verified', 'Your buyer account has been verified.', '/buyer/profile');
  }
  res.json({ success: true });
}

async function suspendUser(req, res) {
  const { suspended } = req.body;
  await db.prepare('UPDATE users SET is_suspended = ? WHERE id = ?').run(suspended ? 1 : 0, req.params.id);
  res.json({ success: true });
}

async function listListingsForModeration(req, res) {
  const listings = await db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name FROM crop_listings cl JOIN farmer_profiles fp ON fp.id = cl.farmer_id ORDER BY cl.created_at DESC
  `).all();
  res.json({ listings });
}

async function moderateListing(req, res) {
  const { moderation_status } = req.body;
  if (!['APPROVED', 'PENDING', 'REJECTED'].includes(moderation_status)) return res.status(400).json({ error: 'Invalid moderation status.' });
  await db.prepare('UPDATE crop_listings SET moderation_status = ? WHERE id = ?').run(moderation_status, req.params.id);
  res.json({ success: true });
}

async function removeListing(req, res) {
  await db.prepare("UPDATE crop_listings SET status = 'REMOVED' WHERE id = ?").run(req.params.id);
  res.json({ success: true });
}

async function listReports(req, res) {
  const reports = await db.prepare(`
    SELECT r.*, u.email as reporter_email FROM reports r JOIN users u ON u.id = r.reporter_user_id ORDER BY r.created_at DESC
  `).all();
  res.json({ reports });
}

async function resolveReport(req, res) {
  const { status } = req.body;
  if (!['OPEN', 'REVIEWED', 'DISMISSED', 'ACTION_TAKEN'].includes(status)) return res.status(400).json({ error: 'Invalid report status.' });
  await db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
}

module.exports = wrapAsyncHandlers({
  stats, listUsers, verifyFarmer, verifyBuyer, suspendUser,
  listListingsForModeration, moderateListing, removeListing, listReports, resolveReport,
});

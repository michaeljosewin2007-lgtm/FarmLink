const db = require('../database/db');
const { createNotification } = require('../utils/notify');

function stats(req, res) {
  const totalFarmers = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'FARMER'").get().c;
  const totalBuyers = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'BUYER'").get().c;
  const activeListings = db.prepare("SELECT COUNT(*) c FROM crop_listings WHERE status = 'ACTIVE'").get().c;
  const activeRequirements = db.prepare("SELECT COUNT(*) c FROM buyer_requirements WHERE status = 'ACTIVE'").get().c;
  const pendingFarmerVerifications = db.prepare("SELECT COUNT(*) c FROM farmer_profiles WHERE verification_status = 'PENDING_VERIFICATION'").get().c;
  const pendingBuyerVerifications = db.prepare("SELECT COUNT(*) c FROM buyer_profiles WHERE verification_status = 'PENDING_VERIFICATION'").get().c;
  const reportedListings = db.prepare("SELECT COUNT(*) c FROM reports WHERE status = 'OPEN'").get().c;
  const completedConnections = db.prepare("SELECT COUNT(*) c FROM inquiries WHERE status = 'COMPLETED'").get().c;
  const totalInquiries = db.prepare('SELECT COUNT(*) c FROM inquiries').get().c;

  const mostSearchedCrops = db.prepare(`
    SELECT crop_name, COUNT(*) as listing_count FROM crop_listings GROUP BY crop_name ORDER BY listing_count DESC LIMIT 5
  `).all();
  const mostActiveLocations = db.prepare(`
    SELECT location, COUNT(*) as listing_count FROM crop_listings GROUP BY location ORDER BY listing_count DESC LIMIT 5
  `).all();

  res.json({
    totalFarmers, totalBuyers, activeListings, activeRequirements,
    pendingVerifications: pendingFarmerVerifications + pendingBuyerVerifications,
    reportedListings, completedConnections, totalInquiries,
    mostSearchedCrops, mostActiveLocations,
  });
}

function listUsers(req, res) {
  const { role, verification } = req.query;
  let farmers = db.prepare(`
    SELECT fp.*, u.email, u.is_suspended, 'FARMER' as role FROM farmer_profiles fp JOIN users u ON u.id = fp.user_id
  `).all();
  let buyers = db.prepare(`
    SELECT bp.*, u.email, u.is_suspended, 'BUYER' as role FROM buyer_profiles bp JOIN users u ON u.id = bp.user_id
  `).all();
  let all = [...farmers, ...buyers];
  if (role) all = all.filter((u) => u.role === role);
  if (verification) all = all.filter((u) => u.verification_status === verification);
  res.json({ users: all });
}

function verifyFarmer(req, res) {
  const { status } = req.body;
  if (!['UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED'].includes(status)) return res.status(400).json({ error: 'Invalid verification status.' });
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Farmer not found.' });
  db.prepare('UPDATE farmer_profiles SET verification_status = ? WHERE id = ?').run(status, profile.id);
  if (status === 'VERIFIED') {
    createNotification(profile.user_id, 'VERIFIED', 'Your account has been verified', 'Your farmer profile has been verified.', '/farmer/profile');
  }
  res.json({ success: true });
}

function verifyBuyer(req, res) {
  const { status } = req.body;
  if (!['UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED'].includes(status)) return res.status(400).json({ error: 'Invalid verification status.' });
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Buyer not found.' });
  db.prepare('UPDATE buyer_profiles SET verification_status = ? WHERE id = ?').run(status, profile.id);
  if (status === 'VERIFIED') {
    createNotification(profile.user_id, 'VERIFIED', 'Your account has been verified', 'Your buyer account has been verified.', '/buyer/profile');
  }
  res.json({ success: true });
}

function suspendUser(req, res) {
  const { suspended } = req.body;
  db.prepare('UPDATE users SET is_suspended = ? WHERE id = ?').run(suspended ? 1 : 0, req.params.id);
  res.json({ success: true });
}

function listListingsForModeration(req, res) {
  const listings = db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name FROM crop_listings cl JOIN farmer_profiles fp ON fp.id = cl.farmer_id ORDER BY cl.created_at DESC
  `).all();
  res.json({ listings });
}

function moderateListing(req, res) {
  const { moderation_status } = req.body;
  if (!['APPROVED', 'PENDING', 'REJECTED'].includes(moderation_status)) return res.status(400).json({ error: 'Invalid moderation status.' });
  db.prepare('UPDATE crop_listings SET moderation_status = ? WHERE id = ?').run(moderation_status, req.params.id);
  res.json({ success: true });
}

function removeListing(req, res) {
  db.prepare("UPDATE crop_listings SET status = 'REMOVED' WHERE id = ?").run(req.params.id);
  res.json({ success: true });
}

function listReports(req, res) {
  const reports = db.prepare(`
    SELECT r.*, u.email as reporter_email FROM reports r JOIN users u ON u.id = r.reporter_user_id ORDER BY r.created_at DESC
  `).all();
  res.json({ reports });
}

function resolveReport(req, res) {
  const { status } = req.body;
  if (!['OPEN', 'REVIEWED', 'DISMISSED', 'ACTION_TAKEN'].includes(status)) return res.status(400).json({ error: 'Invalid report status.' });
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
}

module.exports = {
  stats, listUsers, verifyFarmer, verifyBuyer, suspendUser,
  listListingsForModeration, moderateListing, removeListing, listReports, resolveReport,
};

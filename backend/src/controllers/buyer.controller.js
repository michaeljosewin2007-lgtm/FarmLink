const db = require('../database/db');
const { calculateMatch } = require('../services/matching.service');
const { getRecentTradesForUser } = require('./transaction.controller');

function computeCompletion(profile) {
  const fields = ['full_name', 'profile_photo_url', 'business_name', 'location', 'district', 'state', 'buyer_type', 'crops_usually_purchased', 'phone'];
  const filled = fields.filter((f) => profile[f] !== null && profile[f] !== undefined && String(profile[f]).trim() !== '');
  return Math.round((filled.length / fields.length) * 100);
}

function getOwnProfile(req, res) {
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Buyer profile not found.' });
  const recentTrades = getRecentTradesForUser(req.user.id);
  res.json({ profile: { ...profile, completion_pct: computeCompletion(profile) }, recentTrades });
}

function updateOwnProfile(req, res) {
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Buyer profile not found.' });

  const allowed = ['full_name', 'business_name', 'buyer_type', 'location', 'district', 'state', 'crops_usually_purchased', 'phone', 'contact_preference', 'bio'];
  const updates = [];
  const values = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates.push(`${key} = ?`);
      values.push(req.body[key]);
    }
  }
  if (req.file) {
    updates.push('profile_photo_url = ?');
    values.push(`/uploads/profiles/${req.file.filename}`);
  }
  if (updates.length === 0) return res.status(400).json({ error: 'No changes were provided.' });
  updates.push("updated_at = datetime('now')");
  values.push(req.user.id);
  db.prepare(`UPDATE buyer_profiles SET ${updates.join(', ')} WHERE user_id = ?`).run(...values);

  const updated = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  res.json({ profile: { ...updated, completion_pct: computeCompletion(updated) } });
}

function getBuyerMatches(req, res) {
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Buyer profile not found.' });

  const myRequirements = db.prepare("SELECT * FROM buyer_requirements WHERE buyer_id = ? AND status = 'ACTIVE'").all(profile.id);
  const activeListings = db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name, fp.verification_status as farmer_verification
    FROM crop_listings cl
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE cl.status = 'ACTIVE' AND cl.moderation_status = 'APPROVED'
  `).all();

  const matches = [];
  for (const reqItem of myRequirements) {
    for (const listing of activeListings) {
      const matchResult = calculateMatch(listing, reqItem);
      if (matchResult.score >= 30) {
        const cover = db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(listing.id);
        matches.push({
          requirementId: reqItem.id,
          requirementCrop: reqItem.crop_name,
          listing: { ...listing, cover_image: cover ? cover.image_url : null },
          ...matchResult,
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  res.json({ matches: matches.slice(0, 15) });
}

function dashboard(req, res) {
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Buyer profile not found.' });

  const savedCount = db.prepare(`SELECT COUNT(*) c FROM saved_listings WHERE buyer_id = ?`).get(profile.id).c;
  const activeRequirements = db.prepare(`SELECT COUNT(*) c FROM buyer_requirements WHERE buyer_id = ? AND status = 'ACTIVE'`).get(profile.id).c;
  const totalInquiries = db.prepare(`SELECT COUNT(*) c FROM inquiries WHERE buyer_id = ?`).get(profile.id).c;
  const activeOffers = db.prepare(`
    SELECT COUNT(*) c FROM offers o
    JOIN inquiries i ON i.id = o.inquiry_id
    WHERE i.buyer_id = ? AND o.status IN ('OFFERED','COUNTERED')
  `).get(profile.id).c;

  const completedTrades = getRecentTradesForUser(req.user.id);

  const savedListings = db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name, fp.verification_status as farmer_verification
    FROM saved_listings sl
    JOIN crop_listings cl ON cl.id = sl.listing_id
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE sl.buyer_id = ? ORDER BY sl.created_at DESC LIMIT 6
  `).all(profile.id);

  const savedWithImages = savedListings.map((r) => {
    const cover = db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(r.id);
    return { ...r, cover_image: cover ? cover.image_url : null };
  });

  const recentInquiries = db.prepare(`
    SELECT i.*, fp.full_name as farmer_name, cl.crop_name
    FROM inquiries i
    JOIN farmer_profiles fp ON fp.id = i.farmer_id
    LEFT JOIN crop_listings cl ON cl.id = i.listing_id
    WHERE i.buyer_id = ? ORDER BY i.created_at DESC LIMIT 5
  `).all(profile.id);

  const activeRequirementsList = db.prepare(`SELECT * FROM buyer_requirements WHERE buyer_id = ? ORDER BY created_at DESC LIMIT 5`).all(profile.id);
  const notifications = db.prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`).all(req.user.id);

  res.json({
    stats: {
      savedCount,
      activeRequirements,
      totalInquiries,
      activeOffers,
      completedPurchases: completedTrades.length,
      profileCompletion: computeCompletion(profile),
    },
    savedListings: savedWithImages,
    recentInquiries,
    activeRequirementsList,
    recentTrades: completedTrades,
    notifications,
  });
}

function getSavedListings(req, res) {
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Buyer profile not found.' });

  const rows = db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name, fp.verification_status as farmer_verification
    FROM saved_listings sl
    JOIN crop_listings cl ON cl.id = sl.listing_id
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE sl.buyer_id = ? ORDER BY sl.created_at DESC
  `).all(profile.id);

  const withImages = rows.map((r) => {
    const cover = db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(r.id);
    return { ...r, cover_image: cover ? cover.image_url : null };
  });

  res.json({ savedListings: withImages });
}

function requestVerification(req, res) {
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Buyer profile not found.' });
  if (profile.verification_status === 'VERIFIED') return res.status(400).json({ error: 'You are already verified.' });
  db.prepare("UPDATE buyer_profiles SET verification_status = 'PENDING_VERIFICATION' WHERE id = ?").run(profile.id);
  res.json({ success: true });
}

module.exports = {
  getOwnProfile, updateOwnProfile, dashboard,
  getSavedListings, getBuyerMatches, requestVerification,
};

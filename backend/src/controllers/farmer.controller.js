const db = require('../database/db');
const { calculateMatch } = require('../services/matching.service');
const { getRecentTradesForUser } = require('./transaction.controller');

function computeCompletion(profile) {
  const fields = ['full_name', 'profile_photo_url', 'farm_name', 'location', 'district', 'state', 'experience_years', 'crops_grown', 'phone', 'bio'];
  const filled = fields.filter((f) => profile[f] !== null && profile[f] !== undefined && String(profile[f]).trim() !== '');
  return Math.round((filled.length / fields.length) * 100);
}

function getOwnProfile(req, res) {
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });
  const recentTrades = getRecentTradesForUser(req.user.id);
  res.json({ profile: { ...profile, completion_pct: computeCompletion(profile) }, recentTrades });
}

function updateOwnProfile(req, res) {
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });

  const allowed = ['full_name', 'farm_name', 'location', 'district', 'state', 'experience_years', 'crops_grown', 'phone', 'contact_preference', 'bio'];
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
  db.prepare(`UPDATE farmer_profiles SET ${updates.join(', ')} WHERE user_id = ?`).run(...values);

  const updated = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  res.json({ profile: { ...updated, completion_pct: computeCompletion(updated) } });
}

function getPublicFarmerProfile(req, res) {
  const profile = db.prepare('SELECT id, user_id, full_name, profile_photo_url, farm_name, location, district, state, experience_years, crops_grown, verification_status, bio, created_at FROM farmer_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Farmer not found.' });

  const listings = db.prepare(`SELECT * FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE' AND moderation_status = 'APPROVED' ORDER BY created_at DESC`).all(profile.id);
  
  const withImages = listings.map((l) => {
    const cover = db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(l.id);
    return { ...l, cover_image: cover ? cover.image_url : null };
  });

  const ratingRow = db.prepare(`
    SELECT AVG(r.rating) as avg_rating, COUNT(r.id) as review_count
    FROM reviews r
    JOIN users u ON u.id = r.reviewee_user_id
    WHERE u.id = ?
  `).get(profile.user_id);

  const reviews = db.prepare(`
    SELECT r.id, r.rating, r.review_text, r.created_at, u.email as reviewer_email
    FROM reviews r
    JOIN users u ON u.id = r.reviewer_user_id
    WHERE r.reviewee_user_id = ?
    ORDER BY r.created_at DESC LIMIT 5
  `).all(profile.user_id);

  const recentTrades = getRecentTradesForUser(profile.user_id);

  res.json({
    profile,
    listings: withImages,
    rating: {
      average: ratingRow.avg_rating ? Math.round(ratingRow.avg_rating * 10) / 10 : null,
      count: ratingRow.review_count || 0,
    },
    reviews,
    recentTrades,
    completedTradesCount: recentTrades.length,
  });
}

function getFarmerMatches(req, res) {
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });

  const myListings = db.prepare("SELECT * FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE'").all(profile.id);
  const activeRequirements = db.prepare(`
    SELECT br.*, bp.full_name as buyer_name, bp.business_name, bp.verification_status as buyer_verification
    FROM buyer_requirements br
    JOIN buyer_profiles bp ON bp.id = br.buyer_id
    WHERE br.status = 'ACTIVE'
  `).all();

  const matches = [];

  for (const listing of myListings) {
    for (const reqItem of activeRequirements) {
      const matchResult = calculateMatch(listing, reqItem);
      if (matchResult.score >= 30) {
        matches.push({
          listingId: listing.id,
          listingCrop: listing.crop_name,
          requirement: reqItem,
          ...matchResult,
        });
      }
    }
  }

  // Sort by highest matching score
  matches.sort((a, b) => b.score - a.score);
  res.json({ matches: matches.slice(0, 15) });
}

function dashboard(req, res) {
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });

  const activeListings = db.prepare(`SELECT COUNT(*) c FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE'`).get(profile.id).c;
  const soldListings = db.prepare(`SELECT COUNT(*) c FROM crop_listings WHERE farmer_id = ? AND status = 'SOLD'`).get(profile.id).c;
  const totalInquiries = db.prepare(`SELECT COUNT(*) c FROM inquiries WHERE farmer_id = ?`).get(profile.id).c;
  const pendingInquiries = db.prepare(`SELECT COUNT(*) c FROM inquiries WHERE farmer_id = ? AND status = 'PENDING'`).get(profile.id).c;
  const activeOffers = db.prepare(`
    SELECT COUNT(*) c FROM offers o
    JOIN inquiries i ON i.id = o.inquiry_id
    WHERE i.farmer_id = ? AND o.status IN ('OFFERED','COUNTERED')
  `).get(profile.id).c;

  const completedTrades = getRecentTradesForUser(req.user.id);

  const recentListings = db.prepare(`SELECT * FROM crop_listings WHERE farmer_id = ? ORDER BY created_at DESC LIMIT 5`).all(profile.id);
  const recentInquiries = db.prepare(`
    SELECT i.*, bp.full_name as buyer_name, bp.business_name, cl.crop_name
    FROM inquiries i
    JOIN buyer_profiles bp ON bp.id = i.buyer_id
    LEFT JOIN crop_listings cl ON cl.id = i.listing_id
    WHERE i.farmer_id = ?
    ORDER BY i.created_at DESC LIMIT 5
  `).all(profile.id);

  // Compute matches
  const myListings = db.prepare("SELECT * FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE'").all(profile.id);
  const activeRequirements = db.prepare(`
    SELECT br.*, bp.full_name as buyer_name, bp.business_name, bp.verification_status as buyer_verification
    FROM buyer_requirements br
    JOIN buyer_profiles bp ON bp.id = br.buyer_id
    WHERE br.status = 'ACTIVE'
  `).all();

  const matchingOpportunities = [];
  for (const listing of myListings) {
    for (const reqItem of activeRequirements) {
      const match = calculateMatch(listing, reqItem);
      if (match.score >= 40) {
        matchingOpportunities.push({ listingCrop: listing.crop_name, requirement: reqItem, ...match });
      }
    }
  }
  matchingOpportunities.sort((a, b) => b.score - a.score);

  const notifications = db.prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`).all(req.user.id);

  res.json({
    stats: {
      activeListings,
      soldListings,
      totalInquiries,
      pendingInquiries,
      activeOffers,
      completedTradesCount: completedTrades.length,
      profileCompletion: computeCompletion(profile),
    },
    recentListings,
    recentInquiries,
    matchedDemand: matchingOpportunities.slice(0, 5),
    recentTrades: completedTrades,
    notifications,
  });
}

function requestVerification(req, res) {
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });
  if (profile.verification_status === 'VERIFIED') return res.status(400).json({ error: 'You are already verified.' });
  db.prepare("UPDATE farmer_profiles SET verification_status = 'PENDING_VERIFICATION' WHERE id = ?").run(profile.id);
  res.json({ success: true });
}

module.exports = {
  getOwnProfile, updateOwnProfile, getPublicFarmerProfile,
  dashboard, getFarmerMatches, requestVerification,
};

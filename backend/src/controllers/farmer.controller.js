const db = require('../database/db');
const { calculateMatch } = require('../services/matching.service');
const { getRecentTradesForUser } = require('./transaction.controller');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');
const { getStorageBuckets, storeImage, removeObject } = require('../services/objectStorage.service');

function computeCompletion(profile) {
  const fields = ['full_name', 'profile_photo_url', 'farm_name', 'location', 'district', 'state', 'experience_years', 'crops_grown', 'phone', 'bio'];
  const filled = fields.filter((f) => profile[f] !== null && profile[f] !== undefined && String(profile[f]).trim() !== '');
  return Math.round((filled.length / fields.length) * 100);
}

async function getOwnProfile(req, res) {
  const profile = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });
  const recentTrades = await getRecentTradesForUser(req.user.id);
  res.json({ profile: { ...profile, completion_pct: computeCompletion(profile) }, recentTrades });
}

async function updateOwnProfile(req, res) {
  const profile = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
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
  const uploadedPhoto = req.file ? await storeImage(req.file, 'profiles') : null;
  if (uploadedPhoto) {
    updates.push('profile_photo_url = ?', 'profile_photo_storage_key = ?', 'profile_photo_storage_provider = ?', 'profile_photo_mime_type = ?', 'profile_photo_size = ?');
    values.push(uploadedPhoto.url, uploadedPhoto.key, uploadedPhoto.provider, uploadedPhoto.mimeType, uploadedPhoto.size);
  }
  if (updates.length === 0) {
    if (uploadedPhoto?.key) await removeObject(uploadedPhoto.provider, uploadedPhoto.key);
    return res.status(400).json({ error: 'No changes were provided.' });
  }
  updates.push("updated_at = datetime('now')");
  values.push(req.user.id);
  try {
    await db.prepare(`UPDATE farmer_profiles SET ${updates.join(', ')} WHERE user_id = ?`).run(...values);
  } catch (error) {
    if (uploadedPhoto?.key) await removeObject(uploadedPhoto.provider, uploadedPhoto.key);
    throw error;
  }
  if (uploadedPhoto && profile.profile_photo_storage_key) {
    const buckets = getStorageBuckets();
    await removeObject(profile.profile_photo_storage_provider, profile.profile_photo_storage_key, buckets?.publicBucket)
      .catch((error) => console.error('[FarmLink profile photo] old object cleanup failed', error.code || 'UNKNOWN'));
  }

  const updated = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  res.json({ profile: { ...updated, completion_pct: computeCompletion(updated) } });
}

async function getPublicFarmerProfile(req, res) {
  const profile = await db.prepare('SELECT id, user_id, full_name, profile_photo_url, farm_name, location, district, state, experience_years, crops_grown, verification_status, bio, created_at FROM farmer_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Farmer not found.' });

  const listings = await db.prepare(`SELECT * FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE' AND moderation_status = 'APPROVED' ORDER BY created_at DESC`).all(profile.id);
  
  const withImages = await Promise.all(listings.map(async (listing) => {
    const cover = await db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(listing.id);
    return { ...listing, cover_image: cover ? cover.image_url : null };
  }));

  const ratingRow = await db.prepare(`
    SELECT CAST(AVG(r.rating) AS DOUBLE PRECISION) as avg_rating, COUNT(r.id) as review_count
    FROM reviews r
    JOIN users u ON u.id = r.reviewee_user_id
    WHERE u.id = ?
  `).get(profile.user_id);

  const reviews = await db.prepare(`
    SELECT r.id, r.rating, r.review_text, r.created_at, u.email as reviewer_email
    FROM reviews r
    JOIN users u ON u.id = r.reviewer_user_id
    WHERE r.reviewee_user_id = ?
    ORDER BY r.created_at DESC LIMIT 5
  `).all(profile.user_id);

  const recentTrades = await getRecentTradesForUser(profile.user_id);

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

async function getFarmerMatches(req, res) {
  const profile = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });

  const myListings = await db.prepare("SELECT * FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE'").all(profile.id);
  const activeRequirements = await db.prepare(`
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

async function dashboard(req, res) {
  const profile = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });

  const activeListings = (await db.prepare(`SELECT COUNT(*) c FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE'`).get(profile.id)).c;
  const soldListings = (await db.prepare(`SELECT COUNT(*) c FROM crop_listings WHERE farmer_id = ? AND status = 'SOLD'`).get(profile.id)).c;
  const totalInquiries = (await db.prepare(`SELECT COUNT(*) c FROM inquiries WHERE farmer_id = ?`).get(profile.id)).c;
  const pendingInquiries = (await db.prepare(`SELECT COUNT(*) c FROM inquiries WHERE farmer_id = ? AND status = 'PENDING'`).get(profile.id)).c;
  const activeOffers = (await db.prepare(`
    SELECT COUNT(*) c FROM offers o
    JOIN inquiries i ON i.id = o.inquiry_id
    WHERE i.farmer_id = ? AND o.status IN ('OFFERED','COUNTERED')
  `).get(profile.id)).c;

  const completedTrades = await getRecentTradesForUser(req.user.id);

  const recentListings = await db.prepare(`SELECT * FROM crop_listings WHERE farmer_id = ? ORDER BY created_at DESC LIMIT 5`).all(profile.id);
  const recentInquiries = await db.prepare(`
    SELECT i.*, bp.full_name as buyer_name, bp.business_name, cl.crop_name
    FROM inquiries i
    JOIN buyer_profiles bp ON bp.id = i.buyer_id
    LEFT JOIN crop_listings cl ON cl.id = i.listing_id
    WHERE i.farmer_id = ?
    ORDER BY i.created_at DESC LIMIT 5
  `).all(profile.id);

  // Compute matches
  const myListings = await db.prepare("SELECT * FROM crop_listings WHERE farmer_id = ? AND status = 'ACTIVE'").all(profile.id);
  const activeRequirements = await db.prepare(`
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

  const notifications = await db.prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`).all(req.user.id);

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

async function requestVerification(req, res) {
  const profile = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) return res.status(404).json({ error: 'Farmer profile not found.' });
  if (profile.verification_status === 'VERIFIED') return res.status(400).json({ error: 'You are already verified.' });
  await db.prepare("UPDATE farmer_profiles SET verification_status = 'PENDING_VERIFICATION' WHERE id = ?").run(profile.id);
  res.json({ success: true });
}

module.exports = wrapAsyncHandlers({
  getOwnProfile, updateOwnProfile, getPublicFarmerProfile,
  dashboard, getFarmerMatches, requestVerification,
});

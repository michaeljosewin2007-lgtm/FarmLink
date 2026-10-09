const db = require('../database/db');
const { isNonEmptyString, isPositiveNumber } = require('../utils/validators');
const { analyzePrice } = require('../services/marketPrice.service');

function attachImages(listing) {
  const images = db.prepare('SELECT id, image_url, sort_order FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC').all(listing.id);
  return { ...listing, images };
}

function createListing(req, res) {
  const farmer = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });

  const {
    crop_name, category, quantity, unit, quality_grade, expected_price, price_unit,
    location, district, state, farming_method, certifications, harvest_date, available_from_date, description,
  } = req.body;

  if (!isNonEmptyString(crop_name)) return res.status(400).json({ error: 'Please enter the crop name.' });
  if (!isPositiveNumber(quantity)) return res.status(400).json({ error: 'Please enter a valid quantity.' });
  if (!isPositiveNumber(expected_price)) return res.status(400).json({ error: 'Please enter a valid expected price.' });
  if (!isNonEmptyString(location)) return res.status(400).json({ error: 'Please enter the crop location.' });

  const info = db.prepare(`
    INSERT INTO crop_listings
      (farmer_id, crop_name, category, quantity, unit, quality_grade, expected_price, price_unit, location, district, state, farming_method, certifications, harvest_date, available_from_date, description)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    farmer.id, crop_name.trim(), category || 'Other', Number(quantity), unit || 'quintal',
    quality_grade || 'Grade A', Number(expected_price), price_unit || 'per quintal',
    location.trim(), district || farmer.district || null, state || farmer.state || 'Tamil Nadu',
    farming_method || 'Conventional', certifications || null, harvest_date || null,
    available_from_date || null, description || null
  );

  const listingId = info.lastInsertRowid;

  if (req.files && req.files.length) {
    const insertImg = db.prepare('INSERT INTO crop_images (listing_id, image_url, sort_order) VALUES (?, ?, ?)');
    req.files.forEach((file, idx) => {
      insertImg.run(listingId, `/uploads/crops/${file.filename}`, idx);
    });
  }

  const listing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listingId);
  res.status(201).json({ listing: attachImages(listing) });
}

function ownershipCheck(req, res) {
  const farmer = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  const listing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(req.params.id);
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return null;
  }
  if (!farmer || listing.farmer_id !== farmer.id) {
    res.status(403).json({ error: "You can only manage your own crop listings." });
    return null;
  }
  return listing;
}

function updateListing(req, res) {
  const listing = ownershipCheck(req, res);
  if (!listing) return;

  const allowed = [
    'crop_name', 'category', 'quantity', 'unit', 'quality_grade', 'expected_price',
    'price_unit', 'location', 'district', 'state', 'farming_method', 'certifications',
    'harvest_date', 'available_from_date', 'description'
  ];
  const updates = [];
  const values = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates.push(`${key} = ?`);
      values.push(req.body[key]);
    }
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    values.push(listing.id);
    db.prepare(`UPDATE crop_listings SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }

  // Add new uploaded images
  if (req.files && req.files.length) {
    const existingCount = db.prepare('SELECT COUNT(*) c FROM crop_images WHERE listing_id = ?').get(listing.id).c;
    const insertImg = db.prepare('INSERT INTO crop_images (listing_id, image_url, sort_order) VALUES (?, ?, ?)');
    req.files.forEach((file, idx) => {
      insertImg.run(listing.id, `/uploads/crops/${file.filename}`, existingCount + idx);
    });
  }

  const updated = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listing.id);
  res.json({ listing: attachImages(updated) });
}

function deleteCropImage(req, res) {
  const listing = ownershipCheck(req, res);
  if (!listing) return;

  const image = db.prepare('SELECT * FROM crop_images WHERE id = ? AND listing_id = ?').get(req.params.imageId, listing.id);
  if (!image) return res.status(404).json({ error: 'Image not found.' });

  db.prepare('DELETE FROM crop_images WHERE id = ?').run(image.id);
  res.json({ success: true });
}

function setStatus(req, res) {
  const listing = ownershipCheck(req, res);
  if (!listing) return;
  const { status } = req.body;
  if (!['ACTIVE', 'PAUSED', 'SOLD'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Use ACTIVE, PAUSED, or SOLD.' });
  }
  db.prepare("UPDATE crop_listings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, listing.id);
  const updated = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listing.id);
  res.json({ listing: attachImages(updated) });
}

function deleteListing(req, res) {
  const listing = ownershipCheck(req, res);
  if (!listing) return;
  db.prepare('DELETE FROM crop_listings WHERE id = ?').run(listing.id);
  res.json({ success: true });
}

function myListings(req, res) {
  const farmer = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });
  const listings = db.prepare('SELECT * FROM crop_listings WHERE farmer_id = ? ORDER BY created_at DESC').all(farmer.id);
  res.json({ listings: listings.map(attachImages) });
}

function getListingDetail(req, res) {
  const listing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });

  db.prepare('UPDATE crop_listings SET views = views + 1 WHERE id = ?').run(listing.id);
  const withImages = attachImages({ ...listing, views: listing.views + 1 });
  
  const farmer = db.prepare('SELECT id, user_id, full_name, farm_name, location, district, state, verification_status, profile_photo_url, experience_years FROM farmer_profiles WHERE id = ?').get(listing.farmer_id);
  const ratingRow = db.prepare(`SELECT AVG(rating) avg_rating, COUNT(*) cnt FROM reviews WHERE reviewee_user_id = ?`).get(farmer.user_id);

  const completedTradesCount = db.prepare(`SELECT COUNT(*) c FROM transactions WHERE farmer_id = ? AND status = 'COMPLETED'`).get(farmer.id).c;

  let isSaved = false;
  if (req.user && req.user.role === 'BUYER') {
    const buyer = db.prepare('SELECT id FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
    if (buyer) {
      isSaved = !!db.prepare('SELECT 1 FROM saved_listings WHERE buyer_id = ? AND listing_id = ?').get(buyer.id, listing.id);
    }
  }

  // Market Price Intelligence reference for this crop
  const marketAnalysis = analyzePrice(listing.crop_name, listing.expected_price, listing.state);

  res.json({
    listing: withImages,
    farmer: {
      ...farmer,
      completedTradesCount,
      rating: { average: ratingRow.avg_rating ? Math.round(ratingRow.avg_rating * 10) / 10 : null, count: ratingRow.cnt || 0 }
    },
    isSaved,
    marketPriceInfo: marketAnalysis,
  });
}

function searchMarketplace(req, res) {
  const {
    q, crop, location, state, category, min_quantity, quality, farming_method,
    min_price, max_price, verified_only, harvest_before, harvest_after, sort, page = 1, page_size = 12,
  } = req.query;

  const where = ["cl.status = 'ACTIVE'", "cl.moderation_status = 'APPROVED'"];
  const params = [];

  if (q) {
    where.push('(cl.crop_name LIKE ? OR cl.location LIKE ? OR cl.description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (crop) { where.push('cl.crop_name LIKE ?'); params.push(`%${crop}%`); }
  if (location) { where.push('(cl.location LIKE ? OR cl.district LIKE ? OR cl.state LIKE ?)'); params.push(`%${location}%`, `%${location}%`, `%${location}%`); }
  if (state) { where.push('cl.state = ?'); params.push(state); }
  if (category) { where.push('cl.category = ?'); params.push(category); }
  if (quality) { where.push('cl.quality_grade = ?'); params.push(quality); }
  if (farming_method) { where.push('cl.farming_method = ?'); params.push(farming_method); }
  if (min_quantity) { where.push('cl.quantity >= ?'); params.push(Number(min_quantity)); }
  if (min_price) { where.push('cl.expected_price >= ?'); params.push(Number(min_price)); }
  if (max_price) { where.push('cl.expected_price <= ?'); params.push(Number(max_price)); }
  if (verified_only === 'true' || verified_only === '1') {
    where.push("fp.verification_status = 'VERIFIED'");
  }
  if (harvest_before) { where.push('cl.harvest_date <= ?'); params.push(harvest_before); }
  if (harvest_after) { where.push('cl.harvest_date >= ?'); params.push(harvest_after); }

  let orderBy = 'cl.created_at DESC';
  if (sort === 'price_asc') orderBy = 'cl.expected_price ASC';
  else if (sort === 'price_desc') orderBy = 'cl.expected_price DESC';
  else if (sort === 'harvest_soon') orderBy = 'cl.harvest_date ASC';
  else if (sort === 'location') orderBy = 'cl.location ASC';

  const whereClause = where.join(' AND ');
  const total = db.prepare(`
    SELECT COUNT(*) c
    FROM crop_listings cl
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE ${whereClause}
  `).get(...params).c;

  const limit = Math.min(Number(page_size) || 12, 48);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * limit;

  const rows = db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name, fp.verification_status as farmer_verification, fp.farm_name
    FROM crop_listings cl
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const withImages = rows.map((r) => {
    const cover = db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(r.id);
    return { ...r, cover_image: cover ? cover.image_url : null };
  });

  res.json({ listings: withImages, total, page: Number(page), pageSize: limit, totalPages: Math.max(Math.ceil(total / limit), 1) });
}

function saveListing(req, res) {
  const buyer = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
  const listing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  try {
    db.prepare('INSERT INTO saved_listings (buyer_id, listing_id) VALUES (?, ?)').run(buyer.id, listing.id);
  } catch (e) {}
  res.json({ success: true, saved: true });
}

function unsaveListing(req, res) {
  const buyer = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
  db.prepare('DELETE FROM saved_listings WHERE buyer_id = ? AND listing_id = ?').run(buyer.id, req.params.id);
  res.json({ success: true, saved: false });
}

module.exports = {
  createListing, updateListing, deleteCropImage, setStatus, deleteListing, myListings,
  getListingDetail, searchMarketplace, saveListing, unsaveListing,
};

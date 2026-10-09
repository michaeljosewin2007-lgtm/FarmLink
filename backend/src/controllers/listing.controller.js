const db = require('../database/db');
const fs = require('node:fs/promises');
const { isNonEmptyString, isPositiveNumber } = require('../utils/validators');
const { analyzePrice } = require('../services/marketPrice.service');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');
const { getStorageBuckets, storeImage, removeObject } = require('../services/objectStorage.service');

async function cleanupUploadedImages(uploadedImages, bucket) {
  const results = await Promise.allSettled(uploadedImages.map(({ file, image }) => image?.key
    ? removeObject(image.provider, image.key, bucket)
    : file.path ? fs.unlink(file.path) : Promise.resolve()));
  for (const result of results) {
    if (result.status === 'rejected' && result.reason.code !== 'ENOENT') {
      console.error('[FarmLink crop image] cleanup failed', result.reason.code || 'UNKNOWN');
    }
  }
}

async function storeListingImages(files) {
  const stored = [];
  try {
    for (const file of files || []) {
      const item = { file, image: null };
      stored.push(item);
      item.image = await storeImage(file, 'crops');
    }
    return stored;
  } catch (error) {
    if (stored.length) await cleanupUploadedImages(stored, getStorageBuckets()?.publicBucket);
    throw error;
  }
}

async function attachImages(listing) {
  const images = await db.prepare('SELECT id, image_url, sort_order FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC').all(listing.id);
  return { ...listing, images };
}

async function createListing(req, res) {
  const farmer = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });

  const {
    crop_name, category, quantity, unit, quality_grade, expected_price, price_unit,
    location, district, state, farming_method, certifications, harvest_date, available_from_date, description,
  } = req.body;

  if (!isNonEmptyString(crop_name)) return res.status(400).json({ error: 'Please enter the crop name.' });
  if (!isPositiveNumber(quantity)) return res.status(400).json({ error: 'Please enter a valid quantity.' });
  if (!isPositiveNumber(expected_price)) return res.status(400).json({ error: 'Please enter a valid expected price.' });
  if (!isNonEmptyString(location)) return res.status(400).json({ error: 'Please enter the crop location.' });

  const uploadedImages = await storeListingImages(req.files);
  let created;
  try {
    created = await db.withTransaction(async (tx) => {
    const info = await tx.prepare(`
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
    if (uploadedImages.length) {
      for (const [index, { image }] of uploadedImages.entries()) {
        await tx.prepare(`
          INSERT INTO crop_images (listing_id, image_url, sort_order, storage_key, storage_provider, mime_type, size_bytes)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(listingId, image.url, index, image.key, image.provider, image.mimeType, image.size);
      }
    }
    return tx.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listingId);
    });
  } catch (error) {
    await cleanupUploadedImages(uploadedImages, getStorageBuckets()?.publicBucket);
    throw error;
  }
  res.status(201).json({ listing: await attachImages(created) });
}

async function ownershipCheck(req, res) {
  const farmer = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  const listing = await db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(req.params.id);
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

async function updateListing(req, res) {
  const listing = await ownershipCheck(req, res);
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

  const uploadedImages = await storeListingImages(req.files);
  try {
    await db.withTransaction(async (tx) => {
      if (updates.length > 0) {
        updates.push("updated_at = datetime('now')");
        values.push(listing.id);
        await tx.prepare(`UPDATE crop_listings SET ${updates.join(', ')} WHERE id = ?`).run(...values);
      }
      if (uploadedImages.length) {
        const existingCount = (await tx.prepare('SELECT COUNT(*) c FROM crop_images WHERE listing_id = ?').get(listing.id)).c;
        for (const [index, { image }] of uploadedImages.entries()) {
          await tx.prepare(`
            INSERT INTO crop_images (listing_id, image_url, sort_order, storage_key, storage_provider, mime_type, size_bytes)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(listing.id, image.url, existingCount + index, image.key, image.provider, image.mimeType, image.size);
        }
      }
    });
  } catch (error) {
    await cleanupUploadedImages(uploadedImages, getStorageBuckets()?.publicBucket);
    throw error;
  }

  const updated = await db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listing.id);
  res.json({ listing: await attachImages(updated) });
}

async function deleteCropImage(req, res) {
  const listing = await ownershipCheck(req, res);
  if (!listing) return;

  const image = await db.prepare('SELECT * FROM crop_images WHERE id = ? AND listing_id = ?').get(req.params.imageId, listing.id);
  if (!image) return res.status(404).json({ error: 'Image not found.' });

  await db.prepare('DELETE FROM crop_images WHERE id = ?').run(image.id);
  if (image.storage_key) {
    const buckets = getStorageBuckets();
    await removeObject(image.storage_provider, image.storage_key, buckets?.publicBucket);
  }
  res.json({ success: true });
}

async function setStatus(req, res) {
  const listing = await ownershipCheck(req, res);
  if (!listing) return;
  const { status } = req.body;
  if (!['ACTIVE', 'PAUSED', 'SOLD'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Use ACTIVE, PAUSED, or SOLD.' });
  }
  await db.prepare("UPDATE crop_listings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, listing.id);
  const updated = await db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listing.id);
  res.json({ listing: await attachImages(updated) });
}

async function deleteListing(req, res) {
  const listing = await ownershipCheck(req, res);
  if (!listing) return;
  const images = await db.prepare('SELECT storage_key, storage_provider FROM crop_images WHERE listing_id = ?').all(listing.id);
  await db.prepare('DELETE FROM crop_listings WHERE id = ?').run(listing.id);
  const buckets = getStorageBuckets();
  const cleanupResults = await Promise.allSettled(images.filter((image) => image.storage_key).map((image) =>
    removeObject(image.storage_provider, image.storage_key, buckets?.publicBucket)));
  for (const result of cleanupResults) {
    if (result.status === 'rejected') console.error('[FarmLink crop image] cleanup failed', result.reason.code || 'UNKNOWN');
  }
  res.json({ success: true });
}

async function myListings(req, res) {
  const farmer = await db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });
  const listings = await db.prepare('SELECT * FROM crop_listings WHERE farmer_id = ? ORDER BY created_at DESC').all(farmer.id);
  res.json({ listings: await Promise.all(listings.map(attachImages)) });
}

async function getListingDetail(req, res) {
  const listing = await db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });

  await db.prepare('UPDATE crop_listings SET views = views + 1 WHERE id = ?').run(listing.id);
  const withImages = await attachImages({ ...listing, views: listing.views + 1 });
  
  const farmer = await db.prepare('SELECT id, user_id, full_name, farm_name, location, district, state, verification_status, profile_photo_url, experience_years FROM farmer_profiles WHERE id = ?').get(listing.farmer_id);
  const ratingRow = await db.prepare(`SELECT CAST(AVG(rating) AS DOUBLE PRECISION) avg_rating, COUNT(*) cnt FROM reviews WHERE reviewee_user_id = ?`).get(farmer.user_id);

  const completedTradesCount = (await db.prepare(`SELECT COUNT(*) c FROM transactions WHERE farmer_id = ? AND status = 'COMPLETED'`).get(farmer.id)).c;

  let isSaved = false;
  if (req.user && req.user.role === 'BUYER') {
    const buyer = await db.prepare('SELECT id FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
    if (buyer) {
      isSaved = !!(await db.prepare('SELECT 1 FROM saved_listings WHERE buyer_id = ? AND listing_id = ?').get(buyer.id, listing.id));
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

async function searchMarketplace(req, res) {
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
  const total = (await db.prepare(`
    SELECT COUNT(*) c
    FROM crop_listings cl
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE ${whereClause}
  `).get(...params)).c;

  const limit = Math.min(Number(page_size) || 12, 48);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * limit;

  const rows = await db.prepare(`
    SELECT cl.*, fp.full_name as farmer_name, fp.verification_status as farmer_verification, fp.farm_name
    FROM crop_listings cl
    JOIN farmer_profiles fp ON fp.id = cl.farmer_id
    WHERE ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const withImages = await Promise.all(rows.map(async (listing) => {
    const cover = await db.prepare('SELECT image_url FROM crop_images WHERE listing_id = ? ORDER BY sort_order ASC LIMIT 1').get(listing.id);
    return { ...listing, cover_image: cover ? cover.image_url : null };
  }));

  res.json({ listings: withImages, total, page: Number(page), pageSize: limit, totalPages: Math.max(Math.ceil(total / limit), 1) });
}

async function saveListing(req, res) {
  const buyer = await db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
  const listing = await db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  await db.prepare('INSERT INTO saved_listings (buyer_id, listing_id) VALUES (?, ?) ON CONFLICT (buyer_id, listing_id) DO NOTHING')
    .run(buyer.id, listing.id);
  res.json({ success: true, saved: true });
}

async function unsaveListing(req, res) {
  const buyer = await db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
  await db.prepare('DELETE FROM saved_listings WHERE buyer_id = ? AND listing_id = ?').run(buyer.id, req.params.id);
  res.json({ success: true, saved: false });
}

module.exports = wrapAsyncHandlers({
  createListing, updateListing, deleteCropImage, setStatus, deleteListing, myListings,
  getListingDetail, searchMarketplace, saveListing, unsaveListing,
});

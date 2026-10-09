const db = require('../database/db');
const { createNotification } = require('../utils/notify');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

async function createReview(req, res) {
  const { inquiry_id, rating, review_text } = req.body;
  const inquiry = await db.prepare('SELECT * FROM inquiries WHERE id = ?').get(inquiry_id);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found.' });
  const farmer = await db.prepare('SELECT user_id FROM farmer_profiles WHERE id = ?').get(inquiry.farmer_id);
  const buyer = await db.prepare('SELECT user_id FROM buyer_profiles WHERE id = ?').get(inquiry.buyer_id);
  if (!farmer || !buyer) return res.status(404).json({ error: 'Inquiry participants not found.' });
  if (req.user.id !== farmer.user_id && req.user.id !== buyer.user_id) {
    return res.status(403).json({ error: 'You were not part of this transaction.' });
  }

  const agreedOffer = await db.prepare("SELECT 1 FROM offers WHERE inquiry_id = ? AND status = 'ACCEPTED' LIMIT 1").get(inquiry.id);
  const transaction = await db.prepare('SELECT 1 FROM transactions WHERE inquiry_id = ? LIMIT 1').get(inquiry.id);
  if (!['ACCEPTED', 'COMPLETED'].includes(inquiry.status) && !agreedOffer && !transaction) {
    return res.status(400).json({ error: 'You can review after a deal has been agreed.' });
  }

  let revieweeUserId;
  if (req.user.id === farmer.user_id) revieweeUserId = buyer.user_id;
  else if (req.user.id === buyer.user_id) revieweeUserId = farmer.user_id;

  if (revieweeUserId === req.user.id) return res.status(400).json({ error: 'You cannot review yourself.' });

  const ratingNum = Number(rating);
  if (!ratingNum || ratingNum < 1 || ratingNum > 5) return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });

  try {
    await db.prepare('INSERT INTO reviews (inquiry_id, reviewer_user_id, reviewee_user_id, rating, review_text) VALUES (?,?,?,?,?)')
      .run(inquiry_id, req.user.id, revieweeUserId, ratingNum, review_text || null);
  } catch (e) {
    if (e.code === '23505' || e.errcode === 2067 || /UNIQUE constraint failed/i.test(e.message || '')) {
      return res.status(409).json({ error: 'You have already reviewed this transaction.' });
    }
    throw e;
  }

  await createNotification(revieweeUserId, 'NEW_REVIEW', 'You received a new review', `You were rated ${ratingNum} star(s).`, null);
  res.status(201).json({ success: true });
}

async function reviewsForUser(req, res) {
  const reviews = await db.prepare(`
    SELECT r.*, u.email as reviewer_email
    FROM reviews r JOIN users u ON u.id = r.reviewer_user_id
    WHERE r.reviewee_user_id = ? ORDER BY r.created_at DESC
  `).all(req.params.userId);
  res.json({ reviews });
}

module.exports = wrapAsyncHandlers({ createReview, reviewsForUser });

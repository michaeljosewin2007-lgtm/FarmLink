const db = require('../database/db');
const { createNotification } = require('../utils/notify');
const { isPositiveNumber } = require('../utils/validators');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

function offerConflict(message) {
  const error = new Error(message);
  error.status = 400;
  error.code = 'OFFER_CONFLICT';
  error.expose = true;
  return error;
}

async function notifyOfferRecipient(...args) {
  try {
    await createNotification(...args);
  } catch (error) {
    console.error('[FarmLink offer] notification failed', error.code || 'UNKNOWN');
  }
}

async function participantsOf(inquiry) {
  const farmer = await db.prepare('SELECT user_id, full_name FROM farmer_profiles WHERE id = ?').get(inquiry.farmer_id);
  const buyer = await db.prepare('SELECT user_id, full_name FROM buyer_profiles WHERE id = ?').get(inquiry.buyer_id);
  return { farmer, buyer };
}

async function getUserRoleInInquiry(req, inquiry) {
  if (req.user.role === 'FARMER') {
    const farmer = await db.prepare('SELECT id FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
    return farmer && farmer.id === inquiry.farmer_id ? 'FARMER' : null;
  }
  if (req.user.role === 'BUYER') {
    const buyer = await db.prepare('SELECT id FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
    return buyer && buyer.id === inquiry.buyer_id ? 'BUYER' : null;
  }
  return null;
}

async function createOffer(req, res) {
  const inquiry = await db.prepare('SELECT * FROM inquiries WHERE id = ?').get(req.params.inquiryId);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found.' });

  const role = await getUserRoleInInquiry(req, inquiry);
  if (!role) return res.status(403).json({ error: 'You are not part of this conversation.' });

  const { quantity, unit, offered_price, price_unit, delivery_date, notes } = req.body;

  if (!isPositiveNumber(quantity)) return res.status(400).json({ error: 'Please enter a valid quantity.' });
  if (!isPositiveNumber(offered_price)) return res.status(400).json({ error: 'Please enter a valid offer price.' });

  const { farmer, buyer } = await participantsOf(inquiry);
  const receiverUserId = role === 'FARMER' ? buyer.user_id : farmer.user_id;

  if (inquiry.status === 'COMPLETED' || inquiry.status === 'ACCEPTED') {
    return res.status(400).json({ error: 'This deal is already completed.' });
  }

  const info = await db.withTransaction(async (tx) => {
    if (tx.isPostgres) await tx.lockInquiry(inquiry.id);
    const currentInquiry = await tx.prepare('SELECT status FROM inquiries WHERE id = ?').get(inquiry.id);
    if (!currentInquiry || currentInquiry.status === 'COMPLETED' || currentInquiry.status === 'ACCEPTED') {
      throw offerConflict('This deal is already completed.');
    }

    const lastActiveOffer = await tx.prepare(`
      SELECT * FROM offers WHERE inquiry_id = ? AND status = 'OFFERED'
      ORDER BY created_at DESC, id DESC LIMIT 1
    `).get(inquiry.id);
    if (lastActiveOffer && lastActiveOffer.sender_user_id === req.user.id) {
      throw offerConflict('You already have an offer pending. Wait for the other party to accept, counter, or decline it.');
    }
    if (lastActiveOffer) {
      const updated = await tx.prepare(`
        UPDATE offers SET status = 'COUNTERED', updated_at = datetime('now')
        WHERE id = ? AND status = 'OFFERED'
      `).run(lastActiveOffer.id);
      if (updated.changes !== 1) throw offerConflict('The active offer has changed. Refresh the conversation and try again.');
    }
    return tx.prepare(`
      INSERT INTO offers (inquiry_id, sender_user_id, receiver_user_id, quantity, unit, offered_price, price_unit, delivery_date, notes, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OFFERED')
    `).run(
      inquiry.id, req.user.id, receiverUserId, Number(quantity), unit || 'quintal',
      Number(offered_price), price_unit || 'per quintal', delivery_date || null, notes || null
    );
  });

  const senderName = role === 'FARMER' ? farmer.full_name : buyer.full_name;
  await notifyOfferRecipient(
    receiverUserId,
    'NEW_OFFER',
    'New Price Offer Received',
    `${senderName} proposed ₹${offered_price} ${price_unit || 'per quintal'} for ${quantity} ${unit || 'quintal'}.`,
    `/inquiries/${inquiry.id}`
  );

  const newOffer = await db.prepare('SELECT * FROM offers WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ offer: newOffer });
}

async function acceptOffer(req, res) {
  const offer = await db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).json({ error: 'Offer not found.' });

  // Only the recipient of the offer may accept it — the sender can never accept their own offer
  if (offer.receiver_user_id !== req.user.id) {
    if (offer.sender_user_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot accept your own offer. Wait for the other party to respond.' });
    }
    return res.status(403).json({ error: 'Only the recipient can accept this offer.' });
  }
  if (offer.status === 'ACCEPTED') {
    return res.status(400).json({ error: 'This offer has already been accepted.' });
  }
  if (offer.status === 'REJECTED') {
    return res.status(400).json({ error: 'This offer was declined and can no longer be accepted.' });
  }
  if (offer.status === 'CANCELLED') {
    return res.status(400).json({ error: 'This offer was cancelled and can no longer be accepted.' });
  }
  if (offer.status !== 'OFFERED' && offer.status !== 'COUNTERED') {
    return res.status(400).json({ error: `Offer is already ${offer.status.toLowerCase()}.` });
  }

  const accepted = await db.withTransaction(async (tx) => {
    if (tx.isPostgres) await tx.lockInquiry(offer.inquiry_id);
    const currentOffer = await tx.prepare('SELECT * FROM offers WHERE id = ?').get(offer.id);
    if (!currentOffer || currentOffer.receiver_user_id !== req.user.id
      || currentOffer.status !== 'OFFERED') {
      throw offerConflict('This offer is no longer available to accept.');
    }

    const inquiry = await tx.prepare('SELECT * FROM inquiries WHERE id = ?').get(currentOffer.inquiry_id);
    if (!inquiry || inquiry.status === 'COMPLETED' || inquiry.status === 'ACCEPTED') {
      throw offerConflict('This deal is already completed.');
    }
    const inquiryUpdate = await tx.prepare(`
      UPDATE inquiries SET status = 'ACCEPTED', updated_at = datetime('now')
      WHERE id = ? AND status NOT IN ('COMPLETED', 'ACCEPTED')
    `).run(inquiry.id);
    if (inquiryUpdate.changes !== 1) throw offerConflict('This deal is already completed.');

    const offerUpdate = await tx.prepare(`
      UPDATE offers SET status = 'ACCEPTED', updated_at = datetime('now')
      WHERE id = ? AND receiver_user_id = ? AND status = 'OFFERED'
    `).run(currentOffer.id, req.user.id);
    if (offerUpdate.changes !== 1) throw offerConflict('This offer is no longer available to accept.');

    let cropName = 'Agricultural Produce';
    let qualityGrade = null;
    if (inquiry.listing_id) {
      const listing = await tx.prepare('SELECT crop_name, quality_grade FROM crop_listings WHERE id = ?').get(inquiry.listing_id);
      if (listing) {
        cropName = listing.crop_name;
        qualityGrade = listing.quality_grade || null;
      }
    } else if (inquiry.requirement_id) {
      const requirement = await tx.prepare('SELECT crop_name, quality_grade FROM buyer_requirements WHERE id = ?').get(inquiry.requirement_id);
      if (requirement) {
        cropName = requirement.crop_name;
        qualityGrade = requirement.quality_grade || null;
      }
    }
    const farmerProfile = await tx.prepare('SELECT * FROM farmer_profiles WHERE id = ?').get(inquiry.farmer_id);
    const buyerProfile = await tx.prepare('SELECT * FROM buyer_profiles WHERE id = ?').get(inquiry.buyer_id);
    const txnInfo = await tx.prepare(`
      INSERT INTO transactions
        (inquiry_id, offer_id, farmer_id, buyer_id, crop_name, quantity, unit, agreed_price, price_unit, total_amount, pickup_location, delivery_location, expected_delivery_date, transport_status, status, payment_status, transport_responsibility, quality_grade)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PICKUP_PENDING', 'ACCEPTED', 'NOT_STARTED', 'BUYER', ?)
    `).run(
      inquiry.id, currentOffer.id, inquiry.farmer_id, inquiry.buyer_id, cropName,
      currentOffer.quantity, currentOffer.unit, currentOffer.offered_price,
      currentOffer.price_unit, Number(currentOffer.quantity) * Number(currentOffer.offered_price),
      farmerProfile.location || 'Farmer Farmhouse', buyerProfile.location || 'Buyer Facility',
      currentOffer.delivery_date || null, qualityGrade
    );

    return {
      inquiry,
      offer: currentOffer,
      cropName,
      transaction: await tx.prepare('SELECT * FROM transactions WHERE id = ?').get(txnInfo.lastInsertRowid),
    };
  });

  // Notifications
  await notifyOfferRecipient(
    accepted.offer.sender_user_id,
    'OFFER_ACCEPTED',
    'Your Offer Was Accepted!',
    `Your offer for ${accepted.cropName} (₹${accepted.offer.offered_price}/${accepted.offer.unit}) was accepted. Transaction #${accepted.transaction.id} created.`,
    `/inquiries/${accepted.inquiry.id}`
  );

  const updatedOffer = await db.prepare('SELECT * FROM offers WHERE id = ?').get(offer.id);
  res.json({ offer: updatedOffer, transaction: accepted.transaction });
}

async function rejectOffer(req, res) {
  const offer = await db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).json({ error: 'Offer not found.' });

  // Only the recipient of the offer may decline it
  if (offer.receiver_user_id !== req.user.id) {
    if (offer.sender_user_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot decline your own offer. Wait for the other party to respond.' });
    }
    return res.status(403).json({ error: 'Only the recipient can decline this offer.' });
  }
  if (offer.status !== 'OFFERED') {
    return res.status(400).json({ error: `Offer is already ${offer.status.toLowerCase()}.` });
  }

  const rejected = await db.withTransaction(async (tx) => {
    if (tx.isPostgres) await tx.lockInquiry(offer.inquiry_id);
    const result = await tx.prepare(`
      UPDATE offers SET status = 'REJECTED', updated_at = datetime('now')
      WHERE id = ? AND receiver_user_id = ? AND status = 'OFFERED'
    `).run(offer.id, req.user.id);
    if (result.changes !== 1) return false;
    return true;
  });
  if (!rejected) return res.status(400).json({ error: 'This offer is no longer available to decline.' });
  await notifyOfferRecipient(offer.sender_user_id, 'OFFER_REJECTED', 'Offer Declined', 'Your offer was declined. You can propose a new price or message in the chat.', `/inquiries/${offer.inquiry_id}`);

  const updatedOffer = await db.prepare('SELECT * FROM offers WHERE id = ?').get(offer.id);
  res.json({ offer: updatedOffer });
}

async function listOffers(req, res) {
  const offers = await db.prepare('SELECT * FROM offers WHERE inquiry_id = ? ORDER BY created_at DESC').all(req.params.inquiryId);
  res.json({ offers });
}

module.exports = wrapAsyncHandlers({ createOffer, acceptOffer, rejectOffer, listOffers });

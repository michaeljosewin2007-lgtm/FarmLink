const db = require('../database/db');
const { createNotification } = require('../utils/notify');
const { isPositiveNumber } = require('../utils/validators');

function participantsOf(inquiry) {
  const farmer = db.prepare('SELECT user_id, full_name FROM farmer_profiles WHERE id = ?').get(inquiry.farmer_id);
  const buyer = db.prepare('SELECT user_id, full_name FROM buyer_profiles WHERE id = ?').get(inquiry.buyer_id);
  return { farmer, buyer };
}

function getUserRoleInInquiry(req, inquiry) {
  if (req.user.role === 'FARMER') {
    const farmer = db.prepare('SELECT id FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
    return farmer && farmer.id === inquiry.farmer_id ? 'FARMER' : null;
  }
  if (req.user.role === 'BUYER') {
    const buyer = db.prepare('SELECT id FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
    return buyer && buyer.id === inquiry.buyer_id ? 'BUYER' : null;
  }
  return null;
}

function createOffer(req, res) {
  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(req.params.inquiryId);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found.' });

  const role = getUserRoleInInquiry(req, inquiry);
  if (!role) return res.status(403).json({ error: 'You are not part of this conversation.' });

  const { quantity, unit, offered_price, price_unit, delivery_date, notes } = req.body;

  if (!isPositiveNumber(quantity)) return res.status(400).json({ error: 'Please enter a valid quantity.' });
  if (!isPositiveNumber(offered_price)) return res.status(400).json({ error: 'Please enter a valid offer price.' });

  const { farmer, buyer } = participantsOf(inquiry);
  const receiverUserId = role === 'FARMER' ? buyer.user_id : farmer.user_id;

  // Check if there was an existing active offer to mark as COUNTERED
  const lastActiveOffer = db.prepare(`SELECT * FROM offers WHERE inquiry_id = ? AND status IN ('OFFERED','COUNTERED') ORDER BY created_at DESC LIMIT 1`).get(inquiry.id);
  // The current offer sender must wait for the recipient to respond — no self-countering / double offers
  if (lastActiveOffer && lastActiveOffer.sender_user_id === req.user.id) {
    return res.status(400).json({ error: 'You already have an offer pending. Wait for the other party to accept, counter, or decline it.' });
  }
  if (lastActiveOffer && lastActiveOffer.sender_user_id !== req.user.id) {
    db.prepare("UPDATE offers SET status = 'COUNTERED', updated_at = datetime('now') WHERE id = ?").run(lastActiveOffer.id);
  }
  if (inquiry.status === 'COMPLETED') {
    return res.status(400).json({ error: 'This deal is already completed.' });
  }

  const info = db.prepare(`
    INSERT INTO offers (inquiry_id, sender_user_id, receiver_user_id, quantity, unit, offered_price, price_unit, delivery_date, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OFFERED')
  `).run(
    inquiry.id, req.user.id, receiverUserId, Number(quantity), unit || 'quintal',
    Number(offered_price), price_unit || 'per quintal', delivery_date || null, notes || null
  );

  const senderName = role === 'FARMER' ? farmer.full_name : buyer.full_name;
  createNotification(
    receiverUserId,
    'NEW_OFFER',
    'New Price Offer Received',
    `${senderName} proposed ₹${offered_price} ${price_unit || 'per quintal'} for ${quantity} ${unit || 'quintal'}.`,
    `/inquiries/${inquiry.id}`
  );

  const newOffer = db.prepare('SELECT * FROM offers WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ offer: newOffer });
}

function acceptOffer(req, res) {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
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

  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(offer.inquiry_id);
  if (inquiry.status === 'COMPLETED') {
    return res.status(400).json({ error: 'This deal is already completed.' });
  }
  const { farmer, buyer } = participantsOf(inquiry);

  // Mark offer as ACCEPTED
  db.prepare("UPDATE offers SET status = 'ACCEPTED', updated_at = datetime('now') WHERE id = ?").run(offer.id);
  db.prepare("UPDATE inquiries SET status = 'ACCEPTED', updated_at = datetime('now') WHERE id = ?").run(inquiry.id);

  // Get crop name from listing or requirement
  let cropName = 'Agricultural Produce';
  if (inquiry.listing_id) {
    const listing = db.prepare('SELECT crop_name, location FROM crop_listings WHERE id = ?').get(inquiry.listing_id);
    if (listing) cropName = listing.crop_name;
  } else if (inquiry.requirement_id) {
    const requirement = db.prepare('SELECT crop_name FROM buyer_requirements WHERE id = ?').get(inquiry.requirement_id);
    if (requirement) cropName = requirement.crop_name;
  }

  const farmerProfile = db.prepare('SELECT * FROM farmer_profiles WHERE id = ?').get(inquiry.farmer_id);
  const buyerProfile = db.prepare('SELECT * FROM buyer_profiles WHERE id = ?').get(inquiry.buyer_id);

  // Capture quality grade from the source listing/requirement for the Trade Agreement
  let qualityGrade = null;
  if (inquiry.listing_id) {
    qualityGrade = db.prepare('SELECT quality_grade FROM crop_listings WHERE id = ?').get(inquiry.listing_id)?.quality_grade || null;
  } else if (inquiry.requirement_id) {
    qualityGrade = db.prepare('SELECT quality_grade FROM buyer_requirements WHERE id = ?').get(inquiry.requirement_id)?.quality_grade || null;
  }

  const totalAmount = Number(offer.quantity) * Number(offer.offered_price);

  // Automatically create Transaction Record
  const txnInfo = db.prepare(`
    INSERT INTO transactions
      (inquiry_id, offer_id, farmer_id, buyer_id, crop_name, quantity, unit, agreed_price, price_unit, total_amount, pickup_location, delivery_location, expected_delivery_date, transport_status, status, payment_status, transport_responsibility, quality_grade)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PICKUP_PENDING', 'ACCEPTED', 'NOT_STARTED', 'BUYER', ?)
  `).run(
    inquiry.id, offer.id, inquiry.farmer_id, inquiry.buyer_id, cropName,
    offer.quantity, offer.unit, offer.offered_price, offer.price_unit, totalAmount,
    farmerProfile.location || 'Farmer Farmhouse', buyerProfile.location || 'Buyer Facility',
    offer.delivery_date || null, qualityGrade
  );

  // Notifications
  createNotification(
    offer.sender_user_id,
    'OFFER_ACCEPTED',
    'Your Offer Was Accepted!',
    `Your offer for ${cropName} (₹${offer.offered_price}/${offer.unit}) was accepted. Transaction #${txnInfo.lastInsertRowid} created.`,
    `/inquiries/${inquiry.id}`
  );

  const updatedOffer = db.prepare('SELECT * FROM offers WHERE id = ?').get(offer.id);
  const transaction = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txnInfo.lastInsertRowid);

  res.json({ offer: updatedOffer, transaction });
}

function rejectOffer(req, res) {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).json({ error: 'Offer not found.' });

  // Only the recipient of the offer may decline it
  if (offer.receiver_user_id !== req.user.id) {
    if (offer.sender_user_id === req.user.id) {
      return res.status(403).json({ error: 'You cannot decline your own offer. Wait for the other party to respond.' });
    }
    return res.status(403).json({ error: 'Only the recipient can decline this offer.' });
  }
  if (offer.status !== 'OFFERED' && offer.status !== 'COUNTERED') {
    return res.status(400).json({ error: `Offer is already ${offer.status.toLowerCase()}.` });
  }

  db.prepare("UPDATE offers SET status = 'REJECTED', updated_at = datetime('now') WHERE id = ?").run(offer.id);
  createNotification(offer.sender_user_id, 'OFFER_REJECTED', 'Offer Declined', `Your offer was declined. You can propose a new price or message in the chat.`, `/inquiries/${offer.inquiry_id}`);

  const updatedOffer = db.prepare('SELECT * FROM offers WHERE id = ?').get(offer.id);
  res.json({ offer: updatedOffer });
}

function listOffers(req, res) {
  const offers = db.prepare('SELECT * FROM offers WHERE inquiry_id = ? ORDER BY created_at DESC').all(req.params.inquiryId);
  res.json({ offers });
}

module.exports = { createOffer, acceptOffer, rejectOffer, listOffers };

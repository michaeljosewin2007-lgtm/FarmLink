const db = require('../database/db');
const { createNotification } = require('../utils/notify');
const { isNonEmptyString } = require('../utils/validators');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const {
  detectImageMime,
  getImageExtension,
  getMaxImageBytes,
  getPrivateChatUploadDirectory,
  sanitizeOriginalFilename,
} = require('../services/chatAttachment.service');

function createInquiry(req, res) {
  const buyer = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });

  const { listing_id, message, required_quantity, preferred_date, offer_price } = req.body;
  if (!listing_id) return res.status(400).json({ error: 'A listing is required to send an inquiry.' });
  if (!isNonEmptyString(message)) return res.status(400).json({ error: 'Please write a short message to the farmer.' });

  const listing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listing_id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });

  const info = db.prepare(`
    INSERT INTO inquiries (listing_id, buyer_id, farmer_id, initiated_by, message, required_quantity, preferred_date, offer_price)
    VALUES (?, ?, ?, 'BUYER', ?, ?, ?, ?)
  `).run(listing.id, buyer.id, listing.farmer_id, message.trim(), required_quantity || null, preferred_date || null, offer_price || null);

  const farmerProfile = db.prepare('SELECT user_id FROM farmer_profiles WHERE id = ?').get(listing.farmer_id);
  createNotification(farmerProfile.user_id, 'NEW_INQUIRY', 'Someone is interested in your listing', `${buyer.full_name} is interested in your ${listing.crop_name} listing.`, `/farmer/inquiries`);

  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ inquiry });
}

function createInquiryForRequirement(req, res) {
  const farmer = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });

  const { requirement_id, message, offer_price, preferred_date } = req.body;
  if (!requirement_id) return res.status(400).json({ error: 'A requirement is required.' });
  if (!isNonEmptyString(message)) return res.status(400).json({ error: 'Please write a short message to the buyer.' });

  const requirement = db.prepare('SELECT * FROM buyer_requirements WHERE id = ?').get(requirement_id);
  if (!requirement) return res.status(404).json({ error: 'Requirement not found.' });

  const info = db.prepare(`
    INSERT INTO inquiries (requirement_id, buyer_id, farmer_id, initiated_by, message, offer_price, preferred_date)
    VALUES (?, ?, ?, 'FARMER', ?, ?, ?)
  `).run(requirement.id, requirement.buyer_id, farmer.id, message.trim(), offer_price || null, preferred_date || null);

  const buyerProfile = db.prepare('SELECT user_id FROM buyer_profiles WHERE id = ?').get(requirement.buyer_id);
  createNotification(buyerProfile.user_id, 'REQUIREMENT_MATCH', 'A farmer responded to your requirement', `${farmer.full_name} can supply your requested ${requirement.crop_name}.`, `/buyer/inquiries`);

  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ inquiry });
}

function listForFarmer(req, res) {
  const farmer = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
  if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });
  const inquiries = db.prepare(`
    SELECT i.*, bp.full_name as buyer_name, bp.business_name, bp.verification_status as buyer_verification,
           cl.crop_name as listing_crop_name, br.crop_name as requirement_crop_name
    FROM inquiries i
    JOIN buyer_profiles bp ON bp.id = i.buyer_id
    LEFT JOIN crop_listings cl ON cl.id = i.listing_id
    LEFT JOIN buyer_requirements br ON br.id = i.requirement_id
    WHERE i.farmer_id = ? ORDER BY i.created_at DESC
  `).all(farmer.id);
  res.json({ inquiries });
}

function listForBuyer(req, res) {
  const buyer = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
  const inquiries = db.prepare(`
    SELECT i.*, fp.full_name as farmer_name, fp.farm_name, fp.verification_status as farmer_verification,
           cl.crop_name as listing_crop_name, br.crop_name as requirement_crop_name
    FROM inquiries i
    JOIN farmer_profiles fp ON fp.id = i.farmer_id
    LEFT JOIN crop_listings cl ON cl.id = i.listing_id
    LEFT JOIN buyer_requirements br ON br.id = i.requirement_id
    WHERE i.buyer_id = ? ORDER BY i.created_at DESC
  `).all(buyer.id);
  res.json({ inquiries });
}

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

function getInquiryDetail(req, res) {
  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(req.params.id);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found.' });
  const role = getUserRoleInInquiry(req, inquiry);
  if (!role && req.user.role !== 'ADMIN') return res.status(403).json({ error: 'You do not have access to this inquiry.' });
  
  const messages = db.prepare('SELECT m.*, u.role as sender_role FROM messages m JOIN users u ON u.id = m.sender_user_id WHERE inquiry_id = ? ORDER BY created_at ASC, id ASC').all(inquiry.id);
  
  const farmer = db.prepare('SELECT id, user_id, full_name, farm_name, location, phone, contact_preference, verification_status FROM farmer_profiles WHERE id = ?').get(inquiry.farmer_id);
  const buyer = db.prepare('SELECT id, user_id, full_name, business_name, location, phone, contact_preference, verification_status FROM buyer_profiles WHERE id = ?').get(inquiry.buyer_id);
  
  const listing = inquiry.listing_id ? db.prepare('SELECT id, crop_name, quantity, unit, expected_price, price_unit, quality_grade, location FROM crop_listings WHERE id = ?').get(inquiry.listing_id) : null;
  const requirement = inquiry.requirement_id ? db.prepare('SELECT id, crop_name, quantity, unit, max_price, price_unit, quality_grade, preferred_location FROM buyer_requirements WHERE id = ?').get(inquiry.requirement_id) : null;
  
  const myReview = db.prepare('SELECT * FROM reviews WHERE inquiry_id = ? AND reviewer_user_id = ?').get(inquiry.id, req.user.id);
  
  const offers = db.prepare('SELECT * FROM offers WHERE inquiry_id = ? ORDER BY created_at ASC').all(inquiry.id);
  const transaction = db.prepare('SELECT * FROM transactions WHERE inquiry_id = ? ORDER BY created_at DESC LIMIT 1').get(inquiry.id);
  
  res.json({ inquiry, messages, farmer, buyer, listing, requirement, offers, transaction: transaction || null, myReview: myReview || null, userRole: role });
}

function notifyChatMessage(inquiry, role, message) {
  const { farmer, buyer } = participantsOf(inquiry);
  const recipientUserId = role === 'FARMER' ? buyer.user_id : farmer.user_id;
  createNotification(
    recipientUserId,
    'INQUIRY_REPLY',
    'Your inquiry has received a response',
    message ? message.slice(0, 120) : 'The other party shared an image.',
    role === 'FARMER' ? '/buyer/inquiries' : '/farmer/inquiries',
  );
}

function getChatAttachmentConfig(req, res) {
  res.json({ maxImageBytes: getMaxImageBytes(), supportedTypes: ['image/jpeg', 'image/png', 'image/webp'] });
}

async function sendInquiryImage(req, res) {
  const inquiryId = Number(req.params.id);
  if (!Number.isSafeInteger(inquiryId) || inquiryId <= 0) {
    return res.status(400).json({ error: 'Invalid inquiry ID.' });
  }
  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(inquiryId);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found.' });
  const role = getUserRoleInInquiry(req, inquiry);
  if (!role) return res.status(403).json({ error: 'Only conversation participants can send attachments.' });
  if (!req.file) return res.status(400).json({ error: 'Choose an image to attach.', errorCode: 'IMAGE_REQUIRED' });

  const caption = typeof req.body.caption === 'string' ? req.body.caption.trim() : '';
  if (caption.length > 2000) return res.status(400).json({ error: 'Captions must be 2000 characters or fewer.' });
  const mimeType = detectImageMime(req.file.buffer);
  const extension = getImageExtension(mimeType);
  if (!mimeType || !extension) {
    return res.status(415).json({
      error: 'This file is not a supported JPEG, PNG, or WebP image.',
      errorCode: 'UNSUPPORTED_IMAGE_TYPE',
    });
  }
  if (req.file.size > getMaxImageBytes()) {
    return res.status(413).json({ error: 'The image is larger than the allowed upload size.', errorCode: 'IMAGE_TOO_LARGE' });
  }

  const attachmentFilename = `${randomUUID()}${extension}`;
  const originalFilename = sanitizeOriginalFilename(req.file.originalname);
  const uploadDirectory = getPrivateChatUploadDirectory();
  const filePath = path.join(uploadDirectory, attachmentFilename);
  try {
    await fs.mkdir(uploadDirectory, { recursive: true });
    await fs.writeFile(filePath, req.file.buffer, { flag: 'wx', mode: 0o600 });
  } catch (storageError) {
    try {
      await fs.unlink(filePath);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') {
        console.error('[FarmLink chat attachment] cleanup failed', cleanupError.code || 'UNKNOWN');
      }
    }
    console.error('[FarmLink chat attachment] storage failed', storageError.code || 'UNKNOWN');
    return res.status(500).json({
      error: 'The image could not be stored. Your image and caption are still available to retry.',
      errorCode: 'IMAGE_STORAGE_FAILED',
    });
  }

  let messageSaved = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    let result;
    try {
      result = db.prepare(`
        INSERT INTO messages (
          inquiry_id, sender_user_id, body, attachment_filename, original_filename,
          attachment_mime_type, attachment_size
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(inquiry.id, req.user.id, caption, attachmentFilename, originalFilename, mimeType, req.file.size);
      if (inquiry.status === 'PENDING') {
        db.prepare("UPDATE inquiries SET status = 'RESPONDED', updated_at = datetime('now') WHERE id = ?").run(inquiry.id);
      }
      db.exec('COMMIT');
    } catch (databaseError) {
      db.exec('ROLLBACK');
      throw databaseError;
    }
    messageSaved = true;
    try {
      notifyChatMessage(inquiry, role, caption);
    } catch (notificationError) {
      console.error('[FarmLink chat] message notification failed', notificationError.code || 'UNKNOWN');
    }
    const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ message });
  } catch (error) {
    if (!messageSaved) {
      try {
        await fs.unlink(filePath);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
          console.error('[FarmLink chat attachment] cleanup failed', cleanupError.code || 'UNKNOWN');
        }
      }
    }
    console.error('[FarmLink chat attachment] message save failed', error.code || 'UNKNOWN');
    return res.status(500).json({
      error: messageSaved
        ? 'The upload completed but could not be confirmed. Refresh the conversation before retrying.'
        : 'The image message could not be saved. Your image and caption are still available to retry.',
      errorCode: 'IMAGE_MESSAGE_SAVE_FAILED',
    });
  }
}

async function getInquiryAttachment(req, res) {
  const inquiryId = Number(req.params.id);
  const { filename } = req.params;
  if (!Number.isSafeInteger(inquiryId) || inquiryId <= 0 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/.test(filename)) {
    return res.status(404).json({ error: 'Attachment not found.' });
  }
  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(inquiryId);
  if (!inquiry) return res.status(404).json({ error: 'Attachment not found.' });
  if (!getUserRoleInInquiry(req, inquiry)) {
    return res.status(403).json({ error: 'Only conversation participants can access attachments.' });
  }
  const attachment = db.prepare(`
    SELECT attachment_filename, attachment_mime_type
    FROM messages
    WHERE inquiry_id = ? AND attachment_filename = ?
  `).get(inquiry.id, filename);
  if (!attachment || !['image/jpeg', 'image/png', 'image/webp'].includes(attachment.attachment_mime_type)) {
    return res.status(404).json({ error: 'Attachment not found.' });
  }

  const filePath = path.join(getPrivateChatUploadDirectory(), attachment.attachment_filename);
  let contents;
  try {
    contents = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ error: 'Attachment not found.' });
    console.error('[FarmLink chat attachment] read failed', error.code || 'UNKNOWN');
    return res.status(500).json({ error: 'The attachment could not be loaded.' });
  }
  res.set({
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `inline; filename="image${getImageExtension(attachment.attachment_mime_type)}"`,
    'Content-Length': String(contents.length),
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
  });
  return res.type(attachment.attachment_mime_type).send(contents);
}

function respondToInquiry(req, res) {
  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(req.params.id);
  if (!inquiry) return res.status(404).json({ error: 'Inquiry not found.' });
  const role = getUserRoleInInquiry(req, inquiry);
  if (!role && req.user.role !== 'ADMIN') return res.status(403).json({ error: 'You do not have access to this inquiry.' });

  const { message, status } = req.body;
  const { farmer, buyer } = participantsOf(inquiry);

  if (message && isNonEmptyString(message)) {
    db.prepare('INSERT INTO messages (inquiry_id, sender_user_id, body) VALUES (?, ?, ?)').run(inquiry.id, req.user.id, message.trim());
  }

  // Role-aware, state-aware inquiry status transitions:
  // - 'ACCEPTED' (deal agreed): only the FARMER may accept the deal, and only while an offer is not
  //   already driving the lifecycle (no accepted offer / transaction yet).
  // - 'DECLINED': only the recipient-side participant who did NOT initiate the inquiry.
  // - 'COMPLETED': forbidden via this endpoint — completion happens only through the
  //   transaction lifecycle (updateTransactionStatus), never directly from an inquiry.
  const validStatuses = ['PENDING', 'RESPONDED', 'ACCEPTED', 'DECLINED'];
  let newStatus = inquiry.status;
  if (status === 'COMPLETED') {
    return res.status(403).json({ error: 'A deal can only be completed through its transaction after an offer has been accepted. Use the transaction progress tracker.' });
  }
  if (status && validStatuses.includes(status)) {
    if (status === 'ACCEPTED') {
      if (role !== 'FARMER' && req.user.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Only the farmer can accept the deal. Wait for the farmer to respond to your offer.' });
      }
      const hasTransaction = db.prepare('SELECT 1 FROM transactions WHERE inquiry_id = ? LIMIT 1').get(inquiry.id);
      const hasAcceptedOffer = db.prepare("SELECT 1 FROM offers WHERE inquiry_id = ? AND status = 'ACCEPTED' LIMIT 1").get(inquiry.id);
      if (hasTransaction || hasAcceptedOffer) {
        return res.status(400).json({ error: 'This deal has already been agreed via an accepted offer.' });
      }
    }
    if (status === 'DECLINED' && role === 'BUYER' && inquiry.initiated_by === 'BUYER') {
      return res.status(400).json({ error: 'You created this inquiry — you can cancel it only before an offer exchange, or wait for the farmer to respond.' });
    }
    newStatus = status;
  } else if (message && inquiry.status === 'PENDING') {
    newStatus = 'RESPONDED';
  }
  db.prepare("UPDATE inquiries SET status = ?, updated_at = datetime('now') WHERE id = ?").run(newStatus, inquiry.id);

  const recipientUserId = role === 'FARMER' ? buyer.user_id : farmer.user_id;
  if (newStatus !== inquiry.status) {
    createNotification(recipientUserId, 'INQUIRY_STATUS', 'Your inquiry status changed', `Status updated to ${newStatus}.`, role === 'FARMER' ? '/buyer/inquiries' : '/farmer/inquiries');
  } else if (message) {
    createNotification(recipientUserId, 'INQUIRY_REPLY', 'Your inquiry has received a response', message.slice(0, 120), role === 'FARMER' ? '/buyer/inquiries' : '/farmer/inquiries');
  }

  const updated = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(inquiry.id);
  res.json({ inquiry: updated });
}

module.exports = {
  createInquiry, createInquiryForRequirement, listForFarmer, listForBuyer, getInquiryDetail,
  getChatAttachmentConfig, getInquiryAttachment, respondToInquiry, sendInquiryImage,
};

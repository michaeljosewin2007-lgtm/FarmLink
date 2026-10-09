const db = require('../database/db');
const { createNotification } = require('../utils/notify');
const { isNonEmptyString } = require('../utils/validators');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

// ---------------------------------------------------------------------------
// FINAL LAUNCH TRANSACTION STATE MACHINE
// Status flow (forward-only):
//   ACCEPTED -> PROCESSING -> READY_FOR_PICKUP -> IN_TRANSIT -> DELIVERED -> COMPLETED
// Payment sub-flow on transaction.payment_status:
//   NOT_STARTED -> PAYMENT_CLAIMED -> PAYMENT_CONFIRMED
// Transport actions require payment_status = PAYMENT_CONFIRMED (Phase 5).
// Party rules:
//   - Payment claim: BUYER only. Payment confirm: receiving FARMER only.
//   - Transport details: responsible party only. Pickup/handover: FARMER.
//   - Delivery confirm: BUYER. Completion: after delivery, by either party, one flag each.
// ---------------------------------------------------------------------------

const STATUS_ORDER = { ACCEPTED: 0, PROCESSING: 1, READY_FOR_PICKUP: 2, IN_TRANSIT: 3, DELIVERED: 4, COMPLETED: 5 };
const TRANSPORT_ORDER = { PICKUP_PENDING: 0, TRANSPORT_ARRANGED: 1, IN_TRANSIT: 2, DELIVERED: 3, COMPLETED: 4 };
const PAYMENT_ORDER = { NOT_STARTED: 0, PAYMENT_CLAIMED: 1, PAYMENT_CONFIRMED: 2 };
const PAYMENT_METHODS = ['UPI', 'BANK_TRANSFER', 'CASH', 'CHEQUE', 'OTHER'];

async function getTransactionForUser(req, res) {
  const transaction = await db.prepare(`
    SELECT t.*, fp.user_id as farmer_user_id, fp.full_name as farmer_name, fp.farm_name, fp.phone as farmer_phone,
           bp.user_id as buyer_user_id, bp.full_name as buyer_name, bp.business_name, bp.phone as buyer_phone
    FROM transactions t
    JOIN farmer_profiles fp ON fp.id = t.farmer_id
    JOIN buyer_profiles bp ON bp.id = t.buyer_id
    WHERE t.id = ?
  `).get(req.params.id);

  if (!transaction) {
    res.status(404).json({ error: 'Transaction not found.' });
    return null;
  }
  if (req.user.role !== 'ADMIN' && req.user.id !== transaction.farmer_user_id && req.user.id !== transaction.buyer_user_id) {
    res.status(403).json({ error: 'You do not have access to this transaction.' });
    return null;
  }
  transaction.userRole = req.user.id === transaction.farmer_user_id ? 'FARMER' : req.user.id === transaction.buyer_user_id ? 'BUYER' : 'ADMIN';
  return transaction;
}

async function listMyTransactions(req, res) {
  let transactions = [];
  if (req.user.role === 'FARMER') {
    const farmer = await db.prepare('SELECT id FROM farmer_profiles WHERE user_id = ?').get(req.user.id);
    if (!farmer) return res.status(404).json({ error: 'Farmer profile not found.' });
    transactions = await db.prepare(`
      SELECT t.*, bp.full_name as buyer_name, bp.business_name, bp.phone as buyer_phone
      FROM transactions t
      JOIN buyer_profiles bp ON bp.id = t.buyer_id
      WHERE t.farmer_id = ?
      ORDER BY t.created_at DESC
    `).all(farmer.id);
  } else if (req.user.role === 'BUYER') {
    const buyer = await db.prepare('SELECT id FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
    if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
    transactions = await db.prepare(`
      SELECT t.*, fp.full_name as farmer_name, fp.farm_name, fp.phone as farmer_phone
      FROM transactions t
      JOIN farmer_profiles fp ON fp.id = t.farmer_id
      WHERE t.buyer_id = ?
      ORDER BY t.created_at DESC
    `).all(buyer.id);
  } else if (req.user.role === 'ADMIN') {
    transactions = await db.prepare(`
      SELECT t.*, fp.full_name as farmer_name, bp.full_name as buyer_name
      FROM transactions t
      JOIN farmer_profiles fp ON fp.id = t.farmer_id
      JOIN buyer_profiles bp ON bp.id = t.buyer_id
      ORDER BY t.created_at DESC
    `).all();
  }
  res.json({ transactions });
}

async function getTransactionDetail(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  const review = await db.prepare('SELECT * FROM reviews WHERE (transaction_id = ? OR inquiry_id = ?) AND reviewer_user_id = ?')
    .get(transaction.id, transaction.inquiry_id, req.user.id);

  // Trade Agreement derived object (Phase 2) — mobile-readable
  const tradeAgreement = {
    transactionId: transaction.id,
    farmer: transaction.farmer_name,
    buyer: transaction.buyer_name,
    crop: transaction.crop_name,
    quantity: transaction.quantity,
    unit: transaction.unit,
    qualityGrade: transaction.quality_grade,
    agreedPrice: transaction.agreed_price,
    priceUnit: transaction.price_unit,
    totalAmount: transaction.total_amount,
    deliveryDate: transaction.expected_delivery_date,
    paymentTerms: transaction.payment_terms || 'Before dispatch',
    paymentStatus: transaction.payment_status,
    transportResponsibility: transaction.transport_responsibility,
    pickupLocation: transaction.pickup_location,
    deliveryLocation: transaction.delivery_location,
    status: transaction.status,
    transportStatus: transaction.transport_status,
    createdAt: transaction.created_at,
  };

  res.json({ transaction, tradeAgreement, userRole: transaction.userRole, myReview: review || null });
}

async function notifyOtherParty(transaction, actorUserId, type, title, body) {
  const target = actorUserId === transaction.farmer_user_id ? transaction.buyer_user_id : transaction.farmer_user_id;
  const link = transaction.inquiry_id ? `/inquiries/${transaction.inquiry_id}` : null;
  await createNotification(target, type, title, body, link);
}

// ---------------------------------------------------------------------------
// PAYMENT WORKFLOW (Phase 3)
// ---------------------------------------------------------------------------
async function submitPaymentClaim(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  // Buyer-only action (Phase 3/6). Farmer or outsider can never claim payment.
  if (req.user.role !== 'BUYER' || transaction.userRole !== 'BUYER') {
    return res.status(403).json({ error: 'Only the buyer can submit a payment claim.' });
  }
  if (transaction.status === 'COMPLETED' || transaction.status === 'CANCELLED') {
    return res.status(400).json({ error: `Transaction is already ${transaction.status.toLowerCase()}.` });
  }
  if (transaction.payment_status === 'PAYMENT_CONFIRMED') {
    return res.status(400).json({ error: 'Payment has already been confirmed by the farmer.' });
  }
  if (transaction.payment_status === 'PAYMENT_CLAIMED') {
    return res.status(400).json({ error: 'A payment claim already exists. Wait for the farmer to verify and confirm it.' });
  }

  const { payment_method, payment_reference, payment_amount, payment_date } = req.body;
  if (!PAYMENT_METHODS.includes(payment_method)) {
    return res.status(400).json({ error: 'Please choose a valid payment method (UPI, Bank Transfer, Cash, Cheque or Other).' });
  }
  if (!isNonEmptyString(payment_reference) || payment_reference.trim().length < 4) {
    return res.status(400).json({ error: 'Please enter a valid transaction ID / UTR / reference number (at least 4 characters).' });
  }
  const amount = Number(payment_amount);
  if (!amount || isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Please enter the paid amount.' });
  }

  await db.prepare(`
    UPDATE transactions SET
      payment_status = 'PAYMENT_CLAIMED',
      payment_method = ?, payment_reference = ?, payment_amount = ?,
      payment_submitted_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(payment_method, payment_reference.trim(), amount, transaction.id);

  await notifyOtherParty(
    transaction, req.user.id, 'PAYMENT_CLAIMED',
    'Payment information submitted',
    `${transaction.buyer_name} submitted a payment reference for ${transaction.crop_name} (₹${amount.toLocaleString('en-IN')}). Verify it in your bank/UPI record, then confirm Payment Received.`
  );

  const updated = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id);
  res.json({ transaction: updated });
}

async function confirmPaymentReceived(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  // Farmer is the receiving party — buyer can never confirm their own payment (Phase 3).
  if (req.user.role !== 'FARMER' || transaction.userRole !== 'FARMER') {
    return res.status(403).json({ error: 'Only the farmer (payment receiver) can confirm payment. The buyer cannot confirm their own payment.' });
  }
  if (transaction.payment_status !== 'PAYMENT_CLAIMED') {
    return res.status(400).json({
      error: transaction.payment_status === 'PAYMENT_CONFIRMED'
        ? 'Payment is already confirmed.'
        : 'No payment claim exists yet. The buyer must submit payment information first.',
    });
  }
  if (transaction.payment_status === 'PAYMENT_CLAIMED' && transaction.payment_amount) {
    const amountOk = Math.abs(Number(transaction.payment_amount) - Number(transaction.total_amount)) < 0.01;
    if (!amountOk) {
      // Allow confirm but flag mismatch — the farmer saw the amount and accepted it.
      await db.prepare("UPDATE transactions SET notes = COALESCE(notes, '') || ? WHERE id = ?")
        .run(` [Payment amount ₹${transaction.payment_amount} differs from agreed ₹${transaction.total_amount} — confirmed by farmer]`, transaction.id);
    }
  }

  await db.prepare(`
    UPDATE transactions SET
      payment_status = 'PAYMENT_CONFIRMED',
      payment_confirmed_at = datetime('now'), payment_confirmed_by = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(req.user.id, transaction.id);

  await notifyOtherParty(
    transaction, req.user.id, 'PAYMENT_CONFIRMED',
    'Payment confirmed by farmer',
    `${transaction.farmer_name} confirmed receiving the payment for ${transaction.crop_name}. Transport can now be arranged.`
  );

  const updated = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id);
  res.json({ transaction: updated });
}

// ---------------------------------------------------------------------------
// TRANSPORT (Phases 4/5)
// ---------------------------------------------------------------------------
async function updateTransportDetails(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  if (transaction.status === 'COMPLETED' || transaction.status === 'CANCELLED') {
    return res.status(400).json({ error: `Transaction is already ${transaction.status.toLowerCase()}.` });
  }
  // Phase 5: transport only actionable after payment confirmation
  if (transaction.payment_status !== 'PAYMENT_CONFIRMED') {
    return res.status(400).json({ error: 'Transport can only be arranged after the farmer confirms payment received.' });
  }

  // Responsibility check: only the responsible party (or both for SHARED) may set details
  const resp = transaction.transport_responsibility;
  const role = transaction.userRole;
  if (resp === 'BUYER' && role !== 'BUYER') return res.status(403).json({ error: 'Transport is the buyer\'s responsibility in this deal.' });
  if (resp === 'FARMER' && role !== 'FARMER') return res.status(403).json({ error: 'Transport is the farmer\'s responsibility in this deal.' });
  // SHARED and BUYER_PICKUP: buyer handles pickup details
  if (resp === 'BUYER_PICKUP' && role !== 'BUYER') return res.status(403).json({ error: 'Buyer pickup deals are managed by the buyer.' });

  const allowed = ['pickup_date', 'pickup_time', 'transporter_name', 'vehicle_details', 'driver_details', 'pickup_notes'];
  const updates = [];
  const values = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) { updates.push(`${key} = ?`); values.push(req.body[key] || null); }
  }
  if (updates.length === 0) return res.status(400).json({ error: 'No transport details provided.' });

  // First time details are saved AND status is still ACCEPTED, move to READY_FOR_PICKUP
  if (transaction.status === 'ACCEPTED' || transaction.status === 'PROCESSING') {
    updates.push("status = 'READY_FOR_PICKUP'");
    updates.push("transport_status = 'TRANSPORT_ARRANGED'");
  }
  updates.push("updated_at = datetime('now')");
  values.push(transaction.id);
  await db.prepare(`UPDATE transactions SET ${updates.join(', ')} WHERE id = ?`).run(...values);

  await notifyOtherParty(transaction, req.user.id, 'TRANSPORT_UPDATE', 'Transport arranged',
    `${role === 'FARMER' ? transaction.farmer_name : transaction.buyer_name} arranged transport for ${transaction.crop_name}. Check the pickup details.`);

  const updated = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id);
  res.json({ transaction: updated });
}

// Farmer confirms goods handed over -> IN_TRANSIT
async function confirmHandover(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  if (transaction.userRole !== 'FARMER') {
    return res.status(403).json({ error: 'Only the farmer can confirm the goods were handed over.' });
  }
  if (transaction.payment_status !== 'PAYMENT_CONFIRMED') {
    return res.status(400).json({ error: 'Handover requires confirmed payment first.' });
  }
  if (!['READY_FOR_PICKUP', 'TRANSPORT_ARRANGED'].includes(transaction.status) && transaction.status !== 'ACCEPTED') {
    return res.status(400).json({ error: `Cannot hand over from "${transaction.status}" state. Transport must be arranged first.` });
  }
  if (transaction.status === 'ACCEPTED') {
    return res.status(400).json({ error: 'Transport details must be arranged before handover.' });
  }
  if (transaction.handover_confirmed_at) {
    return res.status(400).json({ error: 'Handover is already confirmed.' });
  }

  await db.prepare(`
    UPDATE transactions SET
      status = 'IN_TRANSIT', transport_status = 'IN_TRANSIT',
      handover_confirmed_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(transaction.id);

  await notifyOtherParty(transaction, req.user.id, 'TRANSACTION_UPDATE', 'Goods handed over',
    `${transaction.farmer_name} handed over ${transaction.crop_name} for transport. It is now in transit.`);

  const updated = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id);
  res.json({ transaction: updated });
}

// Buyer confirms delivery/receipt -> DELIVERED
async function confirmDelivery(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  if (transaction.userRole !== 'BUYER') {
    return res.status(403).json({ error: 'Only the buyer can confirm delivery/receipt of the goods.' });
  }
  if (transaction.status !== 'IN_TRANSIT') {
    return res.status(400).json({ error: transaction.status === 'DELIVERED' ? 'Delivery is already confirmed.' : `Goods must be in transit first (currently ${transaction.status}).` });
  }

  await db.prepare(`
    UPDATE transactions SET
      status = 'DELIVERED', transport_status = 'DELIVERED',
      delivery_confirmed_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(transaction.id);

  await notifyOtherParty(transaction, req.user.id, 'TRANSACTION_UPDATE', 'Delivery confirmed',
    `${transaction.buyer_name} confirmed receiving ${transaction.crop_name}. Complete the trade when satisfied.`);

  const updated = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id);
  res.json({ transaction: updated });
}

// Two-party completion: allowed from DELIVERED. Sets transport COMPLETED on both confirmations.
async function completeTransaction(req, res) {
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  if (transaction.status === 'COMPLETED') return res.status(400).json({ error: 'Transaction is already completed.' });
  if (transaction.status !== 'DELIVERED') {
    return res.status(400).json({ error: `Transaction can only be completed after delivery is confirmed (currently ${transaction.status}).` });
  }
  // Two-party completion: status becomes COMPLETED only when BOTH parties have confirmed.
  // First confirmation stores a marker; second confirmation flips status to COMPLETED.
  const marker = req.user.role === 'FARMER' ? '[COMPLETION_FARMER]' : '[COMPLETION_BUYER]';
  const notes = (transaction.notes || '');
  if (notes.includes(marker)) {
    return res.status(400).json({ error: 'You have already confirmed completion. Waiting for the other party.' });
  }

  const newNotes = (notes + ' ' + marker).trim();
  const bothConfirmed = newNotes.includes('[COMPLETION_FARMER]') && newNotes.includes('[COMPLETION_BUYER]');

  if (bothConfirmed) {
    await db.prepare(`
      UPDATE transactions SET
        notes = ?, status = 'COMPLETED', transport_status = 'COMPLETED',
        updated_at = datetime('now')
      WHERE id = ?
    `).run(newNotes, transaction.id);
    if (transaction.inquiry_id) {
      await db.prepare("UPDATE inquiries SET status = 'COMPLETED', updated_at = datetime('now') WHERE id = ?").run(transaction.inquiry_id);
    }
    await notifyOtherParty(transaction, req.user.id, 'TRANSACTION_UPDATE', 'Trade completed',
      `Trade for ${transaction.crop_name} is complete. You can now leave a review.`);
  } else {
    await db.prepare("UPDATE transactions SET notes = ?, updated_at = datetime('now') WHERE id = ?").run(newNotes, transaction.id);
    await notifyOtherParty(transaction, req.user.id, 'TRANSACTION_UPDATE', 'Completion confirmation received',
      `${req.user.role === 'FARMER' ? transaction.farmer_name : transaction.buyer_name} confirmed completion of the ${transaction.crop_name} trade. Please confirm too.`);
  }

  const updated = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id);
  res.json({
    transaction: updated,
    completed: bothConfirmed,
    message: bothConfirmed
      ? 'Trade completed. You can now leave a review.'
      : 'Completion recorded. Waiting for the other party to confirm.',
  });
}

// Generic transport/status update retained for backwards compatibility with
// the old UI paths (transport_status progression), now payment-gated.
async function updateTransactionStatus(req, res) {
  const { status, transport_status, payment_status, notes } = req.body;
  const transaction = await getTransactionForUser(req, res);
  if (!transaction) return;

  // Payment status changes must go through the dedicated payment endpoints (Phase 3)
  if (payment_status && payment_status !== transaction.payment_status) {
    return res.status(400).json({ error: 'Payment status is managed via the Payment Claim / Payment Received actions only.' });
  }
  if (status) {
    return res.status(400).json({ error: 'Use the specific action endpoints: transport details, handover, delivery, or completion.' });
  }
  if (transport_status) {
    return res.status(400).json({ error: 'Transport status is managed via Arrange Transport (transport details) and handover/delivery confirmations.' });
  }
  if (notes !== undefined) {
    await db.prepare("UPDATE transactions SET notes = ?, updated_at = datetime('now') WHERE id = ?").run(notes, transaction.id);
    return res.json({ transaction: await db.prepare('SELECT * FROM transactions WHERE id = ?').get(transaction.id) });
  }
  return res.status(400).json({ error: 'No valid changes provided.' });
}

/**
 * Gets real completed trades for public farmer or buyer profiles (non-sensitive fields only)
 */
async function getRecentTradesForUser(userId) {
  return db.prepare(`
    SELECT t.id, t.crop_name, t.quantity, t.unit, t.agreed_price, t.price_unit, t.pickup_location, t.delivery_location, t.status, t.created_at
    FROM transactions t
    JOIN farmer_profiles fp ON fp.id = t.farmer_id
    JOIN buyer_profiles bp ON bp.id = t.buyer_id
    WHERE (fp.user_id = ? OR bp.user_id = ?) AND t.status = 'COMPLETED'
    ORDER BY t.created_at DESC
    LIMIT 6
  `).all(userId, userId);
}

module.exports = {
  ...wrapAsyncHandlers({
    listMyTransactions, getTransactionDetail, updateTransactionStatus,
    submitPaymentClaim, confirmPaymentReceived, updateTransportDetails, confirmHandover, confirmDelivery, completeTransaction,
  }),
  getRecentTradesForUser,
};

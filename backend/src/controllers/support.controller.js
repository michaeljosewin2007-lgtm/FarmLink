const db = require('../database/db');
const { isNonEmptyString } = require('../utils/validators');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

const CATEGORIES = ['PAYMENT', 'TRANSPORT', 'PICKUP', 'DELIVERY', 'QUALITY', 'QUANTITY', 'COMMUNICATION', 'ACCOUNT', 'TECHNICAL', 'OTHER'];

// POST /api/support/cases { category, description, transaction_id?, payment_reference? }
async function createCase(req, res) {
  const { category, description, transaction_id, payment_reference } = req.body;

  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Please choose a valid issue category.' });
  }
  if (!isNonEmptyString(description) || description.trim().length < 10) {
    return res.status(400).json({ error: 'Please describe the problem in at least 10 characters so support can help.' });
  }

  let transactionState = null;
  let txnId = null;
  let paymentReferenceForCase = payment_reference || null;
  if (transaction_id) {
    const txn = await db.prepare(`
      SELECT t.id, t.status, t.payment_reference,
             fp.user_id as farmer_user_id, bp.user_id as buyer_user_id
      FROM transactions t
      JOIN farmer_profiles fp ON fp.id = t.farmer_id
      JOIN buyer_profiles bp ON bp.id = t.buyer_id
      WHERE t.id = ?
    `).get(transaction_id);
    if (!txn) return res.status(404).json({ error: 'Transaction not found.' });
    if (req.user.id !== txn.farmer_user_id && req.user.id !== txn.buyer_user_id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'You can only report problems on your own transactions.' });
    }
    txnId = txn.id;
    transactionState = txn.status;
    paymentReferenceForCase = txn.payment_reference || null;
  }

  const info = await db.prepare(`
    INSERT INTO support_cases (user_id, user_role, transaction_id, category, description, transaction_state, payment_reference)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(req.user.id, req.user.role, txnId, category, description.trim(), transactionState, paymentReferenceForCase);

  const created = await db.prepare('SELECT * FROM support_cases WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ case: created });
}

async function myCases(req, res) {
  const cases = await db.prepare(`
    SELECT sc.*, t.crop_name, t.status as txn_status
    FROM support_cases sc
    LEFT JOIN transactions t ON t.id = sc.transaction_id
    WHERE sc.user_id = ?
    ORDER BY sc.created_at DESC LIMIT 30
  `).all(req.user.id);
  res.json({ cases });
}

async function listAllCases(req, res) {
  const { status } = req.query;
  let sql = `
    SELECT sc.*, u.email as reporter_email, t.crop_name
    FROM support_cases sc
    JOIN users u ON u.id = sc.user_id
    LEFT JOIN transactions t ON t.id = sc.transaction_id
  `;
  const params = [];
  if (status && ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)) {
    sql += ' WHERE sc.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY sc.created_at DESC LIMIT 100';
  res.json({ cases: await db.prepare(sql).all(...params) });
}

async function updateCaseStatus(req, res) {
  const { status } = req.body;
  if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)) {
    return res.status(400).json({ error: 'Invalid support case status.' });
  }
  const existing = await db.prepare('SELECT * FROM support_cases WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Support case not found.' });
  await db.prepare("UPDATE support_cases SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, req.params.id);
  res.json({ success: true });
}

module.exports = { CATEGORIES, ...wrapAsyncHandlers({ createCase, myCases, listAllCases, updateCaseStatus }) };

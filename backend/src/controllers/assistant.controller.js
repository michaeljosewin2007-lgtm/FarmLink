const db = require('../database/db');
const {
  ASSISTANT_LANGUAGES, isConfigured, buildSystemPrompt, buildTransactionContext, callGemini, friendlyError,
} = require('../services/assistant.service');
const { errorHttpStatus } = require('../services/gemini.service');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

function getAssistantConfig(req, res) {
  res.json({ configured: isConfigured(), languages: ASSISTANT_LANGUAGES });
}

async function getMyLanguage(req, res) {
  const user = await db.prepare('SELECT assistant_lang FROM users WHERE id = ?').get(req.user.id);
  res.json({ assistant_lang: user?.assistant_lang || 'en' });
}

async function setMyLanguage(req, res) {
  const { lang } = req.body;
  if (!ASSISTANT_LANGUAGES.some((l) => l.code === lang)) {
    return res.status(400).json({ error: 'Unsupported language.' });
  }
  await db.prepare("UPDATE users SET assistant_lang = ?, updated_at = datetime('now') WHERE id = ?").run(lang, req.user.id);
  res.json({ assistant_lang: lang });
}

const PAGE_CONTEXTS = new Set([
  'home', 'marketplace', 'listing', 'requirements', 'market_prices',
  'dashboard', 'inquiry', 'profile', 'admin', 'other',
]);

// POST /api/assistant/chat { message, transactionId?, language?, pageContext?, history? }
async function chat(req, res) {
  const { message, transactionId, language, pageContext, history } = req.body;
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please type a question for the assistant.' });
  }
  if (message.length > 2000) {
    return res.status(400).json({ error: 'Messages must be 2000 characters or fewer.' });
  }
  // Build sanitized context (Phase 23) — only if user participates in the transaction
  let transactionContext = null;
  if (transactionId) {
    const id = Number(transactionId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid transaction ID.' });
    }
    const transaction = await db.prepare(`
      SELECT t.id, t.status, t.crop_name, t.quantity, t.unit, t.quality_grade,
             t.agreed_price, t.price_unit, t.total_amount, t.payment_status,
             t.payment_method, t.payment_reference, t.payment_amount,
             t.transport_responsibility, t.transport_status, t.pickup_location,
             t.delivery_location, t.expected_delivery_date, t.handover_confirmed_at,
             t.delivery_confirmed_at, t.payment_submitted_at, t.payment_confirmed_at,
             t.pickup_date, t.transporter_name,
             t.vehicle_details, fp.user_id as farmer_user_id, bp.user_id as buyer_user_id
      FROM transactions t
      JOIN farmer_profiles fp ON fp.id = t.farmer_id
      JOIN buyer_profiles bp ON bp.id = t.buyer_id
      WHERE t.id = ?
    `).get(id);
    if (!transaction) return res.status(404).json({ error: 'Transaction not found.' });

    const role = req.user.id === transaction.farmer_user_id
      ? 'farmer'
      : req.user.id === transaction.buyer_user_id ? 'buyer' : null;
    if (!role && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'You do not have access to this transaction.' });
    }
    transactionContext = buildTransactionContext(transaction, role || 'admin');
  }

  if (!isConfigured()) {
    return res.status(503).json({
      error: friendlyError('AI_NOT_CONFIGURED'),
      errorCode: 'AI_NOT_CONFIGURED',
      assistantError: true,
      unconfigured: true,
    });
  }

  // Load user's stored language preference (Phase 14) — request language overrides per-call
  let langCode = language;
  if (!langCode || !ASSISTANT_LANGUAGES.some((l) => l.code === langCode)) {
    const user = await db.prepare('SELECT assistant_lang FROM users WHERE id = ?').get(req.user.id);
    langCode = user?.assistant_lang || 'en';
  }

  const roleLabel = req.user.role === 'FARMER' ? 'farmer' : req.user.role === 'BUYER' ? 'buyer' : 'admin';
  const safePageContext = PAGE_CONTEXTS.has(pageContext) ? pageContext : 'other';
  const systemPrompt = buildSystemPrompt(langCode, safePageContext) +
    (transactionContext
      ? `\n\nCURRENT TRANSACTION CONTEXT (live from the database — always trust this over conversation history):\n${JSON.stringify(transactionContext)}`
      : `\n\nThe user is a ${roleLabel} on FarmLink and has no authorized transaction context in this request. Answer general questions about FarmLink and the current page. If they ask about a specific trade, tell them to open that trade.`);

  try {
    const safeHistory = Array.isArray(history)
      ? history
        .filter((turn) => turn && ['user', 'assistant'].includes(turn.role) && typeof turn.text === 'string')
        .slice(-8)
      : [];
    const reply = await callGemini(systemPrompt, safeHistory, message.trim());
    res.json({ reply, language: langCode });
  } catch (err) {
    const code = err.code || 'AI_PROVIDER_ERROR';
    res.status(errorHttpStatus(code)).json({
      error: friendlyError(code, err.retryAfterSeconds),
      errorCode: code,
      retryAfterSeconds: err.retryAfterSeconds,
      assistantError: true,
    });
  }
}

module.exports = wrapAsyncHandlers({ getAssistantConfig, getMyLanguage, setMyLanguage, chat });

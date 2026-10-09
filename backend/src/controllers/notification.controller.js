const db = require('../database/db');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

async function list(req, res) {
  const notifications = await db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(req.user.id);
  const unreadCount = (await db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id)).c;
  res.json({ notifications, unreadCount });
}

async function markRead(req, res) {
  await db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
}

async function markAllRead(req, res) {
  await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ success: true });
}

module.exports = wrapAsyncHandlers({ list, markRead, markAllRead });

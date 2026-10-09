const db = require('../database/db');

async function createNotification(userId, type, title, body, link) {
  try {
    await db.prepare('INSERT INTO notifications (user_id, type, title, body, link) VALUES (?, ?, ?, ?, ?)')
      .run(userId, type, title, body || null, link || null);
  } catch (err) {
    console.error('[FarmLink notifications] insert failed', err.code || 'UNKNOWN');
  }
}

module.exports = { createNotification };

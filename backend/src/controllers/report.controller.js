const db = require('../database/db');

function create(req, res) {
  const { target_type, target_id, reason } = req.body;
  if (!target_type || !target_id || !reason) {
    return res.status(400).json({ error: 'Missing required report fields.' });
  }
  db.prepare('INSERT INTO reports (reporter_user_id, target_type, target_id, reason) VALUES (?,?,?,?)')
    .run(req.user.id, target_type, target_id, reason.trim());
  res.status(201).json({ success: true });
}

module.exports = { create };

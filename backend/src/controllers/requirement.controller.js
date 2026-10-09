const db = require('../database/db');
const { isNonEmptyString, isPositiveNumber } = require('../utils/validators');
const { wrapAsyncHandlers } = require('../utils/asyncHandler');

async function createRequirement(req, res) {
  const buyer = await db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });

  const { crop_name, category, quantity, unit, quality_grade, preferred_location, max_price, price_unit, required_by_date, description } = req.body;

  if (!isNonEmptyString(crop_name)) return res.status(400).json({ error: 'Please enter the crop you need.' });
  if (!isPositiveNumber(quantity)) return res.status(400).json({ error: 'Please enter a valid quantity.' });

  const info = await db.prepare(`
    INSERT INTO buyer_requirements (buyer_id, crop_name, category, quantity, unit, quality_grade, preferred_location, max_price, price_unit, required_by_date, description)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    buyer.id, crop_name.trim(), category || 'Other', Number(quantity), unit || 'quintal',
    quality_grade || null, preferred_location || null, max_price ? Number(max_price) : null,
    price_unit || 'per quintal', required_by_date || null, description || null
  );
  const requirement = await db.prepare('SELECT * FROM buyer_requirements WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ requirement });
}

async function browseRequirements(req, res) {
  const { crop, location, sort, page = 1, page_size = 12 } = req.query;
  const where = ["br.status = 'ACTIVE'"];
  const params = [];
  if (crop) { where.push('br.crop_name LIKE ?'); params.push(`%${crop}%`); }
  if (location) { where.push('br.preferred_location LIKE ?'); params.push(`%${location}%`); }

  let orderBy = 'br.created_at DESC';
  if (sort === 'required_soon') orderBy = 'br.required_by_date ASC';

  const whereClause = where.join(' AND ');
  const total = (await db.prepare(`SELECT COUNT(*) c FROM buyer_requirements br WHERE ${whereClause}`).get(...params)).c;
  const limit = Math.min(Number(page_size) || 12, 48);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * limit;

  const rows = await db.prepare(`
    SELECT br.*, bp.full_name as buyer_name, bp.business_name, bp.verification_status as buyer_verification
    FROM buyer_requirements br
    JOIN buyer_profiles bp ON bp.id = br.buyer_id
    WHERE ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  res.json({ requirements: rows, total, page: Number(page), pageSize: limit, totalPages: Math.max(Math.ceil(total / limit), 1) });
}

async function getRequirement(req, res) {
  const requirement = await db.prepare(`
    SELECT br.*, bp.full_name as buyer_name, bp.business_name, bp.location as buyer_location, bp.verification_status as buyer_verification
    FROM buyer_requirements br JOIN buyer_profiles bp ON bp.id = br.buyer_id WHERE br.id = ?
  `).get(req.params.id);
  if (!requirement) return res.status(404).json({ error: 'Requirement not found.' });
  res.json({ requirement });
}

async function myRequirements(req, res) {
  const buyer = await db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  if (!buyer) return res.status(404).json({ error: 'Buyer profile not found.' });
  const requirements = await db.prepare('SELECT * FROM buyer_requirements WHERE buyer_id = ? ORDER BY created_at DESC').all(buyer.id);
  res.json({ requirements });
}

async function ownershipCheck(req, res) {
  const buyer = await db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user.id);
  const requirement = await db.prepare('SELECT * FROM buyer_requirements WHERE id = ?').get(req.params.id);
  if (!requirement) { res.status(404).json({ error: 'Requirement not found.' }); return null; }
  if (!buyer || requirement.buyer_id !== buyer.id) { res.status(403).json({ error: 'You can only manage your own requirements.' }); return null; }
  return requirement;
}

async function updateRequirement(req, res) {
  const requirement = await ownershipCheck(req, res);
  if (!requirement) return;
  const allowed = ['crop_name', 'category', 'quantity', 'unit', 'quality_grade', 'preferred_location', 'max_price', 'price_unit', 'required_by_date', 'description', 'status'];
  const updates = []; const values = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) { updates.push(`${key} = ?`); values.push(req.body[key]); }
  }
  if (updates.length === 0) return res.status(400).json({ error: 'No changes were provided.' });
  updates.push("updated_at = datetime('now')");
  values.push(requirement.id);
  await db.prepare(`UPDATE buyer_requirements SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  res.json({ requirement: await db.prepare('SELECT * FROM buyer_requirements WHERE id = ?').get(requirement.id) });
}

async function deleteRequirement(req, res) {
  const requirement = await ownershipCheck(req, res);
  if (!requirement) return;
  await db.prepare('DELETE FROM buyer_requirements WHERE id = ?').run(requirement.id);
  res.json({ success: true });
}

module.exports = wrapAsyncHandlers({ createRequirement, browseRequirements, getRequirement, myRequirements, updateRequirement, deleteRequirement });

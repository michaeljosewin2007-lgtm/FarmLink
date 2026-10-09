const db = require('./db');

function init() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('FARMER','BUYER','ADMIN')),
    is_active INTEGER NOT NULL DEFAULT 1,
    is_suspended INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS farmer_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    profile_photo_url TEXT,
    farm_name TEXT,
    location TEXT,
    district TEXT,
    state TEXT DEFAULT 'Tamil Nadu',
    experience_years INTEGER,
    crops_grown TEXT,
    phone TEXT,
    contact_preference TEXT DEFAULT 'IN_APP',
    verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (verification_status IN ('UNVERIFIED','PENDING_VERIFICATION','VERIFIED')),
    bio TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS buyer_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    profile_photo_url TEXT,
    business_name TEXT,
    buyer_type TEXT DEFAULT 'RETAILER',
    location TEXT,
    district TEXT,
    state TEXT DEFAULT 'Tamil Nadu',
    crops_usually_purchased TEXT,
    phone TEXT,
    contact_preference TEXT DEFAULT 'IN_APP',
    verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (verification_status IN ('UNVERIFIED','PENDING_VERIFICATION','VERIFIED')),
    bio TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS crop_listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    farmer_id INTEGER NOT NULL REFERENCES farmer_profiles(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'quintal',
    quality_grade TEXT NOT NULL DEFAULT 'Grade A',
    expected_price REAL NOT NULL,
    price_unit TEXT NOT NULL DEFAULT 'per quintal',
    location TEXT NOT NULL,
    district TEXT,
    state TEXT DEFAULT 'Tamil Nadu',
    farming_method TEXT NOT NULL DEFAULT 'Conventional',
    certifications TEXT,
    harvest_date TEXT,
    available_from_date TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','SOLD','REMOVED')),
    moderation_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (moderation_status IN ('APPROVED','PENDING','REJECTED')),
    is_demo INTEGER NOT NULL DEFAULT 0,
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS crop_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL REFERENCES crop_listings(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS buyer_requirements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL REFERENCES buyer_profiles(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'quintal',
    quality_grade TEXT,
    preferred_location TEXT,
    district TEXT,
    state TEXT,
    max_price REAL,
    price_unit TEXT NOT NULL DEFAULT 'per quintal',
    required_by_date TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FULFILLED','CLOSED')),
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER REFERENCES crop_listings(id) ON DELETE SET NULL,
    requirement_id INTEGER REFERENCES buyer_requirements(id) ON DELETE SET NULL,
    buyer_id INTEGER NOT NULL REFERENCES buyer_profiles(id) ON DELETE CASCADE,
    farmer_id INTEGER NOT NULL REFERENCES farmer_profiles(id) ON DELETE CASCADE,
    initiated_by TEXT NOT NULL DEFAULT 'BUYER' CHECK (initiated_by IN ('BUYER','FARMER')),
    message TEXT,
    required_quantity REAL,
    preferred_date TEXT,
    offer_price REAL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RESPONDED','ACCEPTED','DECLINED','COMPLETED')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inquiry_id INTEGER NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
    sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'quintal',
    offered_price REAL NOT NULL,
    price_unit TEXT NOT NULL DEFAULT 'per quintal',
    delivery_date TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'OFFERED' CHECK (status IN ('OFFERED','COUNTERED','ACCEPTED','REJECTED','EXPIRED','CANCELLED')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inquiry_id INTEGER REFERENCES inquiries(id) ON DELETE SET NULL,
    offer_id INTEGER REFERENCES offers(id) ON DELETE SET NULL,
    farmer_id INTEGER NOT NULL REFERENCES farmer_profiles(id) ON DELETE CASCADE,
    buyer_id INTEGER NOT NULL REFERENCES buyer_profiles(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'quintal',
    agreed_price REAL NOT NULL,
    price_unit TEXT NOT NULL DEFAULT 'per quintal',
    total_amount REAL NOT NULL,
    pickup_location TEXT,
    delivery_location TEXT,
    expected_delivery_date TEXT,
    transport_status TEXT NOT NULL DEFAULT 'PICKUP_PENDING' CHECK (transport_status IN ('PICKUP_PENDING','TRANSPORT_ARRANGED','IN_TRANSIT','DELIVERED','COMPLETED')),
    status TEXT NOT NULL DEFAULT 'ACCEPTED' CHECK (status IN ('ACCEPTED','PROCESSING','READY_FOR_PICKUP','IN_TRANSIT','DELIVERED','COMPLETED','CANCELLED')),
    payment_status TEXT NOT NULL DEFAULT 'ARRANGED_BETWEEN_PARTIES',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inquiry_id INTEGER NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
    sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    original_lang TEXT DEFAULT 'en',
    translated_text TEXT,
    translated_lang TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS saved_listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL REFERENCES buyer_profiles(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES crop_listings(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(buyer_id, listing_id)
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inquiry_id INTEGER REFERENCES inquiries(id) ON DELETE SET NULL,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    reviewer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reviewee_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(inquiry_id, reviewer_user_id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('LISTING','REQUIREMENT','USER','TRANSACTION')),
    target_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','REVIEWED','DISMISSED','ACTION_TAKEN')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_listings_status ON crop_listings(status, moderation_status);
  CREATE INDEX IF NOT EXISTS idx_listings_crop ON crop_listings(crop_name);
  CREATE INDEX IF NOT EXISTS idx_listings_location ON crop_listings(location);
  CREATE INDEX IF NOT EXISTS idx_requirements_status ON buyer_requirements(status);
  CREATE INDEX IF NOT EXISTS idx_inquiries_farmer ON inquiries(farmer_id);
  CREATE INDEX IF NOT EXISTS idx_inquiries_buyer ON inquiries(buyer_id);
  CREATE INDEX IF NOT EXISTS idx_offers_inquiry ON offers(inquiry_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_inquiry ON transactions(inquiry_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_farmer ON transactions(farmer_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_buyer ON transactions(buyer_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  // Safe non-destructive column migrations for existing SQLite database files
  const safeAddColumns = [
    { table: 'farmer_profiles', column: 'state', type: "TEXT DEFAULT 'Tamil Nadu'" },
    { table: 'buyer_profiles', column: 'state', type: "TEXT DEFAULT 'Tamil Nadu'" },
    { table: 'crop_listings', column: 'state', type: "TEXT DEFAULT 'Tamil Nadu'" },
    { table: 'crop_listings', column: 'farming_method', type: "TEXT NOT NULL DEFAULT 'Conventional'" },
    { table: 'crop_listings', column: 'certifications', type: "TEXT" },
    { table: 'buyer_requirements', column: 'state', type: "TEXT" },
    { table: 'buyer_requirements', column: 'district', type: "TEXT" },
    { table: 'messages', column: 'original_lang', type: "TEXT DEFAULT 'en'" },
    { table: 'messages', column: 'translated_text', type: "TEXT" },
    { table: 'messages', column: 'translated_lang', type: "TEXT" },
    { table: 'reviews', column: 'transaction_id', type: "INTEGER REFERENCES transactions(id) ON DELETE SET NULL" },
    { table: 'messages', column: 'attachment_filename', type: 'TEXT' },
    { table: 'messages', column: 'original_filename', type: 'TEXT' },
    { table: 'messages', column: 'attachment_mime_type', type: 'TEXT' },
    { table: 'messages', column: 'attachment_size', type: 'INTEGER' },
    { table: 'messages', column: 'attachment_storage_key', type: 'TEXT' },
    { table: 'messages', column: 'attachment_storage_provider', type: "TEXT NOT NULL DEFAULT 'local'" },
    { table: 'crop_images', column: 'storage_key', type: 'TEXT' },
    { table: 'crop_images', column: 'storage_provider', type: "TEXT NOT NULL DEFAULT 'local'" },
    { table: 'crop_images', column: 'mime_type', type: 'TEXT' },
    { table: 'crop_images', column: 'size_bytes', type: 'INTEGER' },
    { table: 'farmer_profiles', column: 'profile_photo_storage_key', type: 'TEXT' },
    { table: 'farmer_profiles', column: 'profile_photo_storage_provider', type: "TEXT NOT NULL DEFAULT 'local'" },
    { table: 'farmer_profiles', column: 'profile_photo_mime_type', type: 'TEXT' },
    { table: 'farmer_profiles', column: 'profile_photo_size', type: 'INTEGER' },
    { table: 'buyer_profiles', column: 'profile_photo_storage_key', type: 'TEXT' },
    { table: 'buyer_profiles', column: 'profile_photo_storage_provider', type: "TEXT NOT NULL DEFAULT 'local'" },
    { table: 'buyer_profiles', column: 'profile_photo_mime_type', type: 'TEXT' },
    { table: 'buyer_profiles', column: 'profile_photo_size', type: 'INTEGER' },
  ];

  for (const { table, column, type } of safeAddColumns) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!columns.some((existingColumn) => existingColumn.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type};`);
    }
  }

  // Google OAuth columns for users table
  const googleColumns = [
    { column: 'google_id', type: 'TEXT' },
    { column: 'auth_provider', type: "TEXT NOT NULL DEFAULT 'LOCAL'" },
    { column: 'google_picture', type: 'TEXT' },
  ];
  for (const { column, type } of googleColumns) {
    try {
      db.exec(`ALTER TABLE users ADD COLUMN ${column} ${type};`);
    } catch (e) {}
  }
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL;'); } catch(e){}

  // Final launch: payment / transport / assistant language
  const launchColumns = [
    { table: 'users', column: 'assistant_lang', type: "TEXT NOT NULL DEFAULT 'en'" },
    { table: 'transactions', column: 'transport_responsibility', type: "TEXT NOT NULL DEFAULT 'BUYER'" },
    { table: 'transactions', column: 'payment_method', type: 'TEXT' },
    { table: 'transactions', column: 'payment_reference', type: 'TEXT' },
    { table: 'transactions', column: 'payment_amount', type: 'REAL' },
    { table: 'transactions', column: 'payment_submitted_at', type: 'TEXT' },
    { table: 'transactions', column: 'payment_confirmed_at', type: 'TEXT' },
    { table: 'transactions', column: 'payment_confirmed_by', type: 'INTEGER' },
    { table: 'transactions', column: 'pickup_date', type: 'TEXT' },
    { table: 'transactions', column: 'pickup_time', type: 'TEXT' },
    { table: 'transactions', column: 'transporter_name', type: 'TEXT' },
    { table: 'transactions', column: 'vehicle_details', type: 'TEXT' },
    { table: 'transactions', column: 'driver_details', type: 'TEXT' },
    { table: 'transactions', column: 'pickup_notes', type: 'TEXT' },
    { table: 'transactions', column: 'handover_confirmed_at', type: 'TEXT' },
    { table: 'transactions', column: 'delivery_confirmed_at', type: 'TEXT' },
    { table: 'transactions', column: 'quality_grade', type: 'TEXT' },
    { table: 'transactions', column: 'payment_terms', type: "TEXT NOT NULL DEFAULT 'Before dispatch'" },
  ];
  for (const { table, column, type } of launchColumns) {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type};`);
    } catch (e) {}
  }
  // Normalize legacy payment_status values into the new payment-stage model
  try {
    db.exec("UPDATE transactions SET payment_status = 'PAYMENT_CONFIRMED' WHERE payment_status = 'ARRANGED_BETWEEN_PARTIES' AND status IN ('COMPLETED');");
  } catch (e) {}

  // Support cases (Phase 17)
  db.exec(`
  CREATE TABLE IF NOT EXISTS support_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_role TEXT NOT NULL,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('PAYMENT','TRANSPORT','PICKUP','DELIVERY','QUALITY','QUANTITY','COMMUNICATION','ACCOUNT','TECHNICAL','OTHER')),
    description TEXT NOT NULL,
    transaction_state TEXT,
    payment_reference TEXT,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','RESOLVED','CLOSED')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_support_cases_user ON support_cases(user_id);
  CREATE INDEX IF NOT EXISTS idx_support_cases_status ON support_cases(status);
  `);

  console.log('Database schema initialized at', db.databasePath || 'PostgreSQL');
}

if (require.main === module) {
  init();
}

module.exports = init;

const bcrypt = require('bcryptjs');
const db = require('./db');
const initDb = require('./init');

initDb();

function clearAll() {
  const tables = [
    'reports', 'notifications', 'reviews', 'saved_listings', 'messages', 'transactions', 'offers',
    'inquiries', 'buyer_requirements', 'crop_images', 'crop_listings', 'buyer_profiles', 'farmer_profiles', 'users'
  ];
  for (const t of tables) {
    try { db.prepare(`DELETE FROM ${t}`).run(); } catch (e) {}
  }
}

function hash(pw) { return bcrypt.hashSync(pw, 10); }

function seed() {
  clearAll();
  const DEMO_PASSWORD = 'Password123';

  // --- Admin ---
  db.prepare('INSERT INTO users (email, password_hash, role, is_demo) VALUES (?,?,?,1)')
    .run('admin@farmlink.demo', hash(DEMO_PASSWORD), 'ADMIN');

  // --- Farmers ---
  const farmers = [
    { name: 'Murugan Selvam', farm: 'Selvam Family Farm', loc: 'Thanjavur', district: 'Thanjavur', state: 'Tamil Nadu', exp: 18, crops: 'Paddy, Groundnut', verification: 'VERIFIED', phone: '9800011111' },
    { name: 'Lakshmi Devi', farm: 'Devi Organic Farms', loc: 'Salem', district: 'Salem', state: 'Tamil Nadu', exp: 9, crops: 'Tomato, Onion, Vegetables', verification: 'VERIFIED', phone: '9800011112' },
    { name: 'Ramesh Kumar', farm: 'Kumar Agro', loc: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', exp: 12, crops: 'Banana, Coconut', verification: 'PENDING_VERIFICATION', phone: '9800011113' },
    { name: 'Anitha Raj', farm: 'Raj Farms', loc: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', exp: 6, crops: 'Onion, Groundnut', verification: 'UNVERIFIED', phone: '9800011114' },
    { name: 'Suresh Babu', farm: 'Babu Paddy Fields', loc: 'Thiruvarur', district: 'Thiruvarur', state: 'Tamil Nadu', exp: 22, crops: 'Paddy', verification: 'VERIFIED', phone: '9800011115' },
    { name: 'Kavitha Priya', farm: 'Priya Green Farms', loc: 'Erode', district: 'Erode', state: 'Tamil Nadu', exp: 5, crops: 'Vegetables, Tomato', verification: 'UNVERIFIED', phone: '9800011116' },
  ];

  const farmerProfileIds = [];
  farmers.forEach((f, idx) => {
    const email = `farmer${idx + 1}@farmlink.demo`;
    const u = db.prepare('INSERT INTO users (email, password_hash, role, is_demo) VALUES (?,?,?,1)').run(email, hash(DEMO_PASSWORD), 'FARMER');
    const p = db.prepare(`
      INSERT INTO farmer_profiles (user_id, full_name, farm_name, location, district, state, experience_years, crops_grown, phone, verification_status, bio)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).run(u.lastInsertRowid, f.name, f.farm, f.loc, f.district, f.state, f.exp, f.crops, f.phone, f.verification,
      `${f.name} has been farming for ${f.exp} years near ${f.loc}, growing ${f.crops}. Focuses on high-yield and quality harvests.`);
    farmerProfileIds.push({ id: p.lastInsertRowid, userId: u.lastInsertRowid, ...f });
  });

  // --- Buyers ---
  const buyers = [
    { name: 'Vikram Traders', business: 'Vikram Wholesale Traders', type: 'WHOLESALER', loc: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', crops: 'Paddy, Groundnut', verification: 'VERIFIED', phone: '9800022221' },
    { name: 'Green Leaf Restaurant', business: 'Green Leaf Restaurant Group', type: 'RESTAURANT', loc: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', crops: 'Tomato, Onion, Vegetables', verification: 'VERIFIED', phone: '9800022222' },
    { name: 'Fresh Mart', business: 'Fresh Mart Retail', type: 'RETAILER', loc: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', crops: 'Banana, Coconut, Vegetables', verification: 'PENDING_VERIFICATION', phone: '9800022223' },
    { name: 'Sundar Food Processing', business: 'Sundar Foods Pvt Ltd', type: 'FOOD_PROCESSOR', loc: 'Trichy', district: 'Tiruchirappalli', state: 'Tamil Nadu', crops: 'Paddy, Onion', verification: 'UNVERIFIED', phone: '9800022224' },
  ];

  const buyerProfileIds = [];
  buyers.forEach((b, idx) => {
    const email = `buyer${idx + 1}@farmlink.demo`;
    const u = db.prepare('INSERT INTO users (email, password_hash, role, is_demo) VALUES (?,?,?,1)').run(email, hash(DEMO_PASSWORD), 'BUYER');
    const p = db.prepare(`
      INSERT INTO buyer_profiles (user_id, full_name, business_name, buyer_type, location, district, state, crops_usually_purchased, phone, verification_status, bio)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).run(u.lastInsertRowid, b.name, b.business, b.type, b.loc, b.district, b.state, b.crops, b.phone, b.verification,
      `${b.business} regularly sources ${b.crops} for wholesale and retail operations in ${b.loc}.`);
    buyerProfileIds.push({ id: p.lastInsertRowid, userId: u.lastInsertRowid, ...b });
  });

  // --- Crop Listings ---
  const listingsData = [
    { farmerIdx: 0, crop: 'Paddy', category: 'Grains', qty: 50, unit: 'quintal', grade: 'Grade A', price: 2400, priceUnit: 'per quintal', method: 'Conventional', cert: null, harvest: '2026-09-28', avail: '2026-09-30', desc: 'Freshly harvested paddy, well dried and stored in dry warehouse. Ideal for rice mills.' },
    { farmerIdx: 0, crop: 'Groundnut', category: 'Oilseeds', qty: 15, unit: 'quintal', grade: 'Grade A', price: 5800, priceUnit: 'per quintal', method: 'Organic', cert: 'Jaivik Bharat Participatory', harvest: '2026-10-05', avail: '2026-10-07', desc: 'High-oil-content organic groundnut, sun-dried and cleaned.' },
    { farmerIdx: 1, crop: 'Tomato', category: 'Vegetables', qty: 8, unit: 'quintal', grade: 'Grade A', price: 1400, priceUnit: 'per quintal', method: 'Organic', cert: 'PGS Organic Certified', harvest: '2026-09-24', avail: '2026-09-25', desc: 'Vine-ripened organic tomatoes, firm texture, ideal for retail and restaurant supply.' },
    { farmerIdx: 1, crop: 'Onion', category: 'Vegetables', qty: 20, unit: 'quintal', grade: 'Grade B', price: 1650, priceUnit: 'per quintal', method: 'Conventional', cert: null, harvest: '2026-09-20', avail: '2026-09-22', desc: 'Medium-sized onions, excellent shelf storage life.' },
    { farmerIdx: 2, crop: 'Banana', category: 'Fruits', qty: 30, unit: 'quintal', grade: 'Grade A', price: 1300, priceUnit: 'per quintal', method: 'Natural', cert: null, harvest: '2026-09-26', avail: '2026-09-27', desc: 'Robusta bananas, uniform size, harvested ready for distribution.' },
    { farmerIdx: 2, crop: 'Coconut', category: 'Fruits', qty: 2000, unit: 'piece', grade: 'Grade A', price: 12, priceUnit: 'per piece', method: 'Natural', cert: null, harvest: '2026-10-01', avail: '2026-10-02', desc: 'Mature coconuts, high copra content and sweet water.' },
    { farmerIdx: 3, crop: 'Onion', category: 'Vegetables', qty: 12, unit: 'quintal', grade: 'Grade A', price: 1750, priceUnit: 'per quintal', method: 'Conventional', cert: null, harvest: '2026-09-29', avail: '2026-09-30', desc: 'Premium quality onions from Madurai region with minimal moisture loss.' },
    { farmerIdx: 3, crop: 'Groundnut', category: 'Oilseeds', qty: 10, unit: 'quintal', grade: 'Grade B', price: 5400, priceUnit: 'per quintal', method: 'Conventional', cert: null, harvest: '2026-10-10', avail: '2026-10-12', desc: 'Good quality groundnut suitable for crushing and oil extraction.' },
    { farmerIdx: 4, crop: 'Paddy', category: 'Grains', qty: 75, unit: 'quintal', grade: 'Grade A', price: 2350, priceUnit: 'per quintal', method: 'Conventional', cert: null, harvest: '2026-09-22', avail: '2026-09-23', desc: 'Large volume paddy from Thiruvarur delta region, moisture under 14%.' },
    { farmerIdx: 5, crop: 'Tomato', category: 'Vegetables', qty: 5, unit: 'quintal', grade: 'Grade A', price: 1350, priceUnit: 'per quintal', method: 'Natural', cert: null, harvest: '2026-09-25', avail: '2026-09-26', desc: 'Small-batch tomatoes grown with zero synthetic pesticides.' },
    { farmerIdx: 5, crop: 'Vegetables (Mixed)', category: 'Vegetables', qty: 6, unit: 'quintal', grade: 'Grade A', price: 1700, priceUnit: 'per quintal', method: 'Natural', cert: null, harvest: '2026-09-24', avail: '2026-09-25', desc: 'Mixed seasonal harvest: brinjal, beans, and fresh greens.' },
  ];

  const listingIds = [];
  listingsData.forEach((l) => {
    const farmer = farmerProfileIds[l.farmerIdx];
    const info = db.prepare(`
      INSERT INTO crop_listings (farmer_id, crop_name, category, quantity, unit, quality_grade, expected_price, price_unit, location, district, state, farming_method, certifications, harvest_date, available_from_date, description, is_demo)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)
    `).run(farmer.id, l.crop, l.category, l.qty, l.unit, l.grade, l.price, l.priceUnit, farmer.loc, farmer.district, farmer.state, l.method, l.cert, l.harvest, l.avail, l.desc);
    listingIds.push(info.lastInsertRowid);
  });

  // --- Buyer Requirements ---
  const requirementsData = [
    { buyerIdx: 0, crop: 'Paddy', category: 'Grains', qty: 40, unit: 'quintal', grade: 'Grade A', loc: 'Within 100 km of Chennai', state: 'Tamil Nadu', price: 2500, req: '2026-10-15', desc: 'Need bulk paddy supply for wholesale distribution, consistent grain quality preferred.' },
    { buyerIdx: 1, crop: 'Tomato', category: 'Vegetables', qty: 10, unit: 'quintal', grade: 'Grade A', loc: 'Bengaluru / Salem region', state: 'Karnataka', price: 1500, req: '2026-09-30', desc: 'Need 10 quintals of Grade A tomatoes for restaurant chain kitchen supply.' },
    { buyerIdx: 2, crop: 'Banana', category: 'Fruits', qty: 25, unit: 'quintal', grade: 'Grade A', loc: 'Chennai', state: 'Tamil Nadu', price: 1400, req: '2026-10-05', desc: 'Regular weekly supply of fresh Cavendish or Robusta bananas.' },
    { buyerIdx: 3, crop: 'Onion', category: 'Vegetables', qty: 15, unit: 'quintal', grade: 'Grade A', loc: 'Trichy region', state: 'Tamil Nadu', price: 1800, req: '2026-10-01', desc: 'Looking for onion suppliers near Trichy for food processing unit.' },
  ];

  const reqIds = [];
  requirementsData.forEach((r) => {
    const buyer = buyerProfileIds[r.buyerIdx];
    const info = db.prepare(`
      INSERT INTO buyer_requirements (buyer_id, crop_name, category, quantity, unit, quality_grade, preferred_location, state, max_price, price_unit, required_by_date, description, is_demo)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)
    `).run(buyer.id, r.crop, r.category, r.qty, r.unit, r.grade, r.loc, r.state, r.price, 'per quintal', r.req, r.desc);
    reqIds.push(info.lastInsertRowid);
  });

  // --- Sample Inquiries, Structured Offers & Transactions (Lifecycle) ---
  // 1. Completed Trade (for Recent Trades demonstration on Farmer 1 & Buyer 1 profile)
  const firstListing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listingIds[0]);
  const firstFarmer = farmerProfileIds[0];
  const firstBuyer = buyerProfileIds[0];

  const inq1 = db.prepare(`
    INSERT INTO inquiries (listing_id, buyer_id, farmer_id, initiated_by, message, required_quantity, preferred_date, offer_price, status)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(firstListing.id, firstBuyer.id, firstFarmer.id, 'BUYER',
    'Hello Murugan, we are interested in procurement for 30 quintals of Paddy.', 30, '2026-09-15', 2350, 'COMPLETED');
  const inq1Id = inq1.lastInsertRowid;

  db.prepare('INSERT INTO messages (inquiry_id, sender_user_id, body) VALUES (?,?,?)')
    .run(inq1Id, firstBuyer.userId, 'Hello Murugan, we are interested in procurement for 30 quintals of Paddy.');
  db.prepare('INSERT INTO messages (inquiry_id, sender_user_id, body) VALUES (?,?,?)')
    .run(inq1Id, firstFarmer.userId, 'Vanakkam! Yes, Paddy is ready for dispatch from our Thanjavur storehouse.');

  // Structured offer accepted
  const offer1 = db.prepare(`
    INSERT INTO offers (inquiry_id, sender_user_id, receiver_user_id, quantity, unit, offered_price, price_unit, delivery_date, notes, status)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(inq1Id, firstBuyer.userId, firstFarmer.userId, 30, 'quintal', 2380, 'per quintal', '2026-09-18', 'Pick-up via our own logistics truck.', 'ACCEPTED');
  const offer1Id = offer1.lastInsertRowid;

  // Completed Transaction
  const txn1 = db.prepare(`
    INSERT INTO transactions (inquiry_id, offer_id, farmer_id, buyer_id, crop_name, quantity, unit, agreed_price, price_unit, total_amount, pickup_location, delivery_location, expected_delivery_date, transport_status, status, payment_status, notes, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'2026-09-18 14:30:00')
  `).run(inq1Id, offer1Id, firstFarmer.id, firstBuyer.id, 'Paddy', 30, 'quintal', 2380, 'per quintal', 71400, 'Thanjavur Storehouse', 'Chennai Wholesale Depot', '2026-09-18', 'COMPLETED', 'COMPLETED', 'ARRANGED_BETWEEN_PARTIES', '30 quintals received in top condition.');
  const txn1Id = txn1.lastInsertRowid;

  // Review for completed trade
  db.prepare(`
    INSERT INTO reviews (inquiry_id, transaction_id, reviewer_user_id, reviewee_user_id, rating, review_text, created_at)
    VALUES (?,?,?,?,?,?,'2026-09-19 10:00:00')
  `).run(inq1Id, txn1Id, firstBuyer.userId, firstFarmer.userId, 5, 'High quality grain with proper moisture level. Excellent dealing with Murugan.');

  db.prepare(`
    INSERT INTO reviews (inquiry_id, transaction_id, reviewer_user_id, reviewee_user_id, rating, review_text, created_at)
    VALUES (?,?,?,?,?,?,'2026-09-19 11:30:00')
  `).run(inq1Id, txn1Id, firstFarmer.userId, firstBuyer.userId, 5, 'Prompt vehicle pickup and straightforward settlement. Great buyer!');

  // 2. Ongoing Negotiation (Active Offer)
  const secondListing = db.prepare('SELECT * FROM crop_listings WHERE id = ?').get(listingIds[2]); // Tomato
  const secondFarmer = farmerProfileIds[1]; // Lakshmi Devi
  const secondBuyer = buyerProfileIds[1]; // Green Leaf Restaurant

  const inq2 = db.prepare(`
    INSERT INTO inquiries (listing_id, buyer_id, farmer_id, initiated_by, message, required_quantity, preferred_date, offer_price, status)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(secondListing.id, secondBuyer.id, secondFarmer.id, 'BUYER',
    'We need 5 quintals of organic tomatoes weekly for our restaurant kitchen.', 5, '2026-10-02', 1350, 'RESPONDED');
  const inq2Id = inq2.lastInsertRowid;

  db.prepare('INSERT INTO messages (inquiry_id, sender_user_id, body) VALUES (?,?,?)')
    .run(inq2Id, secondBuyer.userId, 'We need 5 quintals of organic tomatoes weekly for our restaurant kitchen.');
  db.prepare('INSERT INTO messages (inquiry_id, sender_user_id, body) VALUES (?,?,?)')
    .run(inq2Id, secondFarmer.userId, 'Hi! Our organic harvest is ready every Tuesday and Friday morning.');

  // Ongoing offer
  db.prepare(`
    INSERT INTO offers (inquiry_id, sender_user_id, receiver_user_id, quantity, unit, offered_price, price_unit, delivery_date, notes, status)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(inq2Id, secondBuyer.userId, secondFarmer.userId, 5, 'quintal', 1350, 'per quintal', '2026-10-05', 'Direct farm pickup arranged.', 'OFFERED');

  console.log('Seed complete with full marketplace lifecycle data.');
  console.log('Demo accounts (password for all: ' + DEMO_PASSWORD + '):');
  console.log('  Admin:  admin@farmlink.demo');
  farmers.forEach((f, i) => console.log(`  Farmer: farmer${i + 1}@farmlink.demo  (${f.name})`));
  buyers.forEach((b, i) => console.log(`  Buyer:  buyer${i + 1}@farmlink.demo  (${b.name})`));
}

seed();



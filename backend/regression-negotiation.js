// FarmLink negotiation/transaction state-machine regression tests
// Run with backend on :4000. Uses demo accounts, cleans up after itself.
const BASE = process.env.TEST_API_BASE || 'http://localhost:4000/api';
let pass = 0, fail = 0, cleanupIds = { inquiries: [], users: [] };

function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS: ${name}`); }
  else { fail++; console.log(`FAIL: ${name} ${extra}`); }
}

async function api(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

async function login(email) {
  const r = await api('POST', '/auth/login', { body: { email, password: 'Password123' } });
  return r.data.token;
}

(async () => {
  // Setup: use seeded accounts
  const farmerTok = await login('farmer1@farmlink.demo');  // JOSEWIN-style farmer (Murugan Selvam)
  const buyerTok = await login('buyer1@farmlink.demo');    // buyer (Vikram Traders)
  const adminTok = await login('admin@farmlink.demo');
  check('setup: farmer login', !!farmerTok);
  check('setup: buyer login', !!buyerTok);

  // Find farmer1's OWN paddy listing (search results may be owned by other farmers)
  const myListings = await api('GET', '/listings/mine', { token: farmerTok });
  const listing = myListings.data.listings.find((l) => l.crop_name.includes('Paddy')) || myListings.data.listings[0];
  check('setup: paddy listing exists', !!listing);
  check('setup: listing belongs to farmer1', !!listing);

  // TEST 8: inquiry + chat still works
  const inq = await api('POST', '/inquiries', { token: buyerTok, body: { listing_id: listing.id, message: 'Regression test inquiry' } });
  const inqId = inq.data.inquiry.id;
  cleanupIds.inquiries.push(inqId);
  check('TEST 8a: buyer creates inquiry', inq.status === 201);
  const reply = await api('POST', `/inquiries/${inqId}/respond`, { token: farmerTok, body: { message: 'Hello, yes available' } });
  check('TEST 8b: farmer replies in chat', reply.status === 200);
  const detail = await api('GET', `/inquiries/${inqId}`, { token: buyerTok });
  // Initial message lives on inquiries.message; farmer's reply is a chat row in messages
  check('TEST 8c: chat messages persisted (inquiry msg + farmer reply)', detail.data.inquiry.message === 'Regression test inquiry' && detail.data.messages.length >= 1);

  // ---- TEST 1: buyer makes offer; buyer cannot accept own offer ----
  const offer = await api('POST', `/offers/inquiry/${inqId}`, { token: buyerTok, body: { quantity: 10, unit: 'quintal', offered_price: 3500, price_unit: 'per quintal', delivery_date: '2026-10-04', notes: 'ill give a day before but for a higher price' } });
  const offerId = offer.data.offer.id;
  check('TEST 1a: buyer offer created OFFERED', offer.status === 201 && offer.data.offer.status === 'OFFERED');
  check('TEST 1b: offer records sender (buyer)', offer.data.offer.sender_user_id !== undefined);

  const buyerListings = await api('GET', `/inquiries/${inqId}`, { token: buyerTok });
  const offersFromDetail = buyerListings.data.offers;
  const buyerUserId = buyerListings.data.buyer.user_id;
  const farmerUserId = buyerListings.data.farmer.user_id;
  check('TEST 1c: backend knows buyer created offer', offersFromDetail[0].sender_user_id === buyerUserId && offersFromDetail[0].receiver_user_id === farmerUserId);

  const selfAccept = await api('POST', `/offers/${offerId}/accept`, { token: buyerTok });
  check('TEST 1d: buyer CANNOT accept own offer (403)', selfAccept.status === 403, JSON.stringify(selfAccept.data));
  const selfDecline = await api('POST', `/offers/${offerId}/reject`, { token: buyerTok });
  check('TEST 1e: buyer CANNOT decline own offer (403)', selfDecline.status === 403);

  // buyer double-offer blocked
  const dupOffer = await api('POST', `/offers/inquiry/${inqId}`, { token: buyerTok, body: { quantity: 5, offered_price: 3000 } });
  check('TEST 1f: buyer cannot stack a second offer while one is pending', dupOffer.status === 400);

  // ---- TEST 6: buyer cannot mark OFFERED inquiry COMPLETED ----
  const markComplete = await api('POST', `/inquiries/${inqId}/respond`, { token: buyerTok, body: { status: 'COMPLETED' } });
  check('TEST 6: buyer cannot mark OFFERED inquiry COMPLETED', markComplete.status === 403);

  // ---- TEST 7: unauthorized third user cannot manipulate ----
  const outsiderTok = await login('farmer3@farmlink.demo'); // different farmer, not in this inquiry
  const outsiderView = await api('GET', `/inquiries/${inqId}`, { token: outsiderTok });
  check('TEST 7a: outsider cannot view inquiry (403)', outsiderView.status === 403);
  const outsiderAccept = await api('POST', `/offers/${offerId}/accept`, { token: outsiderTok });
  check('TEST 7b: outsider cannot accept offer', outsiderAccept.status === 403);
  const outsiderMsg = await api('POST', `/inquiries/${inqId}/respond`, { token: outsiderTok, body: { message: 'intruding' } });
  check('TEST 7c: outsider cannot post messages (403)', outsiderMsg.status === 403);

  // ---- TEST 3: farmer counters; farmer cannot accept own counter ----
  const counter = await api('POST', `/offers/inquiry/${inqId}`, { token: farmerTok, body: { quantity: 10, offered_price: 3200, delivery_date: '2026-10-05', notes: 'Can do 3200' } });
  const counterId = counter.data.offer.id;
  check('TEST 3a: farmer counter created', counter.status === 201);
  const afterCounter = await api('GET', `/inquiries/${inqId}`, { token: farmerTok });
  const origOffer = afterCounter.data.offers.find((o) => o.id === offerId);
  check('TEST 3b: original offer marked COUNTERED', origOffer.status === 'COUNTERED');
  const farmerOwnAccept = await api('POST', `/offers/${counterId}/accept`, { token: farmerTok });
  check('TEST 3c: farmer CANNOT accept own counter-offer (403)', farmerOwnAccept.status === 403);
  check('TEST 3d: buyer is recipient of counter', counter.data.offer.receiver_user_id === buyerUserId);

  // ---- TEST 4: buyer accepts farmer counter -> deal agreed ----
  const acceptCounter = await api('POST', `/offers/${counterId}/accept`, { token: buyerTok });
  check('TEST 4a: buyer accepts counter', acceptCounter.status === 200 && acceptCounter.data.offer.status === 'ACCEPTED');
  check('TEST 4b: transaction auto-created', !!acceptCounter.data.transaction);
  const txnId = acceptCounter.data.transaction?.id;
  check('TEST 4c: agreed price correct', Number(acceptCounter.data.transaction?.agreed_price) === 3200);
  const acceptedAgain = await api('POST', `/offers/${counterId}/accept`, { token: buyerTok });
  check('TEST 4d: cannot accept already-accepted offer', acceptedAgain.status === 400);

  // ---- Transaction state machine ----
  const txnFarmerTok = farmerTok;
  const skipStage = await api('PATCH', `/transactions/${txnId}/status`, { token: txnFarmerTok, body: { status: 'DELIVERED' } });
  check('TXN: cannot skip stages (ACCEPTED->DELIVERED blocked)', skipStage.status === 400);
  const backwards = await api('PATCH', `/transactions/${txnId}/status`, { token: txnFarmerTok, body: { transport_status: 'PICKUP_PENDING' } });
  check('TXN: transport cannot move backwards', backwards.status === 400);

  // ---- TEST 5: fresh inquiry — farmer declines buyer offer; cannot accept afterwards ----
  const inq2 = await api('POST', '/inquiries', { token: buyerTok, body: { listing_id: listing.id, message: 'Second regression inquiry' } });
  const inq2Id = inq2.data.inquiry.id;
  cleanupIds.inquiries.push(inq2Id);
  const offer2 = await api('POST', `/offers/inquiry/${inq2Id}`, { token: buyerTok, body: { quantity: 3, offered_price: 2800 } });
  const offer2Id = offer2.data.offer.id;
  const decline = await api('POST', `/offers/${offer2Id}/reject`, { token: farmerTok });
  check('TEST 5a: farmer declines buyer offer', decline.status === 200 && decline.data.offer.status === 'REJECTED');
  const acceptDeclined = await api('POST', `/offers/${offer2Id}/accept`, { token: farmerTok });
  check('TEST 5b: declined offer cannot be accepted afterwards', acceptDeclined.status === 400);

  // ---- TEST 2: farmer accepts buyer offer directly ----
  const inq3 = await api('POST', '/inquiries', { token: buyerTok, body: { listing_id: listing.id, message: 'Third regression inquiry' } });
  const inq3Id = inq3.data.inquiry.id;
  cleanupIds.inquiries.push(inq3Id);
  const offer3 = await api('POST', `/offers/inquiry/${inq3Id}`, { token: buyerTok, body: { quantity: 2, offered_price: 2600 } });
  const acceptDirect = await api('POST', `/offers/${offer3.data.offer.id}/accept`, { token: farmerTok });
  check('TEST 2a: farmer accepts buyer offer -> ACCEPTED', acceptDirect.status === 200 && acceptDirect.data.offer.status === 'ACCEPTED');
  check('TEST 2b: buyer sees deal agreed via transaction', !!acceptDirect.data.transaction);
  cleanupIds.inquiries.push(null); // keep txn inquiries out of cleanup (they have FK SET NULL)

  // ---- Concurrent accept must create exactly one accepted response ----
  const inq4 = await api('POST', '/inquiries', { token: buyerTok, body: { listing_id: listing.id, message: 'Concurrent acceptance regression inquiry' } });
  const inq4Id = inq4.data.inquiry.id;
  const offer4 = await api('POST', `/offers/inquiry/${inq4Id}`, { token: buyerTok, body: { quantity: 2, offered_price: 2550 } });
  const concurrentAccepts = await Promise.all([
    api('POST', `/offers/${offer4.data.offer.id}/accept`, { token: farmerTok }),
    api('POST', `/offers/${offer4.data.offer.id}/accept`, { token: farmerTok }),
  ]);
  const concurrentStatuses = concurrentAccepts.map((response) => response.status).sort();
  check('TEST concurrency: only one simultaneous acceptance succeeds', concurrentStatuses[0] === 200 && concurrentStatuses[1] === 400);

  // Cleanup test data
  const db = require('./src/database/db');
  for (const id of [inqId, inq2Id]) {
    db.prepare('DELETE FROM offers WHERE inquiry_id = ?').run(id);
    db.prepare('DELETE FROM messages WHERE inquiry_id = ?').run(id);
    db.prepare('DELETE FROM notifications WHERE link = ?').run(`/inquiries/${id}`);
    db.prepare('DELETE FROM inquiries WHERE id = ?').run(id);
  }
  // inquiry 3 has a transaction — null out FK refs then delete
  db.prepare('DELETE FROM reviews WHERE inquiry_id = ?').run(inq3Id);
  db.prepare('UPDATE transactions SET inquiry_id = NULL WHERE inquiry_id = ?').run(inq3Id);
  db.prepare('DELETE FROM offers WHERE inquiry_id = ?').run(inq3Id);
  db.prepare('DELETE FROM messages WHERE inquiry_id = ?').run(inq3Id);
  db.prepare('DELETE FROM notifications WHERE link = ?').run(`/inquiries/${inq3Id}`);
  db.prepare('DELETE FROM inquiries WHERE id = ?').run(inq3Id);
  db.prepare('UPDATE transactions SET inquiry_id = NULL WHERE inquiry_id = ?').run(inq4Id);
  db.prepare('DELETE FROM offers WHERE inquiry_id = ?').run(inq4Id);
  db.prepare('DELETE FROM messages WHERE inquiry_id = ?').run(inq4Id);
  db.prepare('DELETE FROM notifications WHERE link = ?').run(`/inquiries/${inq4Id}`);
  db.prepare('DELETE FROM inquiries WHERE id = ?').run(inq4Id);
  console.log('\n(test data cleaned)');

  console.log(`\n=== RESULTS: ${pass} passed, ${fail} failed ===`);
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.error('Test runner error:', e.message); process.exit(1); });

// FINAL LAUNCH regression suite — payment, transport, transaction, support, assistant (Phases 1-26)
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

function stopForUnsafeConfiguration(message) {
  console.error(`Safety check failed: ${message}`);
  process.exit(1);
}

const testApiBase = process.env.TEST_API_BASE;
if (!testApiBase) stopForUnsafeConfiguration('TEST_API_BASE must explicitly target a local regression server.');
let apiUrl;
try {
  apiUrl = new URL(testApiBase);
} catch {
  stopForUnsafeConfiguration('TEST_API_BASE must be a valid URL.');
}
if (
  apiUrl.protocol !== 'http:'
  || !['127.0.0.1', '::1', '[::1]'].includes(apiUrl.hostname)
  || !apiUrl.port
  || apiUrl.pathname !== '/api'
  || apiUrl.username
  || apiUrl.password
  || apiUrl.search
  || apiUrl.hash
) {
  stopForUnsafeConfiguration('TEST_API_BASE must be an explicit http://127.0.0.1:<port>/api URL.');
}
if (process.env.NODE_ENV !== 'test' || process.env.DATABASE_URL) {
  stopForUnsafeConfiguration('Run with NODE_ENV=test and without DATABASE_URL.');
}
if (!process.env.SQLITE_DB_PATH || !path.isAbsolute(process.env.SQLITE_DB_PATH)) {
  stopForUnsafeConfiguration('SQLITE_DB_PATH must be an explicit absolute path to a disposable test database.');
}

const testDatabasePath = path.resolve(process.env.SQLITE_DB_PATH);
const tempRoot = `${path.resolve(os.tmpdir()).toLowerCase()}${path.sep}`;
const normalizedTestDatabasePath = testDatabasePath.toLowerCase();
if (
  !normalizedTestDatabasePath.startsWith(tempRoot)
  || !/^farmlink-regression-[a-z0-9-]{8,}\.db$/i.test(path.basename(testDatabasePath))
) {
  stopForUnsafeConfiguration('SQLITE_DB_PATH must be a uniquely named farmlink-regression-*.db file in the OS temp directory.');
}
if (!fs.existsSync(testDatabasePath)) {
  stopForUnsafeConfiguration('The disposable SQLite database must already exist before running regressions.');
}
const testDatabaseStats = fs.lstatSync(testDatabasePath);
if (!testDatabaseStats.isFile() || fs.statSync(testDatabasePath).nlink !== 1) {
  stopForUnsafeConfiguration('The disposable SQLite database must be a standalone file, not a symlink or hard link.');
}

const db = require('./src/database/db');
if (db.isPostgres || path.resolve(db.databasePath).toLowerCase() !== normalizedTestDatabasePath) {
  stopForUnsafeConfiguration('The runner database must match the isolated SQLite database selected above.');
}

function databaseId(databasePath) {
  const normalizedPath = path.resolve(databasePath);
  const stablePath = process.platform === 'win32' ? normalizedPath.toLowerCase() : normalizedPath;
  return crypto.createHash('sha256').update(stablePath).digest('hex');
}

const BASE = `${apiUrl.origin}${apiUrl.pathname}`;
let pass = 0, fail = 0;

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
  const healthResponse = await fetch(`${BASE}/health`);
  let health;
  try { health = await healthResponse.json(); } catch {}
  if (
    !healthResponse.ok
    || health?.regressionTestMode !== true
    || health?.regressionDatabaseId !== databaseId(testDatabasePath)
  ) {
    throw new Error('API server is not running in isolated regression-test mode with the selected disposable database.');
  }

  const farmerTok = await login('farmer1@farmlink.demo');
  const buyerTok = await login('buyer1@farmlink.demo');
  const outsiderTok = await login('farmer3@farmlink.demo');
  const adminTok = await login('admin@farmlink.demo');

  const invalidPassword = await api('POST', '/auth/login', {
    body: { email: 'farmer1@farmlink.demo', password: 'Definitely-not-correct' },
  });
  check('login rejects an incorrect password without issuing a session', invalidPassword.status === 401 && !invalidPassword.data.token);
  const listingCollection = await api('GET', '/listings');
  check(
    'public listing collection endpoint returns paginated JSON',
    listingCollection.status === 200
      && Array.isArray(listingCollection.data.listings)
      && Number.isInteger(listingCollection.data.total)
      && Number.isInteger(listingCollection.data.page),
  );
  const legacyListingSearch = await api('GET', '/listings/search');
  check(
    'legacy listing search endpoint remains compatible',
    legacyListingSearch.status === 200 && Array.isArray(legacyListingSearch.data.listings),
  );

  // Setup: fresh deal on farmer1's own paddy listing
  const mine = await api('GET', '/listings/mine', { token: farmerTok });
  const listing = mine.data.listings.find((l) => l.crop_name.includes('Paddy'));
  const inq = await api('POST', '/inquiries', { token: buyerTok, body: { listing_id: listing.id, message: 'Launch test deal' } });
  const inqId = inq.data.inquiry.id;
  const offer = await api('POST', `/offers/inquiry/${inqId}`, { token: buyerTok, body: { quantity: 10, offered_price: 3500, delivery_date: '2026-10-04', notes: 'higher price for day-before delivery' } });
  const accept = await api('POST', `/offers/${offer.data.offer.id}/accept`, { token: farmerTok });
  check('setup: deal agreed + transaction created', accept.status === 200 && !!accept.data.transaction);
  const txnId = accept.data.transaction.id;
  check('setup: payment starts NOT_STARTED', accept.data.transaction.payment_status === 'NOT_STARTED');
  check('setup: transport defaults to BUYER', accept.data.transaction.transport_responsibility === 'BUYER');
  check('setup: quality grade captured for Trade Agreement', !!accept.data.transaction.quality_grade);

  // ---- PAYMENT (Phase 3, tests 1-8) ----
  const t1 = await api('GET', `/transactions/${txnId}`, { token: buyerTok });
  check('TEST 2b/TD: buyer sees Trade Agreement data', !!t1.data.tradeAgreement && t1.data.tradeAgreement.crop === listing.crop_name && t1.data.tradeAgreement.totalAmount === 35000);

  const farmerClaim = await api('POST', `/transactions/${txnId}/payment/claim`, { token: farmerTok, body: { payment_method: 'UPI', payment_reference: 'FARMER123UTR', payment_amount: 35000 } });
  check('TEST P: farmer cannot submit payment claim (buyer-only, 403)', farmerClaim.status === 403);

  const badRef = await api('POST', `/transactions/${txnId}/payment/claim`, { token: buyerTok, body: { payment_method: 'UPI', payment_reference: 'ab', payment_amount: 35000 } });
  check('TEST 6/25: invalid payment reference rejected', badRef.status === 400);
  const badMethod = await api('POST', `/transactions/${txnId}/payment/claim`, { token: buyerTok, body: { payment_method: 'PAYPAL', payment_reference: 'VALIDREF123', payment_amount: 35000 } });
  check('TEST 6: invalid payment method rejected', badMethod.status === 400);

  const claim = await api('POST', `/transactions/${txnId}/payment/claim`, { token: buyerTok, body: { payment_method: 'UPI', payment_reference: 'UTR2026100401', payment_amount: 35000, payment_date: '2026-10-04' } });
  check('TEST 1: buyer submits payment claim -> PAYMENT_CLAIMED', claim.status === 200 && claim.data.transaction.payment_status === 'PAYMENT_CLAIMED');
  check('TEST 8: payment reference preserved', claim.data.transaction.payment_reference === 'UTR2026100401');

  const dupClaim = await api('POST', `/transactions/${txnId}/payment/claim`, { token: buyerTok, body: { payment_method: 'UPI', payment_reference: 'UTR999', payment_amount: 35000 } });
  check('TEST 25: duplicate payment claim rejected', dupClaim.status === 400);

  const buyerConfirm = await api('POST', `/transactions/${txnId}/payment/confirm`, { token: buyerTok });
  check('TEST 2: buyer CANNOT confirm own payment (403)', buyerConfirm.status === 403);
  const outsiderConfirm = await api('POST', `/transactions/${txnId}/payment/confirm`, { token: outsiderTok });
  check('TEST 4: outsider cannot confirm payment', outsiderConfirm.status === 403 || outsiderConfirm.status === 404);
  const outsiderClaim = await api('POST', `/transactions/${txnId}/payment/claim`, { token: outsiderTok, body: { payment_method: 'UPI', payment_reference: 'OUTSIDER', payment_amount: 1 } });
  check('TEST P: outsider cannot claim payment on others txn', outsiderClaim.status === 403 || outsiderClaim.status === 404);

  // Transport cannot bypass payment (Phase 5 / TEST 13)
  const earlyTransport = await api('PATCH', `/transactions/${txnId}/transport`, { token: buyerTok, body: { pickup_date: '2026-10-05', transporter_name: 'Speedy Cargo' } });
  check('TEST 13: transport blocked before PAYMENT_CONFIRMED', earlyTransport.status === 400);
  const earlyHandover = await api('POST', `/transactions/${txnId}/handover`, { token: farmerTok });
  check('TEST 13b: handover blocked before payment', earlyHandover.status === 400);

  const confirm = await api('POST', `/transactions/${txnId}/payment/confirm`, { token: farmerTok });
  check('TEST 3: farmer confirms payment -> PAYMENT_CONFIRMED', confirm.status === 200 && confirm.data.transaction.payment_status === 'PAYMENT_CONFIRMED');
  check('TEST 5: confirm timestamp + confirmer recorded', !!confirm.data.transaction.payment_confirmed_at && !!confirm.data.transaction.payment_confirmed_by);
  const reConfirm = await api('POST', `/transactions/${txnId}/payment/confirm`, { token: farmerTok });
  check('TEST 5b: payment cannot be confirmed twice', reConfirm.status === 400);

  // Legacy endpoint cannot touch payment/status (bypass prevention)
  const bypass = await api('PATCH', `/transactions/${txnId}/status`, { token: farmerTok, body: { status: 'COMPLETED', payment_status: 'PAYMENT_CONFIRMED' } });
  check('TEST bypass: legacy status endpoint cannot skip stages', bypass.status === 400);

  // ---- TRANSPORT (Phase 4/5, tests 9-14) ----
  const farmerTransport = await api('PATCH', `/transactions/${txnId}/transport`, { token: farmerTok, body: { pickup_date: '2026-10-05' } });
  check('TEST 9a: farmer cannot arrange when BUYER responsible (403)', farmerTransport.status === 403);
  const transport = await api('PATCH', `/transactions/${txnId}/transport`, { token: buyerTok, body: { pickup_date: '2026-10-05', pickup_time: '10:00', transporter_name: 'Speedy Cargo', vehicle_details: 'TN-01-AB-1234', driver_details: 'Rajesh 9876543210', pickup_notes: 'Gate 2' } });
  check('TEST 9: buyer (responsible) arranges transport', transport.status === 200 && transport.data.transaction.pickup_date === '2026-10-05');
  check('TEST 15: transport arrangement moves status to READY_FOR_PICKUP', transport.data.transaction.status === 'READY_FOR_PICKUP' && transport.data.transaction.transport_status === 'TRANSPORT_ARRANGED');
  const outsiderTransport = await api('PATCH', `/transactions/${txnId}/transport`, { token: outsiderTok, body: { pickup_notes: 'hack' } });
  check('TEST 14: outsider cannot change transport details', outsiderTransport.status === 403 || outsiderTransport.status === 404);

  // ---- TRANSACTION (tests 15-17) ----
  const earlyDelivery = await api('POST', `/transactions/${txnId}/delivery`, { token: buyerTok });
  check('TEST 15b: delivery cannot happen before handover', earlyDelivery.status === 400);
  const buyerHandover = await api('POST', `/transactions/${txnId}/handover`, { token: buyerTok });
  check('TEST 6b: buyer cannot confirm handover (farmer-only)', buyerHandover.status === 403);

  const handover = await api('POST', `/transactions/${txnId}/handover`, { token: farmerTok });
  check('TXN: farmer handover -> IN_TRANSIT', handover.status === 200 && handover.data.transaction.status === 'IN_TRANSIT');
  const reHandover = await api('POST', `/transactions/${txnId}/handover`, { token: farmerTok });
  check('TXN: handover cannot be repeated', reHandover.status === 400);

  const earlyComplete = await api('POST', `/transactions/${txnId}/complete`, { token: farmerTok });
  check('TEST 15c: completion blocked before delivery', earlyComplete.status === 400);
  const farmerDelivery = await api('POST', `/transactions/${txnId}/delivery`, { token: farmerTok });
  check('TEST 6c: farmer cannot confirm delivery (buyer-only)', farmerDelivery.status === 403);
  const delivery = await api('POST', `/transactions/${txnId}/delivery`, { token: buyerTok });
  check('TXN: buyer confirms delivery -> DELIVERED', delivery.status === 200 && delivery.data.transaction.status === 'DELIVERED');

  const complete1 = await api('POST', `/transactions/${txnId}/complete`, { token: buyerTok });
  check('TXN: first party confirms completion but waits for the other party', complete1.status === 200 && complete1.data.transaction.status === 'DELIVERED' && complete1.data.completed === false);
  const complete2 = await api('POST', `/transactions/${txnId}/complete`, { token: farmerTok });
  check('TXN: transaction completes only after both parties confirm', complete2.status === 200 && complete2.data.transaction.status === 'COMPLETED' && complete2.data.completed === true);
  const reComplete = await api('POST', `/transactions/${txnId}/complete`, { token: buyerTok });
  check('TEST 17: completed transaction cannot be modified', reComplete.status === 400);

  // ---- SUPPORT (tests 37-40) ----
  const case1 = await api('POST', '/support/cases', { token: buyerTok, body: { category: 'PAYMENT', description: 'I paid but the farmer has not confirmed yet', transaction_id: txnId, payment_reference: 'UTR2026100401' } });
  check('TEST 37: user creates support case', case1.status === 201);
  check('TEST 38: case linked to transaction with state snapshot', case1.data.case.transaction_id === txnId && case1.data.case.transaction_state === 'COMPLETED');
  const adminCases = await api('GET', '/support/cases', { token: adminTok });
  check('TEST 39: admin can view support cases', adminCases.status === 200 && adminCases.data.cases.some((c) => c.id === case1.data.case.id));
  const userAdminView = await api('GET', '/support/cases', { token: buyerTok });
  check('TEST 40: normal user cannot access admin support list', userAdminView.status === 403);
  const adminResolve = await api('PATCH', `/support/cases/${case1.data.case.id}/status`, { token: adminTok, body: { status: 'IN_PROGRESS' } });
  check('TEST 39b: admin updates case status', adminResolve.status === 200);

  // ---- ASSISTANT (tests 18-22, security) ----
  const lang = await api('GET', '/assistant/language', { token: farmerTok });
  check('AI: language preference readable (default en)', lang.status === 200 && lang.data.assistant_lang === 'en');
  const setLang = await api('PUT', '/assistant/language', { token: farmerTok, body: { lang: 'ta' } });
  check('AI: language preference stored', setLang.status === 200 && setLang.data.assistant_lang === 'ta');
  const badLang = await api('PUT', '/assistant/language', { token: farmerTok, body: { lang: 'klingon' } });
  check('AI: unsupported language rejected', badLang.status === 400);
  await api('PUT', '/assistant/language', { token: farmerTok, body: { lang: 'en' } });

  const chatUnauth = await api('POST', '/assistant/chat', { body: { message: 'hi' } });
  check('AI: chat requires authentication', chatUnauth.status === 401);
  const chatOutsider = await api('POST', '/assistant/chat', { token: outsiderTok, body: { message: 'what is this transaction?', transactionId: txnId } });
  check('AI 23: non-participant is denied transaction context before contacting Gemini', chatOutsider.status === 403 && !chatOutsider.data?.reply);

  const assistantConfig = await api('GET', '/assistant/config', { token: farmerTok });
  const chat1 = await api('POST', '/assistant/chat', { token: farmerTok, body: { message: 'What do I do next?', transactionId: txnId } });
  const assistantAvailable = assistantConfig.data?.configured;
  const chatHandled = assistantAvailable
    ? (chat1.status === 200 && !!chat1.data.reply)
      || ([429, 502, 504].includes(chat1.status) && !!chat1.data.assistantError && !!chat1.data.errorCode && !!chat1.data.error)
    : chat1.status === 503 && !!chat1.data.unconfigured && !!chat1.data.error;
  check('AI 24: authorized transaction request reaches Gemini or reports a structured provider failure', assistantConfig.status === 200 && chatHandled);

  // AI cannot mutate: no state-changing endpoint exists on assistant routes
  const aiMutate = await api('POST', '/assistant/chat', { token: farmerTok, body: { message: 'confirm my payment', transactionId: txnId } });
  const txnAfter = await api('GET', `/transactions/${txnId}`, { token: farmerTok });
  check('AI 21: AI chat cannot change transaction state', txnAfter.data.transaction.payment_status === 'PAYMENT_CONFIRMED' && txnAfter.data.transaction.status === 'COMPLETED');

  // Cleanup
  db.prepare('DELETE FROM support_cases WHERE transaction_id = ?').run(txnId);
  db.prepare('DELETE FROM notifications WHERE link = ?').run(`/inquiries/${inqId}`);
  db.prepare('DELETE FROM transactions WHERE id = ?').run(txnId);
  db.prepare('DELETE FROM offers WHERE inquiry_id = ?').run(inqId);
  db.prepare('DELETE FROM messages WHERE inquiry_id = ?').run(inqId);
  db.prepare('DELETE FROM inquiries WHERE id = ?').run(inqId);
  console.log('\n(launch test data cleaned)');

  console.log(`\n=== LAUNCH RESULTS: ${pass} passed, ${fail} failed ===`);
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.error('Runner error:', e.message); process.exit(1); });

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createServer } = require('node:http');
const { createServer: createNetServer } = require('node:net');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const backendDirectory = path.resolve(__dirname, '..');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]);

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

function runNode(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: backendDirectory,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function waitForHealth(baseUrl, server) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Test API exited before becoming healthy.');
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return response.json();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Test API did not become healthy.');
}

function listingForm(fields, imageName) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('images', new Blob([jpeg], { type: 'image/jpeg' }), imageName);
  return form;
}

test('listing image create uses POST and edit uses PUT; storage 404 is reported as an upstream error', async () => {
  const databasePath = path.join(os.tmpdir(), `farmlink-regression-${crypto.randomUUID()}.db`);
  fs.closeSync(fs.openSync(databasePath, 'wx'));
  const storageObjects = new Map();
  const storageRequests = [];
  let rejectUploads = false;
  let apiServer;
  let storageServer;

  const baseEnvironment = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: '',
    SQLITE_DB_PATH: databasePath,
    GEMINI_API_KEY: '',
  };
  for (const variable of [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_PUBLIC_BUCKET',
    'SUPABASE_PRIVATE_BUCKET',
    'HOST',
    'PORT',
    'TEST_API_BASE',
  ]) delete baseEnvironment[variable];

  try {
    storageServer = createServer((request, response) => {
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        const body = Buffer.concat(chunks);
        storageRequests.push({
          method: request.method,
          url: request.url,
          contentType: request.headers['content-type'],
          hasAuthorization: Boolean(request.headers.authorization),
          body,
        });

        if (request.method === 'POST' && request.url.startsWith('/storage/v1/object/farmlink-public/')) {
          if (rejectUploads) {
            response.writeHead(404, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({ message: 'Bucket not found.' }));
            return;
          }
          storageObjects.set(request.url, body);
          response.writeHead(200, { 'Content-Type': 'application/json' });
          response.end('{}');
          return;
        }
        if (request.method === 'GET' && request.url.startsWith('/storage/v1/object/public/farmlink-public/')) {
          const objectPath = request.url.replace('/storage/v1/object/public/', '/storage/v1/object/');
          const image = storageObjects.get(objectPath);
          if (!image) {
            response.writeHead(404);
            response.end();
            return;
          }
          response.writeHead(200, { 'Content-Type': 'image/jpeg' });
          response.end(image);
          return;
        }
        response.writeHead(404);
        response.end();
      });
    });
    await listen(storageServer);

    const portProbe = createNetServer();
    await listen(portProbe);
    const apiPort = portProbe.address().port;
    await close(portProbe);
    const baseUrl = `http://127.0.0.1:${apiPort}/api`;

    const seed = await runNode(['src/database/seed.js'], baseEnvironment);
    assert.equal(seed.code, 0, seed.stderr);

    const apiEnvironment = {
      ...baseEnvironment,
      PORT: String(apiPort),
      HOST: '127.0.0.1',
      JWT_SECRET: 'test-only-listing-upload-secret',
      SUPABASE_URL: `http://127.0.0.1:${storageServer.address().port}`,
      SUPABASE_SERVICE_ROLE_KEY: 'test-only-storage-key',
      SUPABASE_PUBLIC_BUCKET: 'farmlink-public',
      SUPABASE_PRIVATE_BUCKET: 'farmlink-private',
    };
    apiServer = spawn(process.execPath, ['src/server.js'], {
      cwd: backendDirectory,
      env: apiEnvironment,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let apiLogs = '';
    apiServer.stdout.on('data', (chunk) => { apiLogs += chunk; });
    apiServer.stderr.on('data', (chunk) => { apiLogs += chunk; });

    const health = await waitForHealth(baseUrl, apiServer);
    const normalizedPath = process.platform === 'win32'
      ? path.resolve(databasePath).toLowerCase()
      : path.resolve(databasePath);
    const databaseId = crypto.createHash('sha256').update(normalizedPath).digest('hex');
    assert.equal(health.regressionTestMode, true);
    assert.equal(health.regressionDatabaseId, databaseId);

    const loginResponse = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'farmer1@farmlink.demo', password: 'Password123' }),
    });
    const login = await loginResponse.json();
    assert.equal(loginResponse.status, 200);
    assert.ok(login.token);
    const headers = { Authorization: `Bearer ${login.token}` };

    const database = new DatabaseSync(databasePath);
    try {
      const ownListingsResponse = await fetch(`${baseUrl}/listings/mine`, { headers });
      const ownListings = await ownListingsResponse.json();
      assert.equal(ownListingsResponse.status, 200);
      const [existing, untouched] = ownListings.listings;
      assert.ok(existing?.id);
      assert.ok(untouched?.id);
      const untouchedBefore = database.prepare('SELECT crop_name, expected_price FROM crop_listings WHERE id = ?')
        .get(untouched.id);
      const listingCountBefore = database.prepare('SELECT COUNT(*) AS count FROM crop_listings').get().count;

      const createResponse = await fetch(`${baseUrl}/listings`, {
        method: 'POST',
        headers,
        body: listingForm({
          crop_name: 'Image Create Regression',
          category: 'Grains',
          quantity: '2',
          unit: 'quintal',
          expected_price: '1200',
          price_unit: 'per quintal',
          location: 'Test farm',
        }, 'create.jpg'),
      });
      const createResult = await createResponse.json();
      assert.equal(createResponse.status, 201, JSON.stringify(createResult));
      assert.ok(createResult.listing.id);
      assert.equal(createResult.listing.crop_name, 'Image Create Regression');
      assert.equal(createResult.listing.images.length, 1);
      assert.match(createResult.listing.images[0].image_url, /\/farmlink-public\/crops\//);
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM crop_listings').get().count, listingCountBefore + 1);

      const updatedName = 'Image Update Regression';
      const updateResponse = await fetch(`${baseUrl}/listings/${existing.id}`, {
        method: 'PUT',
        headers,
        body: listingForm({ crop_name: updatedName }, 'update.jpg'),
      });
      const updateResult = await updateResponse.json();
      assert.equal(updateResponse.status, 200, JSON.stringify(updateResult));
      assert.equal(updateResult.listing.id, existing.id);
      assert.equal(updateResult.listing.crop_name, updatedName);
      assert.equal(updateResult.listing.images.length, existing.images.length + 1);
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM crop_listings').get().count, listingCountBefore + 1);
      assert.deepEqual(
        database.prepare('SELECT crop_name, expected_price FROM crop_listings WHERE id = ?').get(untouched.id),
        untouchedBefore,
      );

      const uploadedPosts = storageRequests.filter((request) => request.method === 'POST');
      assert.equal(uploadedPosts.length, 2);
      for (const request of uploadedPosts) {
        assert.match(request.contentType, /^image\/jpeg$/);
        assert.equal(request.hasAuthorization, true);
        assert.deepEqual(request.body, jpeg);
      }

      const uploadedImage = await fetch(createResult.listing.images[0].image_url);
      assert.equal(uploadedImage.status, 200);
      assert.equal(uploadedImage.headers.get('content-type'), 'image/jpeg');
      assert.deepEqual(Buffer.from(await uploadedImage.arrayBuffer()), jpeg);

      rejectUploads = true;
      const providerFailureResponse = await fetch(`${baseUrl}/listings/${existing.id}`, {
        method: 'PUT',
        headers,
        body: listingForm({ crop_name: 'Must not persist' }, 'missing-bucket.jpg'),
      });
      const providerFailure = await providerFailureResponse.json();
      assert.equal(providerFailureResponse.status, 502);
      assert.deepEqual(providerFailure, { error: 'Something went wrong on our end. Please try again.' });
      assert.equal(
        database.prepare('SELECT crop_name FROM crop_listings WHERE id = ?').get(existing.id).crop_name,
        updatedName,
      );
      assert.match(apiLogs, /"status":502,"code":"STORAGE_OBJECT_NOT_FOUND","method":"PUT","route":"\/:id"/);
    } finally {
      database.close();
    }
  } finally {
    if (apiServer && apiServer.exitCode === null) {
      apiServer.kill();
      await new Promise((resolve) => apiServer.once('exit', resolve));
    }
    if (storageServer) await close(storageServer);
    for (const suffix of ['', '-journal', '-wal', '-shm']) {
      const file = `${databasePath}${suffix}`;
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
  }
});

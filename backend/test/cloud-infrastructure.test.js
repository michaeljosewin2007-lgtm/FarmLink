const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const { normalizeSql, replacePlaceholders } = require('../src/database/postgresDb');
const { migrate } = require('../src/database/migrate');
const storage = require('../src/services/objectStorage.service');

const originalFetch = global.fetch;
const originalEnvironment = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_PUBLIC_BUCKET: process.env.SUPABASE_PUBLIC_BUCKET,
  SUPABASE_PRIVATE_BUCKET: process.env.SUPABASE_PRIVATE_BUCKET,
};

after(() => {
  global.fetch = originalFetch;
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('PostgreSQL adapter converts placeholders outside quoted values and comments', () => {
  const sql = "SELECT '?' AS literal, datetime('now') AS created WHERE label LIKE ? -- ? LIKE\nAND day = date('now')";
  assert.equal(
    normalizeSql(sql),
    "SELECT '?' AS literal, CURRENT_TIMESTAMP::text AS created WHERE label ILIKE $1 -- ? LIKE\nAND day = CURRENT_DATE::text",
  );
  assert.equal(replacePlaceholders("SELECT '?' AS literal, ? /* ? */"), "SELECT '?' AS literal, $1 /* ? */");
});

test('database migration runner applies ordered SQL files in transactions', async () => {
  const calls = [];
  let released = false;
  const client = {
    async query(sql, parameters = []) {
      calls.push({ sql, parameters });
      if (sql.includes('SELECT 1 FROM schema_migrations')) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [] };
    },
    release() { released = true; },
  };
  await migrate({ connect: async () => client });
  const names = calls
    .filter(({ sql }) => sql.startsWith('INSERT INTO schema_migrations'))
    .map(({ parameters }) => parameters[0]);
  assert.deepEqual(names, ['001_initial_schema.sql', '002_cloud_storage_metadata.sql']);
  assert.equal(calls.filter(({ sql }) => sql === 'BEGIN').length, 2);
  assert.equal(calls.filter(({ sql }) => sql === 'COMMIT').length, 2);
  assert.equal(calls.at(-1).sql, 'SELECT pg_advisory_unlock($1)');
  assert.equal(released, true);
});

test('Supabase image storage keeps private objects private and returns public image URLs', async () => {
  process.env.SUPABASE_URL = 'https://project.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-key';
  process.env.SUPABASE_PUBLIC_BUCKET = 'public-demo';
  process.env.SUPABASE_PRIVATE_BUCKET = 'private-demo';
  const requests = [];
  global.fetch = async (url, options) => {
    requests.push({ url, options });
    const data = Buffer.from('private-image');
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const image = await storage.storeImage({
    buffer: jpeg,
    mimetype: 'image/jpeg',
    size: jpeg.length,
  }, 'crops');
  assert.equal(image.provider, 'supabase');
  assert.match(image.url, /^https:\/\/project\.example\.test\/storage\/v1\/object\/public\/public-demo\/crops\/[0-9a-f-]+\.jpg$/);
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer test-only-service-key');

  await storage.storePrivateImage(jpeg, 'chat/private.jpg', 'image/jpeg');
  assert.match(requests[1].url, /\/object\/private-demo\/chat\/private\.jpg$/);
  const downloaded = await storage.readPrivateObject('chat/private.jpg');
  assert.equal(requests[2].options.headers.apikey, 'test-only-service-key');
  assert.deepEqual(downloaded.subarray(0, 13), Buffer.from('private-image'));
});

test('local image storage retains existing upload URLs without requiring cloud credentials', async () => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const image = await storage.storeImage({ filename: 'photo.webp', mimetype: 'image/webp', size: 12 }, 'profiles');
  assert.deepEqual(image, {
    url: '/uploads/profiles/photo.webp',
    key: null,
    provider: 'local',
    mimeType: 'image/webp',
    size: 12,
  });
});

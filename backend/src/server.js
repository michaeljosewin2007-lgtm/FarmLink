const path = require('path');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env'), override: false });
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const db = require('./database/db');
const initDb = require('./database/init');
const { migrate } = require('./database/migrate');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { asyncHandler } = require('./utils/asyncHandler');
const { getJwtSecret } = require('./utils/jwt');
const { getStorageConfig } = require('./services/objectStorage.service');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const isProduction = process.env.NODE_ENV === 'production';
const databasePath = db.isPostgres ? null : path.resolve(db.databasePath);
const normalizedDatabasePath = databasePath && process.platform === 'win32'
  ? databasePath.toLowerCase()
  : databasePath;
const normalizedTempRoot = path.resolve(os.tmpdir()).toLowerCase();
const databaseIsStandaloneFile = databasePath
  && fs.lstatSync(databasePath).isFile()
  && fs.statSync(databasePath).nlink === 1;
const isRegressionTestMode = process.env.NODE_ENV === 'test'
  && !db.isPostgres
  && databaseIsStandaloneFile
  && normalizedDatabasePath.startsWith(`${normalizedTempRoot}${path.sep}`)
  && /^farmlink-regression-[a-z0-9-]{8,}\.db$/i.test(path.basename(databasePath));
const regressionDatabaseId = isRegressionTestMode
  ? crypto.createHash('sha256').update(normalizedDatabasePath).digest('hex')
  : undefined;
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (isProduction && !process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required in production; refusing to start with ephemeral SQLite storage.');
}
if (isProduction && !allowedOrigins.length) {
  throw new Error('FRONTEND_URL must contain the deployed frontend origin in production.');
}
if (isProduction) {
  getJwtSecret();
  const storageConfig = getStorageConfig();
  if (!storageConfig) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.');
  }
  if (new URL(storageConfig.url).protocol !== 'https:') {
    throw new Error('SUPABASE_URL must use HTTPS in production.');
  }
  for (const origin of allowedOrigins) {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' || parsed.origin !== origin) {
      throw new Error('FRONTEND_URL must contain exact HTTPS origins without paths or trailing slashes.');
    }
  }
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || !isProduction || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: false,
}));
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (isProduction && req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
if (!db.isPostgres) {
  app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), {
    dotfiles: 'deny',
    index: false,
    maxAge: '1h',
  }));
}

app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to FarmLink API server',
    status: 'online',
    frontend: allowedOrigins[0] || 'http://localhost:5173',
    healthCheck: '/api/health',
    documentation: {
      auth: '/api/auth',
      listings: '/api/listings',
      requirements: '/api/requirements',
      farmers: '/api/farmers',
      buyers: '/api/buyers',
      offers: '/api/offers',
      transactions: '/api/transactions',
      admin: '/api/admin'
    }
  });
});

const PORT = process.env.PORT || 4000;
const HOST = process.env.HOST;

app.get('/api/health', asyncHandler(async (req, res) => {
  if (db.isPostgres) await db.pool.query('SELECT 1');
  else db.prepare('SELECT 1').get();
  res.json({
    status: 'ok',
    service: 'FarmLink API',
    regressionTestMode: isRegressionTestMode,
    ...(regressionDatabaseId ? { regressionDatabaseId } : {}),
  });
}));

async function start() {
  if (db.isPostgres) {
    await migrate(db.pool);
  } else {
    initDb();
  }

  app.use('/api/auth', require('./routes/auth.routes'));
  app.use('/api/farmers', require('./routes/farmer.routes'));
  app.use('/api/buyers', require('./routes/buyer.routes'));
  app.use('/api/listings', require('./routes/listing.routes'));
  app.use('/api/requirements', require('./routes/requirement.routes'));
  app.use('/api/inquiries', require('./routes/inquiry.routes'));
  app.use('/api/offers', require('./routes/offer.routes'));
  app.use('/api/transactions', require('./routes/transaction.routes'));
  app.use('/api/reviews', require('./routes/review.routes'));
  app.use('/api/notifications', require('./routes/notification.routes'));
  app.use('/api/admin', require('./routes/admin.routes'));
  app.use('/api/reports', require('./routes/report.routes'));
  app.use('/api/market', require('./routes/market.routes'));
  app.use('/api/assistant', require('./routes/assistant.routes'));
  app.use('/api/support', require('./routes/support.routes'));

  app.use(notFound);
  app.use(errorHandler);

  return new Promise((resolve, reject) => {
    const server = HOST ? app.listen(PORT, HOST) : app.listen(PORT);
    server.once('listening', () => {
      console.log(`FarmLink API listening on ${HOST || 'all interfaces'}:${PORT} (${db.isPostgres ? 'PostgreSQL' : 'SQLite development'})`);
      resolve(server);
    });
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`[FarmLink startup] port ${PORT} is already in use; stop the existing backend or set PORT to an unused port.`);
      }
      reject(error);
    });
  });
}

if (require.main === module) {
  start().catch(async (error) => {
    console.error('[FarmLink startup] failed', error.code || 'STARTUP_FAILED');
    if (typeof db.close === 'function') {
      try {
        await db.close();
      } catch (closeError) {
        console.error('[FarmLink startup] database shutdown failed', closeError.code || 'UNKNOWN');
      }
    }
    process.exitCode = 1;
  });
}

module.exports = { app, start };

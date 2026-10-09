require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const initDb = require('./database/init');
initDb();

const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to FarmLink API server',
    status: 'online',
    frontend: 'http://localhost:5173',
    healthCheck: '/api/health',
    documentation: {
      auth: '/api/auth',
      listings: '/api/listings/search',
      requirements: '/api/requirements',
      farmers: '/api/farmers',
      buyers: '/api/buyers',
      offers: '/api/offers',
      transactions: '/api/transactions',
      admin: '/api/admin'
    }
  });
});

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'FarmLink API' }));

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

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`FarmLink API listening on http://localhost:${PORT}`);
});

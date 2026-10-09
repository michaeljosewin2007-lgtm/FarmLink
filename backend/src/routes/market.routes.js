const express = require('express');
const router = express.Router();
const { getMarketPriceInfo, analyzePrice, SAMPLE_MANDI_PRICES } = require('../services/marketPrice.service');
const {
  translateText, SUPPORTED_LANGUAGES, getErrorCode, getTranslationError,
} = require('../services/translation.service');
const { authRequired } = require('../middleware/auth');
const { errorHttpStatus } = require('../services/gemini.service');

const SAMPLE_MARKET_PRICES = [
  { crop: 'Paddy', variety: 'Swarna', minPrice: 2200, maxPrice: 2500, unit: 'per quintal', market: 'Thanjavur APMC', state: 'Tamil Nadu', updated: 'Sample Data', source: 'Reference Mandi Indicator' },
  { crop: 'Tomato', variety: 'Hybrid Red', minPrice: 800, maxPrice: 1500, unit: 'per quintal', market: 'Kolar APMC', state: 'Karnataka', updated: 'Sample Data', source: 'Reference Mandi Indicator' },
  { crop: 'Onion', variety: 'Red Medium', minPrice: 1200, maxPrice: 1800, unit: 'per quintal', market: 'Nashik APMC', state: 'Maharashtra', updated: 'Sample Data', source: 'Reference Mandi Indicator' },
  { crop: 'Banana', variety: 'Cavendish', minPrice: 1000, maxPrice: 1400, unit: 'per quintal', market: 'Jalgaon APMC', state: 'Maharashtra', updated: 'Sample Data', source: 'Reference Mandi Indicator' },
  { crop: 'Groundnut', variety: 'Bold Seed', minPrice: 5000, maxPrice: 5800, unit: 'per quintal', market: 'Rajkot APMC', state: 'Gujarat', updated: 'Sample Data', source: 'Reference Mandi Indicator' },
  { crop: 'Coconut', variety: 'Mature Medium', minPrice: 9, maxPrice: 14, unit: 'per piece', market: 'Coimbatore APMC', state: 'Tamil Nadu', updated: 'Sample Data', source: 'Reference Mandi Indicator' },
];

router.get('/prices', (req, res) => {
  res.json({
    prices: SAMPLE_MARKET_PRICES,
    isSampleData: true,
    notice: 'Sample data provided for UI demonstration. Live Agmarknet/eNAM data feeds can be connected in production.'
  });
});

router.get('/intelligence', (req, res) => {
  const { crop, price, state, district } = req.query;
  if (!crop) return res.status(400).json({ error: 'Crop name is required' });
  
  const priceInfo = getMarketPriceInfo(crop, state, district);
  let analysis = null;
  if (price) {
    analysis = analyzePrice(crop, price, state);
  }
  
  res.json({ priceInfo, analysis });
});

router.get('/languages', (req, res) => {
  res.json({ languages: SUPPORTED_LANGUAGES });
});

router.post('/translate', authRequired, async (req, res) => {
  const { text, targetLang, sourceLang, messageId } = req.body;
  try {
    const result = await translateText(text, targetLang || 'en', sourceLang || 'auto', messageId || null);
    res.json(result);
  } catch (err) {
    const code = getErrorCode(err);
    const status = code.startsWith('AI_') ? errorHttpStatus(code)
        : ['INVALID_TEXT', 'TEXT_TOO_LONG', 'UNSUPPORTED_LANGUAGE'].includes(code) ? 400 : 502;
    res.status(status).json({
      error: getTranslationError(code, err.retryAfterSeconds),
      errorCode: code,
      retryAfterSeconds: err.retryAfterSeconds,
      translationError: true,
    });
  }
});

module.exports = router;

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSystemPrompt, buildTransactionContext } = require('../src/services/assistant.service');

test('FarmLink assistant describes direct arrangements and image/link sharing', () => {
  const prompt = buildSystemPrompt('en', 'inquiry');
  assert.match(prompt, /does not process or independently verify payments/i);
  assert.match(prompt, /arrange transport/i);
  assert.match(prompt, /share crop photos, location links, and useful HTTP\(S\) links/i);
  assert.doesNotMatch(prompt, /PAYMENT_CLAIMED|PAYMENT_CONFIRMED|IN TRANSIT/);
});

test('assistant transaction context contains agreed deal facts only', () => {
  const context = buildTransactionContext({
    id: 42,
    status: 'IN_TRANSIT',
    crop_name: 'Paddy',
    quantity: 10,
    unit: 'quintal',
    quality_grade: 'Grade A',
    agreed_price: 2200,
    price_unit: 'per quintal',
    total_amount: 22000,
    payment_reference: 'must-not-be-shared',
    pickup_location: 'private pickup address',
  }, 'buyer');
  assert.deepEqual(context, {
    userRole: 'buyer',
    transactionId: 42,
    dealStatus: 'AGREED',
    crop: 'Paddy',
    quantity: 10,
    unit: 'quintal',
    qualityGrade: 'Grade A',
    agreedPrice: 2200,
    priceUnit: 'per quintal',
    totalAmount: 22000,
  });
});

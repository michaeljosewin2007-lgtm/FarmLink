const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/transaction.controller');
const { authRequired } = require('../middleware/auth');

router.get('/', authRequired, ctrl.listMyTransactions);
router.get('/:id', authRequired, ctrl.getTransactionDetail);

// Payment workflow (Phase 3) — buyer claims, farmer confirms
router.post('/:id/payment/claim', authRequired, ctrl.submitPaymentClaim);
router.post('/:id/payment/confirm', authRequired, ctrl.confirmPaymentReceived);

// Transport workflow (Phases 4/5/6)
router.patch('/:id/transport', authRequired, ctrl.updateTransportDetails);
router.post('/:id/handover', authRequired, ctrl.confirmHandover);
router.post('/:id/delivery', authRequired, ctrl.confirmDelivery);
router.post('/:id/complete', authRequired, ctrl.completeTransaction);

// Legacy generic update — now restricted to notes only
router.patch('/:id/status', authRequired, ctrl.updateTransactionStatus);
router.put('/:id', authRequired, ctrl.updateTransactionStatus);

module.exports = router;

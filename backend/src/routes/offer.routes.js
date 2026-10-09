const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/offer.controller');
const { authRequired } = require('../middleware/auth');

router.post('/inquiry/:inquiryId', authRequired, ctrl.createOffer);
router.get('/inquiry/:inquiryId', authRequired, ctrl.listOffers);
router.post('/:id/accept', authRequired, ctrl.acceptOffer);
router.post('/:id/reject', authRequired, ctrl.rejectOffer);

module.exports = router;

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/buyer.controller');
const { authRequired, requireRole } = require('../middleware/auth');
const { makeUploader } = require('../middleware/upload');
const uploadProfile = makeUploader('profiles');

router.get('/me', authRequired, requireRole('BUYER'), ctrl.getOwnProfile);
router.put('/me', authRequired, requireRole('BUYER'), uploadProfile.single('photo'), ctrl.updateOwnProfile);
router.get('/dashboard', authRequired, requireRole('BUYER'), ctrl.dashboard);
router.get('/matches', authRequired, requireRole('BUYER'), ctrl.getBuyerMatches);
router.get('/saved', authRequired, requireRole('BUYER'), ctrl.getSavedListings);
router.post('/me/request-verification', authRequired, requireRole('BUYER'), ctrl.requestVerification);

module.exports = router;

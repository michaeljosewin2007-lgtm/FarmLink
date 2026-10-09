const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/farmer.controller');
const { authRequired, requireRole } = require('../middleware/auth');
const { makeUploader } = require('../middleware/upload');
const uploadProfile = makeUploader('profiles');

router.get('/me', authRequired, requireRole('FARMER'), ctrl.getOwnProfile);
router.put('/me', authRequired, requireRole('FARMER'), uploadProfile.single('photo'), ctrl.updateOwnProfile);
router.get('/dashboard', authRequired, requireRole('FARMER'), ctrl.dashboard);
router.get('/matches', authRequired, requireRole('FARMER'), ctrl.getFarmerMatches);
router.get('/:id', ctrl.getPublicFarmerProfile);
router.post('/me/request-verification', authRequired, requireRole('FARMER'), ctrl.requestVerification);

module.exports = router;

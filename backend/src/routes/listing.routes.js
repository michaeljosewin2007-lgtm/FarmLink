const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/listing.controller');
const { authRequired, optionalAuth, requireRole } = require('../middleware/auth');
const { makeUploader } = require('../middleware/upload');
const uploadCrop = makeUploader('crops');

router.get('/', ctrl.searchMarketplace);
router.get('/search', ctrl.searchMarketplace);
router.get('/mine', authRequired, requireRole('FARMER'), ctrl.myListings);
router.post('/', authRequired, requireRole('FARMER'), uploadCrop.array('images', 6), ctrl.createListing);
router.get('/:id', optionalAuth, ctrl.getListingDetail);
router.put('/:id', authRequired, requireRole('FARMER'), uploadCrop.array('images', 6), ctrl.updateListing);
router.delete('/:id/images/:imageId', authRequired, requireRole('FARMER'), ctrl.deleteCropImage);
router.patch('/:id/status', authRequired, requireRole('FARMER'), ctrl.setStatus);
router.delete('/:id', authRequired, requireRole('FARMER'), ctrl.deleteListing);
router.post('/:id/save', authRequired, requireRole('BUYER'), ctrl.saveListing);
router.delete('/:id/save', authRequired, requireRole('BUYER'), ctrl.unsaveListing);

module.exports = router;

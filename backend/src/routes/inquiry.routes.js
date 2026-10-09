const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/inquiry.controller');
const { authRequired, requireRole } = require('../middleware/auth');
const chatImageUpload = require('../middleware/chatImageUpload');
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.post('/', authRequired, requireRole('BUYER'), ctrl.createInquiry);
router.post('/from-requirement', authRequired, requireRole('FARMER'), ctrl.createInquiryForRequirement);
router.get('/farmer', authRequired, requireRole('FARMER'), ctrl.listForFarmer);
router.get('/buyer', authRequired, requireRole('BUYER'), ctrl.listForBuyer);
router.get('/attachments/config', authRequired, ctrl.getChatAttachmentConfig);
router.post('/:id/messages', authRequired, chatImageUpload, asyncRoute(ctrl.sendInquiryImage));
router.get('/:id/attachments/:filename', authRequired, asyncRoute(ctrl.getInquiryAttachment));
router.get('/:id', authRequired, ctrl.getInquiryDetail);
router.post('/:id/respond', authRequired, ctrl.respondToInquiry);

module.exports = router;

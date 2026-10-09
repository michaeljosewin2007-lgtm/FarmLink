const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/admin.controller');
const { authRequired, requireRole } = require('../middleware/auth');

router.use(authRequired, requireRole('ADMIN'));
router.get('/stats', ctrl.stats);
router.get('/users', ctrl.listUsers);
router.patch('/farmers/:id/verify', ctrl.verifyFarmer);
router.patch('/buyers/:id/verify', ctrl.verifyBuyer);
router.patch('/users/:id/suspend', ctrl.suspendUser);
router.get('/listings', ctrl.listListingsForModeration);
router.patch('/listings/:id/moderate', ctrl.moderateListing);
router.delete('/listings/:id', ctrl.removeListing);
router.get('/reports', ctrl.listReports);
router.patch('/reports/:id', ctrl.resolveReport);

module.exports = router;

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/support.controller');
const { authRequired, requireRole } = require('../middleware/auth');

// User-facing
router.get('/cases/mine', authRequired, ctrl.myCases);
router.post('/cases', authRequired, ctrl.createCase);

// Admin-only
router.get('/cases', authRequired, requireRole('ADMIN'), ctrl.listAllCases);
router.patch('/cases/:id/status', authRequired, requireRole('ADMIN'), ctrl.updateCaseStatus);

module.exports = router;

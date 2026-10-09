const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/requirement.controller');
const { authRequired, requireRole } = require('../middleware/auth');

router.get('/', ctrl.browseRequirements);
router.get('/mine', authRequired, requireRole('BUYER'), ctrl.myRequirements);
router.post('/', authRequired, requireRole('BUYER'), ctrl.createRequirement);
router.get('/:id', ctrl.getRequirement);
router.put('/:id', authRequired, requireRole('BUYER'), ctrl.updateRequirement);
router.delete('/:id', authRequired, requireRole('BUYER'), ctrl.deleteRequirement);

module.exports = router;

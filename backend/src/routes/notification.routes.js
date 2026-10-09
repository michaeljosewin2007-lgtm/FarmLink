const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/notification.controller');
const { authRequired } = require('../middleware/auth');

router.get('/', authRequired, ctrl.list);
router.patch('/:id/read', authRequired, ctrl.markRead);
router.patch('/read-all', authRequired, ctrl.markAllRead);

module.exports = router;

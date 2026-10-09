const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/assistant.controller');
const { authRequired } = require('../middleware/auth');

router.get('/config', authRequired, ctrl.getAssistantConfig);
router.get('/language', authRequired, ctrl.getMyLanguage);
router.put('/language', authRequired, ctrl.setMyLanguage);
router.post('/chat', authRequired, ctrl.chat);

module.exports = router;

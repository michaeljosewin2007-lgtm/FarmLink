const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/auth.controller');
const { authRequired } = require('../middleware/auth');

router.post('/register', ctrl.register);
router.post('/login', ctrl.login);
router.get('/google/config', ctrl.googleConfig);
router.post('/google/verify', ctrl.googleVerify);
router.post('/google/complete', ctrl.googleComplete);
router.get('/me', authRequired, ctrl.me);

module.exports = router;

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/report.controller');
const { authRequired } = require('../middleware/auth');

router.post('/', authRequired, ctrl.create);

module.exports = router;

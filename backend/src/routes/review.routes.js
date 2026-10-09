const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/review.controller');
const { authRequired } = require('../middleware/auth');

router.post('/', authRequired, ctrl.createReview);
router.get('/user/:userId', ctrl.reviewsForUser);

module.exports = router;

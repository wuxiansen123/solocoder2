const express = require('express');
const authController = require('../controllers/authController');
const { protect } = require('../middleware');
const { loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/register', authController.register);
router.post('/login', loginLimiter, authController.login);
router.post('/refresh-token', authController.refreshToken);
router.post('/logout', authController.logout);
router.get('/me', protect, authController.getCurrentUser);

module.exports = router;

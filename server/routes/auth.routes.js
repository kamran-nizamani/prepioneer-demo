const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { verifyToken } = require('../middleware/auth.middleware');

// Signup route
router.post('/signup', authController.signup);

// Login route
router.post('/login', authController.login);

// Private profile responses, including errors, must not be cached.
router.get('/me', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
}, verifyToken, authController.profile);

module.exports = router;

/**
 * WhatsApp preferences and paused manual delivery endpoints.
 * Keep the legacy sending implementation disconnected from HTTP routes until
 * recipient verification, consent and an authorized sending policy exist.
 */
const express = require('express');
const router = express.Router();
const preferences = require('../controllers/whatsapp.preferences.controller');
const { verifyToken } = require('../middleware/auth.middleware');

router.get('/status', preferences.getDeliveryStatus);

for (const route of ['/test', '/send-quiz', '/send-reminder',
  '/send-test-notification', '/send-message', '/send-batch', '/opt-in']) {
  router.post(route, verifyToken, preferences.manualDeliveryUnavailable);
}
router.post('/opt-out', verifyToken, preferences.optOutUser);

module.exports = router;

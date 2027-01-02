const prisma = require('../db');

// Number ownership and recipient authorization are not verified by the current
// data model. Do not activate new opt-ins or manual sends until that exists.
const PAUSED = 'Manual WhatsApp delivery is paused until recipient verification is available.';

function getDeliveryStatus(_req, res) {
  return res.json({
    success: true,
    configured: false,
    manualDeliveryAvailable: false,
    message: PAUSED
  });
}

function manualDeliveryUnavailable(_req, res) {
  return res.status(503).json({ success: false, message: PAUSED });
}

async function optOutUser(req, res) {
  try {
    // Only the signed token subject can withdraw its preferences. A repeated
    // withdrawal is safe and never sends a provider message.
    const result = await prisma.user.updateMany({
      where: { id: req.user.userId },
      data: { whatsappOptIn: false }
    });
    if (result.count !== 1) {
      return res.status(401).json({ success: false, message: 'Account is no longer available' });
    }
    return res.json({
      success: true,
      message: 'Successfully opted out of WhatsApp notifications',
      data: { whatsappOptIn: false }
    });
  } catch {
    return res.status(500).json({ success: false, message: 'Unable to update notification preferences' });
  }
}

module.exports = { getDeliveryStatus, manualDeliveryUnavailable, optOutUser };

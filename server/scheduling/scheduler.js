/**
 * Automated WhatsApp delivery is paused until recipient ownership and consent
 * are verified. Do not query users, generate paid questions, or schedule jobs
 * for a delivery path that cannot establish authorization.
 */
const { deliveryUnavailable } = require('../services/whatsapp.service');

function startScheduler() {
  console.log('WhatsApp daily quiz scheduler is paused pending recipient verification.');
  return false;
}

function stopScheduler() {
  // No job is registered while delivery is paused.
}

async function sendDailyQuizzes() {
  return deliveryUnavailable();
}

async function triggerManualQuizDelivery() {
  return deliveryUnavailable();
}

async function sendCustomReminder(_reminderText) {
  return deliveryUnavailable();
}

async function sendTestCompletionNotification(_userId, _score, _testName) {
  return deliveryUnavailable();
}

module.exports = {
  startScheduler,
  stopScheduler,
  sendDailyQuizzes,
  triggerManualQuizDelivery,
  sendCustomReminder,
  sendTestCompletionNotification
};

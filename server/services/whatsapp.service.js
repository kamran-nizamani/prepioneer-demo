/**
 * WhatsApp delivery is paused: legacy opt-ins do not prove that a number
 * belongs to the requesting account. Keep this boundary closed independently
 * of HTTP routes, cron, environment credentials and all callers.
 */
function deliveryUnavailable() {
  return {
    success: false,
    code: 'DELIVERY_PAUSED',
    error: 'WhatsApp delivery is paused until recipient verification is available.'
  };
}

// Retain the legacy entry points so existing callers fail closed instead of
// triggering provider initialization or falsely reporting queued messages.
function initializeTwilioClient() {
  return null;
}

async function sendWhatsAppMessage(_to, _body) {
  return deliveryUnavailable();
}

async function sendBatchMessages(messages) {
  const failed = Array.isArray(messages) ? messages.length : 0;
  return {
    ...deliveryUnavailable(),
    sent: 0,
    failed,
    details: Array.from({ length: failed }, () => deliveryUnavailable())
  };
}

/**
 * Format a quiz question into a WhatsApp message
 * 
 * @param {Object} question - Question object from GPT service
 * @param {string} userName - User's name for personalization
 * @returns {string} Formatted message text
 */
function formatQuizMessage(question, userName = 'Student') {
  const greeting = `🎯 Good morning, ${userName}!\n\n`;
  const intro = `Here's your daily PrepPioneer quiz question:\n\n`;
  
  const questionText = `📝 ${question.text}\n\n`;
  
  let optionsText = '';
  question.options.forEach((option, index) => {
    const letter = String.fromCharCode(65 + index); // A, B, C, D
    optionsText += `${letter}. ${option}\n`;
  });
  
  const footer = `\n💡 Reply with your answer (A, B, C, or D) to see if you're correct!\n\n`;
  const signature = `Keep learning with PrepPioneer! 🚀`;
  
  return greeting + intro + questionText + optionsText + footer + signature;
}

/**
 * Format a reminder message
 * 
 * @param {string} userName - User's name
 * @param {string} reminderText - Custom reminder text
 * @returns {string} Formatted message text
 */
function formatReminderMessage(userName, reminderText) {
  return `🔔 Hi ${userName}!\n\n${reminderText}\n\nStay focused with PrepPioneer! 🎯`;
}

/**
 * Format a test completion notification
 * 
 * @param {string} userName - User's name
 * @param {number} score - Test score percentage
 * @param {string} testName - Name of the test
 * @returns {string} Formatted message text
 */
function formatTestNotification(userName, score, testName) {
  let emoji = '📊';
  let message = '';

  if (score >= 80) {
    emoji = '🎉';
    message = 'Excellent work!';
  } else if (score >= 60) {
    emoji = '👍';
    message = 'Good effort!';
  } else {
    emoji = '💪';
    message = 'Keep practicing!';
  }

  return `${emoji} Hi ${userName}!\n\nYou scored ${score.toFixed(1)}% on "${testName}"\n\n${message}\n\nView detailed results in your PrepPioneer dashboard. 📱`;
}

async function testWhatsAppService(_testNumber) {
  return deliveryUnavailable();
}

module.exports = {
  deliveryUnavailable,
  sendWhatsAppMessage,
  sendBatchMessages,
  formatQuizMessage,
  formatReminderMessage,
  formatTestNotification,
  testWhatsAppService,
  initializeTwilioClient
};

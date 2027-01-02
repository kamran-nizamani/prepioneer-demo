/**
 * These tests exercise the legacy delivery exports without a network or database.
 * A configured provider and previously opted-in user are synthetic fixtures.
 */
jest.mock('twilio', () => jest.fn(() => ({
  messages: { create: jest.fn().mockResolvedValue({ sid: 'fixture', status: 'queued' }) },
})));
jest.mock('node-cron', () => ({
  schedule: jest.fn(() => ({ stop: jest.fn() })),
}));
jest.mock('../db', () => ({
  user: {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue({
      name: 'Fixture', whatsappNumber: '+12025550123', whatsappOptIn: true,
    }),
  },
}));
jest.mock('../services/gpt.service', () => ({
  generateQuestions: jest.fn().mockResolvedValue([{ text: 'Fixture', options: ['A'] }]),
}));

const oldEnv = { ...process.env };
process.env.TWILIO_ACCOUNT_SID = 'fixture';
process.env.TWILIO_AUTH_TOKEN = 'fixture';
process.env.TWILIO_WHATSAPP_NUMBER = '+12025550124';
const twilio = require('twilio');
const cron = require('node-cron');
const prisma = require('../db');
const gpt = require('../services/gpt.service');
const delivery = require('../services/whatsapp.service');
const scheduler = require('../scheduling/scheduler');

afterAll(() => { process.env = oldEnv; });
const paused = expect.objectContaining({ success: false, code: 'DELIVERY_PAUSED' });
const recipient = '+12025550123';

test('loading the service and requesting initialization never creates a provider client', () => {
  expect(delivery.initializeTwilioClient()).toBeNull();
  expect(twilio).not.toHaveBeenCalled();
});

test('direct send refuses a configured provider and never queues a message', async () => {
  await expect(delivery.sendWhatsAppMessage(recipient, 'Fixture')).resolves.toEqual(paused);
  expect(twilio).not.toHaveBeenCalled();
});

test('test send cannot re-enable delivery', async () => {
  await expect(delivery.testWhatsAppService(recipient)).resolves.toEqual(paused);
  expect(twilio).not.toHaveBeenCalled();
});

test('batch marks all entries unsent without timers or recipient information', async () => {
  jest.useFakeTimers();
  try {
    const pending = delivery.sendBatchMessages([{ to: recipient, body: 'Fixture' }]);
    await jest.runAllTimersAsync();
    const result = await pending;
    expect(result).toEqual(expect.objectContaining({ sent: 0, failed: 1, code: 'DELIVERY_PAUSED' }));
    expect(JSON.stringify(result)).not.toContain(recipient);
    expect(twilio).not.toHaveBeenCalled();
  } finally { jest.useRealTimers(); }
});

test('scheduler startup does not register a cron job even repeatedly', () => {
  scheduler.startScheduler();
  scheduler.startScheduler();
  scheduler.stopScheduler();
  expect(cron.schedule).not.toHaveBeenCalled();
});

test.each([
  ['scheduled daily', () => scheduler.sendDailyQuizzes()],
  ['manual daily', () => scheduler.triggerManualQuizDelivery()],
  ['custom reminder', () => scheduler.sendCustomReminder('Fixture')],
  ['test completion', () => scheduler.sendTestCompletionNotification(1, 80, 'Fixture')],
])('%s exits before selecting recipients, generating questions or calling provider', async (_name, call) => {
  await expect(call()).resolves.toEqual(paused);
  expect(prisma.user.findMany).not.toHaveBeenCalled();
  expect(prisma.user.findUnique).not.toHaveBeenCalled();
  expect(gpt.generateQuestions).not.toHaveBeenCalled();
  expect(twilio).not.toHaveBeenCalled();
});

test('pure formatting remains available without enabling delivery', () => {
  expect(delivery.formatQuizMessage({ text: 'Fixture', options: ['A'] }, 'Student')).toContain('Fixture');
  expect(delivery.formatReminderMessage('Student', 'Practice')).toContain('Practice');
  expect(delivery.formatTestNotification('Student', 90, 'Mock')).toContain('90.0%');
});

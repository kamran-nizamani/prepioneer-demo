const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const prisma = require('../db');

// Even on the unfixed baseline, no provider module or real send is allowed.
jest.mock('../services/whatsapp.service', () => ({
  testWhatsAppService: jest.fn().mockResolvedValue({ success: true }),
  sendWhatsAppMessage: jest.fn().mockResolvedValue({ success: true }),
  sendBatchMessages: jest.fn().mockResolvedValue({ sent: 1, failed: 0 }),
  formatQuizMessage: jest.fn().mockReturnValue('synthetic quiz'),
  formatReminderMessage: jest.fn().mockReturnValue('synthetic reminder'),
  formatTestNotification: jest.fn().mockReturnValue('synthetic result'),
}));
const provider = require('../services/whatsapp.service');
const router = require('../routes/whatsapp.routes');
const app = express();
app.use(express.json());
app.use('/api/whatsapp', router);
const number = '+12025550123';
let owner;
let other;
function token(user, role = user.role) {
  return jwt.sign({ userId: user.id, role }, process.env.JWT_SECRET, { expiresIn: '1h' });
}
function post(route, user, data, role) {
  return request(app).post('/api/whatsapp/' + route)
    .set('Authorization', 'Bearer ' + token(user, role)).send(data);
}
function noDelivery() {
  expect(provider.testWhatsAppService).not.toHaveBeenCalled();
  expect(provider.sendWhatsAppMessage).not.toHaveBeenCalled();
  expect(provider.sendBatchMessages).not.toHaveBeenCalled();
}
beforeAll(async () => {
  owner = await prisma.user.create({ data: {
    email: 'consent-owner@example.test', name: 'Owner fixture', password: 'fixture-only',
    role: 'STUDENT', whatsappNumber: number, whatsappOptIn: true,
  } });
  other = await prisma.user.create({ data: {
    email: 'consent-other@example.test', name: 'Other fixture', password: 'fixture-only',
    role: 'STUDENT', whatsappNumber: '+12025550124', whatsappOptIn: true,
  } });
});
beforeEach(() => jest.clearAllMocks());
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [owner?.id, other?.id].filter(Boolean) } } });
  await prisma.$disconnect();
});

const routes = [
  ['test', { phoneNumber: number }],
  ['send-quiz', { phoneNumber: number, question: { text: 'Fixture' } }],
  ['send-reminder', { phoneNumber: number, reminderText: 'Fixture' }],
  ['send-test-notification', { phoneNumber: number, score: 50, testName: 'Fixture' }],
  ['send-message', { phoneNumber: number, message: 'Fixture' }],
  ['send-batch', { messages: [{ to: number, body: 'Fixture' }] }],
];
test.each(routes)('blocks unverified manual delivery through /%s before provider calls', async (route, body) => {
  const res = await post(route, owner, body).expect(503);
  expect(res.body.success).toBe(false);
  noDelivery();
});

test('direct send remains unavailable even with a signed operator-role claim', async () => {
  await post('send-message', owner, { phoneNumber: number, message: 'Fixture' }, 'ADMIN').expect(503);
  noDelivery();
});

test('does not allow opt-in to a number whose ownership is unverified', async () => {
  const before = await prisma.user.findUnique({ where: { id: owner.id } });
  await post('opt-in', owner, { phoneNumber: '+12025550199' }).expect(503);
  const after = await prisma.user.findUnique({ where: { id: owner.id } });
  expect(after.whatsappNumber).toBe(before.whatsappNumber);
  expect(after.whatsappOptIn).toBe(before.whatsappOptIn);
  noDelivery();
});

test('opt-out is idempotent, scoped to token subject, and never sends', async () => {
  await post('opt-out', owner, { userId: other.id }).expect(200);
  await post('opt-out', owner, {}).expect(200);
  const updated = await prisma.user.findUnique({ where: { id: owner.id } });
  const untouched = await prisma.user.findUnique({ where: { id: other.id } });
  expect(updated.whatsappOptIn).toBe(false);
  expect(updated.whatsappNumber).toBe(number);
  expect(untouched.whatsappOptIn).toBe(true);
  noDelivery();
});

test('missing account is denied and a bad token cannot change preferences', async () => {
  await post('opt-out', { id: 999999999, role: 'STUDENT' }, {}).expect(401);
  await request(app).post('/api/whatsapp/opt-out').set('Authorization', 'Bearer demo-token').send({}).expect(403);
  await request(app).post('/api/whatsapp/opt-out').send({}).expect(401);
  noDelivery();
});

test('public status does not disclose configuration or claim manual delivery readiness', async () => {
  const res = await request(app).get('/api/whatsapp/status').expect(200);
  expect(res.body).toEqual({ success: true, configured: false,
    manualDeliveryAvailable: false, message: 'Manual WhatsApp delivery is paused until recipient verification is available.' });
  noDelivery();
});

test('an unsuccessful withdrawal does not claim success or leak database details', async () => {
  const spy = jest.spyOn(prisma.user, 'updateMany').mockRejectedValueOnce(new Error('fixture database detail'));
  try {
    const res = await post('opt-out', owner, {}).expect(500);
    expect(res.body).toEqual({ success: false, message: 'Unable to update notification preferences' });
    noDelivery();
  } finally {
    spy.mockRestore();
  }
});

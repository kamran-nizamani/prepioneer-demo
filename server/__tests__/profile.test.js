const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const router = require('../routes/auth.routes');

const app = express();
app.use(express.json());
app.use('/api/auth', router);
let first;
let second;
const fixtureNumber = '+12025550123';

function tokenFor(user, claims = {}, options = { expiresIn: '1h' }) {
  return jwt.sign({ userId: user.id, role: user.role, ...claims },
    process.env.JWT_SECRET, options);
}
function profile(token) {
  const req = request(app).get('/api/auth/me');
  return token ? req.set('Authorization', 'Bearer ' + token) : req;
}

beforeAll(async () => {
  await prisma.$connect();
  first = await prisma.user.create({ data: {
    name: 'Profile fixture one', email: 'profile-first@example.test',
    password: 'fixture-not-a-real-password', role: 'STUDENT',
    whatsappNumber: fixtureNumber, whatsappOptIn: true,
  } });
  second = await prisma.user.create({ data: {
    name: 'Profile fixture two', email: 'profile-second@example.test',
    password: 'fixture-not-a-real-password', role: 'STUDENT',
  } });
});
afterAll(async () => {
  if (first || second) await prisma.user.deleteMany({
    where: { id: { in: [first?.id, second?.id].filter(Boolean) } },
  });
  await prisma.$disconnect();
});

test('returns only the signed-in user and current private preferences, without caching', async () => {
  const res = await profile(tokenFor(first)).query({ userId: second.id }).expect(200);
  expect(res.headers['cache-control']).toBe('no-store');
  expect(res.body).toEqual({ user: {
    id: first.id, name: first.name, email: first.email, role: 'STUDENT',
    phoneNumber: fixtureNumber, whatsappOptIn: true,
  } });
  expect(res.body.user).not.toHaveProperty('password');
  const other = await profile(tokenFor(second)).expect(200);
  expect(other.body.user).toMatchObject({ id: second.id, phoneNumber: null, whatsappOptIn: false });
  expect(other.body.user.email).toBe(second.email);
});

test('reads current preferences rather than token claims', async () => {
  await prisma.user.update({ where: { id: first.id }, data: { whatsappOptIn: false } });
  try {
    const res = await profile(tokenFor(first, { whatsappOptIn: true, phoneNumber: '+12025550199' })).expect(200);
    expect(res.body.user).toMatchObject({ phoneNumber: fixtureNumber, whatsappOptIn: false });
  } finally {
    await prisma.user.update({ where: { id: first.id }, data: { whatsappOptIn: true } });
  }
});

test('missing bearer is denied', async () => {
  const res = await profile().expect(401);
  expect(res.headers['cache-control']).toBe('no-store');
});

test.each(['demo-token', 'invalid.jwt.token'])('invalid token %s rejected', async value => {
  await profile(value).expect(403);
});

test('expired token is denied', async () => {
  await profile(tokenFor(first, {}, { expiresIn: -1 })).expect(403);
});

test('token for a deleted or absent user is denied', async () => {
  await profile(tokenFor({ id: 999999999, role: 'STUDENT' })).expect(401);
});

test('stale role claim is denied rather than returning administrator data', async () => {
  await profile(tokenFor(first, { role: 'ADMIN' })).expect(403);
});

test('database failure returns a generic error without internals', async () => {
  const spy = jest.spyOn(prisma.user, 'findUnique').mockRejectedValueOnce(new Error('fixture database details'));
  try {
    const res = await profile(tokenFor(first)).expect(500);
    expect(res.body).toEqual({ error: 'Internal Server Error', message: 'Unable to load profile' });
    expect(res.text).not.toContain('fixture database details');
  } finally {
    spy.mockRestore();
  }
});

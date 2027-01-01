const express = require('express');
const request = require('supertest');

jest.mock('../db', () => ({
  latEssaySubmission: { create: jest.fn(async () => ({ id: 'submission-1' })) },
}));
jest.mock('../services/gpt.service', () => ({
  gradeEssay: jest.fn(async () => { throw Error('Unexpected GPT call'); }),
}));

const prisma = require('../db');
const gpt = require('../services/gpt.service');
const { gradeLatEssay } = require('../controllers/test.controller');
const { gradeEssay } = require('../services/free-essay-grader.service');

const app = express();
app.use(express.json());
app.post('/lat/grade-essay', (req, res) => {
  req.user = { userId: 'synthetic-student' };
  return gradeLatEssay(req, res);
});

const validEssay = 'A fair legal system must protect the rights of every individual.';

beforeEach(() => jest.clearAllMocks());

test.each([
  ['only whitespace', { essayText: ' \n\t'.repeat(30) }],
  ['padding an undersized essay', { essayText: 'short'.padEnd(80) }],
  ['non-string topic', { essayText: validEssay, topic: { title: 'Law' } }],
  ['non-string prompt', { essayText: validEssay, prompt: true }],
  ['raw oversized essay', { essayText: ' '.repeat(5000) + validEssay }],
])('rejects %s before grading or persistence', async (_name, payload) => {
  const response = await request(app).post('/lat/grade-essay').send(payload);
  expect(response.status).toBe(400);
  expect(prisma.latEssaySubmission.create).not.toHaveBeenCalled();
  expect(gpt.gradeEssay).not.toHaveBeenCalled();
});

test('normalizes valid text and topic once for grading and persistence', async () => {
  const response = await request(app).post('/lat/grade-essay').send({
    essayText: `  ${validEssay}\n`, topic: '  Rights  ',
  });
  expect(response.status).toBe(200);
  expect(prisma.latEssaySubmission.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      essayText: validEssay, essayLength: validEssay.length, topic: 'Rights',
      wordCount: validEssay.split(/\s+/).length,
    }),
  });
  expect(gpt.gradeEssay).not.toHaveBeenCalled();
});

test('blank topic falls back to the trimmed prompt', async () => {
  const response = await request(app).post('/lat/grade-essay').send({
    essayText: validEssay, topic: '   ', prompt: '  Rights  ',
  });
  expect(response.status).toBe(200);
  expect(prisma.latEssaySubmission.create.mock.calls[0][0].data.topic).toBe('Rights');
});

test('absent topic and prompt retain the existing default', async () => {
  const response = await request(app).post('/lat/grade-essay').send({ essayText: validEssay });
  expect(response.status).toBe(200);
  expect(prisma.latEssaySubmission.create.mock.calls[0][0].data.topic).toBe('General LAT Essay');
});

test.each([' '.repeat(80), 'short'.padEnd(80)])('direct free grading rejects insufficient actual text', (text) => {
  expect(() => gradeEssay(text)).toThrow();
});

test('direct free grading accepts both trimmed length boundaries', () => {
  for (const length of [50, 5000]) {
    const result = gradeEssay('a'.repeat(length), 'Rights');
    expect(result.essayLength).toBe(length);
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(10);
  }
});

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveApiBase } from '../src/config/api-base';

describe('build-time API base', () => {
  it('uses local development and same-origin production defaults', () => {
    expect(resolveApiBase(undefined, true)).toBe('http://localhost:5000/api');
    expect(resolveApiBase(undefined, false)).toBe('/api');
    expect(resolveApiBase('', false)).toBe('/api');
  });

  it.each([
    ['/api/', '/api'],
    ['/gateway/api', '/gateway/api'],
    ['https://api.example.test/api/', 'https://api.example.test/api'],
    ['https://api.example.test:8443/gateway/api/', 'https://api.example.test:8443/gateway/api'],
  ])('normalizes %s', (input, expected) => {
    expect(resolveApiBase(input)).toBe(expected);
  });

  it.each([
    'http://api.example.test/api', 'http://localhost:5000/api',
    '//api.example.test/api', 'https://user:password@api.example.test/api',
    'https://api.example.test/api?key=fixture', 'https://api.example.test/api#fragment',
    'https://api.example.test/not-api', '/api/../api',
    'https://api.example.test/gateway/../api', 'https://api.example.test/%2e%2e/api',
    'https://api.example.test\\api', ' https://api.example.test/api',
    'javascript:alert(1)', 'https://api.example.test/API', '/gateway//api',
  ])('rejects unsafe or ambiguous production base %s', (input) => {
    expect(() => resolveApiBase(input)).toThrow();
  });

  it('only allows explicit loopback HTTP in development', () => {
    expect(resolveApiBase('http://127.0.0.1:5001/api', true)).toBe('http://127.0.0.1:5001/api');
    expect(resolveApiBase('http://[::1]:5001/api', true)).toBe('http://[::1]:5001/api');
    expect(() => resolveApiBase('http://api.example.test/api', true)).toThrow();
  });
});

it('keeps hardcoded development addresses out of API consumers', () => {
  const root = fileURLToPath(new URL('../src/', import.meta.url));
  function sourceFiles(directory) {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? sourceFiles(join(directory, entry.name)) : [join(directory, entry.name)]);
  }
  const violations = sourceFiles(root)
    .filter(path => /\.jsx?$/.test(path) && !path.endsWith(join('config', 'api-base.js')))
    .filter(path => readFileSync(path, 'utf8').includes('http://localhost:5000/api'));
  expect(violations).toEqual([]);
});

// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';

vi.mock('axios', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/gateway/api/');
const { default: App } = await import('../src/App');
const api = 'https://api.example.test/gateway/api';
const fixture = { id: 42, name: 'Origin Fixture', email: 'fixture@example.test', role: 'ADMIN' };

beforeEach(() => {
  axios.post.mockReset().mockResolvedValue({ data: { token: 'fixture-token', user: fixture } });
  axios.get.mockReset().mockImplementation(url => Promise.resolve({
    data: url.endsWith('/auth/me')
      ? { user: { ...fixture, phoneNumber: null, whatsappOptIn: false } }
      : { configured: false, message: 'Offline fixture', catalog: [], count: 0 },
  }));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ metrics: {}, users: [] }) }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function login() {
  window.history.replaceState({}, '', '/login');
  render(<App />);
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: fixture.email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText('Welcome, Origin Fixture!');
}

it('sign-in posts credentials only to the configured API base', async () => {
  await login();
  expect(axios.post).toHaveBeenCalledWith(api + '/auth/login', {
    email: fixture.email, password: 'fixture-password',
  });
});

it('admin fetch uses configured base and live bearer token', async () => {
  await login();
  fireEvent.click(screen.getByRole('button', { name: 'Admin Dashboard' }));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(api + '/admin/metrics', {
    headers: { Authorization: 'Bearer fixture-token' },
  }));
});

it('catalog and profile lookups use the same configured base', async () => {
  await login();
  window.history.pushState({}, '', '/tests/catalog');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith(api + '/public/tests/catalog'));
  window.history.pushState({}, '', '/whatsapp');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith(api + '/auth/me', {
    headers: { Authorization: 'Bearer fixture-token' },
  }));
});

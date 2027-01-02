// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from '../src/App';

vi.mock('axios', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
const fixtureUser = { id: 42, name: 'Profile Fixture', email: 'fixture@example.test', role: 'STUDENT' };
const fixtureNumber = '+12025550123';
const profileUrl = 'http://localhost:5000/api/auth/me';
let profile;
beforeEach(() => {
  localStorage.clear();
  axios.post.mockReset().mockResolvedValue({ data: { token: 'fixture-session', user: fixtureUser } });
  profile = vi.fn();
  axios.get.mockReset().mockImplementation((url) => url === profileUrl
    ? profile()
    : Promise.resolve({ data: { configured: false, message: 'Service unavailable (fixture)' } }));
});
afterEach(() => cleanup());

async function openPreferences() {
  window.history.replaceState({}, '', '/login');
  render(<App />);
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: fixtureUser.email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText('Welcome, Profile Fixture!');
  window.history.pushState({}, '', '/whatsapp');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await screen.findByRole('heading', { name: 'Notification Preferences' });
}

it('loads authenticated profile preferences and pre-fills only the returned phone number', async () => {
  profile.mockResolvedValue({ data: { user: { ...fixtureUser, phoneNumber: fixtureNumber, whatsappOptIn: true } } });
  await openPreferences();
  await screen.findByText('✅ Subscribed');
  expect(screen.getByPlaceholderText('+14155551234').value).toBe(fixtureNumber);
  expect(axios.get).toHaveBeenCalledWith(profileUrl, { headers: { Authorization: 'Bearer fixture-session' } });
  expect(screen.getByRole('button', { name: /Opt Out/ }).disabled).toBe(false);
});

it('reports unknown state on a failed profile lookup and allows read-only retry', async () => {
  profile.mockRejectedValueOnce(new Error('fixture offline'))
    .mockResolvedValue({ data: { user: { ...fixtureUser, phoneNumber: fixtureNumber, whatsappOptIn: true } } });
  await openPreferences();
  await screen.findByRole('alert');
  expect(screen.queryByText('❌ Not Subscribed')).toBeNull();
  expect(screen.queryByRole('button', { name: /Opt In to Notifications/ })).toBeNull();
  expect(screen.getByPlaceholderText('+14155551234').disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Retry preferences' }));
  await screen.findByText('✅ Subscribed');
  expect(profile).toHaveBeenCalledTimes(2);
  expect(axios.post).toHaveBeenCalledTimes(1); // only fixture login, no messaging
});

it('does not assume a malformed response means unsubscribed', async () => {
  profile.mockResolvedValue({ data: { user: { ...fixtureUser, whatsappOptIn: 'false', phoneNumber: null } } });
  await openPreferences();
  await screen.findByRole('alert');
  expect(screen.queryByText('✅ Subscribed')).toBeNull();
  expect(screen.queryByText('❌ Not Subscribed')).toBeNull();
});

it('shows a confirmed unsubscribed user without a saved number', async () => {
  profile.mockResolvedValue({ data: { user: { ...fixtureUser, phoneNumber: null, whatsappOptIn: false } } });
  await openPreferences();
  await screen.findByText('❌ Not Subscribed');
  await waitFor(() => expect(screen.getByPlaceholderText('+14155551234').disabled).toBe(false));
  expect(screen.getByPlaceholderText('+14155551234').value).toBe('');
});

it('does not offer new opt-ins or manual delivery without recipient verification', async () => {
  profile.mockResolvedValue({ data: { user: { ...fixtureUser, phoneNumber: null, whatsappOptIn: false } } });
  await openPreferences();
  await screen.findByText('❌ Not Subscribed');
  expect(screen.queryByRole('button', { name: /Opt In to Notifications/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Send Test Message/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Send Message/ })).toBeNull();
  expect(screen.getByText(/new opt-ins and manual delivery are paused/i)).toBeTruthy();
  expect(axios.post).toHaveBeenCalledTimes(1);
});

it('withdraws consent only after the server confirms it', async () => {
  profile.mockResolvedValue({ data: { user: { ...fixtureUser, phoneNumber: fixtureNumber, whatsappOptIn: true } } });
  const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
  try {
    await openPreferences();
    await screen.findByText('✅ Subscribed');
    axios.post.mockResolvedValueOnce({ data: { success: true, data: { whatsappOptIn: false } } });
    fireEvent.click(screen.getByRole('button', { name: /Opt Out/ }));
    await screen.findByText('❌ Not Subscribed');
    expect(axios.post).toHaveBeenLastCalledWith(
      'http://localhost:5000/api/whatsapp/opt-out', {},
      { headers: { Authorization: 'Bearer fixture-session' } },
    );
  } finally {
    confirmation.mockRestore();
    alert.mockRestore();
  }
});

it('does not report unsubscribed after an ambiguous opt-out response', async () => {
  profile.mockResolvedValue({ data: { user: { ...fixtureUser, phoneNumber: fixtureNumber, whatsappOptIn: true } } });
  const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
  try {
    await openPreferences();
    await screen.findByText('✅ Subscribed');
    // A 200 with no confirmed false value is not proof of withdrawal.
    axios.post.mockResolvedValueOnce({ data: { success: true } });
    fireEvent.click(screen.getByRole('button', { name: /Opt Out/ }));
    await screen.findByRole('alert');
    expect(screen.queryByText('❌ Not Subscribed')).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry preferences' })).toBeTruthy();
  } finally {
    confirmation.mockRestore();
    alert.mockRestore();
  }
});

// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from '../src/App';

vi.mock('axios', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
const student = { id: 42, name: 'Fixture Student', email: 'student@example.test', role: 'STUDENT' };
const token = 'fixture-signed-token';

function start(path) {
  window.history.replaceState({}, '', path);
  return render(<App />);
}

async function signIn() {
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: student.email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(() => {
  localStorage.clear();
  axios.post.mockReset();
  axios.get.mockReset().mockResolvedValue({ data: { catalog: [] } });
  axios.post.mockResolvedValue({ data: { token, user: student } });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ metrics: {}, users: [], performance: [] }),
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('sign-in route and live session', () => {
  it('redirects anonymous admin requests without loading admin data', async () => {
    start('/admin');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(location.pathname).toBe('/login');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not trust a persisted demo identity', async () => {
    localStorage.setItem('token', 'demo-token');
    localStorage.setItem('user', JSON.stringify({ id: 1, role: 'ADMIN' }));
    start('/dashboard');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(location.pathname).toBe('/login');
  });

  it('student signs in, is denied an admin route, and can log out', async () => {
    start('/login');
    await signIn();
    await screen.findByText('Welcome, Fixture Student!');
    expect(screen.queryByRole('button', { name: 'Admin Dashboard' })).toBeNull();
    window.history.pushState({}, '', '/admin');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await screen.findByRole('heading', { name: 'Access Denied' });
    expect(fetch).not.toHaveBeenCalled();
    window.history.pushState({}, '', '/dashboard');
    window.dispatchEvent(new PopStateEvent('popstate'));
    fireEvent.click(await screen.findByRole('button', { name: 'Logout' }));
    await screen.findByRole('heading', { name: 'Sign in' });
  });

  it('admin uses the live token even if browser storage changes', async () => {
    axios.post.mockResolvedValue({ data: { token, user: { ...student, role: 'ADMIN' } } });
    start('/login');
    await signIn();
    localStorage.setItem('token', 'demo-token');
    fireEvent.click(await screen.findByRole('button', { name: 'Admin Dashboard' }));
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const calls = fetch.mock.calls.filter(([url]) => url.includes('/admin/'));
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([, options]) => options.headers.Authorization === 'Bearer ' + token)).toBe(true);
  });

  it('rejected login stays signed out with feedback', async () => {
    axios.post.mockRejectedValue({ response: { data: { message: 'Invalid email or password' } } });
    start('/login');
    await signIn();
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password');
    expect(location.pathname).toBe('/login');
  });

  it('malformed successful response cannot authenticate', async () => {
    axios.post.mockResolvedValue({ data: { token, user: { ...student, role: 'OWNER' } } });
    start('/login');
    await signIn();
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid sign-in response');
    expect(location.pathname).toBe('/login');
  });

  it('student registration uses the signup API and then authenticates through login', async () => {
    axios.post.mockResolvedValueOnce({ data: { user: student } });
    start('/login');
    fireEvent.click(await screen.findByRole('button', { name: 'Create a student account' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: student.name } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: student.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByText('Welcome, Fixture Student!');
    expect(axios.post.mock.calls.map(([url]) => url)).toEqual([
      'http://localhost:5000/api/auth/signup', 'http://localhost:5000/api/auth/login',
    ]);
  });

  it('signup is not an authenticated session when the follow-up login fails', async () => {
    axios.post.mockResolvedValueOnce({ data: { user: student } })
      .mockRejectedValueOnce({ response: { data: { message: 'Invalid email or password' } } });
    start('/login');
    fireEvent.click(await screen.findByRole('button', { name: 'Create a student account' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: student.name } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: student.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Account created, but sign-in failed');
    expect(location.pathname).toBe('/login');
  });

  it('counselor and WhatsApp requests use the current live token', async () => {
    start('/login');
    await signIn();
    await screen.findByText('Welcome, Fixture Student!');
    localStorage.setItem('token', 'demo-token');
    window.history.pushState({}, '', '/ai-counselor');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith(
      'http://localhost:5000/api/counseling/weaknesses',
      { headers: { Authorization: 'Bearer ' + token } },
    ));
    axios.get.mockResolvedValue({ data: { user: { whatsappOptIn: false, phoneNumber: null } } });
    window.history.pushState({}, '', '/whatsapp');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith(
      'http://localhost:5000/api/auth/me',
      { headers: { Authorization: 'Bearer ' + token } },
    ));
  });

  it('remount requires another login and never persists the token', async () => {
    const app = start('/login');
    await signIn();
    await screen.findByText('Welcome, Fixture Student!');
    expect(localStorage.getItem('token')).toBeNull();
    app.unmount();
    start('/dashboard');
    await screen.findByRole('heading', { name: 'Sign in' });
  });
});

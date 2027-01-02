import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login, signup, isAuthenticated } = useAuth();
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const result = register ? await signup(name, email, password) : await login(email, password);
    if (!result.success) setError(result.error);
    setBusy(false);
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow p-8">
        <p className="text-indigo-600 font-semibold mb-2">PrepPioneer</p>
        <h1 className="text-2xl font-bold mb-6">{register ? 'Create an account' : 'Sign in'}</h1>
        <form onSubmit={submit} className="space-y-4">
          {register && (
            <label className="block">
              Name
              <input className="block w-full border rounded p-2" autoComplete="name" value={name}
                onChange={event => setName(event.target.value)} required disabled={busy} />
            </label>
          )}
          <label className="block">
            Email
            <input className="block w-full border rounded p-2" type="email" autoComplete="email" value={email}
              onChange={event => setEmail(event.target.value)} required disabled={busy} />
          </label>
          <label className="block">
            Password
            <input className="block w-full border rounded p-2" type="password"
              autoComplete={register ? 'new-password' : 'current-password'} value={password}
              onChange={event => setPassword(event.target.value)} required disabled={busy} />
          </label>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button type="submit" disabled={busy}
            className="w-full rounded bg-indigo-600 text-white p-2 disabled:opacity-50">
            {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <button type="button" disabled={busy} className="mt-4 text-indigo-700 underline"
          onClick={() => { setRegister(!register); setError(''); setPassword(''); }}>
          {register ? 'Back to sign in' : 'Create a student account'}
        </button>
      </div>
    </main>
  );
}

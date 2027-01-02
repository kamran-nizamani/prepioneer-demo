import { createContext, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const AuthContext = createContext(null);
const ROLES = ['STUDENT', 'INSTRUCTOR', 'ADMIN'];

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

function validSession(data) {
  const { token, user } = data ?? {};
  return typeof token === 'string' && /^\S+$/.test(token) &&
    token !== 'demo-token' && user && Number.isSafeInteger(user.id) && user.id > 0 &&
    typeof user.name === 'string' && typeof user.email === 'string' &&
    ROLES.includes(user.role);
}

function errorMessage(error, fallback) {
  const message = error.response?.data?.message;
  return typeof message === 'string' && message.trim() ? message : fallback;
}

export const AuthProvider = ({ children }) => {
  // Only a successful API login can establish this in-memory session.
  // Reloading the application requires another login until secure restoration exists.
  const [session, setSession] = useState(null);

  useEffect(() => {
    // Remove credentials saved by the old demo. Storage is never a source of identity.
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {
      // The app can still operate when browser storage is disabled.
    }
  }, []);

  const login = async (email, password) => {
    try {
      const { data } = await axios.post(`${API_BASE_URL}/auth/login`, { email, password });
      if (!validSession(data)) {
        return { success: false, error: 'Invalid sign-in response' };
      }
      setSession({ token: data.token, user: data.user });
      return { success: true };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Login failed') };
    }
  };

  const signup = async (name, email, password) => {
    try {
      await axios.post(`${API_BASE_URL}/auth/signup`, { name, email, password });
      const result = await login(email, password);
      return result.success ? result : {
        success: false,
        error: 'Account created, but sign-in failed. Switch to sign in and try again.',
      };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Signup failed') };
    }
  };

  const logout = () => setSession(null);

  return (
    <AuthContext.Provider value={{
      user: session?.user ?? null,
      token: session?.token ?? null,
      loading: false,
      login,
      signup,
      logout,
      isAuthenticated: session !== null,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

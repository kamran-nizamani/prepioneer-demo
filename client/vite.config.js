import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveApiBase } from './src/config/api-base.js';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_API_BASE_URL');
  // Invalid build-time origins must fail the build, not silently send
  // credentials to an unexpected address or fail only in the browser.
  resolveApiBase(env.VITE_API_BASE_URL, command === 'serve');

  return {
    plugins: [react()],
    base: './',
    server: {
      port: 5173,
      open: true
    }
  };
});

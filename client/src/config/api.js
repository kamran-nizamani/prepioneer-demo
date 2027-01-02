import { resolveApiBase } from './api-base';

export const API_BASE_URL = resolveApiBase(
  import.meta.env.VITE_API_BASE_URL,
  import.meta.env.DEV,
);

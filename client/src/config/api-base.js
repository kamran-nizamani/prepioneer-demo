// Only build-time configuration can choose the API origin. Never read it
// from a query string, session storage, or other user-controlled browser data.
const apiPath = /^\/(?:[A-Za-z0-9_-]+\/)*api\/?$/;

export function resolveApiBase(configured, development = false) {
  if (configured === undefined || configured === '') {
    return development ? 'http://localhost:5000/api' : '/api';
  }
  const invalid = () => new Error('VITE_API_BASE_URL must be an HTTPS API base or a same-origin /api path');
  if (typeof configured !== 'string' || /[\s\\?#]/.test(configured)) throw invalid();
  if (apiPath.test(configured)) return configured.replace(/\/$/, '');

  if (!/^https?:\/\//.test(configured)) throw invalid();
  // Validate the raw path as well as the parsed URL, before URL normalization
  // can remove segments such as "..".
  const rawPath = configured.match(/^https?:\/\/[^/]+(\/.*)$/)?.[1];
  if (!rawPath || !apiPath.test(rawPath)) throw invalid();

  const url = new URL(configured);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || !apiPath.test(url.pathname) ||
      !(url.protocol === 'https:' || (development && loopback && url.protocol === 'http:'))) {
    throw invalid();
  }
  return url.origin + url.pathname.replace(/\/$/, '');
}

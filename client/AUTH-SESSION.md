# Demo authentication

The frontend no longer creates a default administrator or sends a demo token. The
sign-in route uses the existing backend signup/login API, and authenticated routes
receive the current token and user returned by login. Authentication is held in
memory only; a full page refresh requires signing in again. The previous demo's
local storage credentials are discarded, and API calls use the live context.

This change is paired with the server auth-boundary branch. The server remains the
authority for verifying tokens and authorizing each route. It does not implement
token revocation or a persistent sign-in mechanism. The WhatsApp profile endpoint
and production API origin are existing integration gaps; this change does not
claim that provider features are operational.

Run `npm ci`, `npm test` and `npm run build` from `client/`. The frontend tests
exercise the app router and sign-in forms with mocked HTTP responses; they do not
call a real server or provider, and jsdom is not a real-browser test.

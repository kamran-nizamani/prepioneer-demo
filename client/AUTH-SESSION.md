# Demo authentication

The frontend no longer creates a default administrator or sends a demo token. The
sign-in route uses the existing backend signup/login API, and authenticated routes
receive the current token and user returned by login. Authentication is held in
memory only; a full page refresh requires signing in again. The previous demo's
local storage credentials are discarded, and API calls use the live context.

This change is paired with the server auth-boundary branch. The server remains the
authority for verifying tokens and authorizing each route. It does not implement
token revocation or a persistent sign-in mechanism.

The authenticated `GET /api/auth/me` reads only the requesting user's current
profile and notification preferences, with no caching. It refuses missing
accounts or a changed role; this check is specific to the profile route, not
global token invalidation. The API exposes the stored WhatsApp number as
`phoneNumber`. The preferences screen shows unknown/loading/error states rather
than assuming the account is unsubscribed, and retry only reloads the profile.

The production API origin and the existing WhatsApp opt-in/opt-out controller
identity and field mismatches remain separate integration gaps. The profile tests
use a disposable SQLite database and synthetic users; the UI tests use mocked
HTTP. No real messages, provider calls or deployment are involved.

Run `npm ci`, `npm test` and `npm run build` from `client/`. The frontend tests
exercise the app router and sign-in forms with mocked HTTP responses; they do not
call a real server or provider, and jsdom is not a real-browser test.

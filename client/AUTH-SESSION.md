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

The frontend now uses one build-time API base for all requests. Set the public
`VITE_API_BASE_URL` to an HTTPS API URL ending in `/api` (for example, the
reserved fixture `https://api.example.test/api`) when building the client for
a separately hosted backend. No tokens, keys, passwords or other secrets belong
in a Vite variable. The default is `http://localhost:5000/api` only during
development, and `/api` in a production build. The latter requires a same-origin
reverse proxy; the standalone nginx container returns 503 for unproxied API
requests. The Docker build accepts `--build-arg VITE_API_BASE_URL=...`; its
workflow reads the public repository variable of the same name. Configure the
backend's `CLIENT_URL` for the actual client origin when deploying cross-origin.
No live URL or pipeline secret was configured. This branch has not been deployed.

The legacy WhatsApp sending controller is not mounted on HTTP routes while
recipient ownership and delivery authorization are unverified. Manual sends
and new opt-ins return 503, independent of any configured provider. Opt-out uses
only the signed token subject, keeps the stored number unchanged, is idempotent,
and does not send a message. The UI confirms withdrawal only after a successful
response with an explicit false preference; ambiguous responses are rechecked.
The read-only phone field cannot change recipient ownership.

This is a manual HTTP delivery boundary, not a guarantee that all automated
delivery is paused. Existing scheduled delivery and provider services are
unmodified; their handling of legacy opt-ins and in-flight sends needs a
separate review. No real account, provider, or messaging operation is tested. The profile tests
use a disposable SQLite database and synthetic users; the UI tests use mocked
HTTP. No real messages, provider calls or deployment are involved.

Run `npm ci`, `npm test` and `npm run build` from `client/`. The frontend tests
exercise the app router and sign-in forms with mocked HTTP responses; they do not
call a real server or provider, and jsdom is not a real-browser test.

# Step 5: Session and Token Lifecycle

Date: 2026-07-19
Status: PASS WITH WARNINGS

## Scope

Performed only Step 5: mobile session restoration, refresh rotation, concurrent `401` handling, logout/revocation, account-status invalidation, and secure cleanup. Backend code and backend environment files remained read-only.

## Files Created Or Modified

- Modified: `src/app/session/session-controller.ts`
- Modified: `src/app/session/session-controller.test.ts`
- Modified: `src/shared/api/api-client.ts`
- Modified: `src/shared/api/api.test.ts`
- Modified: `src/shared/storage/secure-token-storage.ts`
- Created: `src/shared/storage/secure-token-storage.test.ts`
- Created: `docs/integration/STEP_05_SESSION_TOKEN_LIFECYCLE.md`

Backend files changed: none.

Environment files changed: none.

## Session States And Transitions Verified

Verified existing state model:

- `BOOTSTRAPPING`: initial app/session state while SecureStore refresh-token lookup and restoration run.
- `UNAUTHENTICATED`: no refresh token or explicit local logout cleanup.
- `AUTHENTICATED_CUSTOMER`: active customer with access token in memory and refresh token in SecureStore.
- `AUTHENTICATED_SALESPERSON_ACTIVE`: active salesperson with access token in memory and refresh token in SecureStore.
- `SESSION_EXPIRED`: terminal expired/invalid credential state with local auth cleared.
- `SALESPERSON_PENDING_INFORMATION`: terminal hard-stop state with local auth cleared.
- `SALESPERSON_BLOCKED`: terminal hard-stop state with local auth cleared.

Navigation remains guarded by `RootNavigator` state selection. Bootstrap renders only the loader, unauthenticated renders auth screens, protected tabs render only for customer/active-salesperson states, and pending/blocked/expired states render no protected tabs or protected history.

## Mobile Corrections Made

Fixed one concrete lifecycle issue:

- A failed refresh that had already moved the controller to `SALESPERSON_PENDING_INFORMATION` or `SALESPERSON_BLOCKED` could be overwritten by the API client's generic `onSessionExpired` callback. `SessionController.clearExpired(...)` now no-ops when the controller is already in `SESSION_EXPIRED`, `SALESPERSON_PENDING_INFORMATION`, or `SALESPERSON_BLOCKED`.

Hardened concurrent failure behavior:

- `createApiClient(...)` now coalesces `onSessionExpired` notifications while a failed-refresh cleanup notification is in flight. This prevents a burst of concurrent `401` failures from running repeated cleanup/navigation side effects.

Hardened SecureStore failure reporting:

- `secureRefreshTokenStorage` now converts SecureStore failures to a generic `Secure storage operation failed` error rather than propagating arbitrary underlying error messages.

## Cold-Start Restoration Result

Mocked tests verified:

- No refresh token: enters `UNAUTHENTICATED`, does not call refresh, access token remains memory-empty.
- Valid refresh token: sends current refresh token, stores rotated refresh token, stores access token only in memory, restores customer or active salesperson state.
- Invalid/expired refresh token: clears access token, refresh token, query cache, selected-customer context, and enters `SESSION_EXPIRED`.
- SecureStore read failure: enters safe unauthenticated state without refresh attempt.
- SecureStore write failure while saving rotated refresh token: fails closed and clears local session.
- Pending/blocked salesperson restoration: maps to the established hard-stop states and clears tokens.

The current backend refresh response returns the user identity with tokens, so cold-start restoration does not separately call `/auth/me`. `/auth/me` remains verified after login/refresh as the authenticated profile source.

## Refresh-Token Rotation Result

Mocked tests verified rotated refresh persistence and memory-only access-token updates.

Real backend smoke verified:

- Customer signup/login returned token pair.
- `POST /auth/refresh-token` with the current refresh token succeeded.
- Refreshed response returned an access token and a rotated refresh token.
- Rotated refresh token differed from the previous refresh token.
- Reusing the old refresh token returned HTTP 401.
- `/auth/me` succeeded with the refreshed access token.

No token values were printed; only boolean presence and rotation comparison were reported.

## Concurrent `401` And Single-Flight Result

Verified by focused tests:

- `SessionController.refreshAccessToken()` is single-flight: simultaneous callers share one refresh operation and receive the same access token.
- A failed single-flight refresh rejects queued callers and clears the local session.
- The API interceptor retries eligible protected requests once after refresh.
- The API interceptor coalesces failed-refresh session-expiry cleanup notifications across concurrent protected `401` responses.
- Refresh requests marked with skip flags do not recursively refresh.

## Retry-Policy Result

Verified existing retry policy:

- Safe retry policy permits capped retries only for retryable `GET` query operations.
- Non-retryable statuses such as 400, 401, 403, 404, and 409 are not retried by query policy.
- Mutations, uploads, and order creation are not retried by the general request retry policy.
- Auth refresh interceptor retries each original protected request at most once.
- Login, signup, logout, refresh-token, and forgot-password calls use explicit skip-auth/skip-refresh behavior where applicable.

## Logout And Revocation Result

Mocked tests verified:

- Logout reads the stored refresh token and attempts one backend logout call.
- Local cleanup is authoritative even if backend logout fails.
- Access token memory is cleared.
- Refresh token storage deletion is attempted.
- User-scoped query cache and selected-customer context are cleared.
- If SecureStore deletion fails, memory/cache/navigation still clear and the user is not trapped in authenticated UI.

Real backend smoke verified:

- `POST /auth/logout` succeeded with the rotated refresh token.
- Refreshing with the logged-out/revoked refresh token returned HTTP 401.

## Invalid, Expired, Or Reused Token Handling

Verified outcomes:

- Missing refresh token: safe unauthenticated state.
- Invalid refresh token: `SESSION_EXPIRED`, local tokens cleared.
- Expired refresh response: `SESSION_EXPIRED` with safe message, no raw backend detail surfaced.
- Reused rotated refresh token: backend returned HTTP 401 in real smoke.
- Revoked refresh token after logout: backend returned HTTP 401 in real smoke.
- Malformed token response: normalized to safe failure and local session clears.
- Backend unavailable during logout: mocked as remote logout failure; local cleanup still succeeds.

## Pending/Blocked Salesperson Restoration Result

Mocked tests verified:

- Active salesperson can restore an authenticated session.
- Pending salesperson restoration enters `SALESPERSON_PENDING_INFORMATION` and clears tokens.
- Blocked/inactive salesperson restoration enters `SALESPERSON_BLOCKED` and clears tokens.
- Generic unknown `403` is not classified as blocked.
- The interceptor no longer overwrites pending/blocked hard-stop states with generic `SESSION_EXPIRED` after refresh failure.

Real active/blocked salesperson fixture smoke was not run because approved/blocked fixtures were not available and Step 5 forbids manually bypassing backend approval rules.

## Private Cache Cleanup Result

Verified by controller and context tests:

- Terminal refresh failure clears user-scoped React Query cache via the provider callback.
- Logout clears user-scoped React Query cache via the provider callback.
- Pending/blocked transitions clear selected salesperson customer context.
- Salesperson customer context clears when the active salesperson changes or session leaves active-salesperson state.
- Navigation tests confirm protected screens are not present in pending, blocked, expired, unauthenticated, or bootstrapping states.

## Real Backend Smoke Tests Versus Mocked Tests

Real backend smoke tests performed against `http://localhost:5000/api/v1`:

- Health: PASS, database connected.
- Customer signup: PASS.
- Customer login: PASS.
- Refresh-token call: PASS.
- Rotated refresh token differs from previous token: PASS.
- Old refresh token reuse rejected: PASS, HTTP 401.
- `/auth/me` with refreshed access token: PASS.
- Logout with current refresh token: PASS.
- Refresh after logout rejected: PASS, HTTP 401.

Mocked tests covered cases not safely fixture-backed locally:

- SecureStore read/write/delete failures.
- Concurrent `401` refresh success/failure behavior.
- Refresh endpoint recursion prevention.
- Logout backend failure local cleanup.
- Pending/blocked salesperson restoration and hard-stop navigation.
- Cache and selected-customer cleanup.

## Commands And Test Results

- `npx jest src/app/session/session-controller.test.ts src/shared/api/api.test.ts --runInBand`
  - PASS: 2 suites, 57 tests.
- `npx jest src/app/navigation/root-navigator.test.tsx --runInBand --testTimeout=30000`
  - PASS: 1 suite, 15 tests.
- `npx jest src/app/session/session-controller.test.ts src/shared/api/api.test.ts src/shared/storage/secure-token-storage.test.ts src/app/navigation/root-navigator.test.tsx src/features/customers/context/salesperson-customer-context.test.tsx src/features/auth/api/customer-login-api.test.ts src/features/auth/api/customer-signup-api.test.ts src/features/auth/api/salesperson-login-api.test.ts src/features/auth/api/salesperson-signup-api.test.ts --runInBand --testTimeout=30000`
  - PASS: 9 suites, 98 tests.
- `npm run typecheck`
  - PASS.
- `npm run lint`
  - PASS with 5 existing warnings outside Step 5 production code:
    - `src/app/navigation/root-navigator.test.tsx`: four `require()` style import warnings.
    - `src/features/home/screens/home-screen.tsx`: one unused `AppButton` warning.

One earlier focused run without the longer navigation timeout failed only because `root-navigator.test.tsx` exceeded Jest's default 5-second per-test timeout; the same file passed when rerun with `--testTimeout=30000`.

## Secrets Exposed

None. Token values were not logged or written to the report. Smoke output reported only token presence, rotation comparison, HTTP statuses, role, and non-sensitive user display name.

## Remaining Warnings

- Active/blocked salesperson real lifecycle smoke still needs safe backend fixtures or an admin-approved fixture workflow.
- The backend still takes long enough to start that health checks should wait for `MongoDB connected` and `Server listening on port 5000` before probing.
- Lint warnings remain pre-existing and outside Step 5 production changes.

## Step 6 Readiness

Step 6 can proceed. Session bootstrap, refresh rotation, concurrent `401` behavior, retry eligibility, logout cleanup, token revocation, pending/blocked invalidation, and private-cache cleanup are verified with focused tests and real backend smoke where safe fixtures existed.

# Step 4: Authentication Integration

Date: 2026-07-19
Status: PASS WITH WARNINGS

## Scope

Performed only the Step 4 mobile authentication integration pass. Backend code and backend environment files were treated as read-only.

## Files Created Or Modified

- Created: `src/features/auth/api/customer-login-api.test.ts`
- Modified: `.env`
- Modified: `src/features/home/hooks/use-home-data.test.tsx`
- Created: `docs/integration/STEP_04_AUTHENTICATION_INTEGRATION.md`

Backend files changed: none.

## Effective API Base URL Construction

Mobile API construction remains centralized in `src/shared/api/api-config.ts`:

```text
EXPO_PUBLIC_API_BASE_URL=http://10.198.153.152:5000
buildApiBaseUrl(...) => http://10.198.153.152:5000/api/v1
/auth/customer/login => http://10.198.153.152:5000/api/v1/auth/customer/login
```

The mobile `.env` value was corrected from a value that included `/api/v1` to host-and-port only. `.env.local` already used host-and-port only. No IP was hardcoded into source files.

For same-machine backend smoke testing, `http://localhost:5000/api/v1` was used directly from the shell.

## Backend Reachability

Initial probes failed before the backend was running:

- `GET http://localhost:5000/api/v1/health`: unable to connect.
- `GET http://10.198.153.152:5000/api/v1/health`: timed out.

The first sandboxed `npm run dev` attempt failed with `spawn EPERM`. The approved elevated retry started the existing backend script successfully. Backend logs confirmed:

```text
MongoDB connected
Server listening on port 5000
```

Live health smoke result:

```json
{
  "status": "ok",
  "database": "connected",
  "service": "hardware-wholesale-backend"
}
```

## Customer Authentication

Production screen/API wiring was already connected:

- `CustomerLoginScreen` calls `loginCustomer(...)` and then `session.establishSession(...)`.
- `CustomerSignupScreen` calls `signupCustomer(...)` and then `session.establishSession(...)`.
- Login/signup request payloads match the Step 2 contract: `email` or `phone` plus `password` for login; `name`, `phone`, `email`, `password`, optional `panOrGst` for signup.
- Auth header and auth refresh retry are skipped for unauthenticated auth endpoints.
- Submit state prevents duplicate requests in the screen tests.
- Backend errors are normalized and displayed through the existing safe error paths.

Live smoke result with generated Step 4 customer data:

- Customer signup: PASS, returned customer role and both access/refresh tokens.
- Customer login: PASS, returned customer role and both access/refresh tokens.
- Authenticated identity: PASS, `/auth/me` returned `Codex Step4 Customer`, role `customer`, active `true`.

## Salesperson Authentication

Production screen/API wiring was already connected:

- `SalespersonSignupScreen` calls `signupSalesperson(...)` and enters the existing pending state without establishing a protected session.
- `SalespersonLoginScreen` calls `loginSalesperson(...)` and establishes a session only for an active salesperson response.
- Pending login maps to `SALESPERSON_PENDING_INFORMATION` only when the normalized authorization error message indicates pending approval.
- Blocked/inactive login maps to `SALESPERSON_BLOCKED` only when the normalized authorization error message indicates blocked, inactive, or not active.
- Unknown `403` responses are not classified as blocked.
- Pending/blocked paths clear stale local auth and do not store tokens.

Live smoke result with generated Step 4 salesperson data:

- Salesperson signup: PASS, returned role `salesperson`, status `pending`, no tokens.
- Pending salesperson login: PASS, returned HTTP 403.
- Active salesperson login: not executed; no approved salesperson fixture was available and this step cannot manually bypass approval.
- Blocked salesperson login: not executed; no blocked salesperson fixture was available and this step cannot manually block without admin workflow/fixtures.

## `/auth/me`

Production mapping:

- `getHomeProfile(...)` calls `GET /auth/me` through the authenticated API client.
- Bearer token attachment is handled by the shared Axios request interceptor.
- Customer fields map from `id` or `_id` and preserve `role`, `category`, and `isActive`.
- Salesperson fields map from `id` or `_id` and preserve `role`, `status`, and `isActive`.

Live smoke result:

- Customer `/auth/me`: PASS.
- Active salesperson `/auth/me`: not executed because no approved salesperson fixture was available.

## Forgot Password

Production screen/API wiring was already connected:

- Send OTP: `POST /auth/forgot-password/send-otp` with `{ email, role }`.
- Verify OTP: `POST /auth/forgot-password/verify-otp` with `{ email, role, otp }`, parsing `resetToken`.
- Reset password: `POST /auth/forgot-password/reset-password` with `{ resetToken, newPassword }`.
- Passwords, OTPs, and reset tokens are not logged by mobile code.
- Reset endpoints skip auth header and auth-refresh retry.

Live smoke result:

- Send OTP reached the backend and failed with HTTP 502: `Unable to send password reset email` in backend logs.
- This confirms API reachability and external email-delivery boundary behavior, but local OTP delivery could not be verified.
- OTP verify/reset were not executed against the real backend because no OTP was delivered and bypassing OTP security is out of scope.

## Error Handling

Production error handling did not require changes. Existing behavior was verified by tests:

- HTTP 400 => `validation`
- HTTP 401 => `authentication`
- HTTP 403 => `authorization`
- HTTP 409 => `conflict`
- HTTP 429 => `rate_limit`
- Malformed success envelopes normalize to `unknown`.
- Token values are excluded from normalized diagnostics.
- Salesperson pending/blocked UI states are message-aware rather than treating every `403` as blocked.

## Token Security Verification

Verified by code inspection and tests:

- Access token remains memory-only in `src/app/session/access-token-memory.ts`.
- Refresh token remains SecureStore-only via `src/shared/storage/secure-token-storage.ts`.
- Auth endpoints do not attach stale bearer tokens.
- Customer and active salesperson sessions store only refresh tokens in storage and keep access tokens in memory.
- Pending and blocked salesperson states clear access token memory, refresh token storage, user-scoped cache, and selected customer state.
- No passwords, OTPs, reset tokens, access tokens, or refresh tokens were printed in test output or the smoke-test report output.

## Test Evidence

Mocked/focused tests:

- `npx jest src/features/auth/api/customer-login-api.test.ts src/features/auth/api/customer-signup-api.test.ts src/features/auth/api/salesperson-login-api.test.ts src/features/auth/api/salesperson-signup-api.test.ts src/features/auth/api/forgot-password-api.test.ts src/features/home/hooks/use-home-data.test.tsx src/app/session/session-controller.test.ts src/shared/api/api.test.ts --runInBand`
  - PASS: 8 suites, 87 tests.
- `npx jest src/features/auth/screens/customer-login-submit.test.tsx src/features/auth/screens/customer-login-form.test.tsx src/features/auth/screens/customer-signup-screen.test.tsx src/features/auth/screens/salesperson-login-screen.test.tsx src/features/auth/screens/salesperson-signup-screen.test.tsx src/features/auth/screens/forgot-password-screen.test.tsx src/features/auth/screens/otp-verification-screen.test.tsx src/features/auth/screens/reset-password-screen.test.tsx src/features/auth/hooks/use-otp-resend.test.ts --runInBand`
  - PASS: 9 suites, 81 tests.

Static checks:

- `npm run typecheck`: PASS.
- `npm run lint`: PASS with 5 existing warnings outside Step 4 files:
  - `src/app/navigation/root-navigator.test.tsx`: four `require()` style import warnings.
  - `src/features/home/screens/home-screen.tsx`: one unused `AppButton` warning.

Real backend smoke tests:

- Health: PASS.
- MongoDB connection: PASS by backend startup log and health response.
- Customer signup: PASS.
- Customer login: PASS.
- Customer `/auth/me`: PASS.
- Salesperson pending signup: PASS.
- Salesperson pending login: PASS, HTTP 403.
- Active salesperson login: not run, no approved fixture available.
- Blocked salesperson login: not run, no blocked fixture available.
- Forgot-password send OTP: reached backend, HTTP 502 from email delivery service.

## Environment Files Changed

- `.env`: changed to `EXPO_PUBLIC_API_BASE_URL=http://10.198.153.152:5000`.

No backend environment files were read for values or changed.

## Secrets Exposed

None. Smoke-test output reported only token presence booleans, not token values. OTP/reset-token/password values were not logged in the report.

## Remaining Warnings

- Active and blocked salesperson live-login smoke tests require approved/blocked fixtures or an admin approval/block workflow; none was available in Step 4 without bypassing backend approval rules.
- Forgot-password local delivery is blocked by the backend email provider path returning HTTP 502. The mobile request shape and error handling are covered by focused tests.
- The backend startup took long enough that initial health checks failed before the server bound to port 5000.
- Lint has 5 pre-existing warnings outside Step 4 files.

## Step 5 Readiness

Step 5 can proceed. Mobile auth endpoints, auth UI submit states, session handoff, token placement, pending/blocked salesperson guards, `/auth/me`, and forgot-password request shapes are connected and covered by focused tests. Step 5 should focus on refresh-token lifecycle, app restart restoration, logout/revocation behavior, and any fixture-backed active/blocked salesperson lifecycle checks.

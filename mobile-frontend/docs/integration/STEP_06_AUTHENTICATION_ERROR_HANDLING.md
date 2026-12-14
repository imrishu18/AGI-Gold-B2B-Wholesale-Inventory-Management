# Step 6: Authentication Error Handling

Date: 2026-07-19
Status: PASS WITH WARNINGS

## Scope

Performed only Step 6: authentication error normalization, auth-screen presentation, negative-path tests, and safe local backend smoke verification. Backend code and backend environment files remained read-only.

## Files Created Or Modified

- Created: `src/features/auth/errors/auth-error-handling.ts`
- Created: `src/features/auth/errors/auth-error-handling.test.ts`
- Modified: `src/features/auth/screens/customer-login-screen.tsx`
- Modified: `src/features/auth/screens/customer-signup-screen.tsx`
- Modified: `src/features/auth/screens/salesperson-login-screen.tsx`
- Modified: `src/features/auth/screens/salesperson-signup-screen.tsx`
- Modified: `src/features/auth/screens/forgot-password-screen.tsx`
- Modified: `src/features/auth/screens/otp-verification-screen.tsx`
- Modified: `src/features/auth/screens/reset-password-screen.tsx`
- Modified: `src/features/auth/hooks/use-otp-resend.ts`
- Created: `docs/integration/STEP_06_AUTHENTICATION_ERROR_HANDLING.md`

Backend files changed: none.

Environment files changed: none.

## Final Normalized Error Categories

The shared API layer still normalizes transport/backend failures into existing lower-level kinds. Step 6 adds an auth-specific category layer in `auth-error-handling.ts`:

- `VALIDATION_ERROR`
- `INVALID_CREDENTIALS`
- `DUPLICATE_ACCOUNT`
- `SALESPERSON_PENDING_INFORMATION`
- `SALESPERSON_BLOCKED`
- `SESSION_EXPIRED`
- `RATE_LIMITED`
- `NETWORK_UNAVAILABLE`
- `REQUEST_TIMEOUT`
- `SERVICE_UNAVAILABLE`
- `UNKNOWN_ERROR`

These categories are mobile-derived from HTTP status, normalized error kind, backend message, and auth screen context. They do not require backend `code` fields.

## Validation-Error Handling Result

Verified and standardized:

- Backend validation envelopes with `errors` map to field-level messages when paths are usable.
- Field paths such as `body.email`, `body.password`, and `body.newPassword` are safely mapped to screen fields.
- Missing or unexpected validation structures fall back to safe form-level messages.
- Client validation remains in place before submit.
- Failed submits restore usable form state so the user can correct input and resubmit.

## Invalid-Credentials And Duplicate-Account Result

Verified behavior:

- Customer login `401 Invalid credentials` maps to `INVALID_CREDENTIALS` and shows `Invalid email, phone or password.`
- Salesperson login `401 Invalid credentials` maps to `INVALID_CREDENTIALS` and shows the same safe message.
- Customer duplicate signup `409 Customer account already exists` maps to `DUPLICATE_ACCOUNT` and shows customer-specific duplicate copy.
- Salesperson duplicate signup maps to `DUPLICATE_ACCOUNT` and shows salesperson-specific duplicate copy.
- Raw backend objects, stack traces, URLs, ports, passwords, OTPs, reset tokens, and token values are not rendered.

## Pending And Blocked Salesperson Result

Verified behavior:

- Pending salesperson authorization errors map to `SALESPERSON_PENDING_INFORMATION` only when the backend message indicates pending approval.
- Blocked/inactive salesperson authorization errors map to `SALESPERSON_BLOCKED` only when the backend message indicates blocked, inactive, or not active.
- Generic `403` authorization failures are not classified as blocked.
- Existing Step 5 protection remains intact: pending/blocked states clear stale auth material, stay outside protected navigation, and are not overwritten by generic session-expired handling.

## Network And Timeout Result

Verified behavior:

- Network failures map to `NETWORK_UNAVAILABLE` and screens show retry guidance without exposing URLs or Axios internals.
- Request timeouts map to `REQUEST_TIMEOUT` and screens show safe timeout retry guidance.
- Backend `5xx` and external-service failures map to `SERVICE_UNAVAILABLE` and use surface-specific temporary-unavailable messages.
- Authentication mutations are not blindly retried, preserving duplicate-submit and duplicate-account safety.

## Rate-Limit Handling Result

Verified behavior:

- HTTP `429` maps to `RATE_LIMITED`.
- Login/signup screens show `Too many attempts. Please try again later.`
- Forgot-password send/resend shows password-reset cooldown guidance.
- OTP verification shows `Maximum OTP attempts exceeded. Please request a new code.`
- No stress test was run to force broad rate limits.

## Session-Expiry Regression Result

Step 5 session lifecycle behavior remains intact:

- Terminal refresh failure becomes `SESSION_EXPIRED`.
- Pending and blocked salesperson hard-stop states are not overwritten.
- Concurrent failed refresh notifications remain coalesced.
- Protected screens do not remain visible after terminal auth failure.

## Authentication-Screen Presentation Changes

Auth screens now share `auth-error-handling.ts` for category classification, surface-specific messages, normalized-error detection, and backend field-path mapping.

Updated screens/hooks:

- Customer login.
- Customer signup.
- Salesperson login.
- Salesperson signup.
- Forgot password.
- OTP verification.
- Reset password.
- OTP resend hook.

Existing UI patterns were preserved: inline accessible alerts, disabled duplicate submission, loading states, field-level errors, error clearing/replacement on edit or retry, and no raw error-object rendering.

## Real Backend Smoke Tests Versus Mocked Tests

Real backend smoke tests performed against `http://localhost:5000/api/v1`:

- Health: PASS, database connected.
- Invalid customer credentials: PASS, HTTP 401, safe envelope message `Invalid credentials`.
- Duplicate customer signup data: PASS, HTTP 409, safe envelope message `Customer account already exists`.
- Pending salesperson login: PASS, HTTP 403, safe envelope message `Salesperson account is pending approval`.
- Invalid salesperson credentials: PASS, HTTP 401, safe envelope message `Invalid credentials`.
- Forgot-password external-service failure: PASS, HTTP 502, safe envelope message `Unable to send password reset email`.

Mocked tests covered:

- Backend validation errors with field paths.
- Validation errors without reliable field paths.
- Invalid credentials.
- Duplicate customer and salesperson registration.
- Pending salesperson mapping.
- Blocked salesperson mapping.
- Generic `403` not mapped to blocked.
- Network unavailable.
- Timeout.
- Rate limit.
- Backend/server and external-service failures.
- OTP email-service `502` handling.
- Sensitive-value non-exposure in auth-facing messages.
- Submit state recovery after failed requests.
- Concurrent session-expiry notification coalescing from Step 5.

Blocked salesperson real smoke remains test-backed because no safe blocked fixture was available.

## Commands And Test Results

- `npm run typecheck`
  - PASS.
- `npx jest src/features/auth/errors/auth-error-handling.test.ts src/shared/api/api.test.ts src/features/auth/api/customer-login-api.test.ts src/features/auth/api/customer-signup-api.test.ts src/features/auth/api/salesperson-login-api.test.ts src/features/auth/api/salesperson-signup-api.test.ts src/features/auth/api/forgot-password-api.test.ts src/features/auth/screens/customer-login-submit.test.tsx src/features/auth/screens/customer-login-form.test.tsx src/features/auth/screens/customer-signup-screen.test.tsx src/features/auth/screens/salesperson-login-screen.test.tsx src/features/auth/screens/salesperson-signup-screen.test.tsx src/features/auth/screens/forgot-password-screen.test.tsx src/features/auth/screens/otp-verification-screen.test.tsx src/features/auth/screens/reset-password-screen.test.tsx src/features/auth/hooks/use-otp-resend.test.ts src/app/session/session-controller.test.ts --runInBand --testTimeout=30000`
  - PASS: 17 suites, 169 tests.
- `npm run lint`
  - PASS with 5 existing warnings outside Step 6 production code:
    - `src/app/navigation/root-navigator.test.tsx`: four `require()` style import warnings.
    - `src/features/home/screens/home-screen.tsx`: one unused `AppButton` warning.

## Secrets Exposed

None. Test and smoke outputs did not include token values, passwords, OTPs, or reset tokens. Smoke output included only statuses and safe backend messages.

## Remaining Warnings

- Blocked salesperson runtime error behavior still needs a safe blocked fixture or admin workflow; mocked tests cover the classification and hard-stop behavior.
- The backend OTP email path still returns HTTP 502 in local smoke, so actual email delivery remains unavailable locally.
- Existing lint warnings remain outside Step 6 production changes.

## Step 7 Readiness

Step 7 can proceed. Authentication error normalization and presentation are now centralized for auth screens, real backend negative auth cases were smoke-tested, and Step 5 session-expiry/pending/blocked behavior remains verified.

# Step 7: Authentication and Session Management

## Objective
Implement the admin login UI, authentication state architecture, protected routing, session bootstrap states, logout orchestration, and session-expiry behavior using a contract-neutral frontend architecture (the backend authentication transport is not yet built).

## Implementation Details

### Auth Gateway
- Created `src/auth/gateway.ts` defining the `AuthGateway` interface.
- Implemented `FakeAuthGateway` that fakes network requests (500ms delay) and throws a 'No session' error on `restoreSession` by default.
- Implemented rate limiting and invalid credential simulation logic for `admin@example.com` / `password123`.

### Auth Provider
- Created `src/auth/AuthProvider.tsx` to manage authentication state across the application.
- Supports `bootstrapping`, `authenticated`, and `unauthenticated` states.
- Re-exports a `useAuth` hook for context consumption.
- Performs `queryClient.clear()` upon logout to securely drop cached queries.

### Session Management & Concurrency
- Created `src/lib/single-flight.ts` to implement single-flight caching, preventing concurrent identical operations from hitting the gateway simultaneously (used during session restoration).
- Added `src/test/single-flight.test.ts` to verify concurrency controls.

### Login UI
- Created `src/features/auth/Login.tsx` utilizing React Hook Form and Zod for client-side validation.
- Implements loading states, error presentation, and password visibility toggling.
- Re-uses `Input`, `Label`, `Button`, and `InlineAlert` from the design system.

### Protected Routing
- Created `src/components/layout/ProtectedRoute.tsx` to act as an authentication boundary for nested routes.
- Redirects unauthenticated users to `/login` with an appended `?from=` destination path state for return trips.
- Integrated `ProtectedRoute` into `src/app/router.tsx`, effectively wrapping `AdminShell`.
- Handled authenticated user redirection from `/login` back to the application using a `LoginRoute` proxy.

## Quality Gates & Tests
- Created `src/test/auth.test.tsx` for integration testing.
- Covered unauthenticated redirects, form validation, invalid credentials, rate limiting, successful login redirection, and logout.
- Adjusted `src/test/shell.test.tsx` and `src/test/App.test.tsx` to handle the new session boundary.
- Executed `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run test:coverage`, and `npm run build` successfully.
- **Validation Runs**: 4 complete validation runs were performed due to initial formatting and linting errors, as well as fixing a nested React Router bracket issue.
- **Timer/Scheduled Waits**: 5 scheduled background task waits (via `schedule` tool) were used while running `npm test` and other quality gates in the background.
- **Manual Checks**: A local dev server was booted manually to verify redirect behaviors, invalid credentials presentation, success redirects, and logout caching clearance.
- **Scratch-file Decision**: No disposable scratch files were left in the project. All documentation (`implementation_plan.md`, `task.md`, `walkthrough.md`) is maintained as intentional documentation.
- **Security & Routing**: Auth state contains no tokens, `localStorage`/`sessionStorage` are unused for credentials, and no network requests are made by the runtime fake gateway. Single-flight callers successfully share operations.

## Known Limitations
- The `FakeAuthGateway` currently returns an error for `restoreSession` to simulate an initial unauthenticated state. No persistent local storage is used for the MVP session.
- Forgot Password routing uses placeholders as mandated (reserved for Step 8).

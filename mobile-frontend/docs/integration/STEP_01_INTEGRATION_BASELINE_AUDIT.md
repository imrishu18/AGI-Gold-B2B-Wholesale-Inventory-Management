# Step 1 Integration Baseline Audit

Date: 2026-07-19

Status: PASS WITH WARNINGS

This audit inspected the mobile app and backend integration baseline only. No feature API integration, backend code changes, dependency installs, deployments, or business-logic edits were performed.

## Files Inspected

Mobile:

- `package.json`, `.env`, `.env.local`, `.env.example`, `app.json`, `tsconfig.json`
- `src/shared/constants/env.ts`
- `src/shared/api/api-config.ts`
- `src/shared/api/api-client.ts`
- `src/shared/api/api-contracts.ts`
- `src/shared/api/api-errors.ts`
- `src/shared/api/api-parsing.ts`
- `src/shared/api/request-policy.ts`
- `src/shared/storage/secure-token-storage.ts`
- `src/app/session/access-token-memory.ts`
- `src/app/session/session-api.ts`
- `src/app/session/session-contracts.ts`
- `src/app/session/session-controller.ts`
- `src/app/session/session-provider.tsx`
- `src/app/providers/query-client.ts`
- Feature API, hook, and screen files under `src/features/auth`, `src/features/home`, `src/features/products`, `src/features/customers`, `src/features/cart`, `src/features/orders`, `src/features/notifications`, and `src/features/profile`
- `docs/reference/HARDWARE_MOBILE_FRONTEND_PRD.md` was located but not reread in full during this targeted baseline audit.

Backend:

- `package.json`, `.env.example`, `README.md`
- `src/server.ts`, `src/app.ts`
- `src/routes/index.ts`
- Route files for health, auth, categories, products, customers, salespersons, cart, orders, notifications, uploads, and banners
- Auth, role, salesperson-status, upload, validation, error, rate-limit, and not-found middleware
- `src/config/env.ts`, `src/config/cors.ts`, `src/config/db.ts`, `src/config/cloudinary.ts`
- `src/utils/apiResponse.ts`, `src/utils/appError.ts`, pricing/order/file-validation utilities
- Selected controllers, validators, services, models, and verification script names relevant to the route groups

## Files Created or Modified

- Created `D:\hardware\mobile\docs\integration\STEP_01_INTEGRATION_BASELINE_AUDIT.md` to store this reusable Step 1 baseline.
- Created folder `D:\hardware\mobile\docs\integration` because the preferred report folder did not already exist.

Backend files changed: none.

Secrets exposed: none. Env files were inspected only for variable names and API URL construction. No tokens, passwords, database URIs, or service credentials are included here.

## Commands Executed

- `Get-Content` on the attached request: exit 0.
- Directory/file inspection with `Get-ChildItem` and `rg --files`: exit 0.
- `git -C D:\hardware\mobile branch --show-current`: exit 0, branch `master`.
- `git -C D:\hardware\mobile status --short`: exit 0, existing uncommitted changes present.
- `git -C D:\hardware\backend branch --show-current`: exit 1, backend is not a standalone git repository from this path.
- `git -C D:\hardware\backend status --short`: exit 1, backend is not a standalone git repository from this path.
- `git -C D:\hardware branch --show-current` and `git -C D:\hardware status --short`: exit 1, root is not a git repository.
- `node -v`: exit 0, `v24.14.1`.
- `npm -v`: exit 0, `11.11.0`.
- `npm run typecheck` in `D:\hardware\mobile`: exit 0.
- `npm run typecheck` in `D:\hardware\backend`: exit 0.
- `Invoke-WebRequest http://10.198.153.152:5000/api/v1/health`: exit 0 command wrapper, request timed out.
- `Get-NetTCPConnection -LocalPort 5000`: exit 1, no local listener returned.
- `Invoke-WebRequest http://localhost:5000/api/v1/health`: exit 0 command wrapper, unable to connect.

## Git Baseline

Mobile project:

- Branch: `master`.
- Working tree had pre-existing uncommitted changes before this report was created:
  - Modified: `.gitignore`, `App.tsx`, `app.json`, `package-lock.json`, `package.json`, `tsconfig.json`
  - Untracked: `.codex-stitch/`, `.env.example`, `.node-version`, `.tmp/`, `Expo-Go-57.0.2.apk`, `babel.config.js`, `docs/`, `eslint.config.js`, `jest.config.js`, `src/`

Backend project:

- `D:\hardware\backend` is not a git repository and no parent git repository was visible from `D:\hardware`.
- Backend working-tree status could not be recorded with git.
- Backend inspection remained read-only.

## Mobile Technology Baseline

- Mobile framework: Expo / React Native.
- Expo SDK/package: `expo ~57.0.7`.
- React Native: `0.86.0`.
- React: `19.2.3`.
- TypeScript: `~6.0.3`.
- React Query: `@tanstack/react-query ^5.101.2`.
- HTTP client: `axios ^1.18.1`.
- Validation: `zod ^4.4.3`.
- Secure token storage: `expo-secure-store ~57.0.1`.
- Node engine in package: `>=24.3.0 <25`; observed `v24.14.1`.
- npm engine in package: `>=11 <12`; observed `11.11.0`.

Relevant scripts:

- `start`, `android`, `ios`, `web`
- `typecheck`
- `lint`
- `test`
- `export:android`, `export:ios`

Environment:

- `.env.example` exists and defines `EXPO_PUBLIC_API_BASE_URL=http://<LAPTOP_WIFI_IPV4>:5000`.
- `.env.local` exists and currently defines a host:port URL without `/api/v1`.
- `.env` exists and currently includes `/api/v1` in the URL.
- Production URL validation requires HTTPS in `src/shared/constants/env.ts`.

## Backend Technology Baseline

- Backend framework: Express.
- Express: `^5.2.1`.
- Runtime entry: `src/server.ts`; compiled entry is `dist/server.js`.
- TypeScript: `^6.0.3`.
- Database: Mongoose / MongoDB, with `mongoose ^9.7.3`.
- Validation: `zod ^4.4.3`.
- Uploads: `multer ^2.2.0` with in-memory storage; Cloudinary is the storage backend when configured.
- Email/reset dependency: `resend ^6.17.1`.
- Observed Node runtime: `v24.14.1`.

Relevant scripts:

- `dev`, `build`, `start`, `typecheck`
- `test`, `test:unit`, `test:integration`, `test:coverage`, `test:postman`
- `verify:auth`, `verify:order`, `verify:stock`
- `audit:category-index`, `migrate:category-index`

Environment:

- `.env.example` exists.
- Required/local variables are validated in `src/config/env.ts`, including `MONGO_URI`, `PORT`, `CLIENT_ADMIN_URL`, JWT/access-token settings, refresh-token settings, password reset settings, Cloudinary settings, Resend/email settings, admin seed settings, and rate-limit settings.
- `MONGO_URI` is required by validation.
- Optional future secrets default to empty strings, but JWT access signing is still required at runtime for protected routes.

## API Base URL Construction

Mobile base URL construction is centralized in `src/shared/api/api-config.ts`:

- `API_VERSION_PATH = "/api/v1"`.
- `buildApiBaseUrl(appEnv)` trims trailing slashes from `appEnv.apiBaseUrl` and appends `/api/v1`.
- Request paths are separately normalized by `buildRequestPath`.

Implication:

- Correct configured base should be host-only, for example `http://host:5000`.
- If `EXPO_PUBLIC_API_BASE_URL` already includes `/api/v1`, mobile constructs a duplicate path like `/api/v1/api/v1`.
- `.env.local` is aligned with the code.
- `.env` is not aligned because it already includes `/api/v1`.

## Health Endpoint Verification

Backend code confirms:

- API prefix: `/api/v1` in `src/app.ts`.
- Health route group: `/health` in `src/routes/index.ts`.
- Health endpoint: `GET /api/v1/health`.
- Expected success envelope: `{ success: true, message, data }`.
- Expected health data includes `status`, `service`, `environment`, `timestamp`, `uptime`, and `database.state`.

Runtime result:

- Tested configured local URL: `http://10.198.153.152:5000/api/v1/health`.
- Result: timed out.
- Local corrected diagnostic URL: `http://localhost:5000/api/v1/health`.
- Result: unable to connect.
- `Get-NetTCPConnection -LocalPort 5000` returned no listener.
- Backend was not reachable during this audit.
- MongoDB connection state could not be verified at runtime because the backend was not reachable.

## Authentication and Token Architecture

Mobile:

- Access token is stored only in module memory through `src/app/session/access-token-memory.ts`.
- Refresh token is stored in Expo SecureStore under `hardware.auth.refreshToken`.
- No AsyncStorage usage for access tokens was found.
- Axios request interceptor attaches `Authorization: Bearer <accessToken>` unless skipped.
- Axios response interceptor handles one 401 retry when refresh is available and not skipped.
- Refresh request is `POST /auth/refresh-token` with body `{ refreshToken }`.
- Logout request is `POST /auth/logout` with body `{ refreshToken }`.
- Login/signup/reset flows skip auth header and refresh retry.

Backend:

- Auth middleware requires `Authorization` header starting with `Bearer `.
- Refresh endpoint accepts `{ refreshToken }` in the body for mobile clients.
- Admin can also refresh from an HTTP-only cookie, but admin is website-only and not a mobile role.
- Role middleware and salesperson status middleware are present and applied to protected groups.

Policy confirmation:

- Refresh token may be stored in SecureStore: implemented.
- Access token must remain memory-only: implemented.
- Access token must not be persisted in AsyncStorage, SecureStore, or permanent storage: no violating usage found.

## Mobile API Modules and Connected Features

Connected through API modules and React Query:

- Auth: customer signup/login, salesperson signup/login, forgot-password OTP, OTP verification, reset password, session refresh/logout.
- Home: `/auth/me`, `/banners`, `/categories`, `/products`, `/orders/my-orders`, unread notification count for customer role.
- Products: category list, product list, product detail.
- Customers: salesperson customer search/selection.
- Cart: get cart, add item, update item, remove item, clear cart.
- Orders: list my orders, order detail, customer order creation, salesperson on-behalf order creation.
- Notifications: list, unread count, mark one read, mark all read.
- Profile: customer profile get/update with multipart upload.

React Query:

- Query client defaults disable refetch on mount/window focus, enable refetch on reconnect, use `staleTime: 30000`.
- Query retry skips common non-retryable HTTP status codes and retries fewer than 2 times otherwise.
- Mutations do not retry.
- Separate request-policy helpers also define conservative retry behavior for safe GET query operations, order creation, uploads, and mutations.

## Mocked, Static, or Unconnected Features

- `src/app/navigation/root-navigator.tsx` still includes foundation placeholders for some navigation targets, including logout confirmation placeholder wiring.
- Search for mock/static data in non-test mobile files did not find feature API modules returning fake collections.
- `src/features/profile/api/profile-api.ts` has a static helper returning related profile cache update descriptors; this is not mock server data.
- Test mocks exist under test files and were not counted as runtime mocks.

## Backend Route Groups Confirmed

Mounted under `/api/v1`:

- `/health`: health check.
- `/auth`: admin login, customer signup/login, salesperson signup/login, refresh token, logout, current user, forgot-password OTP flows.
- `/banners`: authenticated read for admin/customer/salesperson; admin mutations.
- `/categories`: authenticated read for admin/customer/salesperson; admin mutations.
- `/cart`: customer/salesperson cart read and mutations.
- `/customers`: admin list/detail/category, salesperson search, customer self profile read/update.
- `/products`: authenticated product list/detail for admin/customer/salesperson; admin mutations.
- `/orders`: customer create, salesperson on-behalf create, my-orders, detail, admin order management, invoice upload.
- `/notifications`: customer-only list, unread count, mark read, mark all read.
- `/salespersons`: admin-only salesperson management routes.
- `/uploads`: admin-only generic upload helpers.

## Standard Response Structures

Backend success:

- `successResponse(res, message, data, statusCode, meta)` returns `{ success: true, message, data, meta? }`.

Backend error:

- `errorResponse(res, message, errors, statusCode)` returns `{ success: false, message, errors }`.
- No `statusCode` field is included in the backend error envelope, though the mobile type allows it optionally.

Mobile parsing:

- Mobile expects success envelope `{ success: true, message, data, meta? }`.
- However, `parseApiSuccess` currently validates the feature schema against `envelope.data.data`, not `envelope.data`.
- This is an immediate high-risk mismatch for all API calls that use `apiClient.request`, `apiClient.upload`, or `parseApiSuccess`.

## Immediate API or Data-Contract Risks

1. Mobile parser reads `envelope.data.data` while backend returns data directly under `data`. This likely breaks most connected success responses.
2. Duplicate API prefix risk: `.env` includes `/api/v1`, but mobile always appends `/api/v1`.
3. Backend was unavailable during health verification; runtime MongoDB state could not be verified.
4. Mobile `.env.local` and `.env` disagree on base URL shape; Expo env precedence should be confirmed before runtime testing.
5. Mobile notification UI/API is connected, but backend notifications are customer-only. Salesperson notification assumptions should remain disabled unless Step 2 proves otherwise.
6. Salesperson product pricing remains high-risk: before selected customer, mobile shows catalog price using `priceA/basePrice`; backend product serialization depends on role/customer category and needs explicit Step 2 mapping.
7. Salesperson cart has no selected customer context in cart API calls; backend cart owner is the salesperson, while salesperson order creation later prices against selected customer. This can create cart display price versus final order price ambiguity.
8. Multipart profile upload field names match backend for `profilePic` and `document`, but backend validator also allows `panOrGst` update while mobile update input sends only `name`, `profilePic`, and `document`.
9. Error response shape mostly aligns, but mobile allows optional `statusCode` in body while backend communicates status via HTTP status and does not include `statusCode`.
10. Order status values are lowercase in both mobile and backend; PRD wording says initial orders use `PENDING`, but implementation contract uses `pending`.

## Unresolved Blockers or Warnings

- Warning: backend not reachable on configured LAN URL or localhost during audit.
- Warning: MongoDB runtime connection state unknown because health endpoint was unreachable.
- Warning: backend git status unavailable because `D:\hardware\backend` is not a git repository from this workspace.
- Warning: mobile repo had substantial pre-existing uncommitted and untracked work before this report was created.

## Step 2 Readiness

Backend API Contract Mapping can safely begin as a static/read-only Step 2 activity.

Runtime contract verification should wait until the backend is running and `GET /api/v1/health` returns a successful response with `database.state` visible.

Do not begin Step 2 from this report automatically; this file completes Step 1 only.

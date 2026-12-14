# Step 4 — Frontend Architecture Setup

## 1. Folder Boundaries
The frontend uses a feature-oriented structure to ensure modularity and scalability:
- `src/app/`: Application core, containing Providers, Router, and global Error Boundary.
- `src/api/`: Base API client, error normalizer, and strict frontend/backend contract types.
- `src/auth/`: Dedicated domain for authentication logic (to be built later).
- `src/components/`: Reusable, generic UI components (`common`, `layout`, `forms`, etc.).
- `src/features/`: Domain-specific business logic and views (`banners`, `products`, `orders`, etc.).
- `src/lib/`: Standalone libraries, URL-state utils, Zod environment parsing, and QueryClient.
- `src/test/`: Global test setup, MSW foundations, and factories.

## 2. State-Ownership Rules
- Server State: Managed entirely via TanStack Query. No Redux for server data.
- URL State: URL is the source of truth for pagination, filtering, and search criteria.
- Local UI State: Handled via React `useState` / `useReducer` at the component level.

## 3. Provider Composition
Providers are composed at the root (`src/app/providers.tsx`):
- `GlobalErrorBoundary` (Catches rendering errors gracefully).
- `QueryClientProvider` (TanStack React Query).
- `Toaster` (Accessible toast notifications via react-hot-toast).

## 4. Router Structure
Configured using `react-router-dom` in `src/app/router.tsx`:
- Base `/` redirects to `/banners`.
- Public routes: `/login`, `/forgot-password`, `/forgot-password/verify`, `/forgot-password/reset`.
- Admin routes: `/banners`, `/products`, `/customers`, `/orders`, `/orders/:orderId`, `/salespersons`.
- Unknown routes resolve to a 404 placeholder.
- Route-level lazy loading is deferred until actual feature implementations.
- **Note**: Route protection (authentication barrier) is strictly deferred to Step 7.

## 5. API-Client Constraints
Configured in `src/api/client.ts` using Axios:
- Base URL relies strictly on `VITE_API_BASE_URL`.
- Hardcoded timeout of 15 seconds.
- No Access Tokens, no CSRF headers, and no `withCredentials` assumed (auth transport unresolved).

## 6. Query Retry Policy
- Defined in `src/lib/query-client.ts`.
- **Queries**: Retry at most twice (exponential backoff) for transient network or 5xx errors. 4xx errors are not retried.
- **Mutations**: No automatic retries.

## 7. Error-Normalization Model
- Implemented in `src/api/errors.ts`.
- Normalizes Axios/Network errors into a predictable `NormalizedApiError` class.
- Explicit mapping for standard HTTP codes (400, 401, 403, 404, 409, 413, 415, 429, 50x).
- Sanitizes payload parsing and never exposes raw response objects or stack traces.

## 8. URL-State Model
- Implemented in `src/lib/url-state.ts`.
- `buildQueryString` strictly builds query strings, omitting empty/null keys.
- Supports generic clamping for `page` and `limit` to prevent invalid requests.

## 9. Known Blocked Contracts
- Authentication transport (Bearer vs. Cookies) is unverified.
- Request payloads and exact pagination metadata schemas are strictly marked `unknown` in `src/api/contracts/index.ts`.
- Multipart upload keys are unknown.

## 10. MSW Foundation
- Setup in `src/test/msw/server.ts` and `handlers.ts`.
- Global test hooks (`beforeAll`, `afterEach`, `afterAll`) clean up and enforce `onUnhandledRequest: 'error'`.
- Prevents accidental actual backend calls during tests.

## 11. Anti-Loop Compliance
- Two bounded timer expirations occurred while waiting for quality gates.
- No infinite loop occurred.
- No alternative architecture was repeatedly attempted.
- Final validation completed successfully.

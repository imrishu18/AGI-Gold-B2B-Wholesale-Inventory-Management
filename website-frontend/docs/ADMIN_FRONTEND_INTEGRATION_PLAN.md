# Admin Frontend Integration Plan

## 1. Prioritized Blockers
| Severity | Blocker | Evidence | Recommended Resolution | Owner |
|----------|---------|----------|------------------------|-------|
| CRITICAL | Frontend response envelope mismatch | All frontend gateways currently expect raw arrays or objects, but backend wraps in `{ success, message, data, meta }`. | Update `api.ts` base client to intercept and unwrap backend envelopes automatically. | Frontend |
| HIGH | Pagination metadata mismatch | Frontend gateways expect a specific format, backend returns `meta: { page, limit, total, totalPages }`. | Create an adapter function in `api.ts` to map pagination fields. | Frontend |
| HIGH | Missing Admin Credentials | Admin login required for end-to-end integration testing. | Create a dedicated seed script or explicitly request staging test credentials from backend. | Both |

## 2. Required Frontend Adapters
- **API Client Envelope Wrapper:** A unified Axios/fetch interceptor in `src/lib/api.ts` to automatically unwrap the `data` and `meta` fields from successful backend responses.
- **Error Normalizer:** An interceptor to catch `4xx` and `5xx` errors and format the backend's `{ success: false, message, errors }` shape into standard frontend `Error` boundaries or toast notifications.

## 3. Required Frontend Changes
- **Auth Provider:** Must be modified to send credentials and accept the true access/refresh tokens.
- **Multipart Data Handling:** Modules (Banners, Categories, Products, Orders) that upload images/PDFs must transition from JSON payloads to `FormData` payloads, specifically mapping to `file` (single) and `files` (multiple) according to backend expectations.

## 4. Backend Changes Requiring Separate Approval
- None detected at this time. The backend contract appears robust and capable of supporting the admin requirements.

## 5. Credential Requirements
- **Admin Login Account:** Must be provided prior to integration of protected routes. A database script like `npm run seed:admin` must be executed securely by backend personnel to generate a known account.

## 6. Database / Test-Data Requirements
- Must not pollute production. The `MONGO_TEST_URI` environment variable must be used when deploying the staging integration backend instance.

## 7. Recommended Integration Sequence
1. **Shared API client and response/error adapter** (Unblocks all modules)
2. **Authentication / Session adapter** (Enables protected routing)
3. **Password Recovery** (Standalone auth flow)
4. **Banners** (Simplest CRUD with single upload)
5. **Categories** (CRUD with single upload)
6. **Products** (Complex CRUD with multiple uploads and pricing)
7. **Customers** (Standard CRUD)
8. **Orders** (Complex state transitions and invoice uploads)
9. **Salespersons** (Dependent on orders and customers)
10. **End-to-End Validation** (Final smoke test)

## 8. Test Strategy
- After implementing each adapter, the existing frontend automated test suite must be run to ensure regressions are caught.
- The `MockGateway` patterns established during frontend development will serve as reliable fallbacks when backend environments are unavailable, preserving test execution speed.

## 9. Rollback and Safety Approach
- Work module by module. Commits should be atomic per module gateway conversion.
- Do not remove the `MockGateway` classes. Maintain them for unit testing UI components in complete isolation from the real API client.

# Frontend–Backend Contract

## 1. Contract Status

- Overall status: PARTIAL
- Safe to begin Step 3 frontend setup: YES
- Safe for real API integration: NO
- Blocking decisions: Authentication transport (Cookie vs Bearer), exact request JSON fields, multipart field names, and pagination meta shape.

## 2. Evidence Sources

| Source | Path | Purpose | Status |
|---|---|---|---|
| Master PRD | `D:\websitefrontend\hardware_wholesale_master_prd.md` | Business rules | Read |
| Admin Frontend PRD | `D:\websitefrontend\HARDWARE_ADMIN_FRONTEND_PRD.md` | Frontend rules | Read |
| Backend Final Boss Test Plan | `D:\websitefrontend\backend-final-boss-test-plan.md` | Endpoints, HTTP methods | Read |
| Step 1 Research | `D:\websitefrontend\docs\STEP_01_REQUIREMENTS_WIREFRAME_RESEARCH.md` | Baseline context | Read |

## 3. Authentication Contract

| Area | Documented behaviour | Evidence | Confidence | Frontend impact |
|---|---|---|---|---|
| Login request format | Accepts loginId, email, or phone + password. | Admin Frontend PRD / Master PRD | EXPECTED BY PRD | Needs dynamic input handling |
| Access-token location | PRD wants in-memory. Test plan implies Bearer headers. | Admin Frontend PRD / Test Plan | CONFLICTING DOCUMENTATION | Cannot implement real auth transport yet |
| Refresh-token location | PRD wants HTTP-only cookie. | Admin Frontend PRD | CONFLICTING DOCUMENTATION | Cannot implement real auth transport yet |
| Cookie behaviour | HTTP-only preferred. | Admin Frontend PRD | UNVERIFIED | Blocks auth flow integration |
| Authorization header expectations | Expected Bearer token if not using cookies. | Backend Test Plan | UNVERIFIED | Request interceptor configuration blocked |
| Refresh request format | Needs token if not in cookie. | Backend Test Plan | UNVERIFIED | Refresh logic blocked |
| Auth/me response expectations | Returns safe admin identity. | Backend Test Plan / Admin Frontend PRD | EXPECTED BY PRD | Identity provider mockable |
| Logout request format | `POST /api/v1/auth/logout`. | Backend Test Plan | DOCUMENTED CONSISTENTLY | Requires session flush |
| OTP reset-token handling | `POST /api/v1/auth/forgot-password/*`. Token must remain in memory. | Admin Frontend PRD / Backend Test Plan | DOCUMENTED CONSISTENTLY | Secure route state needed |
| CORS credentials requirement | Required if cookies are used. | General knowledge based on PRD | UNVERIFIED | Fetch configuration pending |
| CSRF requirement | Required if cookies are used. | Admin Frontend PRD | UNVERIFIED | Fetch configuration pending |

## 4. Response Envelopes

### Success
Expected shape: `{ success: true, message: string, data: any, meta?: object }`.
Evidence: Backend Test Plan (Global Checks).

### Error
Expected shape: `{ success: false, message: string, errors?: array }`.
Evidence: Backend Test Plan (Global Checks).

### Validation error
Included in error envelope as `errors` array.
Evidence: Backend Test Plan (Global Checks).

### Pagination metadata
Expected to be in a `meta` object for paginated routes. Exact fields (e.g., `currentPage`, `totalCount`) are unknown.
Evidence: Backend Test Plan.
Confidence: EXPECTED BY PRD.

## 5. Admin API Contract Matrix

| Module | Operation | Method | Path | Request/query/multipart | Response | Errors | Evidence | Confidence |
|---|---|---|---|---|---|---|---|---|
| Auth | Admin login | POST | `/api/v1/auth/admin/login` | UNVERIFIED fields | `{ data, tokens }` | 400, 401, 503 | Test Plan | EXPECTED BY PRD |
| Auth | Refresh token | POST | `/api/v1/auth/refresh-token` | UNVERIFIED fields | `{ tokens }` | 400, 401, 403, 503 | Test Plan | EXPECTED BY PRD |
| Auth | Auth/me | GET | `/api/v1/auth/me` | None | `{ data: User }` | 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Auth | Logout | POST | `/api/v1/auth/logout` | UNVERIFIED fields | `{ message }` | 400 | Test Plan | EXPECTED BY PRD |
| Auth | Forgot-pwd send OTP | POST | `/api/v1/auth/forgot-password/send-otp` | `role: 'admin'`, email | `{ message }` | 400, 404, 429, 502, 503 | Test Plan | EXPECTED BY PRD |
| Auth | Verify OTP | POST | `/api/v1/auth/forgot-password/verify-otp` | `role: 'admin'`, otp | `{ data: resetToken }` | 400, 401, 429 | Test Plan | EXPECTED BY PRD |
| Auth | Reset password | POST | `/api/v1/auth/forgot-password/reset-password` | resetToken, password | `{ message }` | 400, 401, 404 | Test Plan | EXPECTED BY PRD |
| Banner | List | GET | `/api/v1/banners` | None | `{ data: Banner[] }` | 401, 403 | Test Plan | EXPECTED BY PRD |
| Banner | Create | POST | `/api/v1/banners` | UNVERIFIED multipart | `{ data: Banner }` | 400, 401, 403, 409, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Banner | Replace/update | PUT | `/api/v1/banners/:bannerId` | UNVERIFIED multipart | `{ data: Banner }` | 400, 401, 403, 404, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Banner | Delete | DELETE | `/api/v1/banners/:bannerId` | None | `{ message }` | 400, 401, 403, 404, 409, 502, 503 | Test Plan | EXPECTED BY PRD |
| Category | List | GET | `/api/v1/categories` | None | `{ data: Category[] }` | 401, 403 | Test Plan | EXPECTED BY PRD |
| Category | Create | POST | `/api/v1/categories` | UNVERIFIED multipart | `{ data: Category }` | 400, 401, 403, 409, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Category | Update | PUT | `/api/v1/categories/:categoryId` | UNVERIFIED multipart | `{ data: Category }` | 400, 401, 403, 404, 409, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Category | Delete | DELETE | `/api/v1/categories/:categoryId` | None | `{ message }` | 400, 401, 403, 404, 409, 502, 503 | Test Plan | EXPECTED BY PRD |
| Product | List | GET | `/api/v1/products` | `page, limit, search, categoryId, minPrice, maxPrice, minQuantity, lowStock` | `{ data: Product[], meta }` | 400, 401, 403 | Test Plan | EXPECTED BY PRD |
| Product | Detail | GET | `/api/v1/products/:productId` | None | `{ data: Product }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Product | Create | POST | `/api/v1/products` | UNVERIFIED multipart | `{ data: Product }` | 400, 401, 403, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Product | Update | PUT | `/api/v1/products/:productId` | UNVERIFIED multipart | `{ data: Product }` | 400, 401, 403, 404, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Product | Delete | DELETE | `/api/v1/products/:productId` | None | `{ message }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Customer | List | GET | `/api/v1/customers` | pagination | `{ data: Customer[], meta }` | 400, 401, 403 | Test Plan | EXPECTED BY PRD |
| Customer | Detail | GET | `/api/v1/customers/:customerId` | None | `{ data: Customer }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Customer | Change category | PUT | `/api/v1/customers/:customerId/category` | UNVERIFIED body | `{ data: Customer }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Order | List | GET | `/api/v1/orders` | pagination, filters | `{ data: Order[], meta }` | 400, 401, 403 | Test Plan | EXPECTED BY PRD |
| Order | Detail | GET | `/api/v1/orders/:orderId` | None | `{ data: Order }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Order | Update status | PUT | `/api/v1/orders/:orderId/status` | UNVERIFIED body | `{ data: Order }` | 400, 401, 403, 404, 409 | Test Plan | EXPECTED BY PRD |
| Order | Update payment | PUT | `/api/v1/orders/:orderId/payment` | UNVERIFIED body | `{ data: Order }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Order | Update quantities | PUT | `/api/v1/orders/:orderId/quantity` | UNVERIFIED body | `{ data: Order }` | 400, 401, 403, 404, 409 | Test Plan | EXPECTED BY PRD |
| Order | Upload invoice | POST | `/api/v1/orders/:orderId/invoice` | UNVERIFIED multipart | `{ data: Order }` | 400, 401, 403, 404, 413, 502, 503 | Test Plan | EXPECTED BY PRD |
| Salesperson | List | GET | `/api/v1/salespersons` | pagination, search, status filter | `{ data: Salesperson[], meta }` | 400, 401, 403 | Test Plan | EXPECTED BY PRD |
| Salesperson | Approve | PUT | `/api/v1/salespersons/:salespersonId/approve` | None | `{ data: Salesperson }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Salesperson | Block | PUT | `/api/v1/salespersons/:salespersonId/block` | None | `{ data: Salesperson }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Salesperson | Get order IDs | GET | `/api/v1/salespersons/:salespersonId/order-ids` | None | `{ data: String[] }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |
| Salesperson | Open order | GET | `/api/v1/salespersons/:salespersonId/orders/:orderId` | None | `{ data: Order }` | 400, 401, 403, 404 | Test Plan | EXPECTED BY PRD |

*Note: Update vs Replace semantics (full object vs partial) and return updated data vs refetch are UNVERIFIED.*

## 6. Upload Contract Matrix

| Upload type | MIME | Size | Count | Multipart field | Replacement behaviour | Confidence |
|---|---|---|---|---|---|---|
| Banner image | JPG/JPEG/PNG/WebP | 2 MB max | 1 | UNVERIFIED | Old file deleted from storage | DOCUMENTED IN ONE SOURCE |
| Category image | JPG/JPEG/PNG/WebP | 1 MB max | 1 | UNVERIFIED | Old file deleted from storage | DOCUMENTED IN ONE SOURCE |
| Product images | JPG/JPEG/PNG/WebP | 2 MB max | 1-4 | UNVERIFIED | Soft delete keeps images. Ref PRD. | DOCUMENTED IN ONE SOURCE |
| Invoice | PDF / Image | 5 MB max | 1 | UNVERIFIED | Old file deleted from storage | DOCUMENTED IN ONE SOURCE |

## 7. Enum and Business-Rule Contract

- **Order statuses**: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`.
- **Payment statuses**: `pending`, `paid`, `partially_paid`.
- **Salesperson statuses**: `pending`, `active`, `blocked`.
- **Customer categories**: `A`, `B`, `C` (default `C`).
- **Pricing modes**: direct, discount.
- **Banner limits**: 1 minimum active, 3 maximum active.
- **Stock effects**: `pending` (no effect), `confirmed` (reduce), cancelled confirmed (restore).
- **Pending quantity restriction**: Quantity edit only when status is `pending`.

## 8. ID and Navigation Contract

- **MongoDB resource IDs**: Typically hex strings (`_id`). Use of Business order IDs (e.g. `ORD-123`) is UNVERIFIED for routing.
- **Route params**: URL params for detail views like `:orderId`.
- **Deep-link requirements**: Direct URL navigation to `/orders/:orderId` must survive refresh.

## 9. Contract Gaps

| ID | Topic | Available evidence | Missing information | Severity | Frontend effect |
|---|---|---|---|---|---|
| G-01 | Authentication method | PRD wants cookies, Test plan implies Bearer. | Which one is actually implemented? | FRONTEND BLOCKER | Fetch interceptor configuration blocked. |
| G-02 | JSON payload shapes | Endpoints known. | Exact keys for POST/PUT. | FRONTEND BLOCKER | Forms cannot map data. |
| G-03 | Multipart keys | MIME/sizes known. | Exact field name for `FormData`. | FRONTEND BLOCKER | Upload requests will fail. |
| G-04 | Pagination `meta` shape | Exists in test plan. | Exact property names (`total`, `page`). | FRONTEND BLOCKER | Pagination UI cannot be built. |
| G-05 | ID type | Mongo ID vs Business ID. | Which is used for endpoint paths? | FRONTEND BLOCKER | URL routing mapping unclear. |
| G-06 | Customer inactive lifecycle | Mentioned in test plan. | Admin UI capabilities for this. | Low | May miss a feature toggle. |

## 10. Module Readiness

| Module | Structural development | Mock development | Real API integration | Reason |
|---|---|---|---|---|
| Shell/Routing | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | UI routes and layout are known. API endpoints unknown. |
| Auth | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Auth transport unverified. |
| Banners | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Multipart key unknown. |
| Categories | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Multipart key unknown. |
| Products | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Exact payload shape unknown. |
| Customers | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Exact payload shape unknown. |
| Orders | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Payload shape and ID format unknown. |
| Salespersons | SAFE FOR STRUCTURAL DEVELOPMENT | SAFE FOR MOCK-BASED DEVELOPMENT | BLOCKED FOR REAL API INTEGRATION | Exact payload shape unknown. |

## 11. Decisions Required Before Integration

- Need to verify actual token transport (Cookie vs Bearer).
- Need to determine actual payload schemas and multipart keys via backend code inspection or live API testing.

## 12. Step 3 Constraints

- The frontend foundation may implement Vite + React setup, routing, component structure, standard layouts, form UI (using Zod but ignoring strict backend key requirements for now).
- State management and API fetching logic (like Axios instances) can be wired but without real endpoints.
- Must use mocked MSW data for development until gaps are filled.

## 13. Backend Protection Verification

- Backend directory opened/searched: NO
- Backend files read: NO
- Backend files changed: NO
- Backend commands run: NO
- Backend APIs called: NO
- Database accessed: NO
- External upload/email services used: NO

## 14. Files Changed

Modified:
- `D:\websitefrontend\docs\STEP_01_REQUIREMENTS_WIREFRAME_RESEARCH.md`

Created:
- `D:\websitefrontend\docs\FRONTEND_BACKEND_CONTRACT.md`

## 15. Final Recommendation

STEP 3 — FRONTEND WORKSPACE SETUP

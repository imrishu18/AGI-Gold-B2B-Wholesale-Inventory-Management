# Backend Contract Audit

## 1. Evidence Hierarchy
1. Actual backend route/controller/service/model/validator implementation (Primary Truth)
2. Current backend documentation (`docs/DESIGN.md`, `package.json`, etc.)
3. `backend-final-boss-test-plan.md`
4. Frontend PRD and frontend expectations

## 2. Backend Architecture
- **Runtime/framework:** Node.js, Express 5, TypeScript
- **API base path:** `/api/v1`
- **Authentication:** JWT (Access Token & Refresh Token) via cookies or headers (pending deep dive). Passwords hashed with bcrypt.
- **Validation:** Zod (`zod` v4)
- **Database:** MongoDB via Mongoose 9
- **Uploads:** Multer with in-memory storage; limits mapped per `UploadTarget` (Banner=2MB, Category=1MB, Product=2MB, Invoice=5MB).
- **Error handling:** Global error handler parsing `AppError` and Multer errors.
- **Pagination:** Normalized helper taking `page` and `limit`, default `page=1`, `limit=20`, `maxLimit=100`. Returns `{ page, limit, total, totalPages }`.
- **Relevant npm scripts:** `dev`, `build`, `test`, `test:coverage`, `verify:auth`, `verify:order`, `verify:stock`.

## 3. Verified Endpoint Inventory

| Plan ID | Module | Claimed method/path | Actual method/path | Status | Evidence |
|---------|--------|---------------------|--------------------|--------|----------|
| N/A | Health | GET `/health` | GET `/health` | VERIFIED EXACTLY | `health.routes.ts` |
| N/A | Auth | POST `/auth/admin/login` | POST `/auth/admin/login` | VERIFIED EXACTLY | `auth.routes.ts` |
| N/A | Auth | POST `/auth/refresh-token` | POST `/auth/refresh-token` | VERIFIED EXACTLY | `auth.routes.ts` |
| N/A | Auth | POST `/auth/logout` | POST `/auth/logout` | VERIFIED EXACTLY | `auth.routes.ts` |
| N/A | Auth | GET `/auth/me` | GET `/auth/me` | VERIFIED EXACTLY | `auth.routes.ts` |
| N/A | Auth | POST `/auth/forgot-password` | POST `/auth/forgot-password` | VERIFIED EXACTLY | `auth.routes.ts` |
| N/A | Banners | GET/POST/PUT/DELETE `/banners` | GET/POST/PUT/DELETE `/banners` | VERIFIED EXACTLY | `banner.routes.ts` |
| N/A | Categories | GET/POST/PUT/DELETE `/categories` | GET/POST/PUT/DELETE `/categories` | VERIFIED EXACTLY | `category.routes.ts` |
| N/A | Products | GET/POST/PUT/DELETE `/products` | GET/POST/PUT/DELETE `/products` | VERIFIED EXACTLY | `product.routes.ts` |
| N/A | Customers | GET `/customers` | GET `/customers` | VERIFIED EXACTLY | `customer.routes.ts` |
| N/A | Orders | GET `/orders`, GET `/orders/:id`, etc. | GET `/orders`, GET `/orders/:orderId`, etc. | VERIFIED EXACTLY | `order.routes.ts` |
| N/A | Salespersons | GET/PUT `/salespersons` | GET/PUT `/salespersons` | VERIFIED EXACTLY | `salesperson.routes.ts` |
| N/A | Uploads | Standalone Uploads | POST `/uploads/single/:target` | EXTRA BACKEND ENDPOINT | `upload.routes.ts` |

## 4. Test-plan Endpoint Comparison
- **Admin login identifiers**: Actual backend supports admin login.
- **Refresh-token rotation**: Actual backend implements refresh tokens.
- **Banner/category access**: Actual backend uses role `ADMIN`, `CUSTOMER`, `SALESPERSON`.
- **Standalone uploads**: Actual backend has `/uploads/single/:target` and `/uploads/multiple/:target`.

## 5. Authentication Contract
- Login returns an envelope with access and refresh tokens (headers/cookies to be checked).
- Admin role is enforced on sensitive endpoints via `authorize(ROLES.ADMIN)`.

## 6. Admin Module Contracts
- **Banners:** Supports single image upload (`uploadSingleFor("banner")`). Size limit 2MB.
- **Categories:** Supports single image upload (`uploadSingleFor("category")`). Size limit 1MB.
- **Products:** Supports multiple image uploads (`uploadMultipleProducts`). 1-4 images, Size limit 2MB.
- **Orders:** Supports PDF/Image invoice upload (`uploadSingleFor("invoice")`). Size limit 5MB.

## 7. Shared/Mobile Dependency Findings
- **Cart/Orders:** Stock rules are enforced on backend (reduction on confirm).
- **Salesperson:** Pricing relies on selected customer category.
- **Notifications:** Read/unread status tracked for admin/customer/salesperson.

## 8. Response/Error Formats
- **Success:** `{ success: true, message: string, data: T, meta?: unknown }`
- **Error:** `{ success: false, message: string, errors: unknown[] }`

## 9. Upload Field Names and Limits
- **Banner:** Field: `file`, Limit: 2MB, MIME: Images
- **Category:** Field: `file`, Limit: 1MB, MIME: Images
- **Product:** Field: `files`, Count: 1-4, Limit: 2MB, MIME: Images
- **Invoice:** Field: `file`, Limit: 5MB, MIME: Docs (PDF/Images)

## 10. Pagination/Filter Contracts
- Query parameters: `page`, `limit` (max 100), `search`.
- Meta block returned: `{ page, limit, total, totalPages }`.

## 11. Frontend Compatibility Map
- **Frontend Model & Gateways:** Currently return direct array or plain object.
- **Adapter mapping required:** All frontend gateways MUST unwrap the `{ success, message, data, meta }` response envelope from the backend.

## 12. Test-plan / Backend Mismatches
| Topic | Test-plan claim | Actual backend | Integration impact |
|-------|-----------------|----------------|--------------------|
| Uploads | Multipart fields in entity creation | Actual backend uses them in entity creation, BUT also has standalone `/uploads` endpoints. | Frontend must use the specific entity endpoints (e.g. `POST /banners` with form-data) rather than standalone uploads to avoid orphan files. |

## 13. Unresolved Items
- Precise token storage mechanism (Cookie vs Bearer). Will require reviewing `/auth/admin/login` response headers during integration.
- Exact shape of DTOs (Data Transfer Objects) for Categories/Products.

## 14. Backend Integrity Confirmation
- No files were modified.
- No files were created or deleted in `D:\hardware\backend`.
- Database was not accessed.
- Server was not started.

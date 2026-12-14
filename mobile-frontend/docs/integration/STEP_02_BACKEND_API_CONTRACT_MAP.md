# Step 2 Backend API Contract Map

Date: 2026-07-19

Step result: PASS WITH WARNINGS

Scope: read-only backend API contract mapping for endpoints consumed or expected by the mobile app. No mobile logic, backend code, tests, dependency files, or environment files were changed.

MongoDB connectivity: user-verified for Step 2. No MongoDB credentials were inspected or exposed.

## 1. Summary

- Mobile-relevant endpoints mapped: 31.
- Confirmed route/method matches: 31.
- Exact endpoint matches without known Step 3 changes: 1 (`POST /auth/logout`, response ignored by mobile).
- Confirmed mismatches: 33.
- Confirmed response-envelope mismatches: 29 unique mobile endpoints, plus every module call using the shared parser.
- Confirmed request-field mismatches: 0 hard route-breaking mismatches.
- Unresolved contracts/product decisions: 4.
- PRD/backend gaps: 2.
- Step 3 can begin: yes, as Mobile Data-Contract Audit and adapter/schema correction. Do not begin Step 3 from this document automatically.

Highest-impact finding:

- Backend success responses are `{ success, message, data, meta? }`.
- Mobile shared `parseApiSuccess` validates schemas against `envelope.data.data`.
- Backend does not return the extra nested `data`.
- Any mobile endpoint using `apiClient.request`, `apiClient.upload`, `parseSessionRestorePayload`, or direct `parseApiSuccess` will reject otherwise-valid backend success responses.

## 2. Source Evidence

Baseline/report inputs:

- Step 1 audit: `D:\hardware\mobile\docs\integration\STEP_01_INTEGRATION_BASELINE_AUDIT.md`
- Attached backend final-boss plan: `C:\Users\annuk\Downloads\backend-final-boss-test-plan.md`

Backend files inspected:

- Routing/prefix: `src/app.ts`, `src/routes/index.ts`, route files for health, auth, banner, category, product, customer, cart, order, notification.
- Auth/contracts: `src/controllers/auth.controller.ts`, `src/services/auth.service.ts`, `src/services/token.service.ts`, `src/services/otp.service.ts`, `src/validators/auth.validator.ts`.
- Middleware/envelopes: `src/middleware/auth.middleware.ts`, `src/middleware/role.middleware.ts`, `src/middleware/salespersonStatus.middleware.ts`, `src/middleware/validate.middleware.ts`, `src/middleware/error.middleware.ts`, `src/utils/apiResponse.ts`, `src/utils/appError.ts`.
- Catalog/customer/cart/order/notification: relevant controllers, services, validators, models.
- Upload/profile: `src/middleware/upload.middleware.ts`, `src/utils/fileValidation.ts`, `src/constants/fileRules.ts`, `src/types/file.types.ts`, `src/services/cloudinary.service.ts`.

Mobile files inspected:

- API infrastructure: `src/shared/api/api-config.ts`, `api-client.ts`, `api-parsing.ts`, `api-errors.ts`, `api-contracts.ts`.
- Session/auth: `src/app/session/session-api.ts`, `session-contracts.ts`, `session-controller.ts`, `access-token-memory.ts`, `src/shared/storage/secure-token-storage.ts`.
- Feature API modules under `src/features/auth/api`, `home/api`, `products/api`, `customers/api`, `cart/api`, `orders/api`, `notifications/api`, `profile/api`.

PRDs:

- Not reread in full. Step 1 and final-boss plan were sufficient except where PRD/backend gaps are noted.

## 3. Mobile API Inventory

| Group | Mobile endpoints mapped | Mobile files |
|---|---:|---|
| Health | 1 expected baseline endpoint | Step 1 baseline, backend health files |
| Auth/session/OTP | 10 | `features/auth/api/*`, `app/session/*` |
| Catalog/home | 4 | `features/home/api/home-api.ts`, `features/products/api/*` |
| Customer/profile/context | 3 | `features/customers/api/customer-search-api.ts`, `features/profile/api/profile-api.ts` |
| Cart | 5 | `features/cart/api/cart-api.ts` |
| Orders | 4 | `features/orders/api/order-api.ts` |
| Notifications | 4 | `features/notifications/api/notification-api.ts` |

Excluded from deep mapping:

- Admin-only banner/category/product/order/salesperson/upload mutations.
- Admin login/cookie CSRF contract.
- Standalone upload endpoints except where they define shared upload/file behavior.

## 4. Exact Endpoint Contract Matrix

Common contract for protected mobile requests:

- Header: `Authorization: Bearer <accessToken>`.
- Success envelope: `{ "success": true, "message": string, "data": object, "meta"?: { page, limit, total, totalPages } }`.
- Error envelope: `{ "success": false, "message": string, "errors": array }`.
- Error `code` values: not implemented in backend envelopes.
- Validation errors from Zod return HTTP 400 with `errors: [{ path, message }]`.

| Module | Method | Route | Role/auth | Request | Success response | Errors | Mobile consumer | Result |
|---|---|---|---|---|---|---|---|---|
| Health | GET | `/api/v1/health` | unauthenticated | none | 200, `data: { status, service, environment, timestamp, uptime, database: { state } }` | 404 unknown route elsewhere | expected baseline | MATCH |
| Auth | POST | `/api/v1/auth/customer/signup` | unauthenticated | JSON `{ name, phone, email, password, panOrGst? }`; min/max per validator | 201, `data: { user, tokens: { accessToken, refreshToken } }` | 400, 409, 503 | `customer-signup-api.ts` | CONFIRMED_MISMATCH: parser |
| Auth | POST | `/api/v1/auth/customer/login` | unauthenticated | JSON `{ email? OR phone?, password }` | 200, `data: { user, tokens }` | 400, 401, 503 | `customer-login-api.ts` | CONFIRMED_MISMATCH: parser |
| Auth | POST | `/api/v1/auth/salesperson/signup` | unauthenticated | JSON `{ name, phone, email, password }` | 201, `data: { user }`; no tokens | 400, 409 | `salesperson-signup-api.ts` | CONFIRMED_MISMATCH: parser |
| Auth | POST | `/api/v1/auth/salesperson/login` | unauthenticated | JSON `{ email? OR phone?, password }` | 200, `data: { user, tokens }` | 400, 401, 403, 503 | `salesperson-login-api.ts` | CONFIRMED_MISMATCH: parser |
| Session | POST | `/api/v1/auth/refresh-token` | refresh token in body | JSON `{ refreshToken? }`; min 32 if present | 200, `data: { user, tokens }`; rotates refresh token | 400, 401, 403, 503 | `session-api.ts` | CONFIRMED_MISMATCH: parser |
| Session | POST | `/api/v1/auth/logout` | refresh token in body; no access token required by route | JSON `{ refreshToken? }`; min 32 if present | 200, `data: {}` | 400 | `session-api.ts` | MATCH: mobile ignores body |
| Auth | GET | `/api/v1/auth/me` | customer or active salesperson; salesperson active middleware | none | 200, `data: { user }` | 401, 403, 404 | `home-api.ts` | CONFIRMED_MISMATCH: parser |
| OTP | POST | `/api/v1/auth/forgot-password/send-otp` | unauthenticated | JSON `{ email, role }`; role enum includes admin/customer/salesperson | 200, `data: {}` | 400, 404, 429, 502/503 | `forgot-password-api.ts` | CONFIRMED_MISMATCH: parser |
| OTP | POST | `/api/v1/auth/forgot-password/verify-otp` | unauthenticated | JSON `{ email, role, otp }`; OTP exactly 6 digits | 200, `data: { resetToken }` | 400, 429, 503 | `forgot-password-api.ts` | CONFIRMED_MISMATCH: parser |
| OTP | POST | `/api/v1/auth/forgot-password/reset-password` | unauthenticated | JSON `{ resetToken, newPassword }`; password 8-128 | 200, `data: {}` | 400, 401, 404, 503 | `forgot-password-api.ts` | CONFIRMED_MISMATCH: parser |
| Home/catalog | GET | `/api/v1/banners` | admin/customer/salesperson; active salesperson per route | none | 200, `data: { banners }` | 401, 403 | `home-api.ts` | CONFIRMED_MISMATCH: parser |
| Catalog | GET | `/api/v1/categories` | admin/customer/salesperson; active salesperson per route | none | 200, `data: { categories }` | 401, 403 | `home-api.ts`, `products-api.ts` | CONFIRMED_MISMATCH: parser |
| Catalog | GET | `/api/v1/products` | admin/customer/active salesperson | query `{ page?, limit?, search?, categoryId?, minPrice?, maxPrice?, minQuantity?, lowStock? }` | 200, `data: { products }`, `meta` | 400, 401, 403 | `home-api.ts`, `products-api.ts` | CONFIRMED_MISMATCH: parser; pricing decisions |
| Catalog | GET | `/api/v1/products/:productId` | admin/customer/active salesperson | `productId` Mongo ObjectId route param | 200, `data: { product }` | 400, 401, 403, 404 | `product-detail-api.ts` | CONFIRMED_MISMATCH: parser; pricing decisions |
| Customer | GET | `/api/v1/customers/search` | admin or active salesperson | query `{ search?, limit? }`; limit default 10 max 50 | 200, `data: { customers: [{ id, name, phone, email, category }] }` | 400, 401, 403 | `customer-search-api.ts` | CONFIRMED_MISMATCH: parser |
| Profile | GET | `/api/v1/customers/me` | customer only | none | 200, `data: { customer }` safe profile | 401, 403, 404 | `profile-api.ts` | CONFIRMED_MISMATCH: parser |
| Profile | PUT | `/api/v1/customers/me` | customer only | multipart fields `{ name?, panOrGst?, profilePic?, document? }` | 200, `data: { customer }` | 400, 401, 403, 404, 409, 413, 502, 503 | `profile-api.ts` | CONFIRMED_MISMATCH: parser; mobile omits optional `panOrGst` |
| Cart | GET | `/api/v1/cart` | customer or active salesperson | none | 200, `data: { cart }` | 401, 403, 409 possible unavailable product | `cart-api.ts` | CONFIRMED_MISMATCH: parser |
| Cart | POST | `/api/v1/cart/items` | customer or active salesperson | JSON `{ productId, quantity }`; productId ObjectId, quantity int >=1 | 200, `data: { cart }`; merges existing item | 400, 401, 403, 404 | `cart-api.ts` | CONFIRMED_MISMATCH: parser |
| Cart | PUT | `/api/v1/cart/items/:productId` | customer or active salesperson | route ObjectId; JSON `{ quantity }` | 200, `data: { cart }` | 400, 401, 403, 404 | `cart-api.ts` | CONFIRMED_MISMATCH: parser |
| Cart | DELETE | `/api/v1/cart/items/:productId` | customer or active salesperson | route ObjectId | 200, `data: { cart }` | 400, 401, 403, 404 | `cart-api.ts` | CONFIRMED_MISMATCH: parser |
| Cart | DELETE | `/api/v1/cart` | customer or active salesperson | none | 200, `data: { cart }` | 401, 403 | `cart-api.ts` | CONFIRMED_MISMATCH: parser |
| Orders | POST | `/api/v1/orders` | customer only | no body | 201, `data: { order }`; reads customer cart | 400, 401, 403, 404, 409 | `order-api.ts` | CONFIRMED_MISMATCH: parser |
| Orders | POST | `/api/v1/orders/on-behalf` | active salesperson only | JSON `{ customerId }`; ObjectId | 201, `data: { order }`; reads salesperson cart, prices selected customer | 400, 401, 403, 404, 409 | `order-api.ts` | CONFIRMED_MISMATCH: parser |
| Orders | GET | `/api/v1/orders/my-orders` | customer or active salesperson | query `{ page, limit }` | 200, `data: { orders }`, `meta` | 400, 401, 403 | `order-api.ts`, `home-api.ts` | CONFIRMED_MISMATCH: parser |
| Orders | GET | `/api/v1/orders/:orderId` | admin/customer/active salesperson; owner-scoped for customer/salesperson | `orderId` business code string, not Mongo `_id` | 200, `data: { order }` | 400, 401, 403, 404 | `order-api.ts` | CONFIRMED_MISMATCH: parser |
| Notifications | GET | `/api/v1/notifications` | customer only | query `{ page, limit, isRead?, type? }`; `isRead` validated as `"true"`/`"false"` after Express query parsing | 200, `data: { notifications }`, `meta` | 400, 401, 403 | `notification-api.ts` | CONFIRMED_MISMATCH: parser |
| Notifications | GET | `/api/v1/notifications/unread-count` | customer only | none | 200, `data: { unreadCount }` | 401, 403 | `notification-api.ts` | CONFIRMED_MISMATCH: parser |
| Notifications | PUT | `/api/v1/notifications/:notificationId/read` | customer only | route notification ObjectId | 200, `data: { notification }` | 400, 401, 403, 404 | `notification-api.ts` | CONFIRMED_MISMATCH: parser |
| Notifications | PUT | `/api/v1/notifications/read-all` | customer only | none | 200, `data: { modifiedCount, unreadCount: 0 }` | 401, 403 | `notification-api.ts` | CONFIRMED_MISMATCH: parser |

## 5. Authentication Contract

Token architecture remains:

- Access token: memory-only in `access-token-memory.ts`.
- Refresh token: Expo SecureStore via `secure-token-storage.ts`.
- Authorization header: `Bearer <accessToken>` via Axios request interceptor.

Customer signup:

```json
POST /api/v1/auth/customer/signup
{
  "name": "Customer Name",
  "phone": "9999999999",
  "email": "customer@example.com",
  "password": "<password>",
  "panOrGst": "OPTIONAL"
}
```

Backend returns:

```json
{
  "success": true,
  "message": "Customer signup successful",
  "data": {
    "user": { "id-or-_id": "<customer-id>", "role": "customer", "category": "C", "isActive": true },
    "tokens": { "accessToken": "<access-token>", "refreshToken": "<refresh-token>" }
  }
}
```

Customer/salesperson login:

- Request accepts either `email` or `phone`, plus `password`.
- No role field is sent for login; route chooses role.
- Customer inactive login returns 401 `Invalid credentials`.
- Pending salesperson login returns 403 `Salesperson account is pending approval`.
- Blocked salesperson login usually returns 403 `Salesperson account is inactive` first when `isActive` is false; blocked status path can return `Salesperson account is blocked` when `isActive` remains true.

Salesperson signup:

- Returns `data: { user }`.
- Does not return tokens.
- New salesperson is pending by model/service behavior.

Refresh:

- Request field: `refreshToken`.
- Mobile request format matches backend.
- Backend rotates refresh token: old token is revoked, new `{ accessToken, refreshToken }` is returned.
- Invalid, expired, revoked, or reused refresh token returns 401 `Invalid or expired refresh token`.
- Refresh for inactive user returns 403 `User account is inactive`.
- Refresh for salesperson whose status is not active returns 403 `Salesperson account is not active`.

Logout:

- Request field: `refreshToken`.
- Route does not require an access token.
- Backend revokes matching refresh token and returns `{}`.
- Mobile ignores response body, so this endpoint is not blocked by the parser mismatch.

`/auth/me`:

- Customer response is `data: { user: { name, phone, email, profilePic, document, panOrGst, category, role, isActive } }`.
- Salesperson response is `data: { user: { name, phone, email, status, role, isActive, approvedAt } }`.
- Route applies `ensureSalespersonActive`; pending/blocked/inactive salesperson gets 403.

Forgot-password:

- `send-otp`: `{ email, role }`, role enum includes admin/customer/salesperson in backend; mobile exposes customer/salesperson only.
- `verify-otp`: `{ email, role, otp }`, returns `{ resetToken }`.
- `reset-password`: `{ resetToken, newPassword }`, revokes refresh tokens for that user and deletes scoped OTPs.

## 6. Response-Envelope Map

Backend evidence:

- `successResponse` returns `data` directly.
- `errorResponse` returns no body `statusCode` or `code`.

Mobile parser evidence:

- `parseApiSuccess(payload, dataSchema)` parses the envelope, then runs `dataSchema.safeParse(envelope.data.data)`.

Module results:

| Mobile module | Parser statement | Backend payload property | Result |
|---|---|---|---|
| `shared/api/api-client.ts` | `parseApiSuccess(response.data, dataSchema)` | `response.data.data` | CONFIRMED_MISMATCH: shared parser expects extra `data` |
| `app/session/session-contracts.ts` | `parseApiSuccess(payload, authResultSchema)` | `data.user`, `data.tokens` | CONFIRMED_MISMATCH |
| `auth/customer-signup-api.ts` | `parseSessionRestorePayload(response.data)` | `data.user`, `data.tokens` | CONFIRMED_MISMATCH |
| `auth/customer-login-api.ts` | `parseSessionRestorePayload(response.data)` | `data.user`, `data.tokens` | CONFIRMED_MISMATCH |
| `auth/salesperson-login-api.ts` | `parseSessionRestorePayload(response.data)` | `data.user`, `data.tokens` | CONFIRMED_MISMATCH |
| `auth/salesperson-signup-api.ts` | `parseApiSuccess(payload, salespersonSignupResultSchema)` | `data.user` | CONFIRMED_MISMATCH |
| `auth/forgot-password-api.ts` | `parseApiSuccess(payload, empty/resetToken schema)` | `data` or `data.resetToken` | CONFIRMED_MISMATCH |
| `app/session/session-api.ts refresh` | `parseSessionRestorePayload(response.data)` | `data.user`, `data.tokens` | CONFIRMED_MISMATCH |
| `app/session/session-api.ts logout` | no parse; ignores response | `data: {}` | MATCH |
| `home-api.ts` | `apiClient.request(...schema)` | `data.{user,banners,categories,products,orders}` | CONFIRMED_MISMATCH |
| `products-api.ts` | `apiClient.request(...schema)` | `data.products`/`data.categories` | CONFIRMED_MISMATCH |
| `product-detail-api.ts` | `apiClient.request(...schema)` | `data.product` | CONFIRMED_MISMATCH |
| `customer-search-api.ts` | `apiClient.request(...schema)` | `data.customers` | CONFIRMED_MISMATCH |
| `profile-api.ts` | `apiClient.request/upload(...schema)` | `data.customer` | CONFIRMED_MISMATCH |
| `cart-api.ts` | `apiClient.request(...cartEnvelopeSchema)` | `data.cart` | CONFIRMED_MISMATCH |
| `order-api.ts` | `apiClient.request(...order/oders schema)` | `data.order`/`data.orders` | CONFIRMED_MISMATCH |
| `notification-api.ts` | `apiClient.request(...schema)` | `data.notifications`, `data.unreadCount`, etc. | CONFIRMED_MISMATCH |

Important distinction:

- Direct Axios `response.data.data` would be correct for this backend.
- The current shared parser is not doing that; it parses `envelope.data.data`.

## 7. Identifier and Pagination Map

Identifiers:

- Product list/detail backend returns raw product documents with Mongo `_id`; mobile product schemas expect `_id`: MATCH.
- Product `categoryId` is populated as `{ _id, name, image }` for list/detail; mobile accepts object or string: MATCH.
- Customer safe serializers emit `id: String(_id)` and omit `_id`; mobile customer-search/profile accepts `id`: MATCH.
- Session user parser accepts either `_id` or `id`: MATCH, after parser is fixed.
- Cart item `productId` is a stringified Mongo ObjectId; mobile expects string: MATCH.
- Cart `id` is cart Mongo id string or `null` for empty cart; mobile accepts nullable optional id: MATCH.
- Order route parameter for detail is business `orderId`, not Mongo `_id`; mobile names the argument `orderId`: MATCH.
- Order list summaries emit `id: String(_id)` plus business `orderId`; mobile expects both where relevant: MATCH.
- Order detail returns raw lean order; it can include `_id`, `orderId`, ObjectId-backed `customerId`, `productId`, `salespersonId`. JSON transport should stringify ObjectIds, but Step 3 should verify Zod handling with a real sample.
- Notification safe serializer emits `id: String(_id)`, `orderId` as Mongo ObjectId reference, and `orderCode`; mobile accepts `id` or `_id` and optional `orderCode`: MATCH after parser fix.

Pagination:

- Backend pagination meta is top-level `meta: { page, limit, total, totalPages }`.
- Product, order, notification mobile modules read `response.meta` and normalize default values.
- Backend does not emit `hasNextPage` or `hasPreviousPage`; mobile does not require them.
- Pagination is structurally compatible after parser fix.

Timestamps:

- Mongoose timestamp fields are `createdAt` and `updatedAt`.
- JSON responses serialize dates as ISO strings.
- Mobile generally accepts string/date or optional string: MATCH.

## 8. Product and Pricing Contract

Customer:

- Backend product list/detail checks customer category from authenticated customer.
- Customer product view removes `priceA`, `priceB`, `priceC`, `basePrice`, `discountA`, `discountB`, `discountC`.
- Customer receives `effectivePrice`, `customerCategory`, and `priceTier`.
- Quantity/stock field is `quantity`.
- Images are `images: [{ url, publicId, originalName?, fileType?, size? }]`; publicId is exposed by current backend model/response.
- Category is populated as `categoryId: { _id, name, image }`.
- Product list supports `page`, `limit`, `search`, `categoryId`, `minPrice`, `maxPrice`, `minQuantity`, `lowStock`.
- Sort is newest first: `{ createdAt: -1, _id: -1 }`.

Salesperson before customer selection:

- Backend does not have a selected customer in product list/detail routes.
- For salesperson role, backend returns raw product record, including `priceA`, `priceB`, `priceC`, `basePrice`, discounts, and no `effectivePrice`.
- Mobile displays salesperson catalog price as `priceA ?? basePrice`.
- This is a mobile assumption, not an explicit backend `catalogPrice` field.

Salesperson after customer selection:

- Product APIs do not accept selected customer id.
- Cart APIs do not accept selected customer id.
- Selected-customer pricing is applied only during `POST /orders/on-behalf`, where backend uses `effectivePriceForCategory(product, selectedCustomer.category)`.
- Salesperson cart display pricing currently uses salesperson owner role, which results in backend cart service using category `undefined` and falling through to `priceC`.
- Final order price authority is `POST /orders/on-behalf`, not catalog/cart display.

Classification:

- `PRICING_CONTRACT_DECISION_REQUIRED`: define whether salesperson cart/catalog should show `Catalog Price`, selected-customer `Your Price`, or a separate preview endpoint after customer selection.
- `PRICING_MISMATCH`: mobile product detail/list uses `priceA/basePrice` as catalog price, while backend has no named catalog price and cart currently falls to `priceC` for salesperson.

## 9. Cart Contract

Routes:

- `GET /cart`, `POST /cart/items`, `PUT /cart/items/:productId`, `DELETE /cart/items/:productId`, `DELETE /cart`.
- Role: customer or active salesperson only.
- Request body: `productId` ObjectId and/or `quantity` integer >= 1.
- Content type: JSON.

Cart response:

```json
{
  "cart": {
    "id": "<cart-id-or-null>",
    "userId": "<owner-id>",
    "userType": "customer|salesperson",
    "items": [
      {
        "productId": "<product-id>",
        "name": "Product",
        "image": { "url": "https://...", "publicId": "..." },
        "quantity": 1,
        "price": 100,
        "subtotal": 100,
        "availableQuantity": 10,
        "addedAt": "ISO timestamp"
      }
    ],
    "totalQuantity": 1,
    "totalAmount": 100,
    "createdAt": "ISO timestamp or null",
    "updatedAt": "ISO timestamp or null"
  }
}
```

Behavior:

- Empty cart returns `id: null`, empty items, zero totals.
- Add same product merges quantity.
- Deleted/unavailable products are removed during `getCart`; if a product disappears during mapping, service can throw 409.
- Cart operations do not reserve or reduce stock.
- Cart validates product existence but not available quantity against requested quantity.
- Customer cart prices by customer category.
- Salesperson cart does not use selected customer and currently falls through to `priceC`.

Mobile comparison:

- Shape mostly matches `cart-api.ts`.
- Response-envelope parser mismatch blocks all cart methods.
- Salesperson selected-customer pricing display is unresolved/high-risk.

## 10. Order Contract

Customer order creation:

- `POST /api/v1/orders`
- Customer only.
- No body.
- Reads backend cart for authenticated customer.
- Uses customer category pricing.
- Creates order with `orderStatus: "pending"`, `paymentStatus: "pending"`, `stockReduced: false`.
- Clears cart in same transaction.
- Does not reduce stock on order placement.
- Success 201 `{ order }`.

Salesperson on-behalf order:

- `POST /api/v1/orders/on-behalf`
- Active salesperson only.
- Body `{ customerId }`, valid Mongo ObjectId.
- Reads salesperson cart.
- Uses selected active customer category for pricing.
- Stores `salespersonId` and `salespersonName`.
- Clears salesperson cart.
- Does not reduce stock on order placement.
- Success 201 `{ order }`.

Order list:

- `GET /api/v1/orders/my-orders`
- Customer sees own `customerId`; salesperson sees orders with `salespersonId`.
- Query `{ page, limit }`.
- Sort newest first.
- Response `{ orders }` plus top-level `meta`.
- Summary includes `id`, `orderId`, `customerName`, `customerPhone`, `customerEmail`, `productSummary`, `totalQuantity`, `totalAmount`, `orderStatus`, `paymentStatus`, `invoice`, `placedBy`, `salespersonName`, `createdAt`, `updatedAt`.
- Mobile summary schema transforms away phone/email, so sensitive UI exposure is avoided in mobile state even if backend returns them.

Order detail:

- `GET /api/v1/orders/:orderId`
- Route uses business order code.
- Customer/salesperson owner-scoped; admin can access any.
- Response raw order document selected without `__v`.
- Invoice is `null/omitted` until admin upload; when present it follows cloudinary file shape `{ url, publicId, originalName?, fileType?, size? }`.

Mobile comparison:

- Routes and request fields match.
- Response-envelope parser mismatch blocks all order API methods.
- Step 3 should verify raw order detail ObjectId serialization against strict `z.string()` expectations.

## 11. Notification Contract

Routes:

- `GET /api/v1/notifications`
- `GET /api/v1/notifications/unread-count`
- `PUT /api/v1/notifications/:notificationId/read`
- `PUT /api/v1/notifications/read-all`

Access:

- Customer only. No salesperson notification route exists.

List query:

- `page` default 1.
- `limit` default 20, max 100.
- `isRead` optional, accepted as query string `"true"` or `"false"`.
- `type` optional enum: `order_status`, `payment_status`, `invoice`, `order_update`, `order_cancelled`.

Notification shape:

```json
{
  "id": "<notification-id>",
  "orderId": "<order-mongo-id>",
  "orderCode": "<business-order-id>",
  "title": "Notification title",
  "message": "Notification message",
  "type": "order_status",
  "isRead": false,
  "createdAt": "ISO timestamp",
  "updatedAt": "ISO timestamp"
}
```

Read actions:

- Mark one: returns `{ notification }`; 404 if not owned by customer.
- Mark all: returns `{ modifiedCount, unreadCount: 0 }`.

Mobile comparison:

- Notification API module shape matches backend after parser fix.
- Home screen enables unread count only for customer role.
- `NotificationsScreen` itself builds context from customer authenticated state only; salesperson notification integration should not be added unless backend contract changes.

## 12. Multipart/Profile Contract

Endpoint:

- `PUT /api/v1/customers/me`
- Customer only.
- Content type: `multipart/form-data`.
- Backend middleware accepts fields:
  - `profilePic`, max 1 file, target `profilePicture`.
  - `document`, max 1 file, target `customerDocument`.
  - text body fields after multipart parse: `name?`, `panOrGst?`.

Validation:

- `name`: optional, trim, min 1, max 100.
- `panOrGst`: optional, trim, min 1, max 30; normalized uppercase; duplicate returns 409.
- `profilePic`: MIME `image/jpeg`, `image/jpg`, `image/png`, `image/webp`; max 2 MB.
- `document`: MIME `application/pdf`, `image/jpeg`, `image/jpg`, `image/png`; max 5 MB.
- Both files may be sent in one request.
- Text-only update allowed.
- One-file-only update allowed.
- Empty request with no text/files returns 400.
- Cloudinary not configured/failure can return 503/502.

Response:

- 200 `{ customer }`.
- Customer includes `id`, locked contact fields `phone`, `email`, category, optional file metadata.

Mobile comparison:

- Mobile FormData field names `profilePic` and `document` match.
- Mobile sends optional `name`, but not `panOrGst`; backend supports `panOrGst`.
- Mobile profile schema expects `profilePic` and `document` shape compatible with backend.
- Response-envelope parser mismatch blocks get/update.

## 13. Mismatch Register

| ID | Type | Severity | Mobile evidence | Backend evidence | Required future action |
|---|---|---|---|---|---|
| M01 | RESPONSE_ENVELOPE_MISMATCH | BLOCKER | `api-parsing.ts` parses `envelope.data.data` | `apiResponse.ts` returns `data` directly | Mobile fix: update parser/adapters/tests in Step 3 |
| M02 | RESPONSE_ENVELOPE_MISMATCH | BLOCKER | Auth modules use `parseSessionRestorePayload` / `parseApiSuccess` | Auth controllers return direct `data.user`, `data.tokens`, `data.resetToken` | Mobile fix |
| M03 | RESPONSE_ENVELOPE_MISMATCH | BLOCKER | Feature APIs use `apiClient.request/upload` | Feature controllers return direct payload in `data` | Mobile fix |
| M04 | BASE_URL_MISMATCH | HIGH | Step 1: mobile `.env` includes `/api/v1`; client appends `/api/v1` | Backend is mounted at `/api/v1` once | Environment/config fix later; do not fix in Step 2 |
| M05 | PRICING_MISMATCH | HIGH | `products-api.ts`/`product-detail-api.ts` show salesperson `priceA ?? basePrice`; selected customer ignored | Product APIs do not accept selected customer; order service prices selected customer only at on-behalf order | Product decision + mobile display fix |
| M06 | PRICING_MISMATCH | HIGH | Cart API context has `selectedCustomerId`, but request does not send it | Cart service prices only customer owner; salesperson falls through to `priceC` | Product decision: cart repricing/preview behavior |
| M07 | RESPONSE_FIELD_MISMATCH | MEDIUM | Mobile profile update input omits `panOrGst` | Backend `updateMyProfileSchema` and service accept `panOrGst` | Mobile/product decision for locked PAN/GST edit behavior |
| M08 | ROLE_MISMATCH | MEDIUM | Mobile must not integrate salesperson notifications | Backend notification router authorizes only customer | Keep salesperson notifications disabled |
| M09 | IDENTIFIER_MISMATCH | MEDIUM | Mobile order detail schemas require string ids | Backend raw order detail contains ObjectId-backed fields | Step 3 sample/adapter verification required |
| M10 | ERROR_MAPPING_MISMATCH | LOW | Mobile `ApiErrorResponse` allows optional `statusCode`; no code mapping | Backend error body has `success`, `message`, `errors` only | Mobile normalizer should rely on HTTP status |
| M11 | PRD_BACKEND_CONTRACT_GAP | LOW | PRD wording uses `PENDING` | Backend enum values are lowercase such as `pending` | Product/docs alignment; mobile currently matches backend lowercase |
| M12 | PRD_BACKEND_CONTRACT_GAP | MEDIUM | Final-boss plan flags runtime-required secrets are schema-optional | `env.ts` defaults several secrets empty; services fail at runtime with 503 | Backend/product decision, not mobile Step 3 |

## 14. Unresolved Decisions

1. `PRICING_CONTRACT_DECISION_REQUIRED`: define salesperson catalog/cart display before and after customer selection. Backend final price authority is currently order creation only.
2. `PRICING_CONTRACT_DECISION_REQUIRED`: decide whether backend needs a selected-customer product/cart pricing endpoint or mobile should hide selected-customer prices until order review.
3. Profile edit decision: backend allows `panOrGst` update, while project rules say phone/email/PAN/GST locked where specified. Decide whether mobile should expose PAN/GST edit or backend should lock it.
4. Runtime verification decision: once backend is reachable, capture sample JSON for order detail to confirm ObjectId serialization against mobile strict string schemas.

## 15. Step 3 Input

Mobile files/modules Step 3 must inspect or correct:

- `src/shared/api/api-parsing.ts`: remove extra `data` unwrap or add compatible adapter behavior.
- `src/shared/api/api.test.ts` and feature API tests: update expected backend envelopes.
- `src/app/session/session-contracts.ts`: verify login/signup/refresh parsing after shared parser fix.
- `src/features/auth/api/*`: verify salesperson signup no-token path.
- `src/features/home/api/home-api.ts`: verify profile/catalog/order schemas after parser fix.
- `src/features/products/api/products-api.ts` and `product-detail-api.ts`: address salesperson catalog price assumptions.
- `src/features/cart/api/cart-api.ts`: address salesperson selected-customer/cart pricing semantics.
- `src/features/orders/api/order-api.ts`: verify raw order detail id serialization and invoice nullability.
- `src/features/notifications/api/notification-api.ts`: keep customer-only context and verify query serialization for `isRead`.
- `src/features/profile/api/profile-api.ts`: decide `panOrGst` support/locking and then align schema/input.
- Environment handling: ensure app runtime uses host-only base URL, not one already containing `/api/v1`.

Backend files changed: none.

Mobile application files changed: only this Step 2 report was created.

Secrets exposed: none.

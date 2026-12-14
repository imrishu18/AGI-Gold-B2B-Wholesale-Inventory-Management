# Step 13: Orders, Invoices and Notifications Integration

Date: 2026-07-20
Status: PASS WITH FIXTURE LIMITATION

## Scope

Performed only Step 13: customer/salesperson order history, owner-scoped order detail, admin-uploaded invoice access, customer notifications, unread badge/count behavior, and focused cache/privacy tests. Backend files and environment files remained read-only. Order creation, cart behavior, catalogue/product integration, pricing selection, auth/session flows, invoice upload/generation, notification creation, and backend contracts were not modified.

## Production Files Changed

- `src/features/orders/api/order-api.ts`
  - Kept `GET /orders/my-orders` and `GET /orders/:orderId` contracts unchanged.
  - Changed order and payment status parsing from closed frontend enums to non-empty backend strings so future backend statuses do not break history/detail rendering.
  - Continued preserving backend totals, product snapshots, invoice shape, and owner-scoped response data.
- `src/features/orders/screens/orders-list-screen.tsx`
  - Kept customer and active-salesperson history behavior unchanged.
  - Rendered unknown underscore/hyphen status strings as readable labels while keeping backend values authoritative.
- `src/features/orders/screens/order-detail-screen.tsx`
  - Kept order detail, read-only invoice access, HTTPS-only invoice opening, and no unsupported order actions.
  - Rendered unknown underscore/hyphen status strings safely.
- `src/features/notifications/screens/notifications-screen.tsx`
  - Kept customer-only notification access, list pagination, mark-one/read-all mutations, and order-opening behavior.
  - Rendered unknown notification types as generic `Informational` notifications instead of exposing raw backend type codes.

Production files changed: 4. No new production files were added.

## Test Files Changed

- `src/features/orders/api/order-api.test.ts`
- `src/features/orders/screens/orders-list-screen.test.tsx`
- `src/features/orders/screens/order-detail-screen.test.tsx`
- `src/features/notifications/screens/notifications-screen.test.tsx`

## Order History And Detail

Order history uses the backend owner-scoped route:

- Mobile path: `/orders/my-orders`.
- Query params: `page`, `limit`.
- Customer and active salesperson sessions are allowed.
- Unauthenticated users are blocked before requests.

Order detail uses the backend owner-scoped route:

- Mobile path: `/orders/:orderId` with encoded business order ID.
- Customer and active salesperson sessions are allowed.
- Not-found/authorization failures render `Order unavailable.`.

The mobile app does not recompute historical totals, product prices, subtotals, or quantities. Product snapshots, `totalQuantity`, `totalAmount`, `orderStatus`, and `paymentStatus` remain backend authoritative.

## Status Compatibility

Frontend parsing now accepts future non-empty backend `orderStatus` and `paymentStatus` strings. Focused tests cover `awaiting_admin_review` and `manual-review` rendering as safe human-readable labels. Missing or malformed critical fields still fail schema parsing.

## Invoice Access

Invoice access remains read-only:

- The invoice card shows a pending message until `invoice.url` exists.
- `View Invoice` is shown only for an uploaded backend invoice URL.
- Invoice opening uses the existing safe external URL helper.
- Insecure `http://` invoice URLs are blocked before calling `Linking`.
- No upload, generation, payment, or tokenized download route was added.

The backend contract currently exposes an invoice URL in the owner-scoped order detail response. No secure authenticated download route was found or required for the current Cloudinary-style URL shape.

## Notifications

Notifications are customer-only:

- Mobile list path: `/notifications`.
- Unread count path: `/notifications/unread-count`.
- Mark one read path: `/notifications/:notificationId/read`.
- Mark all read path: `/notifications/read-all`.

The notification screen blocks salesperson sessions before customer-only notification endpoints are called. Customer home keeps the unread badge/count customer-only. Notification list cache and unread-count cache remain scoped by customer ID.

Unknown notification `type` values now render as generic `Informational` notifications. Known `order_status` and `invoice` labels remain readable.

## Cache And Privacy

Order query keys remain scoped by role and user ID:

- `['orders', 'my-orders', role, userId, page, limit]`
- `['orders', 'detail', role, userId, orderId]`

Notification query keys remain scoped by customer ID:

- `['notifications', 'customer', customerId, ...]`

Focused tests continue to verify customer/salesperson separation, no private customer phone/email display in salesperson order views, salesperson notification endpoint blocking, and customer-only unread badge behavior.

Step 12 order creation compatibility remains unchanged: successful order placement invalidates the scoped order-history root key and clears cart only after backend success.

## Real Backend Evidence Versus Test-Only Evidence

Real backend smoke against `http://127.0.0.1:5000/api/v1`:

- Marked customer signup: PASS.
- Customer login: PASS.
- `GET /orders/my-orders?page=1&limit=5`: PASS, returned empty order list for the new smoke customer.
- `GET /notifications?page=1&limit=5`: PASS, returned empty notification list for the new smoke customer.
- `GET /notifications/unread-count`: PASS, returned `0`.
- Order detail smoke: SKIPPED because the safe smoke customer had no existing orders.
- Invoice smoke: SKIPPED because there was no existing owner-scoped order with an uploaded invoice.
- Salesperson smoke: SKIPPED because no safe approved active salesperson fixture was available without creating or mutating broader data.

Smoke marker: `STEP13SMOKE20260720023445`.

The backend listener was stopped after smoke verification. No real order, invoice, notification, backend file, or environment file was created or modified by Step 13 beyond the permitted signup/login smoke customer.

## Tests And Commands

- `npm test -- --runTestsByPath src/features/orders/api/order-api.test.ts src/features/orders/hooks/use-my-orders.test.tsx src/features/orders/hooks/use-order-detail.test.tsx src/features/orders/screens/orders-list-screen.test.tsx src/features/orders/screens/order-detail-screen.test.tsx src/features/notifications/api/notification-api.test.ts src/features/notifications/hooks/use-notifications.test.tsx src/features/notifications/hooks/use-unread-notification-count.test.tsx src/features/notifications/hooks/use-notification-mutations.test.tsx src/features/notifications/screens/notifications-screen.test.tsx src/features/home/screens/customer-home-screen.test.tsx src/features/home/screens/salesperson-home-screen.test.tsx src/features/home/hooks/use-home-data.test.tsx`
  - PASS: 13 suites, 72 tests.
- `npm run typecheck`
  - PASS.
- `npx eslint src/features/orders/api/order-api.ts src/features/orders/api/order-api.test.ts src/features/orders/screens/orders-list-screen.tsx src/features/orders/screens/orders-list-screen.test.tsx src/features/orders/screens/order-detail-screen.tsx src/features/orders/screens/order-detail-screen.test.tsx src/features/notifications/screens/notifications-screen.tsx src/features/notifications/screens/notifications-screen.test.tsx`
  - PASS with no diagnostics.

## Backend Files Changed

None.

## Environment Files Changed

None.

## Secrets Exposed

None. Smoke output did not print access tokens, refresh tokens, passwords, database credentials, or environment values.

## Remaining Warnings Or Runtime Limitations

- Real order detail verification needs a safe existing order owned by the smoke customer or another approved fixture.
- Real invoice verification needs a safe owner-scoped order with an admin-uploaded invoice.
- Real salesperson history/detail smoke needs a safe approved active salesperson fixture.
- No secure authenticated invoice-download route exists in the current mobile integration; the app uses the backend-provided invoice URL and blocks insecure URLs.

## Scope-Regression Check

PASS. Step 13 changed only order status parsing/rendering, notification type display, focused tests, and this report. Cart, order creation, catalogue/product, customer pricing, salesperson customer selection, auth/session, backend files, and environment files were not modified.

## Step 14 Readiness

Step 14 can proceed once requested. Order history/detail, invoice display, customer notifications, unread badge/count behavior, scoped caching, and Step 12 order-history invalidation compatibility are ready, with remaining real-smoke limitations documented for fixtures that do not safely exist locally.
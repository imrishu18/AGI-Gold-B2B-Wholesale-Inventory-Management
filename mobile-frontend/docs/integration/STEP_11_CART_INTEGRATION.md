# Step 11: Cart Integration

Date: 2026-07-20
Status: PASS WITH RUNTIME LIMITATION

## Scope

Performed only Step 11: backend cart retrieval, add/update/remove/clear API contract checks, cart cache behavior, cart badge, invalid quantity protection, unavailable/zero-stock display, and focused preservation tests. Backend files and backend environment files remained read-only. Product pricing, customer selection, catalogue behavior, and order creation were not modified. No real order was created.

## Production Files Changed

- `src/features/cart/api/cart-api.ts`
  - Kept the real backend routes: `GET /cart`, `POST /cart/items`, `PUT /cart/items/:productId`, `DELETE /cart/items/:productId`, and `DELETE /cart`.
  - Added a shared positive-integer quantity guard before add/update requests so zero or invalid quantities are never sent as undocumented remove operations.
- `src/features/cart/components/cart-item-card.tsx`
  - Added informational stock text from backend `availableQuantity`, including safe zero-stock display.
  - Did not mutate or reserve stock locally; increase remains disabled when backend availability is reached.
- `src/app/navigation/root-navigator.tsx`
  - Added a Cart tab badge sourced from the existing user/role-scoped cart query.
  - Badge query is enabled only for authenticated customer or active salesperson sessions.
  - Selected customer is intentionally excluded from the cart badge/cache key.

Production files changed: 3. No new production files were added.

## Test Files Changed

- `src/features/cart/api/cart-api.test.ts`
- `src/features/cart/screens/cart-screen.test.tsx`
- `src/app/navigation/root-navigator.test.tsx`

## Cart Retrieval Result

Mobile `getCart(...)` maps backend `data.cart` from `GET /api/v1/cart` through the existing shared API client path `/cart`.

Covered by focused tests:

- Empty cart.
- Populated customer cart.
- Populated active-salesperson cart.
- Product ID and product summary.
- Optional/missing product image.
- Quantity, unit price, item subtotal, total quantity, and total amount.
- Malformed cart rejection.
- Loading, refresh, empty, offline, timeout, server-error, and malformed-response states.

## Add, Update, Remove And Clear Results

- Add uses `POST /cart/items` with `{ productId, quantity }`.
- Product-detail Add to Cart remains `{ productId, quantity: 1 }` and uses the existing duplicate-tap guard.
- Update uses `PUT /cart/items/:productId` with `{ quantity }`.
- Remove uses `DELETE /cart/items/:productId`.
- Clear uses `DELETE /cart`.
- Successful mutations write the backend-returned cart into the scoped React Query cache, so cart screen and badge consume authoritative returned state.
- Failed mutations preserve the last confirmed visible cart and show the normalized error.
- Rapid duplicate clear requests are prevented by the existing mutation lock.
- Quantity zero is not used as remove; invalid quantities are rejected before request.

## Backend Totals And Unavailable Product Handling

Cart UI displays backend-provided totals and item subtotals for customers. It does not recalculate authoritative totals differently.

Unavailable/deleted product handling remains backend-authoritative. The backend may clean unavailable products during cart retrieval or reject unavailable cart operations; mobile accepts the returned backend cart state and displays malformed/error states safely if the response is not contract-compatible.

Zero stock is displayed as informational `Stock unavailable`; no local stock mutation is performed.

## Customer Pricing Result

Customer cart prices and totals come from backend cart response fields only:

- Item price.
- Item subtotal.
- Total quantity.
- Total amount.

No customer category A/B/C price calculation was added.

## Salesperson Pricing Limitation

`PRICING_CONTRACT_DECISION_REQUIRED`

Active salesperson cart access remains allowed by the backend contract. Salesperson cart prices/totals remain hidden in the UI because the current backend cart is not associated with a selected customer pricing preview. Selected customer ID is not injected into cart endpoints, cart query keys, cart badge keys, or cart mutation payloads.

## Cart Cache And Session Isolation Result

Cart query keys are scoped by backend cart owner identity:

- `['cart', role, userId]`

Focused tests confirm:

- Customer A and Customer B use different cart keys.
- Customer and salesperson with the same ID string still use different keys.
- Another salesperson cannot inherit a previous salesperson cart key.
- Selected-customer switching does not change or rewrite the salesperson cart cache.
- Mutation success updates the scoped cache and preserves isolation.
- Logout/session-expiry/pending/blocked screens stay outside authenticated cart access through existing session/navigation guards; the cart badge query is disabled unless the actual session is authenticated.

## Stock Reservation Result

No mobile code reserves, reduces, or mutates stock. Cart operations remain cart-only. Final stock validation remains a backend/order responsibility.

Runtime stock-unchanged verification was skipped because the local backend catalogue returned zero products.

## Preservation Result

Confirmed unchanged:

- Catalogue banners, categories, products, filters, pagination, customer effective pricing, salesperson Catalog Price behavior, and invalid price-range protection.
- Customer selection behavior and selected-customer cleanup from Step 10.
- Product-list and product-detail API requests do not receive selected-customer IDs.
- Add to Cart remains functional on customer and salesperson product-detail screens.
- Existing order code was not modified, and no real order was created.

## Real Backend Evidence Versus Test-Only Evidence

Real backend smoke against `http://localhost:5000/api/v1`:

- Health: PASS.
- Marked customer signup fixture: PASS.
- `GET /cart`: PASS empty cart with `items: 0`, `totalQuantity: 0`, `totalAmount: 0`.
- `GET /products?page=1&limit=1`: PASS request, returned zero products.
- Add same product, update quantity, remove item, clear cart, and stock-unchanged runtime checks: SKIPPED because the local catalogue returned zero products and Step 11 prohibited creating catalogue data to force evidence.
- Active salesperson cart smoke: SKIPPED because no safe approved active salesperson fixture exists locally.

Focused tests provide populated-state evidence for add/merge returned cart, update, remove, clear, failed mutation preservation, badge/cache update path, unavailable image handling, zero-stock display, customer pricing, salesperson selected-customer pricing exclusion, session cache isolation, and Add to Cart preservation.

The backend dev server was stopped after smoke verification.

## Tests And Commands

- `npx jest src/features/cart/api/cart-api.test.ts src/features/cart/hooks/use-cart.test.tsx src/features/cart/screens/cart-screen.test.tsx src/app/navigation/root-navigator.test.tsx src/features/products/screens/customer-product-detail-screen.test.tsx src/features/products/screens/salesperson-product-detail-screen.test.tsx --runInBand --testTimeout=30000`
  - PASS: 6 suites, 57 tests.
- `npm run typecheck`
  - PASS.
- `npx eslint src/features/cart/api/cart-api.ts src/features/cart/hooks/use-cart.ts src/features/cart/components/cart-item-card.tsx src/features/cart/screens/cart-screen.tsx src/app/navigation/root-navigator.tsx src/features/cart/api/cart-api.test.ts src/features/cart/hooks/use-cart.test.tsx src/features/cart/screens/cart-screen.test.tsx src/app/navigation/root-navigator.test.tsx`
  - PASS with warnings only.
  - Warnings: existing `@typescript-eslint/no-require-imports` warnings in `src/app/navigation/root-navigator.test.tsx` mock setup.

## Backend Files Changed

None.

## Environment Files Changed

None.

## Secrets Exposed

None. Smoke output did not print access tokens, refresh tokens, passwords, database credentials, or environment values.

## Remaining Warnings

- Populated runtime cart mutation evidence still needs safe existing local products.
- Active-salesperson runtime cart evidence still needs a safe approved active salesperson fixture.
- `PRICING_CONTRACT_DECISION_REQUIRED` remains for selected-customer cart/catalogue preview pricing.
- Targeted ESLint reports existing navigation-test `require()` mock warnings, with zero errors.

## Scope-Regression Check

PASS. Step 11 changed only cart API validation, cart item stock display, cart badge wiring, and directly related focused tests/report. Backend, environment, catalogue pricing, customer selection behavior, product API contracts, order creation behavior, and profile/auth flows were not changed.

## Step 12 Readiness

Step 12 can proceed once requested. Cart is wired to the real backend contract, invalid quantities are blocked before request, backend totals remain authoritative, cart cache/badge are user-scoped, and selected-customer pricing remains intentionally unresolved until an order/on-behalf contract step verifies it.
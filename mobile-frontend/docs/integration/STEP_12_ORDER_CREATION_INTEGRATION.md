# Step 12: Order Creation Integration

Date: 2026-07-20
Status: PASS WITH RUNTIME LIMITATION

## Scope

Performed only Step 12: customer order creation, active-salesperson on-behalf order creation, immediate success/failure handling, selected-customer validation, cart cache clearing after success, and focused order-creation tests. Backend files and backend environment files remained read-only. Order history/details, invoices, notifications, online payment, delivery, catalogue/pricing adapters, customer selection search, Add to Cart, and session/token lifecycle were not modified.

## Production Files Changed

- `src/features/orders/hooks/use-place-order.ts`
  - Preserved `POST /orders` for customer orders and `POST /orders/on-behalf` for salesperson orders.
  - Kept salesperson validation so an on-behalf order is not submitted without a selected customer ID.
  - On success, continues clearing the scoped cart cache and now invalidates the user-scoped order-history root key to prepare later refresh without implementing Step 13.
- `src/features/orders/screens/order-success-screen.tsx`
  - Displays backend-returned order and payment statuses as uppercase status text, so returned `pending` is shown as `PENDING`.
  - Continues displaying returned business `orderId`, backend totals, product snapshots, and offline/manual payment guidance.

Production files changed: 2. No new production files were added.

## Test Files Changed

- `src/features/orders/screens/order-success-screen.test.tsx`
- `src/features/cart/screens/cart-screen.test.tsx`

## Customer Order Request And Result

Customer order creation uses the verified backend contract:

- Route: `POST /api/v1/orders`.
- Mobile API-client path: `/orders`.
- Request body: none.
- Source of order data: authenticated customer backend cart.

Focused tests confirm:

- The request has no invented body, totals, product list, payment data, notes, addresses, shipping, coupons, taxes, or stock fields.
- Rapid double taps produce one `POST /orders` request.
- Success navigates with the returned order object, including business `orderId`, `orderStatus: "pending"`, `paymentStatus: "pending"`, `stockReduced: false`, and backend total.
- Failed creation preserves the cart cache and visible cart items, does not navigate to success, and does not show a fake order ID.

## Salesperson On-Behalf Request And Result

Salesperson order creation uses the verified backend contract:

- Route: `POST /api/v1/orders/on-behalf`.
- Mobile API-client path: `/orders/on-behalf`.
- Request body: `{ customerId }` only.
- Source of cart data: active salesperson backend cart.
- Source of selected-customer pricing: backend order service.

Focused tests confirm:

- Missing selected customer prevents the request.
- The submitted payload contains only the selected `customerId`.
- Selected-customer pricing is not calculated locally and no category-to-price-field mapping is sent.
- Success uses backend-returned customer snapshot, totals, status, payment status, and stock flag.
- Ambiguous/failed creation preserves both the cart and selected-customer context.

## Selected-Customer Validation

The cart/order UI requires:

- Authenticated active salesperson session.
- Non-empty salesperson cart.
- Selected customer ID from the Step 10 salesperson customer context.

If no customer is selected, the Place Order action remains disabled and `/orders/on-behalf` is not called. Valid failed submissions do not clear selected customer. Successful salesperson order creation continues the existing workflow of clearing the selected customer after backend success.

## Backend-Authoritative Pricing And Totals

Order success and navigation use only fields returned by the backend order response:

- `products[].price`
- `products[].subtotal`
- `totalQuantity`
- `totalAmount`

The frontend does not recompute selected-customer prices, does not map category A/B/C to `priceA`, `priceB`, or `priceC`, and does not use cart preview pricing as final authority.

## Initial Order And Payment Statuses

The backend returns lowercase enum values. Mobile now displays them as uppercase labels on the immediate success screen:

- `orderStatus: "pending"` displays as `PENDING`.
- `paymentStatus: "pending"` displays as `PENDING`.

No payment gateway, UPI collection, invoice flow, or payment-status mutation was added.

## Cart Clearing And Failure Preservation

After successful order creation:

- The scoped cart cache `['cart', role, userId]` is set to an empty cart.
- Cart badge consumers observe the cleared cache.
- The user-scoped order-history root key is invalidated for future Step 13 refresh.

On failure or ambiguous outcome:

- Cart cache is not cleared.
- Visible cart remains intact.
- Selected customer remains intact for salesperson flows.
- Success navigation is not triggered.

## Duplicate-Submit Handling

The existing cart screen mutation lock and pending state remain in place. Focused tests confirm rapid repeated customer Place Order taps create only one backend order request. Offline state disables order submission.

No unsupported backend idempotency key was added.

## Stock Mutation Result

No mobile code reserves, decrements, confirms, or mutates stock. The app displays `stockReduced: false` from returned orders and keeps stock validation as a backend/order responsibility.

## Real Backend Evidence Versus Test-Only Evidence

Real backend smoke against `http://localhost:5000/api/v1`:

- Health: PASS.
- Marked customer signup fixture: PASS.
- Initial `GET /cart`: PASS empty cart with `items: 0`, `totalQuantity: 0`, `totalAmount: 0`.
- `GET /products?page=1&limit=1`: PASS request, returned zero products.
- Customer order creation: SKIPPED because the local catalogue returned zero products, and Step 12 prohibits creating catalogue data to force order evidence.
- Product stock unchanged after placement: SKIPPED because no order could be safely created.
- Salesperson on-behalf creation: SKIPPED because no safe approved active salesperson fixture exists locally.

Focused Jest tests provide populated-state evidence for customer order creation, salesperson on-behalf creation, backend statuses, backend totals, cart clearing after success, failure preservation, selected-customer validation, duplicate-submit prevention, and no local pricing/stock mutation assumptions.

The backend dev server was stopped after smoke verification. No real order was created.

## Tests And Commands

- `npx jest src/features/orders/api/order-api.test.ts src/features/orders/hooks/use-place-order.test.tsx src/features/orders/screens/order-success-screen.test.tsx src/features/cart/screens/cart-screen.test.tsx --runInBand --testTimeout=30000`
  - PASS: 4 suites, 37 tests.
- `npm run typecheck`
  - PASS.
- `npx eslint src/features/orders/hooks/use-place-order.ts src/features/orders/screens/order-success-screen.tsx src/features/orders/screens/order-success-screen.test.tsx src/features/cart/screens/cart-screen.test.tsx`
  - PASS with no diagnostics.

## Backend Files Changed

None.

## Environment Files Changed

None.

## Secrets Exposed

None. Smoke output did not print access tokens, refresh tokens, passwords, database credentials, or environment values.

## Remaining Warnings Or Runtime Limitations

- Real customer order creation still needs a safe local product/cart fixture.
- Real stock-unchanged evidence still needs a safe local product/order fixture.
- Real salesperson on-behalf evidence still needs a safe approved active salesperson, selected customer, and product fixture.
- Order history and detail verification remains Step 13 scope.

## Scope-Regression Check

PASS. Step 12 changed only the order placement cache update, immediate order-success status display, and directly related focused tests/report. Catalogue/pricing adapters, Add to Cart, cart API payloads, customer search/selection behavior, auth/session lifecycle, profile functionality, order history/details, invoices, notifications, backend files, and environment files were not changed.

## Step 13 Readiness

Step 13 can proceed once requested. Order creation uses the real backend contracts, preserves backend-authoritative pricing/totals/statuses, clears cart only after success, preserves cart/selection on failure, and leaves history/detail implementation for the next step.
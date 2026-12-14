# Step 10: Salesperson Customer Selection

Date: 2026-07-20
Status: PASS WITH RUNTIME LIMITATION

## Scope

Performed only Step 10: active-salesperson customer search, selected-customer state safety, direct role denial, and focused preservation checks. Backend files and backend environment files remained read-only. Cart, order creation, product API contracts, product filters, pagination, customer auth/session, and profile flows were not changed.

## Production Files Changed

- `src/features/customers/api/customer-search-api.ts`
  - Uses `GET /customers/search` through the shared API client, which maps to backend `/api/v1/customers/search`.
  - Sends `limit` and trimmed `search` only when non-empty.
  - Tightened the response adapter to reject missing/empty customer IDs and map only safe selection fields.
- `src/features/customers/context/salesperson-customer-context.tsx`
  - Reuses the existing session-scoped selected-customer context.
  - Stores only one normalized safe customer summary at a time.
  - Clears malformed or incomplete selection attempts and exposes selection only to the same active salesperson/session object.
- `src/features/customers/screens/customer-selection-screen.tsx`
  - Keeps the active-salesperson-only screen guard.
  - Adds debounced trimmed search before issuing backend search requests.
  - Keeps selected-customer display/clear/change behavior and clarifies that catalogue prices remain unchanged until a backend selected-pricing contract exists.

Production files changed: 3. No new production files were added.

## Test Files Changed

- `src/features/customers/api/customer-search-api.test.ts`
- `src/features/customers/context/salesperson-customer-context.test.tsx`
- `src/features/customers/screens/customer-selection-screen.test.tsx`

## Customer Search Contract

Backend contract from Step 2 remains the source of truth:

- Route: `GET /api/v1/customers/search`.
- Mobile API-client path: `/customers/search`.
- Role: admin or active salesperson on backend; mobile issues the request only from `AUTHENTICATED_SALESPERSON_ACTIVE`.
- Query: `{ search?, limit? }`; mobile uses `limit: 10`, trims search text, and omits empty search.
- Response: `data: { customers: [{ id, name, phone, email, category }] }`.

## Safe Customer Fields Mapped

Mobile selection state maps only:

- `id`
- `displayName` from backend `name`
- `category` when returned
- Existing nullable local summary slots: `customerCode`, `city`

The adapter/context do not store or display password fields, documents, tokens, internal metadata, pricing internals, `panOrGst`, backend activity flags, phone, or email.

## Selection Behaviour

- Selecting a customer stores a normalized safe summary.
- Selecting another customer replaces the previous selection.
- Clear Selection removes the current selection.
- Duplicate taps do not create duplicate records because the context stores a single replacement record.
- Malformed selection input with a blank ID or blank display name clears instead of persisting incomplete state.

## Navigation And Session Persistence

Selection survives navigation while the same active salesperson session object remains mounted in `SalespersonCustomerProvider`. The selection is intentionally not persisted to permanent storage, so app restart persistence remains unsupported and was not invented for Step 10.

## Cleanup Result

Focused tests verify selection is no longer exposed when:

- The salesperson logs out / becomes unauthenticated.
- The session expires.
- The salesperson becomes pending.
- The salesperson becomes blocked.
- The authenticated role changes to customer.
- Another salesperson logs in.
- The original salesperson returns through a different session object.

## Role Access Result

- Active salespersons can access the selection screen and issue customer-search requests.
- Customers render the denied state and do not call `/customers/search`.
- Pending and blocked salespersons remain outside the active-salesperson selection path through existing session/navigation guards.
- Admin mobile functionality was not added.
- Unknown/non-active states fail safely by not exposing selection.

## Pricing Boundary

`PRICING_CONTRACT_DECISION_REQUIRED`

Before and after customer selection, salesperson catalogue screens continue showing Catalog Price context only. Step 10 does not calculate or display selected-customer `Your Price`, does not map customer category A/B/C to `priceA`, `priceB`, or `priceC`, and does not modify product-list or product-detail API request params/query keys.

Selected-customer pricing remains authoritative only at backend on-behalf order creation once that flow is verified in a later step.

## Preserved Functionality

Confirmed unchanged:

- Catalogue banners, categories, products, search, verified filters, pagination, customer effective pricing, salesperson Catalog Price wording, and invalid price-range protection.
- Product-list and product-detail API requests do not receive selected-customer IDs.
- Add to Cart UI and behavior remain restored on customer and salesperson product-detail screens.
- Cart payload remains `{ productId, quantity: 1 }` through the existing `/cart/items` mobile flow.
- Cart contracts, order creation, auth/session lifecycle, and profile flows were not modified.

## Real Backend Evidence Versus Test-Only Evidence

Real backend smoke was skipped because the Step 9 runtime evidence already recorded no approved active salesperson fixture in the local environment. Step 10 did not approve or block accounts, modify customer categories, create fake JWTs, edit backend data, or directly modify the database to force evidence.

Focused Jest tests provide populated-state evidence for request construction, trimming/debounce, loading/empty/error/denied states, safe customer mapping, selection/replacement/clearing, session cleanup, no selected-customer local pricing, and unchanged Add to Cart/catalogue behavior.

## Tests And Commands

- `npx jest src/features/customers/api/customer-search-api.test.ts src/features/customers/context/salesperson-customer-context.test.tsx src/features/customers/screens/customer-selection-screen.test.tsx src/features/products/screens/product-list-screen.test.tsx src/features/products/screens/customer-product-detail-screen.test.tsx src/features/products/screens/salesperson-product-detail-screen.test.tsx --runInBand --testTimeout=30000`
  - PASS: 6 suites, 29 tests.
- `npm run typecheck`
  - PASS.
- `npx eslint src/features/customers/api/customer-search-api.ts src/features/customers/context/salesperson-customer-context.tsx src/features/customers/screens/customer-selection-screen.tsx src/features/customers/api/customer-search-api.test.ts src/features/customers/context/salesperson-customer-context.test.tsx src/features/customers/screens/customer-selection-screen.test.tsx`
  - PASS with no diagnostics.

## Backend Files Changed

None.

## Environment Files Changed

None.

## Secrets Exposed

None.

## Remaining Limitation

Active-salesperson runtime smoke still needs a safe approved salesperson fixture in the local backend environment. Selected-customer catalogue/cart preview pricing remains blocked by `PRICING_CONTRACT_DECISION_REQUIRED`.

## Scope-Regression Check

PASS. Changed production files are directly tied to customer search, selected-customer state safety, and active-salesperson selection display. Product, cart, order, backend, environment, auth, and profile files were not edited.

## Step 11 Readiness

Step 11 can proceed once requested. Customer selection is wired to the real backend search contract, session-scoped selection cleanup is covered, catalogue pricing remains unchanged, and Add to Cart/cart payload behavior remains preserved.
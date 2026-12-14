# Step 9: Customer-Specific Pricing Integration

Date: 2026-07-20
Status: PASS WITH WARNINGS

## Scope

Performed only Step 9: customer/salesperson catalogue price source, labels, internal pricing-field visibility, selected-customer non-simulation, and focused pricing tests. Backend code and backend environment files remained read-only. Add to Cart, cart payloads, search, filters, pagination, navigation, customer selection, orders, and authentication/session behavior were not changed.

## Production Files Changed

- `src/features/products/api/products-api.ts`
  - Added `hideCustomerPricingInternals(...)` and applied it to product-list responses so customer product objects retain backend `effectivePrice` but drop tier/base/discount pricing internals if such fields ever appear in a customer response.
- `src/features/products/api/product-detail-api.ts`
  - Applied the same customer pricing sanitizer to product-detail responses while preserving salesperson catalogue fields.
- `src/features/home/api/home-api.ts`
  - Passed the current role into home product mapping and applied the same customer pricing sanitizer for home product cards.
- `src/features/home/hooks/use-home-data.ts`
  - Passed `role` into `getHomeProducts(...)`; required so home product mapping can enforce customer-vs-salesperson pricing visibility.

Production files changed: 4. No new production files were added.

## Test Files Changed

- `src/features/products/api/products-api.test.ts`
- `src/features/products/api/product-detail-api.test.ts`
- `src/features/products/screens/product-list-screen.test.tsx`
- `src/features/home/hooks/use-home-data.test.tsx`
- `src/features/home/screens/customer-home-screen.test.tsx`

## Customer Pricing Source And Label

Customer home, product list, and product detail use only backend-provided `effectivePrice` for display.

- Label: `Your Price`.
- Missing `effectivePrice`: safe fallback (`Price unavailable` or `Price on request`, depending on screen helper).
- No fallback to `priceA`, `priceB`, `priceC`, `basePrice`, discounts, pricing mode, or salesperson catalogue fields.
- No local category A/B/C price calculation exists.

## Salesperson Catalogue Pricing Source And Label

Salesperson home, product list, and product detail keep the existing Step 8-safe display:

- Label: `Catalog Price`.
- Source: existing backend raw catalogue fields available to salesperson product responses, currently `priceA ?? basePrice` in mobile display helpers.
- Selected-customer IDs are not sent to product-list or product-detail APIs.
- Selected-customer prices are not simulated or previewed.

Remaining decision: `PRICING_CONTRACT_DECISION_REQUIRED` because the backend still does not expose a named `catalogPrice` or selected-customer catalogue/cart preview contract.

## Internal Pricing Fields Hidden Or Rejected

Customer-facing product adapters now remove these fields from customer product objects after schema validation:

- `priceA`
- `priceB`
- `priceC`
- `basePrice`
- `pricingMode`
- `discountA`
- `discountB`
- `discountC`

The schemas were not weakened with `any`, `unknown`, or broader passthrough changes. Existing schema compatibility for salesperson raw product responses was preserved.

## No Local A/B/C Calculation

Confirmed by code trace and focused tests:

- Customer display helpers use `effectivePrice` only.
- Customer category labels remain identity/profile metadata only; they are not used to compute prices.
- No formula maps customer category A/B/C to `priceA`, `priceB`, or `priceC` in mobile catalogue display.
- Salesperson selected-customer context remains excluded from product API request params and product query keys.

## Preserved Existing Functionality

Confirmed unchanged:

- Add to Cart UI and behavior restored after Step 8 correction and left unchanged in Step 9.
- Cart payload remains `{ productId, quantity: 1 }` through the existing `useAddCartItem` flow.
- Product search, verified filters, invalid price-range protection, pagination/load-more, product navigation, and catalogue layout were not changed.
- Customer selection, orders, authentication/session architecture, and backend code were not modified.

## Real Backend Evidence Versus Test-Only Evidence

Real backend smoke against `http://localhost:5000/api/v1`:

- Health: PASS, database connected.
- Customer signup fixture for auth: PASS.
- `/auth/me`: PASS, role `customer`, category `C`.
- `GET /products?page=1&limit=2`: PASS, empty product list with pagination metadata.
- Customer product-list price fields: runtime list contained no products, so populated `effectivePrice` evidence is test-only.
- Customer product-detail price: SKIPPED because no products existed in the local database.
- Salesperson catalogue response: SKIPPED because no approved active salesperson fixture existed.
- Multiple customer category comparison: SKIPPED because no suitable populated catalogue/customer-category fixtures existed.

Focused tests provide populated-state evidence for customer `effectivePrice`, missing `effectivePrice`, hidden tier/base/discount fields, salesperson catalogue fields, no selected-customer price simulation, and existing Add to Cart behavior.

## Tests And Commands

- `npx jest src/features/products/api/products-api.test.ts src/features/products/api/product-detail-api.test.ts src/features/products/screens/product-list-screen.test.tsx src/features/products/screens/customer-product-detail-screen.test.tsx src/features/products/screens/salesperson-product-detail-screen.test.tsx src/features/home/hooks/use-home-data.test.tsx src/features/home/screens/customer-home-screen.test.tsx src/features/home/screens/salesperson-home-screen.test.tsx --runInBand --testTimeout=30000`
  - PASS: 8 suites, 47 tests.
- `npm run typecheck`
  - PASS.
- `npx eslint src/features/products/api/products-api.ts src/features/products/api/product-detail-api.ts src/features/home/api/home-api.ts src/features/home/hooks/use-home-data.ts src/features/products/api/products-api.test.ts src/features/products/api/product-detail-api.test.ts src/features/products/screens/product-list-screen.test.tsx src/features/home/hooks/use-home-data.test.tsx src/features/home/screens/customer-home-screen.test.tsx`
  - PASS with no diagnostics.

## Backend Files Changed

None.

## Environment Files Changed

None.

## Secrets Exposed

None. Smoke output did not include tokens, passwords, database credentials, or environment values.

## Remaining Pricing Decision Or Runtime Limitation

- `PRICING_CONTRACT_DECISION_REQUIRED`: backend should define an explicit salesperson catalogue price and/or selected-customer pricing-preview contract before mobile can show anything beyond generic `Catalog Price` before order creation.
- Local backend catalogue data was empty, so populated runtime pricing evidence could not be collected without modifying catalogue data, which was prohibited.
- Active salesperson runtime catalogue pricing still needs an approved active salesperson fixture.

## Scope-Regression Check Result

PASS. The changed production files are directly pricing-related. No backend, environment, cart API, order, customer-selection, authentication/session, navigation, search/filter/pagination, or layout changes were made in Step 9. Existing Add to Cart behavior remains restored and covered by focused tests.

## Step 10 Readiness

Step 10 can proceed. Customer catalogue pricing is backend-authoritative through `effectivePrice`, customer tier/internal pricing fields are hidden from customer product objects, salesperson catalogue pricing remains explicitly non-customer-specific, and selected-customer pricing is still blocked pending a verified backend preview/selection contract.
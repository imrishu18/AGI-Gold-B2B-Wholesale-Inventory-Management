# Step 3 Mobile Data-Contract Alignment

Date: 2026-07-19

Step status: PASS WITH WARNINGS

Scope: mobile data-contract audit and alignment only. Backend remained read-only. No environment files, dependencies, navigation, screens, pricing logic, or backend files were changed.

## Summary

- Files changed: `src/shared/api/api.test.ts` and this report.
- Shared parser result: re-verified and retained. The parser already unwraps the backend payload exactly once through the Zod safe-parse result flow.
- Schemas/types/adapters corrected: 0 production schemas required correction after re-verification.
- Tests added or updated: 1 focused shared API contract test file updated with parser, error, auth, product, cart, order, notification, pagination, and identifier coverage.
- Remaining unresolved contracts: salesperson selected-customer catalogue/cart pricing, runtime sample verification for raw order detail ObjectId serialization, and any backend change for runtime-required optional env secrets.
- Step 4 readiness: Authentication Integration can safely begin after accepting that the shared parser mismatch from Step 2 was a false positive.

## Shared Envelope Correction

Step 2 identified `parseApiSuccess` as expecting an unsupported extra `data` level. Step 3 re-verified the actual code path:

```text
AxiosResponse
-> response.data
-> backend envelope { success, message, data, meta? }
-> parseApiSuccess(payload)
-> successEnvelopeSchema.safeParse(payload)
-> parsedEnvelope.data is the parsed envelope object
-> parsedEnvelope.data.data is the backend payload
-> endpoint Zod schema validates that payload once
-> feature API returns response.data and optional response.meta
```

No production parser change was kept. A temporary edit to parse `parsedEnvelope.data` was tested and failed because it passed the whole envelope to feature schemas. The final parser continues to validate `parsedEnvelope.data.data`, which is the backend payload, not a second nested backend `data` field.

New tests now guard that:

- Backend `data` is unwrapped once.
- Top-level `meta` is preserved.
- Malformed success envelopes are rejected.
- A double-nested backend payload such as `{ data: { data: { cart } } }` is rejected by endpoint schemas.

## Error-Contract Handling

Backend error contract from Step 2:

```json
{ "success": false, "message": "Error message", "errors": [] }
```

Mobile error parsing remains aligned:

- `parseApiError` accepts validation errors as objects or strings.
- `errors` defaults to `[]` when absent, which supports normal non-validation backend errors.
- No backend `code` field is required.
- Normalization still maps HTTP status to mobile error kinds such as `authentication`, `authorization`, `validation`, `conflict`, and `server`.
- Session state identifiers such as `SESSION_EXPIRED`, `SALESPERSON_PENDING_INFORMATION`, and `SALESPERSON_BLOCKED` remain mobile/session-state concepts, not backend response fields.

## Contract Changes

| Area | Previous expectation | Verified backend contract | Mobile correction |
|---|---|---|---|
| Shared success parser | Step 2 reported unsupported `data.data` assumption | `parsedEnvelope.data.data` is the backend payload because `parsedEnvelope.data` is the parsed envelope | No production code correction needed; added tests |
| Success envelope | `{ success, message, data, meta? }` | Same | Tests added for payload and `meta` |
| Error envelope | Optional `statusCode` allowed in type | Backend sends `success`, `message`, `errors`; no code/statusCode body required | Tests added for missing `errors`; no code change |
| Auth | Login/signup/refresh return `data.user` and `data.tokens` | Same | Representative login test added |
| Product list | Products in `data.products`, pagination in top-level `meta` | Same | Representative product list test added |
| Cart | Cart in `data.cart` | Same | Representative empty cart test added |
| Orders | Detail in `data.order`, business `orderId`, nullable invoice | Same | Representative order detail test added |
| Notifications | List in `data.notifications`, `_id` may normalize to `id` | Same | Representative notification id-normalization test added |
| Multipart profile | Mobile sends `name`, `profilePic`, `document` | Backend also accepts `panOrGst`, but mobile must keep it locked | No payload change |

## Identifier Strategy

- Raw product schemas preserve backend `_id` for product list/detail.
- Session user parsing accepts `id` or `_id` and normalizes to domain `id`.
- Customer search/profile consume backend safe `id` fields.
- Notifications accept `id` or `_id` and normalize to `id`; new test covers `_id -> id`.
- Orders preserve business `orderId` separately from Mongo `_id`/`id`.
- Order detail ObjectId-backed fields are still runtime-sample candidates because Step 2 noted the backend returns raw lean order documents.

## Pagination Strategy

- Backend pagination metadata is top-level `meta` with `page`, `limit`, `total`, and `totalPages`.
- `parseApiSuccess` preserves optional `meta` without requiring it on non-paginated endpoints.
- Product, order, and notification API functions continue reading `response.meta`.
- No `hasNextPage` or `hasPreviousPage` fields were added because Step 2 did not verify them from backend.

## Feature Contract Status

Auth:

- Customer login representative envelope passes through the real `loginCustomer` API function.
- Token fields remain `accessToken` and `refreshToken`.
- Access token remains memory-only; refresh token remains SecureStore-only.
- No session lifecycle behavior was changed.

Catalogue:

- Product list representative envelope validates direct `data.products` and top-level `meta`.
- Customer effective price fields remain backend-provided.
- No selected-customer pricing was invented.

Customer/salesperson:

- Customer profile edit payload remains limited to `name`, `profilePic`, and `document`.
- PAN/GST is not added to editable FormData.
- Customer search and salesperson selected-customer contracts were not changed.

Cart:

- Representative cart validates direct `data.cart` with server totals.
- Cart remains backend-synchronised.
- Cart does not reserve or reduce stock.
- Salesperson selected customer is not injected into cart requests.

Orders:

- Representative order detail validates business `orderId`, product snapshot fields, pending statuses, and nullable invoice.
- No order creation was executed.
- On-behalf selected-customer final pricing remains backend-authoritative at order creation.

Notifications:

- Representative notification list validates `_id` normalization to `id`, `orderCode`, `isRead`, and top-level pagination meta.
- Notifications remain customer-only.

Multipart profile:

- React Native file object typing remains `{ uri, name, type }`.
- FormData fields remain `name`, `profilePic`, and `document`.
- No file upload was executed.

## Deferred Decisions

- Salesperson selected-customer catalogue/cart pricing remains unresolved; do not calculate locally in mobile.
- Runtime sample verification should confirm raw order detail ObjectId serialization once backend is available.
- Backend changes for optional-but-runtime-required env secrets require explicit backend permission and are outside Step 3.
- Base URL duplicate `/api/v1` environment mismatch remains outside Step 3 because environment files must not be modified here.

## Verification Evidence

Commands run:

- `npx jest src/shared/api/api.test.ts --runInBand`: first run failed after a temporary parser edit, proving that parsing the whole envelope is wrong; corrected by restoring the parser flow.
- `npx jest src/shared/api/api.test.ts --runInBand`: PASS, 36 tests passed.
- `npm run typecheck`: PASS.
- `npm run lint`: PASS with 0 errors and 5 pre-existing warnings outside Step 3 files:
  - `src/app/navigation/root-navigator.test.tsx`: four `require()` import warnings.
  - `src/features/home/screens/home-screen.tsx`: one unused `AppButton` warning.
- `npm run format:check`: failed because no `format:check` script exists in `package.json`.

Final changed files:

- `src/shared/api/api.test.ts`: added focused contract tests.
- `docs/integration/STEP_03_MOBILE_DATA_CONTRACT_ALIGNMENT.md`: created this execution report.

Backend files changed: none.

Environment files changed: none.

Secrets exposed: none.
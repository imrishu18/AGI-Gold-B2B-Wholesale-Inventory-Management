# Step 7: Profile and Role Integration

Date: 2026-07-19
Status: PASS WITH WARNINGS

## Scope

Performed only Step 7: customer/salesperson profile display, customer profile update, locked profile fields, role-specific navigation, file upload preparation, and safe real backend smoke verification. Backend code and backend environment files remained read-only.

## Files Created Or Modified

- Modified: `src/app/session/session-controller.ts`
- Modified: `src/app/session/session-provider.tsx`
- Modified: `src/features/profile/screens/edit-customer-profile-screen.tsx`
- Modified: `src/features/profile/screens/edit-customer-profile-screen.test.tsx`
- Created: `docs/integration/STEP_07_PROFILE_ROLE_INTEGRATION.md`

Backend files changed: none.

Environment files changed: none.

## Customer Profile Retrieval Result

Verified production code:

- `getCustomerProfile(...)` calls `GET /customers/me` through the authenticated API client.
- `CustomerProfileScreen` is only available for `AUTHENTICATED_CUSTOMER` sessions.
- Profile response maps `id` or `_id`, customer name, phone, email, PAN/GST, category, active status, profile picture, and document metadata.
- `publicId` is not mapped into mobile profile state.
- Loading, offline, retry, malformed response, network, timeout, and server errors use existing shared query/error infrastructure.

Real backend smoke:

- Customer `/auth/me`: PASS.
- Customer `/customers/me`: PASS, returned the generated customer name, phone, email, category `C`, and no PAN/GST for the test account.

## Customer Profile Update Result

Verified production code:

- `updateCustomerProfile(...)` calls `PUT /customers/me` through `apiClient.upload(...)`.
- `buildCustomerProfileFormData(...)` sends only approved mobile fields: `name`, `profilePic`, and `document`.
- React Native upload files are appended with `{ uri, name, type }`.
- `useUpdateCustomerProfile(...)` refreshes customer profile and home profile query caches after success.
- Step 7 added session identity refresh after a successful customer profile update so app/header identity can reflect the returned backend name immediately.
- Failed updates preserve the previously loaded profile data and show a safe error message.

Real backend smoke:

- Name-only multipart update: PASS.
- Phone unchanged: PASS.
- Email unchanged: PASS.
- Category remained `C`: PASS.
- Test name restore: PASS.

Profile picture/document live upload was not run because no safe storage-backed test file path was established for this step. Upload preparation remains covered by focused tests.

## Locked-Field Enforcement Result

Verified:

- Customer edit UI exposes only name, profile-picture picker, and business-document picker.
- Phone, email, PAN/GST, and category are shown as locked reference values.
- FormData tests confirm `phone`, `email`, `panOrGst`, `category`, role/status, IDs, and backend file internals are not appended.
- Real backend name update confirmed phone/email/category were not changed.

## Customer Category Display Result

Verified:

- Customer profile screen displays `Category A/B/C` when returned by the backend.
- Edit screen displays category as locked read-only reference text.
- Home screen uses `/auth/me` profile data and displays the customer price category label.
- No category editing or pricing integration was added in Step 7.

## Salesperson Profile Result

Verified:

- Active salesperson profile uses the authenticated session identity.
- Displayed salesperson fields include name, phone, email, and active/inactive status.
- Salesperson profile remains read-only.
- No salesperson profile update endpoint was invented.
- Customer-only profile-edit actions, profile-picture picker, and document picker are absent from salesperson profile.

Active salesperson `/auth/me` live smoke was not run because no approved salesperson fixture was available.

## Role-Based Access Result

Verified:

- Customer sessions render customer profile and edit profile access.
- Active salesperson sessions render salesperson profile and salesperson-only customer-selection route access.
- Customer-only edit profile route is not registered for active salesperson navigation.
- Customer notifications remain customer-only in the root navigator.
- Pending and blocked salesperson states render hard-stop screens without protected tabs.
- Admin/unknown roles are rejected safely by the session classifier as unsupported/expired and there is no admin mobile UI.
- Hook-boundary tests verify customer-to-salesperson state changes do not leave profile hooks mounted incorrectly.

## Image/Document Handling Result

Verified:

- Profile image picker accepts JPEG/JPG, PNG, and WebP with a 2 MB limit.
- Business document picker accepts PDF, JPEG/JPG, and PNG with a 5 MB limit.
- Cancelled file selection returns no request.
- Unsupported type, extension mismatch, missing size, and oversized file cases return safe messages.
- Local file selections are treated as upload files, not durable remote URLs.
- Existing remote profile/document metadata remains visible unless the backend update succeeds.
- FormData field names are exactly `profilePic` and `document`.

## Error And Session Handling Result

Verified:

- Profile retrieval/update use existing shared API normalization and React Query state.
- Network, timeout, upload-too-large, server/external-service, validation, and malformed response paths are covered by focused tests.
- Session expiry behavior from Step 5 remains covered by `session-controller.test.ts`.
- Pending and blocked salesperson hard-stop behavior remains covered by navigation/session tests.
- Step 7 added a minimal session identity updater that preserves user `id` and `role` while updating returned profile identity fields.

## Real Backend Smoke Tests Versus Mocked Tests

Real backend smoke tests performed against `http://localhost:5000/api/v1`:

- Health: PASS, database connected.
- Customer signup fixture: PASS.
- Customer `/auth/me`: PASS.
- Customer `/customers/me`: PASS.
- Customer name-only `PUT /customers/me`: PASS.
- Locked phone/email/category unchanged after name update: PASS.
- Customer test name restored: PASS.

Mocked tests covered:

- Customer profile retrieval and schema mapping.
- Real customer name/profile display.
- Optional profile picture and document fields.
- Name-only, image-only, document-only, and combined update FormData.
- Locked phone/email/PAN-GST/category fields.
- Customer category read-only display.
- Active salesperson profile mapping and read-only behavior.
- Customer/salesperson/unauthenticated route restrictions.
- File-picker cancellation, size/type validation, and MIME/name preservation.
- Session expiry and pending/blocked navigation behavior.

## Commands And Test Results

- `npm run typecheck`
  - PASS.
- `npx jest src/features/profile/api/profile-api.test.ts src/features/profile/screens/customer-profile-screen.test.tsx src/features/profile/screens/edit-customer-profile-screen.test.tsx src/features/profile/screens/salesperson-profile-screen.test.tsx src/features/profile/utils/file-validation.test.ts src/app/navigation/root-navigator.test.tsx src/features/home/hooks/use-home-data.test.tsx src/features/home/screens/customer-home-screen.test.tsx src/features/home/screens/salesperson-home-screen.test.tsx src/features/customers/context/salesperson-customer-context.test.tsx src/features/customers/screens/customer-selection-screen.test.tsx src/app/session/session-controller.test.ts --runInBand --testTimeout=30000`
  - PASS: 12 suites, 83 tests.
- `npm run lint`
  - PASS with 5 existing warnings outside Step 7 production code:
    - `src/app/navigation/root-navigator.test.tsx`: four `require()` style import warnings.
    - `src/features/home/screens/home-screen.tsx`: one unused `AppButton` warning.

## Secrets Exposed

None. Smoke output did not include tokens, passwords, documents, image contents, or backend environment values. Only non-sensitive route statuses and profile field presence/status were recorded.

## Remaining Warnings

- Active salesperson live profile smoke still needs a safe approved salesperson fixture.
- Profile picture/document live upload should be smoke-tested later when a safe file fixture and storage configuration are explicitly available.
- Existing lint warnings remain outside Step 7 production changes.

## Step 8 Readiness

Step 8 can proceed. Customer profile retrieval/update, locked-field enforcement, customer category display, active salesperson read-only profile behavior, role-specific access, upload preparation, and session/header identity refresh are verified.

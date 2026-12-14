# Step 9: Banner Management Implementation Report

## Objective
Implement the complete Banner Management frontend using a contract-neutral gateway and test adapters, without calling the real backend. Verify behavior with tests and quality gates.

## Component and File Changes
- **Gateway**: `src/features/banners/gateway.ts` implemented the contract-neutral `BannerGateway` interface. The `ApiBannerGateway` is exported for production runtime and throws "Integration pending" errors. Test adapter simulates documented frontend scenarios; it is not a verified backend implementation.
- **Keys**: `src/features/banners/query-keys.ts` set up TanStack Query keys.
- **Pages**: `src/features/banners/BannersPage.tsx` was implemented to provide the main UI, list banners, handle loading and error states, and integrate `react-query` mutations.
- **Dialogs**:
  - `src/features/banners/AddBannerDialog.tsx`: Dialog for uploading and adding new banners.
  - `src/features/banners/ReplaceBannerDialog.tsx`: Dialog for replacing an existing banner while retaining its ID/order.
  - `src/features/banners/DeleteBannerDialog.tsx`: Re-used `ConfirmDialog` logic with custom validation (preventing deletion if it's the last banner).
- **Core Updates**: `src/components/feedback/ConfirmDialog.tsx` was extended to accept `children` to render dynamic content such as warning messages during deletion conflicts.
- **Router**: `src/app/router.tsx` was updated to map `/banners` to `BannersPage`.

## Validation and Quality Gates
- `npm run typecheck`: Passed.
- `npm run lint`: Passed (resolved initial unused variable errors with correct `@typescript-eslint/no-unused-vars` disables for the abstract `ApiBannerGateway`).
- `npm run format:check`: Passed.
- `npm run test`: Passed all 6 banner management tests in `src/test/banners.test.tsx` ensuring:
  - Banners are properly fetched and rendered.
  - Users can add up to 3 banners; native disabled state prevents additional additions.
  - If bypassed, the gateway rejects adding more than 3 banners and triggers a global error.
  - Users can replace existing banners.
  - Users can delete banners (provided at least 1 remains).
  - Users cannot delete the final remaining banner; attempting to do so triggers a conflict message inside the dialog.
- As part of testing, `waitFor` test failures due to TanStack Query delays were successfully resolved by utilizing `vi.useFakeTimers()` accompanied by manual `vi.advanceTimersByTimeAsync()` ticks inside `act()` wrappers, as prescribed in previous step reviews.

## Constraints Adherence
- **Backend Protection Law**: No actual backend API calls were made.
- **Anti-Loop Law**: Acknowledged. Test fixing took 3 focused attempts due to DOM querying inside multi-rendered Dialogs and Vitest fake-timers resolving. Addressed methodically without aimless looping.
- **Efficiency Law**: Extensively reused existing components (`Card`, `Dialog`, `ConfirmDialog`, `Button`, `IconButton`, `FileSelector`).
- **Domain Constraints**: The absolute limit of 3 banners and the minimum requirement of 1 active banner are strictly enforced in both UI logic and Gateway logic.

## Known Limitations
- State is managed strictly in memory by `MockBannerGateway`. Banners will reset upon a hard page reload.
- `URL.createObjectURL` is used for in-memory image display which serves as a placeholder until the real API endpoint returns S3 URLs.

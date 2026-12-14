# Frontend Test Matrix

Step 16 release verification traceability for the Expo React Native mobile frontend.

## Environment

- Workspace: `D:\hardware\mobile`
- Expo SDK/package: `expo ~57.0.4`
- React Native: `0.86.0`
- React: `19.2.3`
- TypeScript: `~6.0.3`
- Jest preset: `jest-expo`
- Lockfile: npm lockfile v3
- Runtime engines: Node `>=24.3.0 <25`, npm `>=11 <12`
- API environment: `EXPO_PUBLIC_API_BASE_URL` in `.env.example`; API client appends `/api/v1`.
- App identifiers: Android `com.hardware.mobile`; iOS `com.hardware.mobile`.
- EAS configuration: not present.

## Mobile Endpoints

| Area | Endpoints |
| --- | --- |
| Session | `POST /auth/refresh-token`, `POST /auth/logout` |
| Auth | `POST /auth/customer/login`, `POST /auth/customer/signup`, `POST /auth/salesperson/login`, `POST /auth/salesperson/signup`, `POST /auth/forgot-password/send-otp`, `POST /auth/forgot-password/verify-otp`, `POST /auth/forgot-password/reset-password` |
| Home | `GET /auth/me`, `GET /banners`, `GET /categories`, `GET /products`, `GET /orders/my-orders`, `GET /notifications/unread-count` |
| Products | `GET /products`, `GET /categories`, `GET /products/:productId` |
| Cart | `GET /cart`, `POST /cart/items`, `PUT /cart/items/:productId`, `DELETE /cart/items/:productId`, `DELETE /cart` |
| Customers | `GET /customers/search` |
| Orders | `POST /orders`, `POST /orders/on-behalf`, `GET /orders/my-orders`, `GET /orders/:orderId` |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `PUT /notifications/:notificationId/read`, `PUT /notifications/read-all` |
| Profile | `GET /customers/me`, `PUT /customers/me` |

## 31-Screen Traceability

| # | State | Role | Implementation | API | Guard | Automated Evidence | Manual Status | Result | Limitation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Bootstrap | All | `src/app/navigation/root-navigator.tsx`, `src/app/bootstrap/app-bootstrap.tsx` | Session restore | `BOOTSTRAPPING` state | `app-bootstrap.test.tsx`, `root-navigator.test.tsx` | NOT EXECUTED | PASS | Device startup not manually checked. |
| 2 | Role selection | Unauth | `src/features/auth/screens/role-selection-screen.tsx` | None | unauth stack | `role-selection-screen.test.tsx` | NOT EXECUTED | PASS | Visual device check pending. |
| 3 | Customer login | Customer | `customer-login-screen.tsx` | `/auth/customer/login` | unauth stack | `customer-login-form.test.tsx`, `customer-login-submit.test.tsx` | NOT EXECUTED | PASS | Staging backend login not executed. |
| 4 | Customer signup | Customer | `customer-signup-screen.tsx` | `/auth/customer/signup` | unauth stack | `customer-signup-screen.test.tsx`, `customer-signup-api.test.ts` | NOT EXECUTED | PASS | Staging signup not executed. |
| 5 | Salesperson login | Salesperson | `salesperson-login-screen.tsx` | `/auth/salesperson/login` | unauth stack | `salesperson-login-screen.test.tsx`, `salesperson-login-api.test.ts` | NOT EXECUTED | PASS | Staging login not executed. |
| 6 | Salesperson signup pending | Salesperson | `salesperson-signup-screen.tsx`, `salesperson-status-screen.tsx` | `/auth/salesperson/signup` | pending state | `salesperson-signup-screen.test.tsx`, `root-navigator.test.tsx` | NOT EXECUTED | PASS | Backend approval workflow not executed. |
| 7 | Forgot password request | Customer/Salesperson | `forgot-password-screen.tsx` | `/auth/forgot-password/send-otp` | unauth stack with role param | `forgot-password-screen.test.tsx`, `forgot-password-api.test.ts` | NOT EXECUTED | PASS | Real OTP delivery not executed. |
| 8 | OTP verification | Customer/Salesperson | `otp-verification-screen.tsx` | `/auth/forgot-password/verify-otp` | unauth stack with role/email | `otp-verification-screen.test.tsx` | NOT EXECUTED | PASS | Real OTP not executed. |
| 9 | Reset password | Customer/Salesperson | `reset-password-screen.tsx` | `/auth/forgot-password/reset-password` | reset token route param | `reset-password-screen.test.tsx`, `forgot-password-api.test.ts` | NOT EXECUTED | PASS | Staging reset not executed. |
| 10 | Session expired | All | `root-navigator.tsx` | None | `SESSION_EXPIRED` state | `root-navigator.test.tsx` | NOT EXECUTED | PASS | Visual check pending. |
| 11 | Pending salesperson status | Salesperson | `salesperson-status-screen.tsx` | None | `SALESPERSON_PENDING_INFORMATION` | `root-navigator.test.tsx` | NOT EXECUTED | PASS | Manual pending account not executed. |
| 12 | Blocked salesperson status | Salesperson | `salesperson-status-screen.tsx` | None | `SALESPERSON_BLOCKED` | `root-navigator.test.tsx` | NOT EXECUTED | PASS | Manual blocked account not executed. |
| 13 | Customer home | Customer | `home-screen.tsx` | `/auth/me`, `/banners`, `/categories`, `/products`, `/orders/my-orders`, `/notifications/unread-count` | authenticated customer | `customer-home-screen.test.tsx`, `use-home-data.test.tsx` | NOT EXECUTED | PASS | Device layout pending. |
| 14 | Salesperson home | Salesperson | `home-screen.tsx` | `/auth/me`, `/banners`, `/categories`, `/products`, `/orders/my-orders` | active salesperson | `salesperson-home-screen.test.tsx` | NOT EXECUTED | PASS | Device layout pending. |
| 15 | Product list | Customer/Salesperson | `product-list-screen.tsx` | `/products`, `/categories` | protected session | `product-list-screen.test.tsx`, `use-products.test.tsx` | NOT EXECUTED | PASS | Customer-specific salesperson pricing unavailable by backend contract. |
| 16 | Product detail | Customer/Salesperson | `product-detail-screen.tsx` | `/products/:productId`, `/cart/items` | protected session | `customer-product-detail-screen.test.tsx`, `salesperson-product-detail-screen.test.tsx` | NOT EXECUTED | PASS | Customer-specific pricing unavailable by backend contract. |
| 17 | Cart | Customer/Salesperson | `cart-screen.tsx` | cart endpoints | protected session | `cart-screen.test.tsx`, `use-cart.test.tsx` | NOT EXECUTED | PASS | Staging stock behavior not executed. |
| 18 | Customer selection | Salesperson | `customer-selection-screen.tsx` | `/customers/search` | active salesperson route only | `customer-selection-screen.test.tsx`, `root-navigator.test.tsx` | NOT EXECUTED | PASS | Search against staging not executed. |
| 19 | Customer checkout | Customer | `cart-screen.tsx`, `use-place-order.ts` | `POST /orders` | customer session | `cart-screen.test.tsx`, `use-place-order.test.tsx` | NOT EXECUTED | PASS | Staging order not executed. |
| 20 | On-behalf checkout | Salesperson | `cart-screen.tsx`, `use-place-order.ts` | `POST /orders/on-behalf` | active salesperson with selected customer | `cart-screen.test.tsx`, `use-place-order.test.tsx` | NOT EXECUTED | PASS | Staging order not executed. |
| 21 | Order success | Customer/Salesperson | `order-success-screen.tsx` | backend order response | protected session | `order-success-screen.test.tsx` | NOT EXECUTED | PASS | Visual/manual check pending. |
| 22 | Orders list | Customer/Salesperson | `orders-list-screen.tsx` | `/orders/my-orders` | protected session | `orders-list-screen.test.tsx`, `use-my-orders.test.tsx` | NOT EXECUTED | PASS | Staging pagination not executed. |
| 23 | Order detail | Customer/Salesperson | `order-detail-screen.tsx` | `/orders/:orderId` | protected session | `order-detail-screen.test.tsx`, `use-order-detail.test.tsx` | NOT EXECUTED | PASS | Owner safety depends on backend authorization. |
| 24 | Invoice opening | Customer/Salesperson | `order-detail-screen.tsx`, `order-success-screen.tsx`, `secure-external-url.ts` | invoice URL from order | protected session | `secure-external-url.test.ts`, order detail/success tests | NOT EXECUTED | PASS | Native Linking/device browser not manually executed. |
| 25 | Notifications list | Customer | `notifications-screen.tsx` | `/notifications` | customer route only | `notifications-screen.test.tsx`, `use-notifications.test.tsx` | NOT EXECUTED | PASS | Staging push/system notifications not in scope. |
| 26 | Notification unread polling | Customer | `use-unread-notification-count.ts` | `/notifications/unread-count` | customer + active app | `use-unread-notification-count.test.tsx`, home tests | NOT EXECUTED | PASS | Background OS lifecycle not device-tested. |
| 27 | Mark notification read/read all | Customer | `use-notification-mutations.ts` | notification PUT endpoints | customer context | `use-notification-mutations.test.tsx`, `notifications-screen.test.tsx` | NOT EXECUTED | PASS | Staging owner-safe order navigation not executed. |
| 28 | Customer profile | Customer | `customer-profile-screen.tsx` | `/customers/me` | authenticated customer | `customer-profile-screen.test.tsx`, `profile-api.test.ts` | NOT EXECUTED | PASS | Device visual check pending. |
| 29 | Edit customer profile/uploads | Customer | `edit-customer-profile-screen.tsx` | `PUT /customers/me` | authenticated customer | `edit-customer-profile-screen.test.tsx`, `file-validation.test.ts`, `profile-api.test.ts` | NOT EXECUTED | PASS | Native picker/manual upload not device-tested. |
| 30 | Salesperson profile | Salesperson | `salesperson-profile-screen.tsx` | None | active salesperson | `salesperson-profile-screen.test.tsx` | NOT EXECUTED | PASS | Device visual check pending. |
| 31 | Logout confirmation/cleanup | Customer/Salesperson | `logout-confirmation-modal.tsx`, `session-controller.ts` | `/auth/logout` | protected sessions | `logout-confirmation-modal.test.tsx`, `session-controller.test.ts`, `root-navigator.test.tsx` | NOT EXECUTED | PASS | Device back-stack behavior not manually executed. |

## Critical Flow Matrix

| Flow | Evidence | Result | Limitation |
| --- | --- | --- | --- |
| Customer signup to Home | Signup screen/API tests plus session establishment mocks | Automated PASS | Real backend signup not executed. |
| Customer login to session restore to logout | Login submit tests, session controller tests, logout modal tests | Automated PASS | Real SecureStore/device lifecycle not manually executed. |
| Forgot password to OTP to reset | Forgot password, OTP, reset tests | Automated PASS | Real OTP delivery not executed. |
| Product to Cart to customer order to order detail | Product, cart, order placement/detail tests | Automated PASS | Real order creation not executed. |
| Duplicate customer order tap creates one request | Cart/order mutation tests | Automated PASS | Device rapid-tap not manually executed. |
| Salesperson signup to pending | Salesperson signup/status tests | Automated PASS | Backend approval not executed. |
| Active salesperson customer selection to on-behalf order | Customer selection/cart/place-order tests | Automated PASS | Real selected customer order not executed. |
| Blocked salesperson denied | Root navigator/status tests | Automated PASS | Backend blocked response not staged. |
| Concurrent 401s to one refresh | API/session tests | Automated PASS | Staging token expiry not executed. |
| Refresh failure logs out | API/session tests | Automated PASS | Real expired refresh token not staged. |
| Notification mark read to owned order | Notification mutation/screen/order navigation tests | Automated PASS | Backend ownership enforcement not manually verified. |
| Customer profile image/document update | Profile API/edit/file-validation tests | Automated PASS | Native picker/manual upload not executed. |
| Offline order/upload disabled | Cart/profile/edit tests | Automated PASS | Airplane-mode device test not executed. |
| Previous user data absent after new login | Session/cache/selected-customer tests | Automated PASS | Manual account switching not executed. |

## Scope And Authorization

- Mobile protected roles are customer and active salesperson.
- Session contracts parse `admin` for fail-closed handling, but there is no admin login screen, admin tab, or admin route.
- No seller registration, marketplace, wishlist, coupons, recommendations, delivery tracking, invoice generation, payment gateway, or UPI UI was found in navigation or feature exports.
- Customer-only routes such as Notifications and Edit Customer Profile are mounted only for customer sessions.
- Salesperson profile tests prove zero customer profile API/upload calls.
- Pending/blocked salesperson states render status screens instead of protected tabs.
- Root navigation is keyed by app state, blocking protected back navigation after logout/session change.

## Security And Privacy

- Access token is memory-only via `access-token-memory.ts`.
- Refresh token is SecureStore-only via `secure-token-storage.ts`.
- Authorization headers are injected by the API client and are omitted for refresh/logout requests.
- Secret scan found no production secret value in frontend source/config. Hits were field names, test placeholders, documentation, and intended auth code paths.
- No `AsyncStorage` token usage found.
- No direct Cloudinary upload implementation found; profile upload uses backend multipart endpoint.
- No `console.log` found; `console.error` exists only in the app error boundary and hook-order test spies.
- No `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, skipped tests, `.only` tests, or unsafe `any` patterns found in source/config.

## Performance And Lifecycle

- Long product, order, notification, and category/list surfaces use `FlatList`.
- Product, order, and notification pagination use `useInfiniteQuery`, stable keys, `hasNextPage`, and `isFetchingNextPage` guards.
- Search requests are query-keyed and use abort signals through API functions.
- Notification unread polling is customer-only, active-app-only, and disabled in background.
- App has single top-level Session, QueryClient, connectivity, and app lifecycle provider composition.
- Tests cover cleanup of QueryClient, selected customer, session tokens, and polling-related cache behavior.

## Accessibility And Visual Verification

- Automated evidence covers accessible button labels, input labels, disabled/busy states, modal controls, image fallbacks, error alerts, and status text.
- Manual visual checks at `360x800`, `390x844`, and `430x932`: NOT EXECUTED.
- Large-font smoke: NOT EXECUTED.
- Keyboard-open smoke: NOT EXECUTED.
- Customer/salesperson manual role smoke: NOT EXECUTED.
- Loading/error/empty/offline manual smoke: NOT EXECUTED.

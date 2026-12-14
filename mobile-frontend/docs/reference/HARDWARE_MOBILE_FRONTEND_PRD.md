# Mobile App Frontend Product Requirements Document

## Hardware Wholesale Ordering System

**Document type:** Frontend-only Mobile App PRD  
**Document version:** 1.0  
**Date:** 11 July 2026  
**Application name:** `Hardware`  
**Implementation target:** React Native + Expo + TypeScript  
**Platforms:** Android and iOS  
**Primary users:** Customers/shop owners and salespersons  
**Excluded user:** Admin (admin uses the separate website only)

---

# 1. Document Purpose

This document is the final implementation PRD for development of the **mobile app frontend only** for the Hardware Wholesale Ordering System.

It converts the existing master business PRD, mobile UI/UX design specification, Stitch handoff, and audited backend behavior into one implementation-ready frontend contract.

This PRD defines:

- Product scope and non-scope.
- Customer and salesperson behavior.
- Screen and navigation requirements.
- API integration requirements.
- Authentication and token handling.
- State management and data consistency.
- Security, privacy, reliability, performance, and accessibility requirements.
- Testing, release, and acceptance criteria.
- Known backend dependencies and integration risks.

This PRD does **not** authorize changes to backend business logic, backend routes, database schemas, the admin website, or the approved product scope.

---

# 2. Source Authority and Conflict Resolution

## 2.1 Source documents

The frontend must be implemented using these sources together:

1. `DESIGN.md`
2. Exported Stitch PNG screens
3. `hardware_wholesale_master_prd.md`
4. `backend-final-boss-report.md`
5. `STITCH_MOBILE_HANDOFF.md`
6. This mobile frontend PRD

## 2.2 Authority rules

Use the following authority model:

### Product and business behavior

1. This PRD
2. Master PRD
3. DESIGN.md
4. Stitch handoff

### Visual design and interaction

1. Exported Stitch PNG screens
2. DESIGN.md
3. Stitch handoff
4. This PRD

### API and runtime behavior

1. Actual backend implementation and audited backend final-boss report
2. This PRD
3. Master PRD API plan
4. DESIGN.md data-contract examples

The backend report describes implemented behavior. Planned shapes in older documents must not be assumed when they differ from the live API.

## 2.3 Required conflict decisions

The following decisions are final for the mobile frontend:

- The app has exactly two roles: `customer` and `salesperson`.
- Admin access is never exposed in the mobile app.
- Customer signup returns an authenticated session and can enter the app immediately.
- Salesperson signup creates a `pending` salesperson and returns no authenticated app session.
- A pending salesperson sees an informational hard-stop screen and cannot access protected app tabs.
- A blocked salesperson cannot use the app.
- Customer phone, email, PAN/GST, category, and account status are display-only in the mobile UI.
- Customer profile editing is limited to name/shop name, profile picture, and business document.
- The backend may technically accept `panOrGst` on the customer profile update route, but the mobile app must not expose that edit.
- Salesperson notifications are not part of MVP.
- Notification wording must display the backend response as-is; the frontend must not invent a separate invoice re-upload event.
- Cart and order prices displayed by the app come from backend responses whenever available.
- A salesperson’s selected-customer price shown before order placement is a preview based on backend-provided tier data. The order returned by the backend is the final authority.
- Order creation requests must not be automatically retried.
- The frontend must not alter backend code to resolve integration gaps. It must report gaps separately.

---

# 3. Product Summary

## 3.1 Product definition

`Hardware` is a single-seller B2B mobile ordering app for a hardware wholesaler.

The business owner/admin is the only seller and manages the system through a separate admin website.

The mobile app is used by:

- Customers/shop owners who place orders for themselves.
- Approved salespersons who place orders on behalf of registered customers/shops.

This is not:

- A marketplace.
- A multi-seller platform.
- A consumer shopping app.
- A payment application.
- A delivery tracking application.
- An invoice generation application.

## 3.2 Product objective

Provide a fast, clear, reliable, and low-confusion ordering workflow where users can:

1. Authenticate securely.
2. Browse banners, categories, and products.
3. Find products quickly.
4. See the correct price context for their role.
5. Maintain a backend-synced cart.
6. Place an order safely.
7. View order, payment, and invoice status.
8. Access customer notifications.
9. Manage limited profile information.

## 3.3 UX principle

**Speed over decoration. Clarity over fancy animation. Business utility over visual noise.**

The app should feel:

- Professional.
- Trustworthy.
- Practical.
- Fast.
- Business-like.
- Understandable to non-technical shop owners.
- More like a wholesale catalogue than a consumer marketplace.

---

# 4. Goals and Success Criteria

## 4.1 Product goals

### G-01 Fast product discovery

A user must be able to reach a relevant product from Home or Products with minimal taps.

### G-02 Clear role-aware pricing

Customers must see their own effective price. Salespersons must understand that final pricing depends on the selected customer’s category.

### G-03 Safe cart and order placement

Cart state must remain synchronized with the backend, and duplicate or ambiguous order submissions must be minimized.

### G-04 Transparent order tracking

Users must clearly see order status, payment status, invoice availability, and order-product snapshots.

### G-05 Secure persistent login

The user should remain logged in until logout or session invalidation, without storing sensitive credentials insecurely.

### G-06 Production-quality mobile experience

The app must include loading, empty, error, disabled, offline, expired-session, pending-account, blocked-account, and upload-failure states.

## 4.2 MVP success criteria

The frontend is accepted only when:

- All 31 approved screen states are implemented or represented through reusable role-aware screens.
- Both customer and salesperson flows work against the documented backend.
- Customer and salesperson route guards cannot expose unauthorized UI.
- Refresh-token session restoration works.
- Cart mutations remain synchronized with the backend.
- Customer order placement works.
- Salesperson on-behalf order placement requires a selected customer.
- Orders, payment status, and invoice status render correctly.
- Customer notification polling works only while the app is active.
- Profile and file-upload restrictions are enforced.
- No out-of-scope payment, seller, delivery, or admin functionality is present.
- Automated frontend tests and manual device checks pass.
- No sensitive values are logged or stored in insecure storage.
- Type checking, linting, tests, and production build pass.

---

# 5. User Roles and Permissions

## 5.1 Customer

A customer is generally a hardware shop owner or buyer.

### Customer may

- Sign up.
- Log in with email or phone and password.
- Use forgot-password OTP flow.
- Restore a valid session.
- View banners.
- View categories.
- Browse, search, and filter products.
- View effective category-based price.
- View product details.
- Add, update, remove, and clear backend cart items.
- Place an order from the backend cart.
- View own order history.
- View own order detail.
- View order status.
- View payment status.
- View or download an uploaded invoice.
- View own notifications.
- Mark one notification as read.
- Mark all notifications as read.
- Update name/shop name.
- Upload or replace profile picture.
- Upload or replace business document.
- Log out.

### Customer may not

- Change customer category.
- Change phone or email from the app.
- Change PAN/GST from the app.
- Update order status.
- Update payment status.
- Cancel or edit an order.
- Upload or generate an invoice.
- Pay online.
- Access admin functionality.
- View another customer’s data.

## 5.2 Salesperson

A salesperson is a business representative who places orders for registered customers.

### Salesperson may

- Sign up and request approval.
- Log in only when active.
- Use forgot-password OTP flow.
- Restore a valid active session.
- View banners.
- View categories.
- Browse, search, and filter products.
- View product detail.
- Add, update, remove, and clear own backend cart.
- Search registered customers by name/shop or phone.
- Select a customer for checkout.
- Place an order on behalf of the selected customer.
- View orders placed by that salesperson when returned by `/orders/my-orders`.
- View salesperson profile and active status.
- Log out.

### Salesperson may not

- Use app tabs while pending.
- Use app tabs while blocked.
- Place an order without selecting a customer.
- Create a customer.
- Edit customer data.
- See customer documents.
- Change customer category.
- Access customer notifications.
- Access admin functionality.
- Pay online.
- Generate an invoice.

## 5.3 Admin

Admin is excluded from this frontend.

The app must not include:

- Admin login.
- Admin role card.
- Admin dashboard.
- Banner management.
- Category management.
- Product management.
- Customer management.
- Salesperson approval/blocking.
- Order administration.
- Invoice upload.

---

# 6. MVP Scope

## 6.1 Included modules

- Splash and session restoration.
- Role selection.
- Customer authentication.
- Salesperson authentication.
- Forgot password and OTP reset.
- Pending salesperson state.
- Blocked salesperson state.
- Home.
- Banner carousel.
- Category navigation.
- Product catalogue.
- Product search and filters.
- Product detail.
- Backend-synced cart.
- Customer checkout.
- Salesperson customer selection.
- Salesperson on-behalf checkout.
- Order success.
- Orders list.
- Order detail.
- Customer notifications.
- Customer profile.
- Customer profile edit.
- Salesperson profile.
- Logout confirmation.
- Network, error, loading, empty, and offline states.

## 6.2 Strictly out of scope

Do not implement:

- Admin access in mobile.
- Seller registration.
- Multi-seller flow.
- Marketplace seller flow.
- Online payment gateway.
- UPI payment screen.
- Razorpay, Cashfree, Stripe, or similar integration.
- Pay Now action.
- Live delivery tracking.
- Delivery map.
- Delivery partner integration.
- Wishlist or favourites.
- Coupon or offer engine.
- Product recommendations.
- Invoice generation.
- GST invoice calculation.
- Customer-side order cancellation.
- Customer-side order editing.
- Salesperson customer creation.
- Salesperson notification centre.
- Push notification permission.
- Firebase Cloud Messaging.
- Expo push notifications.
- SMS or WhatsApp setup.
- Real-time Socket.IO/WebSocket features.
- Advanced analytics dashboard.
- Return/refund workflow.
- Multi-warehouse workflow.

---

# 7. Non-Negotiable Business Rules

## BR-001 Single seller

The admin/business owner is the only seller.

## BR-002 Manual payment

Payment is completed outside the app. The app displays only:

- `pending`
- `partially_paid`
- `paid`

Payment status does not affect stock.

## BR-003 Manual delivery

Delivery is handled outside the app. The app displays only:

- `pending`
- `confirmed`
- `shipped`
- `delivered`
- `cancelled`

No map or delivery-partner data is shown.

## BR-004 Backend-synced cart

The backend cart is the source of truth. Local state is a cache, not the permanent cart record.

## BR-005 Cart does not reserve stock

Adding an item to cart does not reserve or reduce stock.

## BR-006 Pending order creation

A newly created order starts as `pending`.

## BR-007 Stock changes outside the app

Stock is reduced only after admin confirmation. The app must not imply that placing the order reserved stock.

## BR-008 Customer pricing

The backend determines the customer’s effective A/B/C price.

## BR-009 Salesperson pricing

A salesperson must select a customer before placing an order. The selected customer’s category determines final order pricing.

## BR-010 Backend authority

The client must never be the final authority for:

- Price.
- Cart totals.
- Order totals.
- Stock.
- Account status.
- Customer category.
- Order status.
- Payment status.
- Invoice availability.

## BR-011 Invoice availability

The invoice appears only after the admin uploads it.

## BR-012 Customer-only notifications

Notifications exist only for customers in MVP.

## BR-013 No unsupported order actions

The app may display orders, but cannot edit, cancel, confirm, ship, deliver, update payment, or upload invoice.

---

# 8. Frontend Technology Requirements

## 8.1 Required platform

- React Native.
- Expo.
- TypeScript with strict mode.
- React Navigation.
- Axios.
- Expo SecureStore.
- Expo Image Picker.
- Expo Document Picker for PDF/business-document selection.
- React Native Gesture Handler.
- React Native Reanimated.
- A maintained toast library.

## 8.2 Recommended production libraries

The implementation may use equivalent maintained libraries when the repository already has an approved standard.

- TanStack Query for server state, caching, invalidation, and paginated queries.
- React Hook Form for forms.
- Zod for frontend validation schemas.
- `@react-native-community/netinfo` for connectivity awareness.
- `@testing-library/react-native` and `jest-expo` for testing.
- Maestro for critical end-to-end mobile flows.
- Sentry or an approved equivalent for crash/error reporting, when credentials and policy are provided.

## 8.3 Prohibited storage behavior

- Do not store passwords.
- Do not store OTPs after leaving the OTP flow.
- Do not persist reset tokens after the reset flow.
- Do not store access tokens in AsyncStorage.
- Do not store refresh tokens in AsyncStorage.
- Do not cache customer documents or invoices permanently without explicit user action.
- Do not include secrets or private keys in the app bundle.

---

# 9. Application Architecture

## 9.1 Architecture style

Use a feature-based, modular architecture.

```text
mobile/
├─ App.tsx
├─ app.json
├─ package.json
├─ tsconfig.json
└─ src/
   ├─ app/
   │  ├─ navigation/
   │  ├─ providers/
   │  ├─ bootstrap/
   │  └─ error-boundary/
   ├─ features/
   │  ├─ auth/
   │  ├─ home/
   │  ├─ products/
   │  ├─ cart/
   │  ├─ salesperson/
   │  ├─ orders/
   │  ├─ notifications/
   │  └─ profile/
   ├─ shared/
   │  ├─ api/
   │  ├─ components/
   │  ├─ hooks/
   │  ├─ theme/
   │  ├─ types/
   │  ├─ constants/
   │  ├─ utils/
   │  ├─ validation/
   │  └─ storage/
   └─ test/
      ├─ fixtures/
      ├─ mocks/
      └─ helpers/
```

## 9.2 Separation of concerns

- Screens coordinate presentation and feature hooks.
- API modules contain transport calls only.
- Query hooks manage server state.
- Auth/session logic is centralized.
- Theme tokens are centralized.
- Data adapters normalize backend response variations.
- Components do not directly access SecureStore.
- Components do not construct API URLs.
- UI code does not calculate authoritative order totals.
- Role guards are centralized in root navigation.

## 9.3 Type safety

- Enable TypeScript strict mode.
- Do not use unbounded `any`.
- Parse or validate critical API payloads at the boundary.
- Use discriminated unions for role and account states.
- Use route parameter types for all navigators.
- Represent nullable backend fields explicitly.
- Treat unrecognized enum values as a safe unknown state rather than crashing.

---

# 10. Navigation Architecture

## 10.1 Root state machine

The root navigator must represent these states:

```text
BOOTSTRAPPING
UNAUTHENTICATED
AUTHENTICATED_CUSTOMER
AUTHENTICATED_SALESPERSON_ACTIVE
SALESPERSON_PENDING_INFORMATION
SALESPERSON_BLOCKED
SESSION_EXPIRED
FATAL_STARTUP_ERROR
```

## 10.2 Startup flow

1. Show Splash.
2. Read refresh token from Expo SecureStore.
3. If missing, show Auth Stack.
4. If present, call `POST /auth/refresh-token`.
5. On refresh success:
   - Store new refresh token in SecureStore.
   - Keep access token in memory.
   - Set authenticated user.
   - Enter role-appropriate tabs.
6. On invalid, expired, revoked, or forbidden refresh:
   - Delete stored refresh token.
   - Clear in-memory session.
   - Show login or blocked state as appropriate.
7. Do not display protected screens before session resolution completes.

## 10.3 Auth stack

- Splash.
- Role Selection.
- Customer Login.
- Customer Signup.
- Salesperson Login.
- Salesperson Signup.
- Forgot Password.
- OTP Verification.
- Reset Password.
- Salesperson Pending Approval.
- Blocked Salesperson State.

## 10.4 Main tabs

Use exactly:

1. Home
2. Products
3. Cart
4. Orders
5. Profile

Rules:

- Notifications are not a tab.
- Customer notifications open from the Home header bell.
- Salesperson has no notification bell or notification route.
- Product Detail and Order Detail are stack screens without bottom tabs.
- Customer Selection is a modal, sheet, or full-screen selection route.
- Logout confirmation is a reusable modal.

## 10.5 Route guards

### RG-001 Unauthenticated user

Cannot access any protected screen.

### RG-002 Customer-only routes

Notifications and customer profile edit must reject salesperson navigation.

### RG-003 Active salesperson

Protected salesperson app tabs require `status === active`.

### RG-004 Pending salesperson

Pending salesperson has no access to tabs or protected API-driven screens.

### RG-005 Blocked salesperson

On a status-specific 403:

- Clear access token.
- Delete refresh token.
- Clear server-state caches.
- Clear selected customer.
- Show blocked state.
- Do not leave protected history available behind the screen.

### RG-006 Unknown role

Clear session and return to role selection/login.

---

# 11. Authentication and Session Management

## 11.1 Login inputs

Customer login:

- Email or phone.
- Password.

Salesperson login:

- Email or phone.
- Password.

The frontend must submit the exact payload expected by the backend adapter. It must not send both empty email and phone fields.

## 11.2 Customer signup

Required UI fields:

- Name / Shop Name.
- Phone.
- Email.
- Password.
- Confirm Password.

Optional UI field:

- PAN/GST Number.

Do not add address, delivery, payment, business credit, or bank fields.

On success:

- Store refresh token in SecureStore.
- Store access token in memory.
- Set authenticated customer.
- Invalidate any anonymous/auth caches.
- Enter Customer Tabs.

## 11.3 Salesperson signup

Fields:

- Name.
- Phone.
- Email.
- Password.
- Confirm Password.

On success:

- Do not expect access or refresh tokens.
- Do not attempt protected `/auth/me`.
- Show Pending Approval screen.
- Provide a button to return to salesperson login.
- Explain that access begins only after admin approval.

## 11.4 Login error behavior

- `400`: show field-level validation when an error path is available.
- `401`: show invalid credentials.
- `403` pending: show pending approval state.
- `403` blocked/inactive: show blocked state.
- `409`: show duplicate/conflict message where relevant.
- `429`: show rate-limit message and prevent immediate repeated submission.
- `500/502/503`: show temporary service error with retry.

Do not reveal whether a phone/email exists beyond the server-provided safe message.

## 11.5 Access token

- Keep only in memory.
- Add as Bearer token to protected requests.
- Clear on logout/session failure.
- Never print in logs.
- Never include in error-reporting breadcrumbs.

## 11.6 Refresh token

- Store only in Expo SecureStore.
- Replace stored token after every successful refresh rotation.
- Protect refresh calls with a single-flight lock.
- Queue requests that receive 401 while one refresh is already running.
- Retry each failed request at most once after refresh.
- Never refresh recursively.
- If refresh fails, reject queued requests and log out.

## 11.7 Logout

When user confirms logout:

1. Read refresh token.
2. Call `POST /auth/logout`.
3. Regardless of network response, clear local auth state.
4. Delete SecureStore token.
5. Clear query/cache data containing user information.
6. Clear selected salesperson customer.
7. Reset navigation to auth.
8. Do not allow back navigation into protected screens.

A failed server logout may be reported non-blockingly after local logout.

## 11.8 Forgot-password flow

Supported mobile roles:

- Customer.
- Salesperson.

Flow:

1. Enter email.
2. Confirm role.
3. Send OTP.
4. Enter 6-digit OTP.
5. Verify OTP.
6. Receive temporary reset token.
7. Enter and confirm new password.
8. Reset password.
9. Clear all temporary OTP/reset state.
10. Return to the relevant login screen.

Rules:

- OTP expiry: 10 minutes.
- Maximum backend attempts: 5.
- Resend UI cooldown: 60 seconds.
- OTP is never stored persistently.
- Reset token is kept only in memory or route state until completion.
- Disable resend during cooldown.
- Disable submit while request is in progress.
- Password reset success must clear any local session.

---

# 12. API Client Requirements

## 12.1 Base URL

All routes are under:

```text
/api/v1
```

The full base URL must come from environment configuration.

## 12.2 Environment rules

Use environment-specific configuration for:

- Local development API.
- Staging API.
- Production API.

Requirements:

- No production URL duplicated across source files.
- No API secrets in the mobile environment.
- Production must use HTTPS.
- Cleartext HTTP must not be enabled in production.
- Build must fail or show a controlled startup error when API base URL is missing.

## 12.3 Standard response

Expected success envelope:

```ts
type ApiResponse<T> = {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta | Record<string, unknown>;
};
```

Expected error envelope:

```ts
type ApiErrorResponse = {
  success: false;
  message: string;
  errors?: Array<{
    path?: string;
    message: string;
  }>;
};
```

The API adapter must safely handle:

- Missing optional `meta`.
- Empty `{}` data.
- Validation errors with field paths.
- Slightly different named fields inside data.
- `mark-all-read` returning counts directly in `data`.
- Unknown or malformed server errors.

## 12.4 Request policy

### Safe GET requests

- May retry on transient network failure with capped exponential backoff.
- Must not retry 400, 401, 403, 404, or 409 automatically.
- Must stop retries when app goes to background.

### Mutations

- Do not blindly auto-retry cart, profile upload, logout, or notification mutations.
- Cart mutations may be manually retried by the user.
- Order creation must never be automatically retried.
- Upload mutations must not repeat after an unknown server outcome without user action.

## 12.5 Timeouts

Use explicit request timeouts.

Recommended policy:

- Standard JSON request: 15 seconds.
- Upload request: 45 seconds.
- Invoice/document open/download: handled separately with visible progress.

Timeouts must show a controlled retry message.

## 12.6 Request cancellation

Cancel or ignore obsolete requests when:

- Product search query changes.
- Screen unmounts.
- Role/session changes.
- App logs out.
- Filter set changes.
- Customer search query changes.

## 12.7 Error normalization

Convert transport errors into a consistent frontend shape:

```ts
type NormalizedError = {
  kind:
    | 'validation'
    | 'authentication'
    | 'authorization'
    | 'not_found'
    | 'conflict'
    | 'rate_limit'
    | 'upload_too_large'
    | 'external_service'
    | 'network'
    | 'timeout'
    | 'server'
    | 'unknown';
  status?: number;
  message: string;
  fieldErrors?: Record<string, string>;
  retryable: boolean;
};
```

---

# 13. API Integration Map

## 13.1 Authentication

| Action | Method | Endpoint |
|---|---:|---|
| Customer signup | POST | `/auth/customer/signup` |
| Customer login | POST | `/auth/customer/login` |
| Salesperson signup | POST | `/auth/salesperson/signup` |
| Salesperson login | POST | `/auth/salesperson/login` |
| Refresh token | POST | `/auth/refresh-token` |
| Logout | POST | `/auth/logout` |
| Current user | GET | `/auth/me` |
| Send OTP | POST | `/auth/forgot-password/send-otp` |
| Verify OTP | POST | `/auth/forgot-password/verify-otp` |
| Reset password | POST | `/auth/forgot-password/reset-password` |

## 13.2 Catalogue

| Action | Method | Endpoint |
|---|---:|---|
| Active banners | GET | `/banners` |
| Active categories | GET | `/categories` |
| Product list | GET | `/products` |
| Product detail | GET | `/products/:productId` |

Product list query may include:

- `page`
- `limit`
- `search`
- `categoryId`
- `minPrice`
- `maxPrice`
- `minQuantity`
- `lowStock`

The mobile UI must expose only filters approved by the final design. Backend-supported filters do not automatically require a visible control.

## 13.3 Cart

| Action | Method | Endpoint |
|---|---:|---|
| Get cart | GET | `/cart` |
| Add item | POST | `/cart/items` |
| Update quantity | PUT | `/cart/items/:productId` |
| Remove item | DELETE | `/cart/items/:productId` |
| Clear cart | DELETE | `/cart` |

## 13.4 Orders

| Action | Method | Endpoint |
|---|---:|---|
| Customer place order | POST | `/orders` |
| Salesperson place on behalf | POST | `/orders/on-behalf` |
| My orders | GET | `/orders/my-orders` |
| Order detail | GET | `/orders/:orderId` |

The frontend must not call admin order mutation endpoints.

## 13.5 Salesperson customer search

| Action | Method | Endpoint |
|---|---:|---|
| Search customer/shop | GET | `/customers/search?search={query}&limit=10` |

## 13.6 Customer profile

| Action | Method | Endpoint |
|---|---:|---|
| Get own profile | GET | `/customers/me` |
| Update own profile | PUT | `/customers/me` |

Allowed mobile multipart fields:

- `name`
- `profilePic`
- `document`

Do not send `phone`, `email`, `category`, or `panOrGst` from the mobile edit form.

## 13.7 Customer notifications

| Action | Method | Endpoint |
|---|---:|---|
| List notifications | GET | `/notifications` |
| Unread count | GET | `/notifications/unread-count` |
| Mark one read | PUT | `/notifications/:notificationId/read` |
| Mark all read | PUT | `/notifications/read-all` |

---

# 14. State Management

## 14.1 State categories

### Session state

- Authenticated user.
- Role.
- Account status.
- In-memory access token.
- Startup state.
- Refresh-in-progress state.

### Server state

- Banners.
- Categories.
- Product pages.
- Product detail.
- Cart.
- Orders.
- Order detail.
- Notifications.
- Unread count.
- Customer profile.
- Customer search.

### Local UI state

- Search text.
- Selected product filters.
- Quantity input.
- Modal visibility.
- Selected salesperson customer.
- Form drafts.
- OTP countdown.
- Toasts.
- Temporary upload selection.

## 14.2 Server-state principles

- The backend is the source of truth.
- Use stable query keys.
- Invalidate only related queries.
- Do not clear catalogue data on every tab change.
- Clear all user-scoped data on logout or role change.
- Do not share customer and salesperson caches across sessions.
- Paginated lists must merge without duplicate IDs.
- Refresh actions must replace stale data safely.

## 14.3 Cart state

- Use the cart returned by each mutation where possible.
- Otherwise refetch cart after mutation.
- Update cart tab badge from backend `totalQuantity`.
- Prevent overlapping mutations for the same product.
- Quantity controls must show saving state.
- Optimistic updates are allowed only with full rollback.
- A simpler pessimistic update is preferred for reliability.
- Refetch cart on app resume when cart data is stale.
- Refetch cart after successful order creation.
- Detect when backend removes unavailable items and notify the user.

## 14.4 Selected customer state

For salesperson checkout:

- Selected customer is local session state.
- It is not stored in the backend cart.
- Clear it after successful order placement.
- Clear it on logout.
- Clear it when role/session changes.
- Revalidate the selected customer during checkout.
- Do not persist sensitive customer search results unnecessarily.
- Do not show customer document, email, PAN/GST, or private profile data.

## 14.5 Order state

- Orders list is paginated.
- Order detail is fetched fresh when opened.
- Order snapshots are rendered exactly from the order response.
- Do not replace order snapshot values with current product data.
- After order creation, use the returned order for success/detail navigation.
- On returning to Orders, invalidate the first page.

## 14.6 Notification state

Customer only:

- Poll unread count every 30 seconds while app is active.
- Stop polling in background.
- Fetch unread count immediately when app becomes active.
- Do not poll the full notification list globally.
- Fetch list on screen open.
- Support pull-to-refresh.
- Support paginated load more.
- Update unread badge after mark-one or mark-all.
- Remove notification cache on logout.

---

# 15. Data Contracts

The frontend must adapt to the actual backend response. The following are canonical frontend domain models.

```ts
type UserRole = 'customer' | 'salesperson';
type CustomerCategory = 'A' | 'B' | 'C';
type SalespersonStatus = 'pending' | 'active' | 'blocked';

type CloudinaryFile = {
  url: string;
  publicId?: string;
  originalName?: string;
  fileType?: string;
  size?: number;
};

type AuthUser = {
  id: string;
  role: UserRole;
  name: string;
  phone?: string;
  email?: string;
  category?: CustomerCategory;
  status?: SalespersonStatus;
  profilePic?: CloudinaryFile | null;
  document?: CloudinaryFile | null;
  panOrGst?: string | null;
};

type Banner = {
  id: string;
  image: CloudinaryFile;
  displayOrder?: number;
};

type Category = {
  id: string;
  name: string;
  image: CloudinaryFile;
};

type Product = {
  id: string;
  name: string;
  description: string;
  category?: Category;
  categoryId?: string;
  images: CloudinaryFile[];
  quantity: number;
  effectivePrice?: number;
  priceA?: number;
  priceB?: number;
  priceC?: number;
};

type CartItem = {
  productId: string;
  product?: Product;
  quantity: number;
  price?: number;
  subtotal?: number;
};

type Cart = {
  items: CartItem[];
  totalQuantity: number;
  totalAmount?: number;
};

type CustomerSearchResult = {
  id: string;
  name: string;
  phone: string;
  category: CustomerCategory;
};

type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'partially_paid';

type OrderProductSnapshot = {
  productId: string;
  productName: string;
  productImage?: CloudinaryFile | string;
  quantity: number;
  price: number;
  subtotal: number;
};

type Order = {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  products: OrderProductSnapshot[];
  totalQuantity: number;
  totalAmount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  invoice?: CloudinaryFile | null;
  placedBy: 'customer' | 'salesperson';
  salespersonId?: string;
  salespersonName?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt?: string;
};

type NotificationType =
  | 'order_status'
  | 'payment_status'
  | 'invoice'
  | 'order_update'
  | 'order_cancelled';

type AppNotification = {
  id: string;
  orderId?: string;
  orderCode?: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
};
```

## 15.1 Adapter requirements

- Normalize `_id` to `id`.
- Normalize nested product representations.
- Handle image as object or URL string where documented.
- Do not expose `publicId` to UI components unless operationally required.
- Treat missing arrays as empty arrays only after schema-safe normalization.
- Do not silently coerce invalid numeric prices.
- Unknown status values must render as `Unknown` using a neutral style and be reported to monitoring.
- Invalid critical auth payloads must fail closed and clear session.

---

# 16. Design System

## 16.1 App identity

Use exactly:

```text
Hardware
```

Do not use:

- HARDWARE
- HardwarePro
- Hardware Wholesale
- HardwarePro Wholesale
- HardwarePro Wholesale Portal

Auth and startup screens may show the app name prominently. Logged-in screens should show the user/shop identity instead of a large product title.

## 16.2 Colour tokens

```ts
export const colors = {
  primary: '#F97316',
  primaryDark: '#C2410C',
  primaryLight: '#FFEDD5',
  accent: '#0F766E',
  accentLight: '#CCFBF1',

  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',

  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#64748B',
  textInverse: '#FFFFFF',

  border: '#E2E8F0',
  borderStrong: '#CBD5E1',

  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
  info: '#2563EB',
  infoBg: '#DBEAFE',

  disabled: '#CBD5E1',
  disabledText: '#94A3B8',
  shadow: '#0F172A'
};
```

## 16.3 Status mapping

| Status | Text | Background |
|---|---|---|
| Pending | `#D97706` | `#FEF3C7` |
| Confirmed | `#2563EB` | `#DBEAFE` |
| Shipped | `#0F766E` | `#CCFBF1` |
| Delivered | `#16A34A` | `#DCFCE7` |
| Cancelled | `#DC2626` | `#FEE2E2` |
| Payment Pending | `#D97706` | `#FEF3C7` |
| Partially Paid | `#2563EB` | `#DBEAFE` |
| Paid | `#16A34A` | `#DCFCE7` |
| Invoice Available | `#16A34A` | `#DCFCE7` |
| Invoice Unavailable | `#64748B` | `#F1F5F9` |

Colour must never be the only indication of status. Always show text.

## 16.4 Typography

Use native platform typography for performance and familiarity.

```ts
export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  h1: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  h3: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  button: { fontSize: 15, lineHeight: 20, fontWeight: '700' }
};
```

## 16.5 Spacing and radius

```ts
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999
};
```

## 16.6 Layout

- Reference design: 390 × 844.
- Required support: 360 × 800 through 430 × 932.
- Screen horizontal padding: 16.
- Card internal padding: 12 or 16.
- Grid gap: 12.
- Input height: 52.
- Primary button height: 52.
- Minimum touch target: 44 × 44.
- Bottom navigation: 64 plus safe area.
- Use safe areas.
- Long screens must scroll.
- Do not use fixed vertical heights for screen content.
- Avoid absolute positioning for primary layout.
- Prevent bottom CTA overlap with navigation and keyboard.

## 16.7 Visual fidelity

- Use PNGs as visual references, not as static screen backgrounds.
- Recreate the design with real components.
- Preserve layout hierarchy, spacing, typography, colours, cards, buttons, and role differences.
- Minor platform-specific adjustments are permitted for safe area, keyboard, and accessibility.
- Business behavior must not be changed to match a misleading visual placeholder.

---

# 17. Reusable Component Requirements

Required reusable components:

- `AppHeader`
- `AuthHeader`
- `SearchBar`
- `PrimaryButton`
- `SecondaryButton`
- `IconButton`
- `TextInputField`
- `PasswordInputField`
- `RoleCard`
- `StatusChip`
- `CategoryChip`
- `CategoryCard`
- `ProductCard`
- `ProductGrid`
- `ProductImageSlider`
- `QuantityStepper`
- `CartItemCard`
- `CartSummaryBox`
- `SelectedCustomerCard`
- `CustomerSearchResultCard`
- `OrderCard`
- `OrderTimeline`
- `InvoiceStatusButton`
- `NotificationRow`
- `ProfileInfoRow`
- `UploadDocumentRow`
- `EmptyState`
- `LoadingSkeleton`
- `ErrorState`
- `OfflineBanner`
- `BottomNavigation`
- `LogoutConfirmationModal`

Component requirements:

- No component may assume one role unless explicitly role-specific.
- Loading and disabled states are mandatory for interactive components.
- Buttons must prevent duplicate submission.
- Image components require a fallback.
- Status components must support unknown values safely.
- Inputs must support label, helper text, error text, and accessibility label.
- Repeated product/order/profile UI must not be copied across screens.

---

# 18. Detailed Screen Requirements

# 18.1 Screen 01 — Splash / Startup

**Role:** Both  
**Purpose:** Resolve session before showing auth or app UI.

### Content

- Hardware app identity.
- Loading indicator.
- `Checking your session`.

### Behavior

- Read SecureStore refresh token.
- Refresh valid session.
- Route to role-specific app.
- Clear invalid session.
- Show controlled retry if API is unreachable.

### Prohibited

- No login button during active bootstrap.
- No protected data flash.
- No admin option.

### Acceptance

- Protected tabs never appear before auth resolution.
- Invalid refresh token returns user to auth.
- Blocked salesperson cannot enter tabs.
- Startup cannot loop indefinitely.

---

# 18.2 Screen 02 — Role Selection

**Role:** Both  
**Purpose:** Choose customer or salesperson auth flow.

### Content

- Customer role card.
- Salesperson role card.
- Continue action.

### Behavior

- Exactly one role selected.
- Continue routes to selected login.
- Preserve role through forgot-password flow.

### Prohibited

- No admin card.
- No seller registration card.

---

# 18.3 Screen 03 — Customer Login

### Fields

- Email or phone.
- Password.

### Actions

- Login.
- Forgot Password?
- Create Customer Account.
- Login as Salesperson.

### Validation

- Identifier required.
- Password required.
- Trim identifier.
- Do not trim password.
- Use backend-aligned validation.
- Show server field errors below inputs.

### Loading

- Disable form while submitting.
- Prevent repeated taps.
- Keep password hidden by default.

### Success

- Save refresh token securely.
- Enter Customer Tabs.
- Fetch current profile/cart as required.

---

# 18.4 Screen 04 — Customer Signup

### Fields

- Name / Shop Name.
- Phone.
- Email.
- PAN/GST Number — optional.
- Password.
- Confirm Password.

### Behavior

- Validate confirmation locally.
- Normalize email casing.
- Use phone keyboard and email keyboard.
- Do not auto-format a value in a way that changes backend meaning.
- Submit only supported fields.

### Success

- Customer enters app immediately using returned session.
- Default category is displayed from backend, normally Category C.

### Prohibited

- Address.
- Payment information.
- Delivery preferences.
- Customer category selector.

---

# 18.5 Screen 05 — Salesperson Login

### Fields

- Email or phone.
- Password.

### Helper

`Salesperson access works only after admin approval.`

### Behavior

- Active login enters Salesperson Tabs.
- Pending response routes to Pending Approval.
- Blocked response routes to Blocked State.
- Do not treat pending/blocked 403 as generic wrong password.

---

# 18.6 Screen 06 — Salesperson Signup

### Fields

- Name.
- Phone.
- Email.
- Password.
- Confirm Password.

### Success

- Show pending approval message.
- Do not store a session.
- Do not attempt protected API requests.
- Provide return-to-login action.

---

# 18.7 Screen 07 — Forgot Password

### Fields

- Email.
- Role: Customer or Salesperson.

### Behavior

- No admin role.
- Send OTP.
- Show rate-limit/cooldown errors.
- Route to OTP screen only after successful response.

---

# 18.8 Screen 08 — OTP Verification

### Content

- Six-digit OTP input.
- Masked or displayed email.
- Countdown.
- Resend action.
- Verify action.

### Behavior

- Numeric input only.
- Support paste.
- Auto-advance is optional but must be accessible.
- Resend disabled for 60 seconds.
- Show attempt/expiry errors safely.
- Clear OTP on successful verification.

---

# 18.9 Screen 09 — Reset Password

### Fields

- New Password.
- Confirm Password.

### Behavior

- Validate confirmation locally.
- Submit reset token and new password.
- Clear reset token after success or terminal failure.
- Navigate to the relevant role login.

---

# 18.10 Screen 10 — Salesperson Pending Approval

### Content

- Pending status icon.
- Clear approval message.
- Explanation that admin approval is required.
- Return to Login.
- Optional Contact Admin copy without unsupported chat integration.

### Behavior

- Hard stop.
- No bottom tabs.
- No protected calls.
- No refresh polling without an authenticated token.

---

# 18.11 Screen 11 — Blocked Salesperson State

### Content

- Account inactive/blocked message.
- `Contact admin`.
- Return to Login.

### Behavior

- Hard stop.
- Clear all local session data.
- No bottom tabs.
- No cached protected content behind the state.

---

# 18.12 Screen 12 — Customer Home

### Content

- Greeting.
- Customer/shop name.
- Customer category chip.
- Notification bell with unread count.
- Search bar.
- Banner carousel.
- Category carousel.
- Featured/latest product section.
- Bottom navigation.

### Interactions

- Search opens Products with focused query.
- Category opens Products with category selected.
- Banner supports manual swipe.
- Product opens detail.
- Add button adds one item or opens quantity behavior approved by design.
- Bell opens Notifications.

### States

- Independent loading/error states for banners, categories, and products.
- Banner empty fallback: `New offers will appear here`.
- Product empty fallback.
- Image fallback.
- Pull-to-refresh may refresh Home sections.

---

# 18.13 Screen 13 — Salesperson Home

Same structure as Customer Home with these differences:

- Show salesperson name.
- Show `Salesperson Mode`.
- No notification bell.
- Product price label is `Catalog Price`.
- Explain that final price depends on selected customer.
- Do not expose customer category until a customer is selected in checkout.

---

# 18.14 Screen 14 — Customer Product Listing

### Content

- Header.
- Search input.
- Filter control.
- Selected category/filter chips.
- Two-column product grid.
- Pagination/load-more state.
- Bottom navigation.

### Product card

- First image only.
- Product name, maximum two lines.
- Category.
- Stock state.
- `Your Price`.
- Effective price.
- Add button.

### Search

- Debounce requests.
- Cancel obsolete search calls.
- Empty query restores normal listing.
- Pagination resets when search/filter changes.

### States

- Initial skeleton.
- Incremental footer loader.
- Empty result.
- Error with retry.
- Offline cached view where available.

---

# 18.15 Screen 15 — Salesperson Product Listing

Same catalogue behavior with:

- `Catalog Price`.
- No `Your Price`.
- Copy that selected customer determines final price.
- No customer private data.

---

# 18.16 Screen 16 — Customer Product Detail

### Content

- Back header.
- Image slider for 1–4 images.
- Image fallback.
- Name.
- Category.
- Stock state.
- `Your Price`.
- Description.
- Quantity selector.
- Add to Cart action.

### Behavior

- Minimum quantity 1.
- Maximum cannot exceed a safe UI cap or known available quantity.
- Out-of-stock disables add.
- Add mutation uses backend response.
- No bottom navigation.
- No wishlist.
- No online payment action.

---

# 18.17 Screen 17 — Salesperson Product Detail

Same as customer detail with:

- `Catalog Price`.
- Copy: `Final price depends on selected customer category.`
- No `Your Price`.
- No customer selector required on product detail; selection occurs in cart/checkout.

---

# 18.18 Screen 18 — Customer Cart

### Content

- Cart items.
- Product image and fallback.
- Product name.
- Quantity stepper.
- Current backend price.
- Subtotal.
- Remove action.
- Clear Cart action.
- Total quantity.
- Total amount.
- Offline/manual business note.
- Place Order.
- Bottom navigation.

### Required copy

- `Cart is synced.`
- `Stock is confirmed after admin approval.`
- `Payment and delivery will be handled offline by the business team.`

### Mutation behavior

- Disable controls for an item while its mutation is pending.
- Update from returned/refetched cart.
- Show specific error and restore state on failure.
- If backend removes unavailable products, show:
  `Some unavailable products were removed from your cart.`

### Place order

- Disabled for empty cart.
- Disabled offline.
- Disable immediately after first tap.
- Do not automatically retry.
- On success, clear cart cache and show Order Success.
- On timeout/unknown outcome, do not immediately resubmit. Reconcile using cart and orders before offering retry.

---

# 18.19 Screen 19 — Salesperson Cart Without Selected Customer

### Content

- Salesperson identity.
- Cart items.
- Catalogue/indicative total.
- Warning that customer selection is required.
- Select Customer action.
- Disabled or absent Place Order action.
- Bottom navigation.

### Required copy

`Select the customer/shop before placing this order. Pricing will be calculated using the selected customer's category.`

---

# 18.20 Screen 20 — Salesperson Customer Search Selection

### Content

- Search input.
- Customer result cards.
- Shop/customer name.
- Phone.
- Category.
- Select action.
- Loading, empty, error, and retry states.

### Search behavior

- Search by name/shop or phone.
- Debounce.
- Do not search on blank text unless backend-approved default results are required.
- Limit request to 10.
- Cancel obsolete requests.
- Do not persist the full result list.

### Privacy

Do not display:

- Customer email.
- Customer documents.
- PAN/GST.
- Profile picture unless explicitly returned and approved.
- Any edit action.

---

# 18.21 Screen 21 — Salesperson Cart With Selected Customer

### Content

- Selected customer card.
- Change customer action.
- Customer category.
- Pricing explanation.
- Cart items.
- Preview total.
- Place Order for selected shop.
- Bottom navigation.

### Pricing

- Preview may use backend-provided tier prices.
- Label preview clearly.
- Do not present it as server-confirmed until order creation succeeds.
- Final order screen must display totals from returned order.

### Place order

- Submit only `customerId`; do not submit client-calculated authoritative totals.
- Disable duplicate taps.
- Do not auto-retry.
- Clear selected customer after success.

---

# 18.22 Screen 22 — Customer Order Success

### Content

- Success indicator.
- Order ID from backend.
- `Order placed successfully.`
- `Pending admin confirmation.`
- `Stock will be confirmed after admin approval.`
- Offline payment/delivery note.
- View Order.
- Continue Shopping.

### Prohibited

- No Pay Now.
- No invoice generation.
- No delivery tracking.

---

# 18.23 Screen 23 — Salesperson Order Success

### Content

- Success indicator.
- Order ID.
- `Placed for: {customer/shop name}`.
- Pending confirmation copy.
- View Order.
- Continue Selling.

Use returned order data, not stale selected-customer state.

---

# 18.24 Screen 24 — Customer Orders List

### Order card

- Order ID.
- Created date.
- First item plus count or concise product summary.
- Total quantity.
- Total amount.
- Order status.
- Payment status.
- Invoice status.

### Behavior

- Newest first.
- Paginated.
- Pull-to-refresh.
- Tap opens owned order detail.
- Empty state explains no orders yet.
- No cancel/edit actions.

---

# 18.25 Screen 25 — Salesperson Orders List

Same as customer list with:

- Shop/customer name.
- No notification bell.
- Only orders returned by owner-scoped `/orders/my-orders`.
- No customer document or private account details.

---

# 18.26 Screen 26 — Order Detail

### Content

- Order ID.
- Created date/time.
- Customer/shop name when appropriate.
- Placed-by context.
- Salesperson name when returned.
- Order status chip.
- Payment status chip.
- Invoice status.
- Status timeline.
- Product snapshots.
- Quantity.
- Snapshot price.
- Snapshot subtotal.
- Total quantity.
- Total amount.
- Admin note when present.
- Offline payment/delivery note.

### Snapshot rule

Always render order-product snapshot values. Do not replace with current product catalogue data.

### Invoice

If absent:

`Admin has not uploaded the invoice yet. You will see it here once available.`

If present:

- Show View/Download.
- Validate URL before opening.
- Handle PDF or image.
- Do not render broken action.
- Show progress and error feedback.

### Prohibited

- No status update.
- No payment update.
- No quantity edit.
- No cancel action.
- No invoice upload.
- No delivery map.

---

# 18.27 Screen 27 — Notifications

**Customer only**

### Content

- Header.
- Mark All as Read.
- Notification rows.
- Read/unread indicator.
- Title.
- Message.
- Related order ID.
- Date/time.
- Load-more state.

### Behavior

- Fetch on open.
- Pull-to-refresh.
- Paginate.
- Tap notification:
  1. Mark as read.
  2. Update unread count locally.
  3. Open related order when available and owned.
- Mark All must update all visible indicators and unread badge.
- A mark-read failure must not block opening the related order, but should reconcile later.
- No salesperson route.

---

# 18.28 Screen 28 — Customer Profile

### Content

- Profile picture.
- Name/shop name.
- Phone.
- Email.
- PAN/GST.
- Category.
- Business document status.
- Edit Profile.
- Logout.

### Read-only

- Phone.
- Email.
- PAN/GST.
- Category.
- Role.
- Account status.

---

# 18.29 Screen 29 — Edit Customer Profile

### Editable

- Name/shop name.
- Profile picture.
- Business document.

### Locked

- Phone.
- Email.
- PAN/GST.
- Category.

### Upload rules

Profile picture:

- JPG/JPEG/PNG/WebP.
- Maximum 2 MB.

Business document:

- PDF/JPG/JPEG/PNG.
- Maximum 5 MB.

### Behavior

- Validate file type and size before upload.
- Send multipart through backend only.
- Do not upload directly to Cloudinary.
- Show selected filename and size.
- Allow replacing selected file before submission.
- Disable submit while uploading.
- Preserve current profile when upload fails.
- Refetch profile on success.
- Do not log local file URI.

---

# 18.30 Screen 30 — Salesperson Profile

### Content

- Name.
- Phone.
- Email.
- Active status.
- Salesperson Mode.
- Logout.

### Prohibited

- No edit profile in MVP.
- No customer document tools.
- No notifications.
- No admin actions.

---

# 18.31 Screen 31 — Logout Confirmation

### Content

- `Logout?`
- `Are you sure you want to log out of your account?`
- Cancel.
- Logout.

### Behavior

- Reusable for both roles.
- Prevent double submission.
- Local logout completes even if server revoke request fails.

---

# 19. Product Discovery Requirements

## 19.1 Search

- Debounce product search.
- Use server-side search.
- Preserve query while opening and returning from product detail.
- Reset pagination on query change.
- Show clear button when search is non-empty.
- Search must not trigger one request per keystroke without debounce.
- Search errors must retain the entered query.

## 19.2 Category filtering

- Categories come from `/categories`.
- Category selection filters `/products`.
- Selected state uses primary-light background and primary border.
- Category image has fallback.
- Category names support two lines.

## 19.3 Additional filters

The Products filter sheet may expose only approved, understandable filters.

Recommended MVP controls:

- Category.
- Minimum price.
- Maximum price.
- In-stock only, if represented through supported quantity query.

Do not expose admin-only `lowStock` terminology to customers unless explicitly approved.

## 19.4 Pagination

- Use backend page/limit.
- Avoid duplicate product IDs.
- Show initial skeleton separately from load-more spinner.
- Do not trigger multiple concurrent next-page calls.
- Preserve scroll position when returning from detail.

---

# 20. Pricing Requirements

## 20.1 Customer

- Show effective backend price.
- Label as `Your Price`.
- Show category chip.
- Never expose all A/B/C prices.
- Never expose base price or discount formula unless backend/product scope changes.

## 20.2 Salesperson before customer selection

- Show `Catalog Price`.
- Display only a value explicitly returned by backend and defined by the API adapter.
- Do not guess a price when the response lacks a defined catalogue value.
- If no reliable catalogue value exists, show:
  `Select a customer in cart to view category pricing.`

## 20.3 Salesperson after customer selection

- Use selected category and backend-provided tier fields for a preview when available.
- Do not submit preview totals as authoritative.
- Show:
  `Final order total will be calculated using selected customer category.`
- Replace preview with returned order totals after successful creation.

## 20.4 Currency

- Use Indian Rupee formatting.
- Use a centralized formatter.
- Avoid floating-point manual arithmetic for authoritative values.
- Display two decimals only when values require them.
- Do not show `NaN`, undefined, or negative price.

---

# 21. Cart and Order Reliability

## 21.1 Duplicate prevention

- Disable the order button immediately after tap.
- Use one in-flight order mutation per session/cart.
- Ignore additional taps while in flight.
- Do not retry POST order automatically.
- Reset mutation state only after deterministic success/failure handling.

## 21.2 Ambiguous order outcome

When a network timeout occurs after submission:

1. Show:
   `We could not confirm the result. Checking your orders...`
2. Refetch first page of orders and cart.
3. If a newly created matching order is identifiable from returned data, route to it.
4. If cart is cleared but order is not found, show support-oriented error and do not submit automatically.
5. If cart remains unchanged and no new order appears, allow a manual retry.
6. Log a non-sensitive diagnostic event.

Because the backend does not document an idempotency key, the frontend cannot guarantee exactly-once creation under every network failure. This must remain a documented backend limitation.

## 21.3 Price/cart changes

- Always show current backend cart.
- If price changes after adding, use updated backend price.
- Before placement, show:
  `Final amount is confirmed when order is placed.`
- Returned order totals override cart preview.

## 21.4 Removed product

If backend removes a deleted/unavailable product:

- Update cart from response.
- Notify the user.
- Do not keep a stale local item.
- Do not block access to remaining cart items.

---

# 22. Notifications and Polling

## 22.1 Polling policy

- Poll unread count every 30 seconds only while app is active.
- Stop timer when backgrounded.
- Refresh immediately on foreground.
- Do not run multiple timers after navigation changes.
- Do not poll full notification list globally.
- Pause polling during logout/session refresh failure.

## 22.2 Badge behavior

- Show unread count on customer bell.
- For large values, display `99+`.
- Hide badge at zero.
- Optimistically decrement on mark-read only when rollback/reconciliation exists.
- Always reconcile with unread-count endpoint.

## 22.3 Notification navigation

- Prefer `orderCode`/order ID defined by backend route.
- Validate that order detail access succeeds.
- A 404/403 must show a safe message and return to Notifications.
- Do not expose another customer’s order.

---

# 23. File and Image Handling

## 23.1 Upload path

All uploads must follow:

```text
App selects file
→ App validates basic type/size
→ App sends multipart to backend
→ Backend validates
→ Backend uploads to Cloudinary
→ Backend returns stored file metadata
```

The app must never contain Cloudinary API secret or perform unsigned direct upload unless a later approved architecture changes this rule.

## 23.2 Image display

- Product listing uses first product image only.
- Product detail supports all available images.
- Use Cloudinary transformations where safe:
  - Product list: `w_300,q_auto,f_auto`
  - Product detail: `w_800,q_auto,f_auto`
  - Banner: `w_1080,q_auto,f_auto`
  - Category: `w_300,h_300,c_fill,q_auto,f_auto`
- Only transform trusted Cloudinary URLs.
- Use fallback for missing/invalid images.
- Avoid loading full-resolution product images in lists.

## 23.3 Invoice handling

- Supported: PDF/JPG/JPEG/PNG.
- Maximum server limit: 5 MB.
- Do not assume file type from extension alone.
- Open using a safe platform handler.
- Show download/open errors.
- Do not auto-download invoices in background.
- Do not store invoice permanently without explicit user action.

---

# 24. Error, Loading, Empty, and Offline States

## 24.1 Global error behavior

- No raw stack traces.
- No raw JSON shown to users.
- No access/refresh token in messages.
- Use simple business language.
- Preserve user input where safe.
- Provide Retry only for retryable actions.

## 24.2 HTTP mapping

| Status | Frontend behavior |
|---:|---|
| 400 | Field errors or validation toast |
| 401 | Refresh once, then logout |
| 403 | Access message; pending/blocked salesperson route guard |
| 404 | Not-found or empty state |
| 409 | Conflict/business-rule message |
| 413 | File-too-large message |
| 429 | Rate-limit message and cooldown |
| 502/503 | Service temporarily unavailable |
| 500 | Generic error and retry where safe |

## 24.3 Required empty states

- No banners.
- No categories.
- No products.
- No product search results.
- Empty cart.
- No customer search result.
- No orders.
- No notifications.
- Invoice unavailable.
- Missing profile image/document.

## 24.4 Offline behavior

- Show an offline banner.
- Cached read-only catalogue data may remain visible.
- Disable order placement offline.
- Disable uploads offline.
- Do not silently queue order creation.
- Do not silently lose cart mutation intent.
- Show retry action after reconnect.
- Refresh active screen on reconnect when appropriate.

---

# 25. Security and Privacy Requirements

## 25.1 Token security

- Refresh token only in SecureStore.
- Access token only in memory.
- Rotate refresh token after refresh.
- Single-flight refresh.
- Clear all tokens on logout and fatal auth failure.
- Do not place tokens in URLs.
- Do not include tokens in analytics, logs, crash reports, or screenshots.

## 25.2 PII handling

Potentially sensitive data includes:

- Customer phone.
- Customer email.
- PAN/GST.
- Business documents.
- Invoice documents.
- Customer identity.
- Salesperson identity.

Requirements:

- Do not log full PII.
- Redact phone/email in diagnostics.
- Do not expose customer documents to salespersons.
- Do not store search result history.
- Clear user caches on logout.
- Do not include PII in navigation route names or deep-link URLs.
- Do not show sensitive data in push notifications because push is out of scope.

## 25.3 Input and output safety

- Treat all server strings as untrusted text.
- Do not render server-provided HTML.
- Do not evaluate dynamic code.
- Validate external URLs before opening.
- Allow only HTTPS URLs in production.
- Do not trust MIME type from client picker alone.
- Backend remains final validator.

## 25.4 Authorization boundary

Frontend guards improve UX but do not replace backend authorization.

The app must:

- Hide unauthorized UI.
- Avoid calling unauthorized routes.
- Fail closed on role mismatch.
- Still rely on backend for actual authorization.

## 25.5 Logging

Production logs must not include:

- Password.
- OTP.
- Reset token.
- Access token.
- Refresh token.
- Authorization header.
- Document local URI.
- Full invoice URL.
- Full PAN/GST.
- Full email/phone unless explicitly masked.

---

# 26. Reliability Requirements

## 26.1 App lifecycle

- Polling pauses in background.
- Requests do not update an unmounted/obsolete session.
- Foreground resumes stale queries intentionally.
- Session change cancels old-user requests.
- Navigation state resets on logout.

## 26.2 Error boundary

Provide a top-level error boundary that:

- Prevents a blank white screen.
- Shows a safe restart option.
- Reports a redacted diagnostic event.
- Does not display internal stack traces in production.

## 26.3 Cache correctness

- User-scoped cache keys include role/session boundary.
- Clear cache on logout.
- Never show a previous user’s profile, cart, order, or notification data.
- Do not use persisted server cache for sensitive data unless explicitly approved and encrypted.

## 26.4 Date handling

- Parse backend ISO dates.
- Display in local user time.
- Use one centralized date formatter.
- Handle invalid dates safely.
- Do not sort orders locally when backend order is authoritative, except preserving returned order.

---

# 27. Performance Requirements

## 27.1 General

- Avoid unnecessary rerenders.
- Use `FlatList` for products, orders, notifications, and customer results.
- Use stable keys.
- Memoize expensive list items where useful.
- Avoid nested unbounded ScrollViews.
- Paginate instead of loading all data.
- Optimize images.
- Cancel stale search calls.

## 27.2 User-perceived performance targets

Targets are measured on a representative mid-range Android device and normal 4G/Wi-Fi, excluding major backend outages:

- App startup should show meaningful UI immediately.
- Session bootstrap should not leave an unexplained blank screen.
- Cached Home content should render without waiting for every section.
- Product list scrolling should remain smooth.
- Button feedback should occur within 100 ms of tap.
- Search loading state should appear immediately after debounce.
- Long operations must show progress.

## 27.3 Bundle and dependency control

- Avoid duplicate libraries serving the same purpose.
- Prefer Expo-compatible maintained packages.
- Remove unused assets and dependencies.
- Do not ship development-only logging or mock data in production.

---

# 28. Accessibility and Usability

## 28.1 Touch and navigation

- Minimum touch target: 44 × 44.
- Quantity buttons: at least 36 × 36, preferably 40 × 40.
- Bottom tabs must be thumb-friendly.
- All icon-only buttons need accessible labels.
- Focus order must follow visual order.

## 28.2 Text

- Do not use text below 12 px.
- Product names maximum two lines in cards.
- Support font scaling without hiding critical actions.
- Avoid relying on placeholder as the only input label.
- Order IDs should be selectable/copyable where practical.

## 28.3 Contrast

- Meet WCAG AA contrast where applicable.
- Disabled state must be visually distinct.
- Status must use text plus colour.
- Error text must remain readable.

## 28.4 Forms

- Correct keyboard types.
- Password visibility toggle.
- Inline error messages.
- Submit disabled while loading.
- KeyboardAvoidingView for long auth/profile forms.
- Scroll to first invalid field.
- OTP flow must work with screen readers and paste.

---

# 29. Observability

## 29.1 Technical events

When an approved monitoring tool is configured, capture:

- App startup failure.
- Refresh-token failure category.
- API endpoint class and status, without payload/PII.
- Unhandled frontend error.
- Order submission ambiguous outcome.
- Upload failure category.
- Invalid API contract/schema.
- Unknown status enum.
- Repeated crash loop.

## 29.2 Privacy rules

- No raw request/response body for sensitive routes.
- No auth headers.
- No document URLs.
- No full PII.
- Use generated correlation IDs only when backend supports them safely.

## 29.3 Product analytics

Advanced business analytics are out of scope.

Basic privacy-safe operational events may be added only when approved, such as:

- Screen opened.
- Product search performed.
- Add-to-cart success/failure.
- Order placed success/failure.

They must not contain product/customer private data beyond approved identifiers.

---

# 30. Testing Strategy

## 30.1 Test layers

### Unit tests

Cover:

- Formatters.
- Status mappings.
- API error normalization.
- URL validation.
- Cloudinary transform helper.
- Role guards.
- Token storage wrapper.
- Single-flight refresh behavior.
- Data adapters.
- Price preview selection.
- File type/size pre-validation.
- Pagination merge.
- Date handling.

### Component tests

Cover:

- Buttons loading/disabled state.
- Form validation and errors.
- Product card role labels.
- Quantity stepper boundaries.
- Cart item mutation states.
- Status chips.
- Order card.
- Invoice available/unavailable.
- Notification read/unread.
- Profile locked fields.
- Empty/error/loading states.

### Screen integration tests

Cover:

- Customer login/signup.
- Salesperson pending and blocked handling.
- Refresh-token startup.
- Products search/filter pagination.
- Customer cart flow.
- Salesperson customer selection.
- Customer order placement.
- Salesperson on-behalf order.
- Orders list/detail.
- Notification mark read/all.
- Profile multipart update.
- Logout cleanup.

### End-to-end tests

At minimum:

1. Customer signup → Home → Product → Cart → Place order → Order detail.
2. Customer login → session restore → logout.
3. Forgot password OTP flow using test environment.
4. Salesperson signup → pending screen.
5. Active salesperson login → add product → select customer → place order.
6. Blocked salesperson login denied.
7. Token expiry → one refresh → request succeeds.
8. Refresh failure → forced logout.
9. Customer notification → mark read → open order.
10. Customer profile image/document update.
11. Offline order button disabled.
12. Duplicate order tap results in one frontend request.

## 30.2 API mocking

- Mock API at the transport boundary.
- Use realistic standard envelopes.
- Include malformed and partial payload cases.
- Include 400/401/403/404/409/413/429/500/502/503.
- Do not rely only on happy-path fixtures.

## 30.3 Visual QA

Compare implementation with approved PNGs at:

- 360 × 800.
- 390 × 844.
- 430 × 932.

Verify:

- Safe areas.
- Keyboard behavior.
- Long text.
- Large font settings.
- Bottom navigation.
- Loading/empty/error states.
- Customer/salesperson role differences.
- Status colours and labels.
- Image fallbacks.

## 30.4 Security tests

- Refresh token never written to AsyncStorage.
- Access token absent from persistence.
- Logout clears SecureStore.
- Old user data absent after second user login.
- Pending/blocked salesperson cannot reach protected screens.
- Salesperson cannot open customer notification route.
- Sensitive values are redacted from logs.
- Unsafe external URL does not open.
- Production rejects cleartext API URL.

## 30.5 Reliability tests

- Concurrent 401 responses cause one refresh call.
- Failed refresh rejects queued calls and logs out.
- Search race does not show old result.
- Product pagination does not duplicate rows.
- Cart mutation failure restores/reloads correct state.
- Order mutation does not auto-retry.
- App background stops notification polling.
- App foreground triggers unread refresh.
- Upload timeout preserves existing profile.
- Logout succeeds locally when API is offline.

---

# 31. CI and Quality Gates

Every merge to the main integration branch must pass:

- Dependency install using lockfile.
- TypeScript typecheck.
- ESLint.
- Formatting check.
- Unit tests.
- Component/integration tests.
- Production Expo build/config validation.
- Secret scan.
- No focused or skipped tests without documented approval.
- No TypeScript suppression added without justification.
- No console logging of sensitive data.

Recommended release gate:

- Critical Maestro flows pass on Android.
- Critical flows pass on iOS simulator/device where available.
- Manual regression checklist completed.
- Staging API smoke test completed.

---

# 32. Release and Configuration

## 32.1 Environments

At minimum:

- Development.
- Staging.
- Production.

Each environment must have:

- Separate API base URL.
- Separate app identifier where needed.
- Clear visible staging indicator for non-production builds.
- Separate monitoring environment.
- No production credentials in source control.

## 32.2 Build requirements

- Android and iOS builds succeed.
- App name is `Hardware`.
- Version and build numbers are managed consistently.
- Required permissions are minimal.
- No push notification permission.
- No unnecessary contacts, location, microphone, or camera permission.
- Photo/document permission is requested only when user initiates upload.
- Production build disables debug menus and verbose logs.

## 32.3 Rollback readiness

- Keep previous stable build available.
- Remote API URL changes must be controlled.
- A release with contract-breaking API mismatch must not ship.
- Crash-rate or auth failure regression requires release halt/rollback.

---

# 33. Backend Dependencies and Known Risks

The frontend can begin against the audited API, but production acceptance depends on the following backend conditions.

## BD-001 API contract freeze

Exact response shapes for auth, product price fields, cart items, pagination metadata, and mark-all-read must be frozen and tested.

## BD-002 Active salesperson catalogue access

The audited backend does not apply active-salesperson middleware to banner and category reads.

Frontend action:

- Do not call these endpoints after a known pending/blocked state.
- Clear session on status-specific 403 elsewhere.

Backend dependency:

- Backend authorization should still be resolved because frontend guards are not a security boundary.

## BD-003 Salesperson price preview

The frontend needs a defined catalogue-price field and tier-price fields for selected-customer preview.

If the backend response does not provide a stable contract:

- Show no numeric preview.
- Show that pricing is calculated after customer selection/order creation.
- Do not invent a price.

## BD-004 Order idempotency

No idempotency-key contract is documented.

Frontend mitigation:

- Prevent double taps.
- Never auto-retry order creation.
- Reconcile ambiguous outcomes.

Residual risk:

- Exactly-once order creation cannot be fully guaranteed by frontend alone.

## BD-005 Authenticated Postman/API documentation

The backend report notes that Postman coverage is smoke-only.

Release dependency:

- Frontend integration should use a frozen OpenAPI/collection or verified endpoint contract before production sign-off.

## BD-006 Backend final-boss risks

Backend readiness report still identifies concurrency, token-rotation, upload cleanup, duplicate notification, environment, and shared-read authorization risks.

The frontend must not claim the full system is production-ready until required backend P0/P1 verification is complete.

## BD-007 Customer profile mismatch

Backend may accept PAN/GST update, while approved mobile UI locks it.

Final frontend decision:

- Do not expose or submit PAN/GST from Edit Profile.

---

# 34. Implementation Phases

## Phase 1 — Foundation

- Expo TypeScript project.
- Strict TypeScript.
- Theme tokens.
- Navigation skeleton.
- API client.
- Error normalization.
- Secure token storage.
- Query/state providers.
- Test setup.
- Environment setup.

## Phase 2 — Authentication

- Splash.
- Role selection.
- Customer auth.
- Salesperson auth.
- Pending/blocked states.
- OTP/reset flow.
- Session refresh.
- Logout.

## Phase 3 — Catalogue

- Home.
- Banners.
- Categories.
- Products.
- Search/filter/pagination.
- Product detail.
- Image optimization/fallback.

## Phase 4 — Cart and Checkout

- Backend cart.
- Quantity mutation.
- Remove/clear.
- Customer order.
- Salesperson customer search/selection.
- On-behalf order.
- Success screens.
- Ambiguous order handling.

## Phase 5 — Orders and Notifications

- Orders list.
- Order detail.
- Timeline.
- Invoice view/download.
- Notifications.
- Unread polling.

## Phase 6 — Profiles and Uploads

- Customer profile.
- Limited profile edit.
- Profile image upload.
- Business document upload.
- Salesperson profile.

## Phase 7 — Hardening

- Offline handling.
- Accessibility.
- Performance.
- Security review.
- Error boundary.
- Observability.
- Unit/integration/E2E tests.
- Visual QA.
- Staging integration.
- Release checklist.

---

# 35. Definition of Done

A frontend requirement is done only when:

- UI matches approved design intent.
- Customer and salesperson behavior is correct.
- Loading, empty, error, disabled, and offline states exist.
- API call uses the documented endpoint and payload.
- Unauthorized role cannot reach the screen/action.
- TypeScript types are complete.
- Accessibility labels and touch targets are present.
- Tests cover happy path and important failure paths.
- No sensitive values are logged or persisted insecurely.
- Screen works at small, standard, and large mobile sizes.
- Implementation does not add out-of-scope features.
- Backend code is not changed as part of frontend work.
- Any discovered backend mismatch is reported with endpoint, expected behavior, actual behavior, severity, and reproduction steps.

---

# 36. Final Acceptance Checklist

## Product and scope

- [ ] App is clearly single-seller B2B.
- [ ] No admin mobile flow.
- [ ] No seller registration.
- [ ] No marketplace behavior.
- [ ] No online payment.
- [ ] No live delivery tracking.
- [ ] No invoice generation.
- [ ] No wishlist/coupon/recommendation feature.

## Authentication

- [ ] Customer signup/login works.
- [ ] Salesperson signup produces pending state without protected session.
- [ ] Pending salesperson cannot access tabs.
- [ ] Blocked salesperson cannot access tabs.
- [ ] Forgot-password OTP works.
- [ ] Refresh rotation works.
- [ ] Access token is memory-only.
- [ ] Refresh token is SecureStore-only.
- [ ] Logout clears all local user data.

## Catalogue

- [ ] Banners, categories, products load.
- [ ] Search is debounced.
- [ ] Filters reset pagination.
- [ ] Product listing uses first image.
- [ ] Product detail supports image slider.
- [ ] Missing images have fallbacks.
- [ ] Customer sees `Your Price`.
- [ ] Salesperson sees approved catalogue-price behavior.

## Cart and orders

- [ ] Cart is backend-synced.
- [ ] Add/update/remove/clear works.
- [ ] Cart badge uses backend quantity.
- [ ] Empty cart cannot place order.
- [ ] Customer order works.
- [ ] Salesperson must select customer.
- [ ] On-behalf order sends selected customer ID.
- [ ] Order button prevents duplicate taps.
- [ ] Order POST is not auto-retried.
- [ ] Order success uses backend-returned order.
- [ ] Order detail uses snapshots.
- [ ] No customer order mutation actions exist.

## Notifications

- [ ] Customer bell shows unread count.
- [ ] Polling runs every 30 seconds only while active.
- [ ] Polling stops in background.
- [ ] Notification list supports refresh and pagination.
- [ ] Mark one/all updates badge.
- [ ] Salesperson has no notification centre.

## Profile and files

- [ ] Customer profile displays required fields.
- [ ] Edit limited to name, profile picture, and document.
- [ ] Phone/email/PAN-GST/category are locked.
- [ ] File type and size validation works.
- [ ] Upload goes through backend.
- [ ] Existing profile survives failed upload.
- [ ] Salesperson profile is read-only.

## Quality

- [ ] Typecheck passes.
- [ ] Lint passes.
- [ ] Tests pass.
- [ ] Production build passes.
- [ ] Critical E2E flows pass.
- [ ] No secrets in repository or bundle.
- [ ] No sensitive logs.
- [ ] Small/standard/large mobile QA passes.
- [ ] Accessibility checks pass.
- [ ] Backend contract blockers are resolved or explicitly waived.

---

# 37. Final Implementation Directive

Build the `Hardware` mobile app frontend as a modular, role-aware, responsive React Native + Expo application.

Use the approved PNG screens for visual fidelity, `DESIGN.md` for UI/UX behavior, the master PRD for business rules, and the audited backend report for actual API behavior.

Do not:

- Change backend code.
- Add unsupported features.
- Trust client-calculated price as final.
- Treat local cart as authoritative.
- Expose admin or seller functionality.
- Store tokens or private data insecurely.
- Automatically retry order creation.
- Hide backend/API mismatches.

The final application must be secure by design, resilient to network and session failures, accessible, testable, maintainable, and ready for controlled staging integration before production release.

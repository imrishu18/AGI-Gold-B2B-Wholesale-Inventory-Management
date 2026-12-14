# AGI Gold – B2B Wholesale & Inventory Management Platform

AGI Gold is a full-stack hardware wholesale ordering and inventory management platform that connects administrators, customers, and salespersons through a centralized backend, an administrative web portal, and a cross-platform mobile application.

The platform manages product catalogs, customer-specific pricing, stock availability, order processing, payment status, invoices, and notifications. Its inventory reservation workflow uses MongoDB transactions and conditional atomic updates to maintain stock consistency when multiple orders compete for the same inventory.

**Web Portal:** [agi-gold-website.vercel.app](https://agi-gold-website.vercel.app/)

## Engineering Highlights

- **Concurrency-aware inventory:** MongoDB transactions, conditional atomic stock updates, and deterministic product ID ordering across reservation, release, consumption, and restoration operations.
- **Reservation lifecycle:** Configurable 48-hour stock reservations, automatic expiry processing, and stock reconciliation tooling.
- **Automated testing:** 128 test/specification files across the backend, web portal, and mobile application, supported by 17 additional testing utility, fixture, mock, and setup files.
- **Shared API and role-based security:** Three user roles across two client applications, with server-side authorization, pricing, and order-state validation.

## Key Features

### Admin Web Portal

- Manage product categories, product listings, images, inventory quantities, and promotional banners.
- Manage customer profiles and pricing categories (A, B, and C).
- Review customer and salesperson orders, update quantities and order statuses, record payment statuses, and upload invoices.
- Manage salesperson approvals, account status, blocking, and unblocking.
- Access administrative notifications, unread notification counts, and order reservations.
- Authenticate through protected routes, session management, OTP-based password recovery, and OTP-verified email changes.

### Customer and Salesperson Mobile Application

- Browse product catalogs, categories, banners, and available inventory.
- View customer-specific prices, manage shopping carts, and place orders.
- Allow active salespersons to select customers and submit orders on their behalf.
- View order history, order details, and order status updates.
- Manage customer profiles and upload supporting documents.
- Support customer notifications, unread notification counts, role-based navigation, and session recovery.

### Backend and Business Logic

- Versioned REST API with separate controllers, services, models, validators, and middleware.
- JWT authentication, refresh-token management, role-based authorization, and bcrypt password hashing.
- Customer-category pricing and server-side order total calculation.
- Transactional order creation, stock reservation, confirmation, cancellation, and expiry processing.
- Cloudinary integration for product images, customer documents, and invoice uploads.
- Resend integration for password recovery and email verification.
- Request validation, rate limiting, CORS configuration, centralized error handling, and HTTP request logging with Morgan.
- Soft-delete-compatible category management and database index migration tooling.
- File upload middleware using Multer.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Web frontend | React, TypeScript, Vite, Tailwind CSS, React Router |
| Mobile frontend | React Native, Expo, TypeScript, React Navigation |
| Server state and API client | TanStack Query, Axios |
| Forms and validation | React Hook Form, Zod |
| Backend | Node.js, Express.js 5, TypeScript |
| Database | MongoDB, Mongoose |
| Authentication and security | JWT, bcrypt, HttpOnly cookies, Expo SecureStore, Helmet, express-rate-limit |
| Logging and file handling | Morgan, Multer |
| External services | Cloudinary, Resend |
| Testing | Jest, Supertest, Vitest, Playwright, Testing Library, MSW, MongoDB Memory Server |
| Development tooling | npm, ESLint, Prettier, Postman, Newman |

## Architecture

```text
Admin Web Portal                     Customer / Salesperson App
React + Vite                         React Native + Expo
         |                                      |
         +------------- REST API ---------------+
                            |
                   Express.js + TypeScript
                            |
         +------------------+------------------+
         |                  |                  |
      MongoDB           Cloudinary           Resend
   Data and stock     Media and files     OTP emails
```

The web and mobile clients use the same versioned API. Authorization, pricing, order transitions, and stock mutations are enforced on the server. The mobile client persists refresh tokens using Expo SecureStore; the admin web client uses an HttpOnly refresh-token cookie.

## Inventory Reservation Workflow

AGI Gold distinguishes physical inventory from inventory committed to pending orders:

| Field | Description |
| --- | --- |
| `quantity` | Physical stock currently present |
| `reservedQuantity` | Stock committed to active pending orders |
| `availableQuantity` | Physical stock minus reserved stock |

The reservation lifecycle operates as follows:

1. Adding products to a cart does not reserve inventory.
2. Successful order placement reserves available stock for 48 hours by default.
3. Admin confirmation consumes the reservation and reduces physical stock.
4. Cancellation, rejection, or expiry of a pending order releases its reservation without reducing physical stock.
5. Cancellation of a confirmed order restores physical stock once.

### Concurrency and stock consistency

The [stock reservation service](backend/src/services/stockReservation.service.ts) applies inventory mutations within MongoDB transactions. Conditional atomic updates check stock availability before increasing `reservedQuantity` and verify sufficient reserved or physical stock before releasing or consuming a reservation.

All four stock operations (`reserveStock`, `releaseReservedStock`, `consumeReservedStock`, and `restoreConfirmedStock`) sort line items by `productId` before issuing sequential updates. This deterministic ordering reduces circular-wait risk when concurrent orders contain overlapping products. Conditional updates and transaction rollback guard against overselling and partial inventory changes. MongoDB transactions can still encounter write conflicts or aborts; deterministic ordering is not a guarantee of deadlock-free execution.

A background expiry process releases expired reservations, with startup catch-up and throttled request-triggered catch-up processing.

Customer-facing responses expose available stock, while administrative product responses also include physical and reserved quantities.

### Stock-related API error codes

| Error code | Meaning |
| --- | --- |
| `INSUFFICIENT_AVAILABLE_STOCK` | Requested quantity exceeds available stock |
| `RESERVATION_EXPIRED` | The order reservation has expired |
| `RESERVATION_NOT_ACTIVE` | The order does not have an active reservation |
| `QUANTITY_BELOW_RESERVED_STOCK` | The requested physical stock quantity is below reserved stock |
| `PRODUCT_HAS_ACTIVE_RESERVATIONS` | The product has active stock reservations |
| `RESERVATION_RELEASE_CONFLICT` | Reserved stock cannot be released safely |
| `INSUFFICIENT_RESERVED_STOCK` | The reservation cannot be consumed because stock is insufficient |

## Repository Structure

```text
AGI-Gold-B2B-Wholesale-Inventory-Management/
├── website-frontend/       # Administrative web application
│   ├── src/                # API client, authentication, features and UI
│   ├── e2e/                # Playwright tests
│   └── docs/               # Frontend documentation
├── mobile-frontend/        # Customer and salesperson application
│   ├── src/                # Navigation, features, shared modules and tests
│   ├── assets/             # Application assets
│   └── docs/               # Mobile documentation
├── backend/                # Express REST API
│   ├── src/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── validators/
│   │   └── tests/
│   ├── scripts/            # Migration and verification scripts
│   └── postman/            # API collection
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 24 (24.14.1 is specified in the mobile workspace) and npm 11.
- A MongoDB replica set or MongoDB Atlas cluster for transactional order operations.
- Cloudinary credentials for media uploads and Resend credentials for email-based workflows.
- An Android emulator, iOS simulator, or physical device for mobile development.

### Clone the repository

```bash
git clone https://github.com/imrishu18/AGI-Gold-B2B-Wholesale-Inventory-Management.git
cd AGI-Gold-B2B-Wholesale-Inventory-Management
```

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Configure the environment variables in `.env` before starting the API.

| Variables | Purpose |
| --- | --- |
| `MONGO_URI`, `MONGO_TEST_URI` | Application database and test database configuration |
| `PORT`, `NODE_ENV` | Server runtime configuration |
| `CLIENT_ADMIN_URL` | Allowed admin website origin |
| `JWT_ACCESS_SECRET`, `PASSWORD_RESET_TOKEN_SECRET` | Authentication and password recovery secrets |
| `JWT_ACCESS_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_DAYS`, `PASSWORD_RESET_TOKEN_EXPIRES_IN` | Token expiry configuration |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Media storage credentials |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email service configuration |
| `ADMIN_SEED_NAME`, `ADMIN_SEED_LOGIN_ID`, `ADMIN_SEED_PASSWORD` | Initial admin account |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PHONE` | Optional admin contact details |
| `BCRYPT_SALT_ROUNDS` | Password hashing cost factor (default: 10) |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | API rate limiting |
| `STOCK_RESERVATION_HOURS`, `STOCK_RESERVATION_SWEEP_INTERVAL_MS` | Reservation duration and expiry sweep interval |

For a new database, configure the admin seed variables and create the initial administrator:

```bash
npm run seed:admin
npm run dev
```

API base URL: `http://localhost:5000/api/v1`

Health endpoints: `GET /healthz` and `GET /api/v1/health`.

### 2. Admin Web Portal

Open a separate terminal from the repository root:

```bash
cd website-frontend
npm install
cp .env.example .env
```

Set the API base URL:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

Start the development server:

```bash
npm run dev
```

The admin portal runs at `http://localhost:5173`. Sign in with the administrator account configured during backend setup.

### 3. Mobile Application

Open another terminal from the repository root:

```bash
cd mobile-frontend
npm install
cp .env.example .env
```

Set `EXPO_PUBLIC_API_BASE_URL` to the backend server origin, including its port for local development. On a physical device, use the development computer's LAN IP address rather than `localhost`. The mobile API client appends `/api/v1` automatically.

```bash
npm start
```

Use `npm run android` or `npm run ios` to open the application on the corresponding platform.

For Windows PowerShell, use `Copy-Item .env.example .env` in place of the `cp` commands if needed.

## API Overview

All business routes are under `/api/v1`.

| Route group | Functionality |
| --- | --- |
| `/auth` | Login, registration, session refresh, logout, password recovery, admin email verification and changes |
| `/banners` | Promotional banner management |
| `/categories` | Product category management |
| `/products` | Product catalog and inventory |
| `/customers` | Customer profiles, search, and pricing categories |
| `/salespersons` | Salesperson management, approvals, blocking, and unblocking |
| `/cart` | Shopping cart management |
| `/orders` | Order placement, history, status, quantities, payment status, and invoices |
| `/notifications` | Customer notifications and unread counts |
| `/admin/notifications` | Administrator notifications and unread counts |
| `/uploads` | File upload operations |

The Postman collection is located at `backend/postman/hardware-wholesale.postman_collection.json`.

## Testing and Code Quality

The repository includes unit, integration, component, and browser test suites, organized across all three applications.

| Application | Test/spec files | Supporting test files | Testing tools |
| --- | ---: | ---: | --- |
| Backend | 32 | 11 | Jest, Supertest, MongoDB Memory Server |
| Admin website | 32 | 4 | Vitest, Testing Library, MSW, Playwright |
| Mobile application | 64 | 2 | Jest, React Native Testing Library |
| **Total** | **128** | **17** | |

The counts distinguish `.test` and `.spec` source files from testing utilities, fixtures, mock handlers, and setup files. They describe the repository's test inventory, not a test pass count or measured coverage percentage.

Backend integration tests use an in-memory MongoDB replica set to exercise transactional workflows. Test coverage areas include authentication, authorization, order processing, stock reservation, expiry, concurrent ordering, and client-side session handling. The web and mobile suites exercise UI components and client workflows, including browser-based tests for the admin portal.

Run the following commands inside the corresponding application directory.

**Backend**

```bash
npm run typecheck
npm run build
npm test
npm run test:unit
npm run test:integration
npm run test:coverage
npm run test:watch
```

The default backend test command runs the configured unit and integration suites. The separate regression suite in `src/tests/final-boss/` is outside those configurations' test discovery patterns.

**Admin website**

```bash
npm run typecheck
npm run lint
npm run format:check
npm run format
npm test
npm run test:coverage
npm run test:watch
npm run build
npm run preview
```

`format` applies Prettier changes, while `format:check` checks formatting without editing files. `preview` serves the production build locally.

For browser tests, start the web development server separately, install Playwright's Chromium browser, and run:

```bash
npx playwright install chromium
npm run e2e
```

**Mobile application**

```bash
npm run typecheck
npm run lint
npm test
```

### Backend verification and API collection testing

The backend package exposes dedicated verification scripts in addition to its automated test suites.

| Command | Purpose |
| --- | --- |
| `npm run verify:auth` | Inspect test user and refresh-token records |
| `npm run verify:order` | Verify order-related database records |
| `npm run verify:stock` | Verify stock records associated with a test order |
| `npm run verify:stock-reservations` | Reconcile active reservations with reserved quantities and check inventory invariants |
| `npm run test:postman` | Execute the Postman API collection with Newman |

Run database verification against an isolated test database containing synthetic test records. The authentication verifier requires `TEST_VERIFY_EMAIL`, and the order and stock verifiers require `TEST_VERIFY_MARKER`. All three import `scripts/databaseVerification.ts`; restore this shared helper before executing them. The reservation reconciliation command uses a safely named test database or an isolated in-memory replica set when a suitable test URI is unavailable.

For Newman, start the backend against a dedicated test database, import the [Postman collection](backend/postman/hardware-wholesale.postman_collection.json), configure `baseUrl` and the test credentials and workflow variables used by the collection, then export a local environment file to `backend/postman/local.postman_environment.json`. This environment file is not included in the source archive. Keep credentials and tokens out of version control. Run `npm run test:postman` from `backend/` after configuring the environment.

## Database Maintenance

Run the following commands from `backend/`.

Check the category-name index before applying the soft-delete-compatible migration to a non-production database:

```bash
npm run audit:category-index
npm run migrate:category-index
```

The category migration rejects production mode and updates indexes without deleting application records. Review the audit output before applying it.

For stock reservation migration and reconciliation, review the dry-run output before applying changes:

```bash
npm run migrate:stock-reservations -- --dry-run
npm run migrate:stock-reservations -- --apply
npm run verify:stock-reservations
```

Back up existing data before applying database migrations.

## Build and Deployment

Each application has its own package configuration and can be built independently.

| Application | Build command | Output / runtime |
| --- | --- | --- |
| Admin website | `npm run build` | `dist/` |
| Backend | `npm run build` | `npm start` |
| Mobile (Android) | `npm run export:android` | `dist/android/` |
| Mobile (iOS) | `npm run export:ios` | `dist/ios/` |

The admin website includes a Vercel configuration for client-side routing. The mobile application includes EAS development, preview, and production build profiles.

For deployment, configure the frontend API URLs, backend CORS origin, MongoDB connection, and service credentials in the respective hosting environments. Use HTTPS for production API connections and keep the backend running to support reservation expiry processing.

Do not commit `.env` files, API keys, database credentials, or administrator passwords. Keep only environment templates in version control.


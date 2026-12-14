# AGI Gold – B2B Wholesale & Inventory Management Platform

AGI Gold is a full-stack hardware wholesale ordering and inventory management platform that connects administrators, customers, and salespersons through a centralized backend, an administrative web portal, and a cross-platform mobile application.

The platform manages product catalogs, customer-specific pricing, stock availability, order processing, payment status, invoices, and notifications. Its inventory reservation workflow uses MongoDB transactions and conditional atomic updates to maintain stock consistency when multiple orders compete for the same inventory.

## Key Features

### Admin Web Portal

- Manage product categories, product listings, images, inventory quantities, and promotional banners.
- Manage customer profiles and pricing categories (A, B, and C).
- Review customer and salesperson orders, update quantities and order statuses, record payment statuses, and upload invoices.
- Manage salesperson approvals and account status.
- Access administrative notifications and monitor order reservations.
- Authenticate through protected routes, session management, and OTP-based password recovery.

### Customer and Salesperson Mobile Application

- Browse product catalogs, categories, banners, and available inventory.
- View customer-specific prices, manage shopping carts, and place orders.
- Allow active salespersons to select customers and submit orders on their behalf.
- View order history, order details, and order status updates.
- Manage customer profiles and upload supporting documents.
- Support customer notifications, role-based navigation, and session recovery.

### Backend and Business Logic

- Versioned REST API with separate controllers, services, models, validators, and middleware.
- JWT authentication, refresh-token management, role-based authorization, and bcrypt password hashing.
- Customer-category pricing and server-side order total calculation.
- Transactional order creation, stock reservation, confirmation, cancellation, and expiry processing.
- Cloudinary integration for product images, customer documents, and invoice uploads.
- Resend integration for password recovery and email verification.
- Request validation, rate limiting, CORS configuration, and centralized error handling.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Web frontend | React, TypeScript, Vite, Tailwind CSS, React Router |
| Mobile frontend | React Native, Expo, TypeScript, React Navigation |
| State and data fetching | TanStack Query, Axios, React Hook Form, Zod |
| Backend | Node.js, Express.js 5, TypeScript |
| Database | MongoDB, Mongoose |
| Authentication and security | JWT, bcrypt, HttpOnly cookies, Expo SecureStore, Helmet, express-rate-limit |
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

Stock reservations use transactional operations and conditional database updates to guard against overselling. A background expiry process releases expired reservations, with an additional catch-up operation when the server starts.

Customer-facing responses expose available stock, while administrative product responses also include physical and reserved quantities.

## Repository Structure

```text
AGI-Gold/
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
| `/auth` | Login, registration, session refresh, logout, password recovery |
| `/banners` | Promotional banner management |
| `/categories` | Product category management |
| `/products` | Product catalog and inventory |
| `/customers` | Customer profiles, search, and pricing categories |
| `/salespersons` | Salesperson management |
| `/cart` | Shopping cart management |
| `/orders` | Order placement, history, status, quantities, payment status, and invoices |
| `/notifications` | Customer notifications |
| `/admin/notifications` | Administrator notifications |
| `/uploads` | File upload operations |

The Postman collection is located at `backend/postman/hardware-wholesale.postman_collection.json`.

## Testing and Code Quality

The repository includes unit, integration, component, and browser test suites. Backend integration tests use an in-memory MongoDB replica set to exercise transactional workflows. Test coverage areas include authentication, authorization, order processing, stock reservation, expiry, concurrent ordering, and client-side session handling.

Run the following commands inside the corresponding application directory.

**Backend**

```bash
npm run typecheck
npm run build
npm test
npm run test:unit
npm run test:integration
npm run test:coverage
```

**Admin website**

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:coverage
npm run build
```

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

## Database Maintenance

Run the following commands from `backend/`.

Check the category-name index before applying the soft-delete-compatible migration to a non-production database:

```bash
npm run audit:category-index
npm run migrate:category-index
```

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


# Step 10 Recovery Research

## 1. Environment Loading
- The backend uses `dotenv` explicitly in `src/config/env.ts`.
- `env.ts` defines `MONGO_URI` and `MONGO_TEST_URI`.
- The connection logic in `src/config/db.ts` unconditionally connects to `env.MONGO_URI` (`mongoose.connect(env.MONGO_URI)`).
- Therefore, when starting the server for tests, `MONGO_URI` must be explicitly overridden via the environment.

## 2. Seed Mechanisms
- The backend package.json includes `npm run seed:admin` which executes `src/seed/seedAdmin.ts`.
- No `seedDemoData` script exists in package.json or `src/seed/`.
- `src/seed/seedAdmin.ts` uses `.env` variables `ADMIN_SEED_NAME`, `ADMIN_SEED_LOGIN_ID`, `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`.
- There is a `src/tests/setupMocks.ts` and `src/tests/setupIntegration.ts` which likely handle integration test seeding.

## 3. Database Classification
- The contaminated database name is `test`.
- Products Count: 12.
- Customers Count: 18.
- Contains 7 `TEST_AUTO_` orders from previous runs.
- **Classification**: `TEST_OR_DEMO_ONLY`. It does not appear to be a shared production database since it uses the default `test` namespace and contains purely synthetic tests and small data sets.

## 4. Frontend configuration
- `vite.config.ts` likely proxies `/api/v1` to `http://localhost:5000`.
- `playwright.config.ts` configures tests to run against `http://localhost:5173`.

## 5. API Contracts
- Quantity field on Product is `quantity` (not stock).
- Order business ID field is `orderId`.

## Conclusion
We will quarantine the `test` database.
We will launch the backend with `MONGO_URI` pointing to a new database `hardware_test_step10` on the same cluster, and seed it via `npm run seed:admin`.

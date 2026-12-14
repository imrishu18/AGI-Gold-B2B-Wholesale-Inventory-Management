const base = require("./jest.config.js");

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  displayName: "integration",
  globalSetup: "<rootDir>/src/tests/globalSetup.ts",
  globalTeardown: "<rootDir>/src/tests/globalTeardown.ts",
  setupFiles: ["<rootDir>/src/tests/preflight.ts"],
  testMatch: ["<rootDir>/src/tests/integration/**/*.test.ts"],
  setupFilesAfterEnv: [
    "<rootDir>/src/tests/setupMocks.ts",
    "<rootDir>/src/tests/setupIntegration.ts",
  ],
};


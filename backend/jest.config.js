/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src/tests"],
  setupFilesAfterEnv: ["<rootDir>/src/tests/setupMocks.ts"],
  testMatch: ["**/*.test.ts"],
  testTimeout: 30000,
  clearMocks: true,
  collectCoverageFrom: ["src/{utils,services,validators}/**/*.ts"],
  coverageDirectory: "coverage",
};

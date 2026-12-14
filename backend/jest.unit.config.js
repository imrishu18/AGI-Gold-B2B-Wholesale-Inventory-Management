const base = require("./jest.config.js");

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  displayName: "unit",
  testMatch: ["<rootDir>/src/tests/unit/**/*.test.ts"],
};

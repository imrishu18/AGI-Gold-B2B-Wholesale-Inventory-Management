import { randomInt } from "node:crypto";

export const TEST_MARKER = "TEST_AUTO_";
export const TEST_PHONE_PREFIX = "799";

export const testPrefix = (): string =>
  `${TEST_MARKER}${Date.now()}_${randomInt(0, 1_000_000).toString().padStart(6, "0")}`;

// Indian-format numeric test range 7990000000–7999999999. The 799 prefix is
// reserved by this test suite and ownership is additionally proven by fixture IDs.
export const testPhone = (): string =>
  `${TEST_PHONE_PREFIX}${randomInt(0, 10_000_000).toString().padStart(7, "0")}`;

export const isTestPhone = (value: string): boolean =>
  /^799\d{7}$/.test(value);

export const testPanOrGst = (): string =>
  `TEST_AUTO_${Date.now().toString().slice(-10)}_${randomInt(0, 1000).toString().padStart(3, "0")}`;

export const testPassword = "TEST_AUTO_Strong!123";



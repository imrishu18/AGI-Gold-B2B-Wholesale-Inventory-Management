import type { Model } from "mongoose";

import { createCleanupRegistry, provesTestOwnership } from "../helpers/cleanup";
import { selectTestDatabase } from "../helpers/databaseSafety";
import { isTestPhone, testPhone } from "../helpers/testData";

describe("automated test database safety", () => {
  it("uses MONGO_URI", () => {
    const selected = selectTestDatabase({
      NODE_ENV: "test",
      MONGO_URI: "mongodb://localhost/test_auto",
    });
    expect(selected.source).toBe("MONGO_URI");
    expect(selected.databaseName).toBe("test_auto");
  });

  it("rejects production NODE_ENV", () => {
    expect(() => {
      selectTestDatabase({ NODE_ENV: "production", MONGO_URI: "mongodb://localhost/test" });
    }).toThrow("Refusing to run tests in production environment.");
  });

  it("requires MONGO_URI", () => {
    expect(() => {
      selectTestDatabase({});
    }).toThrow("MONGO_URI is required for automated integration tests.");
  });

  it("rejects production database names", () => {
    expect(() => {
      selectTestDatabase({ MONGO_URI: "mongodb://localhost/hardware_prod" });
    }).toThrow("Refusing to run tests against a production-like database name.");
  });

  it("rejects databases without test marker", () => {
    expect(() => {
      selectTestDatabase({ MONGO_URI: "mongodb://localhost/my_app" });
    }).toThrow("Refusing to run tests against a database without a safe test marker.");
  });

  it("rejects missing or empty database name", () => {
    expect(() => {
      selectTestDatabase({ MONGO_URI: "mongodb://localhost" });
    }).toThrow("Refusing to run tests against a URI with missing or empty database name.");

    expect(() => {
      selectTestDatabase({ MONGO_URI: "mongodb://localhost/" });
    }).toThrow("Refusing to run tests against a URI with missing or empty database name.");
  });

  it("accepts valid test database", () => {
    const res = selectTestDatabase({ MONGO_URI: "mongodb://localhost/hardware_test" });
    expect(res.databaseName).toBe("hardware_test");
    expect(res.source).toBe("MONGO_URI");
  });

  it("detects TEST_AUTO ownership and reserved phones", () => {
    expect(provesTestOwnership({ name: "TEST_AUTO_fixture" }, "TEST_AUTO_fixture")).toBe(true);
    expect(provesTestOwnership({ name: "real" }, "TEST_AUTO_fixture")).toBe(false);
    expect(isTestPhone(testPhone())).toBe(true);
    expect(isTestPhone("9876543210")).toBe(false);
  });

  it("rejects broad cleanup and cleans related records before their tracked owner", async () => {
    const calls: string[] = [];
    const ownerModel = {
      deleteOne: async () => { calls.push("owner"); },
    } as unknown as Model<unknown>;
    const relatedModel = {
      deleteMany: async () => { calls.push("related"); },
    } as unknown as Model<unknown>;
    const cleanup = createCleanupRegistry();
    const owner = cleanup.track(
      ownerModel,
      { _id: "owned-id", name: "TEST_AUTO_owner" },
      "TEST_AUTO_owner",
    );
    expect(() => cleanup.trackRelated(relatedModel, {}, "TEST_AUTO_owner"))
      .toThrow("unscoped related cleanup");
    cleanup.trackRelated(relatedModel, { userId: owner._id }, "TEST_AUTO_owner");
    await cleanup.cleanup();
    expect(calls).toEqual(["related", "owner"]);
  });

  it("cleans tracked products before their earlier-tracked category", async () => {
    const calls: string[] = [];
    const categoryModel = { deleteOne: async () => { calls.push("category"); } } as unknown as Model<unknown>;
    const productModel = { deleteOne: async () => { calls.push("product"); } } as unknown as Model<unknown>;
    const cleanup = createCleanupRegistry();
    cleanup.track(categoryModel, { _id: "category-id", name: "TEST_AUTO_category" }, "TEST_AUTO_category");
    cleanup.track(productModel, { _id: "product-id", name: "TEST_AUTO_product" }, "TEST_AUTO_product");
    await cleanup.cleanup();
    expect(calls).toEqual(["product", "category"]);
  });
});
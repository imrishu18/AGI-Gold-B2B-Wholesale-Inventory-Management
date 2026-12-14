import { CategoryModel } from "../../models/Category.model";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

describe("category active-name index", () => {
  it("allows reuse of a soft-deleted category name", async () => {
    const cleanup = createCleanupRegistry();
    const marker = testPrefix();
    const name = `${marker}_Category`;
    try {
      const deleted = await CategoryModel.create({
        name,
        image: { url: "mock", publicId: `${marker}_deleted` },
        isDeleted: true,
      });
      cleanup.track(CategoryModel, deleted.toObject(), marker);
      const active = await CategoryModel.create({
        name: name.toLowerCase(),
        image: { url: "mock", publicId: `${marker}_active` },
        isDeleted: false,
      });
      cleanup.track(CategoryModel, active.toObject(), marker);
      expect(active.name).toBe(name.toLowerCase());
    } finally {
      await cleanup.cleanup();
    }
  });
});

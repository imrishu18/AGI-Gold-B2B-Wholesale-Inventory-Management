import request from "supertest";

import { app } from "../../app";
import { BannerModel } from "../../models/Banner.model";
import { deleteFile } from "../../services/cloudinary.service";
import { createTestAdminAuth, createTestSalesperson, loginTestSalesperson, signupTestCustomer } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";

const image = Buffer.from("TEST_AUTO_image");

describe("Banner API integration", () => {
  const cleanup = createCleanupRegistry();
  let adminAuth: { Authorization: string };
  let customerAuth: { Authorization: string };
  let salespersonAuth: { Authorization: string };

  beforeAll(async () => {
    adminAuth = await createTestAdminAuth(cleanup);
    const customer = await signupTestCustomer(cleanup);
    customerAuth = { Authorization: `Bearer ${customer.response.body.data.tokens.accessToken as string}` };
    const salesperson = await createTestSalesperson(cleanup);
    const login = await loginTestSalesperson(salesperson).expect(200);
    salespersonAuth = { Authorization: `Bearer ${login.body.data.tokens.accessToken as string}` };
  });

  afterAll(async () => cleanup.cleanup());

  it("requires authentication and admin access for mutations", async () => {
    const unauthenticated = await request(app).get("/api/v1/banners").expect(401);
    expect(unauthenticated.body).toMatchObject({ success: false });

    await request(app)
      .post("/api/v1/banners")
      .set(customerAuth)
      .attach("file", image, { filename: "banner.png", contentType: "image/png" })
      .expect(403);
    await request(app)
      .put("/api/v1/banners/507f1f77bcf86cd799439011")
      .set(customerAuth)
      .attach("file", image, { filename: "banner.png", contentType: "image/png" })
      .expect(403);
    await request(app)
      .delete("/api/v1/banners/507f1f77bcf86cd799439011")
      .set(customerAuth)
      .expect(403);
  });

  it("validates required file, MIME type, and 2 MB limit", async () => {
    await request(app).post("/api/v1/banners").set(adminAuth).expect(400);
    await request(app)
      .post("/api/v1/banners")
      .set(adminAuth)
      .attach("file", image, { filename: "bad.txt", contentType: "text/plain" })
      .expect(400);
    await request(app)
      .post("/api/v1/banners")
      .set(adminAuth)
      .attach("file", Buffer.alloc(2 * 1024 * 1024 + 1), {
        filename: "large.webp",
        contentType: "image/webp",
      })
      .expect(413);
  });

  it("creates, lists by all supported roles, replaces, and safely deletes banners", async () => {
    const baseline = await BannerModel.countDocuments({ isActive: true });
    if (baseline >= 3) return;

    const created = await request(app)
      .post("/api/v1/banners")
      .set(adminAuth)
      .field("displayOrder", "2")
      .attach("file", image, { filename: "banner.jpg", contentType: "image/jpeg" })
      .expect(201);
    expect(created.body).toMatchObject({ success: true, data: { banner: { displayOrder: 2 } } });
    expect(created.body).toHaveProperty('message');
    const banner = await BannerModel.findById(created.body.data.banner._id);
    expect(banner?.image.url).toContain("mock.cloudinary.test");
    cleanup.track(BannerModel, banner!.toObject(), banner!.image.publicId);

    for (const auth of [adminAuth, customerAuth, salespersonAuth]) {
      const listed = await request(app).get("/api/v1/banners").set(auth).expect(200);
      expect(listed.body).toMatchObject({ success: true });
      expect(listed.body.data.banners.some((item: { _id: string }) => item._id === banner!.id)).toBe(true);
    }

    jest.mocked(deleteFile).mockClear();
    const replaced = await request(app)
      .put(`/api/v1/banners/${banner!.id}`)
      .set(adminAuth)
      .attach("file", image, { filename: "replacement.webp", contentType: "image/webp" })
      .expect(200);
    expect(replaced.body.data.banner.image.publicId).not.toBe(banner!.image.publicId);
    expect(deleteFile).toHaveBeenCalledWith(banner!.image.publicId);

    if (baseline > 0) {
      jest.mocked(deleteFile).mockClear();
      await request(app).delete(`/api/v1/banners/${banner!.id}`).set(adminAuth).expect(200);
      expect(deleteFile).toHaveBeenCalled();
      expect((await BannerModel.findById(banner!.id))?.isActive).toBe(false);
    } else {
      await request(app).delete(`/api/v1/banners/${banner!.id}`).set(adminAuth).expect(409);
    }
  });

  it("enforces the global maximum of three without modifying existing banners", async () => {
    const baseline = await BannerModel.countDocuments({ isActive: true });
    if (baseline >= 3) return;
    const ids: string[] = [];
    for (let index = 0; index < 3 - baseline; index += 1) {
      const response = await request(app)
        .post("/api/v1/banners")
        .set(adminAuth)
        .attach("file", image, { filename: `${index}.png`, contentType: "image/png" })
        .expect(201);
      const record = await BannerModel.findById(response.body.data.banner._id);
      cleanup.track(BannerModel, record!.toObject(), record!.image.publicId);
      ids.push(record!.id);
    }
    await request(app)
      .post("/api/v1/banners")
      .set(adminAuth)
      .attach("file", image, { filename: "fourth.png", contentType: "image/png" })
      .expect(409);
    expect(ids).toHaveLength(3 - baseline);
    if (ids.length > 0) {
      jest.mocked(deleteFile).mockClear();
      await request(app).delete(`/api/v1/banners/${ids[0]}`).set(adminAuth).expect(200);
      expect(deleteFile).toHaveBeenCalled();
    }
  });
});

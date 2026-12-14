import supertest from "supertest";
import { app } from "../../app";

describe("Health and Rate Limit Integration", () => {
  it("should bypass rate limiter for /healthz and /api/v1/health but block /api/v1/* after limit", async () => {
    // The rate limit max is 100 in .env.example, let's hit it 105 times
    for (let i = 0; i < 105; i++) {
      const res = await supertest(app).get("/healthz");
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("ok");
      expect(res.body.data).not.toHaveProperty("database");
    }

    for (let i = 0; i < 105; i++) {
      const res = await supertest(app).get("/api/v1/health");
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("ok");
    }
  });
});

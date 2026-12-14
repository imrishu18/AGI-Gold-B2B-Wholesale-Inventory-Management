import request from "supertest";

import { app } from "../../app";
import type { SalespersonStatus } from "../../constants/salespersonStatus";
import { AdminModel } from "../../models/Admin.model";
import { CustomerModel } from "../../models/Customer.model";
import { RefreshTokenModel } from "../../models/RefreshToken.model";
import { SalespersonModel } from "../../models/Salesperson.model";
import { hashPassword } from "../../utils/hash";
import type { TestCleanupRegistry } from "./cleanup";
import { testPassword, testPhone, testPrefix } from "./testData";

export const bearer = (token: string): { Authorization: string } => ({
  Authorization: `Bearer ${token}`,
});

export interface TestCredentials {
  marker: string;
  email: string;
  phone: string;
  password: string;
}

export const createTestAdmin = async (cleanup: TestCleanupRegistry) => {
  const marker = testPrefix();
  const credentials = {
    marker,
    loginId: `${marker}_admin`,
    email: `${marker.toLowerCase()}@example.test`,
    phone: testPhone(),
    password: testPassword,
  };
  cleanup.trackRelated(AdminModel, { email: credentials.email }, marker);
  const admin = await AdminModel.create({
    name: `${marker}_Admin`,
    loginId: credentials.loginId,
    email: credentials.email,
    phone: credentials.phone,
    password: await hashPassword(credentials.password),
  });
  cleanup.track(AdminModel, admin.toObject(), marker);
  cleanup.trackRelated(RefreshTokenModel, { userId: admin._id }, marker);
  return { admin, ...credentials };
};

export const loginTestAdmin = (
  credentials: { loginId?: string; email?: string; phone?: string; password: string },
) => request(app).post("/api/v1/auth/admin/login").set("x-admin-client", "true").send(credentials);

export const createTestAdminAuth = async (
  cleanup: TestCleanupRegistry,
): Promise<{ Authorization: string }> => {
  const fixture = await createTestAdmin(cleanup);
  const response = await loginTestAdmin({
    loginId: fixture.loginId,
    password: fixture.password,
  }).expect(200);
  return bearer(response.body.data.tokens.accessToken as string);
};

export const signupTestCustomer = async (
  cleanup: TestCleanupRegistry,
  overrides: Partial<TestCredentials & { panOrGst: string }> = {},
) => {
  const marker = overrides.marker ?? testPrefix();
  const credentials = {
    marker,
    email: overrides.email ?? `${marker.toLowerCase()}@example.test`,
    phone: overrides.phone ?? testPhone(),
    password: overrides.password ?? testPassword,
    panOrGst: overrides.panOrGst,
  };
  cleanup.trackRelated(CustomerModel, { email: credentials.email }, marker);
  const response = await request(app).post("/api/v1/auth/customer/signup").send({
    name: `${marker}_Customer`,
    email: credentials.email,
    phone: credentials.phone,
    password: credentials.password,
    ...(credentials.panOrGst ? { panOrGst: credentials.panOrGst } : {}),
  });
  if (response.status !== 201) throw new Error(`Test customer signup failed with ${response.status}`);
  const customer = await CustomerModel.findOne({ email: credentials.email });
  if (!customer) throw new Error("Tracked customer fixture was not created");
  cleanup.track(CustomerModel, customer.toObject(), marker);
  cleanup.trackRelated(RefreshTokenModel, { userId: customer._id }, marker);
  return { customer, response, ...credentials };
};

export const createTestSalesperson = async (
  cleanup: TestCleanupRegistry,
  status: SalespersonStatus = "active",
) => {
  const marker = testPrefix();
  const credentials: TestCredentials = {
    marker,
    email: `${marker.toLowerCase()}@example.test`,
    phone: testPhone(),
    password: testPassword,
  };
  cleanup.trackRelated(SalespersonModel, { email: credentials.email }, marker);
  const salesperson = await SalespersonModel.create({
    name: `${marker}_Salesperson`,
    email: credentials.email,
    phone: credentials.phone,
    password: await hashPassword(credentials.password),
    status,
    approvedAt: status === "active" ? new Date() : undefined,
  });
  cleanup.track(SalespersonModel, salesperson.toObject(), marker);
  cleanup.trackRelated(RefreshTokenModel, { userId: salesperson._id }, marker);
  return { salesperson, ...credentials };
};

export const loginTestSalesperson = (credentials: Pick<TestCredentials, "email" | "password">) =>
  request(app).post("/api/v1/auth/salesperson/login").send(credentials);



import { APIRequestContext, expect } from '@playwright/test';

const EXECUTION_ID = `TEST_AUTO_STEP10_${Date.now()}`;

const BASE_URL = 'http://localhost:5000';

export async function createIsolatedOrderFixture(
  request: APIRequestContext,
  config: { initialStock: number; orderQuantity: number }
) {
  // 1. Admin Login
  const adminLogin = await request.post(`${BASE_URL}/api/v1/auth/admin/login`, {
    headers: { 'x-admin-client': 'true' },
    data: {
      loginId: 'admin_step10',
      password: 'Password123!'
    }
  });
  expect(adminLogin.ok()).toBeTruthy();
  const adminRes = await adminLogin.json();
  const adminToken = adminRes.data.tokens.accessToken;

  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const catForm = new FormData();
  catForm.append('name', `${EXECUTION_ID}_Category_${Math.random()}`);
  catForm.append('description', 'Test Category');
  catForm.append('file', new Blob([tinyPng], { type: 'image/png' }), 'cat.png');

  // 2. Create Category
  const catReq = await fetch(`${BASE_URL}/api/v1/categories`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: catForm as unknown as BodyInit
  });
  if (!catReq.ok) console.error("CATEGORY ERR:", await catReq.text());
  expect(catReq.ok).toBeTruthy();
  const categoryRes = await catReq.json();
  const categoryId = categoryRes.data.category?._id || categoryRes.data.category?.id;

  // 3. Create Product
  const prodForm = new FormData();
  prodForm.append('name', `${EXECUTION_ID}_Product_${Math.random()}`);
  prodForm.append('description', 'Test Product');
  prodForm.append('categoryId', String(categoryId));
  prodForm.append('quantity', String(config.initialStock));
  prodForm.append('pricingMode', 'direct');
  prodForm.append('priceA', '10');
  prodForm.append('priceB', '10');
  prodForm.append('priceC', '10');
  prodForm.append('files', new Blob([tinyPng], { type: 'image/png' }), 'prod.png');

  const prodReq = await fetch(`${BASE_URL}/api/v1/products`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: prodForm as unknown as BodyInit
  });
  if (!prodReq.ok) console.error("PRODUCT ERR:", await prodReq.text());
  expect(prodReq.ok).toBeTruthy();
  const productRes = await prodReq.json();
  const productId = productRes.data.product?._id || productRes.data.product?.id;

  // 4. Create/Login Customer
  const customerEmail = `${EXECUTION_ID}_customer@test.com`;
  const customerReq = await request.post(`${BASE_URL}/api/v1/auth/customer/signup`, {
    data: {
      name: 'Test Customer',
      email: customerEmail,
      phone: `${Math.floor(1000000000 + Math.random() * 9000000000)}`,
      password: 'Password123!'
    }
  });
  
  let customerToken: string;
  let customerId: string;
  
  if (customerReq.ok()) {
    const custRes = await customerReq.json();
    customerToken = custRes.data.tokens.accessToken;
    customerId = custRes.data.user.id || custRes.data.user._id;
  } else {
    // Already exists? Just login
    const custLogin = await request.post(`${BASE_URL}/api/v1/auth/customer/login`, {
      data: { email: customerEmail, password: 'Password123!' }
    });
    expect(custLogin.ok()).toBeTruthy();
    const loginRes = await custLogin.json();
    customerToken = loginRes.data.tokens.accessToken;
    customerId = loginRes.data.user.id || loginRes.data.user._id;
  }

  // 5. Add to Cart
  const cartReq = await request.post(`${BASE_URL}/api/v1/cart/items`, {
    headers: { Authorization: `Bearer ${customerToken}` },
    data: {
      productId: String(productId),
      quantity: config.orderQuantity
    }
  });
  if (!cartReq.ok()) console.error("CART ERR:", await cartReq.text());
  expect(cartReq.ok()).toBeTruthy();

  // 6. Place Order
  const orderReq = await request.post(`${BASE_URL}/api/v1/orders`, {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  if (!orderReq.ok()) console.error("ORDER ERR:", await orderReq.text());
  expect(orderReq.ok()).toBeTruthy();
  const orderRes = await orderReq.json();
  const orderId = orderRes.data.order.orderId;

  return { categoryId, productId, customerId, adminToken, customerToken, orderId };
}

export async function teardownIsolatedOrderFixture(
  request: APIRequestContext,
  fixture: { categoryId: string; productId: string; customerId: string; adminToken: string; customerToken: string; }
) {
  // Clear cart
  await request.delete(`${BASE_URL}/api/v1/cart`, {
    headers: { Authorization: `Bearer ${fixture.customerToken}` }
  });
  
  // Soft-delete product
  await request.delete(`${BASE_URL}/api/v1/products/${fixture.productId}`, {
    headers: { Authorization: `Bearer ${fixture.adminToken}` }
  });

  // Delete category
  await request.delete(`${BASE_URL}/api/v1/categories/${fixture.categoryId}`, {
    headers: { Authorization: `Bearer ${fixture.adminToken}` }
  });
}

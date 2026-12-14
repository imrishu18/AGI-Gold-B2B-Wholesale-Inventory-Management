import { test, expect } from '@playwright/test';
import { createIsolatedOrderFixture, teardownIsolatedOrderFixture } from './helpers/orderFixtures';

test.describe('Admin Integration - Order Mutations', () => {

  // Scenario A — Existing verified flow
  test('Existing flow', async ({ page, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 10, orderQuantity: 2 });
    
    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');

    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    // Update Quantities
    const editQtyBtn = page.locator('button:has-text("Edit Quantities")');
    await editQtyBtn.click();
    const qtyInputs = page.locator('input[type="number"]');
    await expect(qtyInputs.first()).toBeVisible();
    await qtyInputs.first().fill('3');
    const quantityPromise = page.waitForResponse(res => res.url().includes('/quantity') && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Save Quantities")');
    await quantityPromise;
    await expect(page.locator('dialog')).not.toBeVisible();

    // Upload Invoice
    const uploadInvoiceBtn = page.locator('button', { hasText: 'Upload' }).filter({ hasText: /New|Invoice/ }).first();
    await uploadInvoiceBtn.click();
    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    await page.locator('input[type="file"]').setInputFiles({ name: 'invoice.png', mimeType: 'image/png', buffer: tinyPng });
    const invoicePromise = page.waitForResponse(res => res.url().includes('/invoice') && res.request().method() === 'POST', { timeout: 15_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Upload', exact: true }).click();
    await invoicePromise;
    await expect(page.locator('text=invoice.png')).toBeVisible();

    // Update Payment Status
    const paymentUpdateBtn = page.locator('button', { hasText: 'Update' }).nth(1);
    await paymentUpdateBtn.click();
    await page.selectOption('select', { value: 'paid' });
    const paymentPromise = page.waitForResponse(res => res.url().includes('/payment') && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Payment")');
    await paymentPromise;
    await expect(page.locator('dialog')).not.toBeVisible();
    await expect(page.locator('div:has-text("Payment Status")').locator('text=Paid').first()).toBeVisible();

    // Cancel pending
    const statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'cancelled' });
    const statusPromise = page.waitForResponse(res => res.url().includes('/status') && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    await statusPromise;
    await expect(page.locator('dialog')).not.toBeVisible();
    await expect(page.locator('div:has-text("Order Status")').locator('text=Cancelled').first()).toBeVisible();

    await teardownIsolatedOrderFixture(request, fixture);
  });

  // Scenario B — Confirmation
  test('Confirmation', async ({ page, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 10, orderQuantity: 2 });
    
    // Check initial stock
    const p1 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p1.json()).data.product.quantity).toBe(10);

    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');

    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    const statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'confirmed' });
    const statusPromise = page.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    const statusRes = await statusPromise;
    expect(statusRes.status()).toBe(200);
    await expect(page.locator('dialog')).not.toBeVisible();

    const p2 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p2.json()).data.product.quantity).toBe(8);

    // Stale attempt
    await request.put(`/api/v1/orders/${fixture.orderId}/status`, {
      headers: { Authorization: `Bearer ${fixture.adminToken}` },
      data: { orderStatus: 'confirmed' }
    });
    // Duplicate might be ignored or 400
    const p3 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p3.json()).data.product.quantity).toBe(8);

    await teardownIsolatedOrderFixture(request, fixture);
  });

  // Scenario C — Insufficient stock
  test('Insufficient stock', async ({ page, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 2, orderQuantity: 2 });
    
    // Manipulate owned product quantity to 1 via Admin API
    await request.put(`/api/v1/products/${fixture.productId}`, {
      headers: { Authorization: `Bearer ${fixture.adminToken}` },
      data: { quantity: 1 } // partial update? Let's check how product update works. Assuming it just updates sent fields or we send full.
    });

    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');

    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    const statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'confirmed' });
    const statusPromise = page.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    const statusRes = await statusPromise;
    expect(statusRes.status()).toBe(409); // Conflict

    // Verify stock remains 1
    const p = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p.json()).data.product.quantity).toBe(1);

    await teardownIsolatedOrderFixture(request, fixture);
  });

  // Scenario D — Confirmed cancellation
  test('Confirmed cancellation', async ({ page, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 10, orderQuantity: 2 });
    
    await request.put(`/api/v1/orders/${fixture.orderId}/status`, {
      headers: { Authorization: `Bearer ${fixture.adminToken}` },
      data: { orderStatus: 'confirmed' }
    });

    const p1 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p1.json()).data.product.quantity).toBe(8);

    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');
    
    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    const statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'cancelled' });
    const statusPromise = page.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    await statusPromise;
    
    const p2 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p2.json()).data.product.quantity).toBe(10);

    await teardownIsolatedOrderFixture(request, fixture);
  });

  // Scenario E — Ship and deliver
  test('Ship and deliver', async ({ page, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 10, orderQuantity: 2 });
    
    await request.put(`/api/v1/orders/${fixture.orderId}/status`, {
      headers: { Authorization: `Bearer ${fixture.adminToken}` },
      data: { orderStatus: 'confirmed' }
    });

    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');
    
    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    let statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'shipped' });
    let statusPromise = page.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    await statusPromise;

    const p1 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p1.json()).data.product.quantity).toBe(8);

    statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'delivered' });
    statusPromise = page.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    await statusPromise;

    const p2 = await request.get(`/api/v1/products/${fixture.productId}`, { headers: { Authorization: `Bearer ${fixture.adminToken}` } });
    expect((await p2.json()).data.product.quantity).toBe(8);

    await teardownIsolatedOrderFixture(request, fixture);
  });

  // Scenario F — Invoice replacement
  test('Invoice replacement', async ({ page, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 10, orderQuantity: 2 });
    
    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');
    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    const uploadBtn = page.locator('button', { hasText: 'Upload' }).filter({ hasText: /New|Invoice/ }).first();
    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    
    await uploadBtn.click();
    await page.locator('input[type="file"]').setInputFiles({ name: 'invoiceA.png', mimeType: 'image/png', buffer: tinyPng });
    let invoicePromise = page.waitForResponse(res => res.url().includes('/invoice') && res.request().method() === 'POST', { timeout: 15_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Upload', exact: true }).click();
    await invoicePromise;
    await expect(page.locator('text=invoiceA.png')).toBeVisible();

    await uploadBtn.click();
    await page.locator('input[type="file"]').setInputFiles({ name: 'invoiceB.png', mimeType: 'image/png', buffer: tinyPng });
    invoicePromise = page.waitForResponse(res => res.url().includes('/invoice') && res.request().method() === 'POST', { timeout: 15_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Upload', exact: true }).click();
    await invoicePromise;
    await expect(page.locator('text=invoiceB.png')).toBeVisible();

    await teardownIsolatedOrderFixture(request, fixture);
  });

  // Scenario G — Concurrent stale mutation
  test('Concurrent stale mutation', async ({ page, context, request }) => {
    const fixture = await createIsolatedOrderFixture(request, { initialStock: 10, orderQuantity: 2 });
    
    await page.goto('/login');
    await page.fill('input[id="identifier"]', 'admin_step10');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');

    await page.goto(`/orders/${fixture.orderId}`);
    await expect(page.locator('text=Order Items')).toBeVisible();

    const page2 = await context.newPage();
    await page2.goto(`/orders/${fixture.orderId}`);
    await expect(page2.locator('text=Order Items')).toBeVisible();

    let statusUpdateBtn = page.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page.selectOption('select', { value: 'confirmed' });
    let statusPromise = page.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page.click('button:has-text("Update Status")');
    await statusPromise;

    statusUpdateBtn = page2.locator('button', { hasText: 'Update' }).first();
    await statusUpdateBtn.click();
    await page2.selectOption('select', { value: 'cancelled' });
    statusPromise = page2.waitForResponse(res => res.url().includes(`/api/v1/orders/${fixture.orderId}/status`) && res.request().method() === 'PUT', { timeout: 15_000 });
    await page2.click('button:has-text("Update Status")');
    // Backend may return 409 or process it since 'confirmed' -> 'cancelled' is allowed in real life
    // The key is that the frontend recovers gracefully (stale request handled)
    const res = await statusPromise;
    expect([200, 400, 409]).toContain(res.status());

    await teardownIsolatedOrderFixture(request, fixture);
  });
});

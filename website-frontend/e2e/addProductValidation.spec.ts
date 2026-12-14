import { test, expect } from '@playwright/test';

const loginId = "testadmin";
const password = "TEST_AUTO_Strong!123";

test.describe('Add Product Validation', () => {

  test('should validate missing required fields, invalid values, duplicates, and valid creation', async ({ page }) => {
    // 1. Login
    await page.goto('/login');
    await page.fill('input[name="identifier"], input[placeholder*="Email"], input[placeholder*="ID"]', loginId);
    await page.fill('input[name="password"], input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL(url => !url.toString().includes('/login'));

    // Navigate to Products page
    await page.goto('/products');
    await page.waitForURL('**/products*');
    
    // Click Add Product to open modal
    await page.click('button:has-text("Add Product")');

    // A. Missing required field
    // Just click submit without filling anything
    const submitButton = 'button[type="submit"]';
    await page.click(submitButton);
    // Wait for validation errors to appear
    await expect(page.locator('text=/required|Required/i').first()).toBeVisible({ timeout: 5000 });

    // B. Invalid values
    // Fill negative price
    await page.fill('input[name="name"]', 'Test Product Invalid');
    await page.fill('input[name="priceA"]', '-50');
    await page.fill('input[name="priceB"]', '-50');
    await page.fill('input[name="priceC"]', '-50');
    await page.click(submitButton);
    await expect(page.locator('text=/positive|greater/i').first()).toBeVisible({ timeout: 5000 });

    // Add a unique timestamp so duplicate test passes the first time and fails the second
    const productName = `Hammer ${Date.now()}`;

    // C. Valid creation (First time)
    await page.fill('input[name="name"]', productName);
    await page.fill('input[name="priceA"]', '150');
    await page.fill('input[name="priceB"]', '140');
    await page.fill('input[name="priceC"]', '130');
    // Attach dummy image
    await page.setInputFiles('input[type="file"]', {
      name: 'dummy.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake image', 'utf-8')
    });
    await page.waitForFunction(() => document.querySelectorAll('select#categoryId option').length > 1, { timeout: 5000 });
    await page.selectOption('select#categoryId', { index: 1 });
    await page.fill('input[name="quantity"]', '10');

    // We will capture network evidence for creation
    const [createResponse] = await Promise.all([
      page.waitForResponse(res => res.url().includes('/api/v1/products') && res.request().method() === 'POST'),
      page.click(submitButton)
    ]);
    expect(createResponse.status()).toBe(201); // Created

    // Try to create the same product again to trigger Duplicate error
    await page.click('button:has-text("Add Product")');
    await page.fill('input[name="name"]', productName);
    await page.fill('input[name="priceA"]', '150');
    await page.fill('input[name="priceB"]', '140');
    await page.fill('input[name="priceC"]', '130');
    await page.setInputFiles('input[type="file"]', {
      name: 'dummy.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake image', 'utf-8')
    });
    await page.waitForFunction(() => document.querySelectorAll('select#categoryId option').length > 1, { timeout: 5000 });
    await page.selectOption('select#categoryId', { index: 1 });
    await page.fill('input[name="quantity"]', '10');

    const [dupeResponse] = await Promise.all([
      page.waitForResponse(res => res.url().includes('/api/v1/products') && res.request().method() === 'POST'),
      page.click(submitButton)
    ]);
    expect(dupeResponse.status()).toBe(409); // Conflict or similar (400)
    await expect(page.locator('text=/already exists|duplicate/i').first()).toBeVisible({ timeout: 5000 });
  });
});

import { test, expect } from '@playwright/test';

const loginId = "TEST_AUTO_1783452821099_847525_admin";
const password = "TEST_AUTO_Strong!123";

test.describe.serial('Admin Integration - Customers', () => {

  test('Customer Browser Flow', async ({ page }) => {
    test.setTimeout(60000); // 60s timeout

    // --- LOGIN ---
    await page.goto('/login');
    await page.fill('input[name="identifier"]', loginId);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');

    const testId = Date.now();
    const testName = `TEST_AUTO_Cust_${testId}`;
    const testEmail = `test_${testId}@example.com`;
    const testPhone = `+1${testId.toString().slice(-9)}`;

    // Create a disposable customer directly via API for testing
    const res = await page.request.post('/api/v1/auth/customer/signup', {
      data: {
        name: testName,
        email: testEmail,
        phone: testPhone,
        password: 'Password123!',
      }
    });
    expect(res.ok()).toBeTruthy();

    // Navigate to Customers
    await page.goto('/customers');
    
    // Ensure table loads
    await page.waitForSelector('table', { state: 'attached' });
    
    // --- CUSTOMER SEARCH & FILTER ---
    // Get the first customer from the table
    // It has a "View" and "Change Category" button.
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toBeVisible();
    const customerName = await firstRow.locator('td').nth(1).textContent();
    
    // --- CUSTOMER SEARCH & FILTER ---
    const categoryBadge = await firstRow.locator('td').nth(6).textContent();
    const originalCategory = categoryBadge?.replace('Cat', '').trim() || 'A';

    await page.fill('input[aria-label="Search"]', customerName || '');
    await page.waitForTimeout(500); // debounce wait
    
    await page.selectOption('select[aria-label="Category"]', { label: `Category ${originalCategory}` });
    await page.waitForTimeout(500);

    // Clear filters
    await page.fill('input[aria-label="Search"]', '');
    await page.selectOption('select[aria-label="Category"]', { label: 'All Categories' });
    await page.waitForTimeout(500);

    // --- CUSTOMER DETAIL ---
    await firstRow.locator('button:has-text("View")').click();
    await page.waitForSelector('text=Customer Details', { state: 'attached' });
    
    // Verify it renders name
    await expect(page.locator(`text=${customerName}`).first()).toBeVisible();
    
    // Close detail drawer
    await page.keyboard.press('Escape');

    // --- CATEGORY CHANGE ---
    const newCategory = originalCategory === 'A' ? 'B' : 'A';

    await firstRow.locator('button:has-text("Change Category")').click();
    await page.waitForSelector('text=Change Customer Category', { state: 'attached' });

    await page.selectOption('#customer-category-select', { label: `Category ${newCategory}` });
    await page.click('button:has-text("Save Changes")');

    // Wait for the dialog to close and the table to update
    await page.waitForSelector('text=Change Customer Category', { state: 'detached' });
    
    // Verify table updated
    await expect(firstRow.locator('td').nth(6)).toHaveText(`Cat ${newCategory}`);

    // Detail should also be updated
    await firstRow.locator('button:has-text("View")').click();
    await page.waitForSelector('text=Customer Details', { state: 'attached' });
    // The detail has `Category X`
    await expect(page.locator('dialog').last()).toContainText(`Category ${newCategory}`);
    await page.keyboard.press('Escape');

    // --- RESTORE ORIGINAL CATEGORY ---
    await firstRow.locator('button:has-text("Change Category")').click();
    await page.waitForSelector('text=Change Customer Category', { state: 'attached' });

    await page.selectOption('#customer-category-select', { label: `Category ${originalCategory}` });
    await page.click('button:has-text("Save Changes")');
    await page.waitForSelector('text=Change Customer Category', { state: 'detached' });

    await expect(firstRow.locator('td').nth(6)).toHaveText(`Cat ${originalCategory}`);

  });
});

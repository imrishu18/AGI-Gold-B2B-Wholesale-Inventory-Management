import { test, expect } from '@playwright/test';

test.describe('Admin Integration - Salespersons', () => {
  // Use a unique suffix to prevent collisions
  const testSuffix = Date.now().toString();
  const salespersonName = `TEST_AUTO_Sp_${testSuffix}`;
  const salespersonEmail = `test_sp_${testSuffix}@example.com`;
  const salespersonPhone = `5550${testSuffix.slice(-6)}`;
  const salespersonPassword = 'Password123!';

  let apiContext;

  test.beforeAll(async ({ playwright }) => {
    // 1. Create a disposable test salesperson using the backend API directly
    apiContext = await playwright.request.newContext({
      baseURL: 'http://localhost:5000',
    });

    const createResp = await apiContext.post('/api/v1/auth/salesperson/signup', {
      data: {
        name: salespersonName,
        email: salespersonEmail,
        phone: salespersonPhone,
        password: salespersonPassword,
      },
    });
    
    expect(createResp.ok()).toBeTruthy();
  });

  test.afterAll(async () => {
    if (apiContext) {
      await apiContext.dispose();
    }
  });

  test('Salesperson Browser Flow', async ({ page }) => {
    // 2. Login as Admin
    await page.goto('/login');
    await page.fill('input[name="identifier"]', 'TEST_AUTO_1783452821099_847525_admin');
    await page.fill('input[name="password"]', 'TEST_AUTO_Strong!123');
    await page.click('button[type="submit"]');

    // Wait for banners (default post-login redirect)
    await page.waitForURL('**/banners');
    
    // Navigate to Salespersons
    await page.goto('/salespersons');
    await page.waitForURL('**/salespersons');
    
    // Wait for the table to load
    await page.waitForSelector('table', { state: 'attached' });

    // --- SEARCH AND VERIFY ---
    // Search for our newly created salesperson
    await page.fill('input[aria-label="Search"]', salespersonName);
    await page.waitForTimeout(500); // debounce wait

    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toContainText(salespersonName);
    
    // Check it's pending initially
    await expect(firstRow.locator('td').nth(2)).toContainText('Pending');
    
    // --- APPROVE ---
    await firstRow.locator('button[aria-label*="Approve"]').click();
    await page.waitForSelector('text=Approve Salesperson', { state: 'attached' });
    await page.locator('dialog >> button:has-text("Confirm Approval")').click();
    await page.waitForSelector('text=Approve Salesperson', { state: 'detached' });
    
    // Verify it changed to active
    await expect(firstRow.locator('td').nth(2)).toContainText('Active');

    // --- BLOCK ---
    await firstRow.locator('button[aria-label*="Block"]').click();
    await page.waitForSelector('text=Block Salesperson', { state: 'attached' });
    await page.locator('dialog >> button:has-text("Block Salesperson")').click();
    await page.waitForSelector('text=Block Salesperson', { state: 'detached' });
    
    // Verify it changed to blocked
    await expect(firstRow.locator('td').nth(2)).toContainText('Blocked');

    // --- ORDERS DRILL-DOWN ---
    await firstRow.locator('button:has-text("Orders")').click();
    await page.waitForSelector(`text=Orders for ${salespersonName}`, { state: 'attached' });
    
    // It should say no orders placed yet since we just created it
    await expect(page.locator('dialog').last()).toContainText('No orders placed yet');
    await page.keyboard.press('Escape');

    // Clear search
    await page.fill('input[aria-label="Search"]', '');
    await page.waitForTimeout(500);

    // Try finding an active salesperson and checking their orders if one exists
    await page.selectOption('select[aria-label="Filter by Status"]', { label: 'Active' });
    await page.waitForTimeout(1000);
    
    // Check if the empty state is showing instead of a table row
    const emptyStateVisible = await page.locator('text=No salespersons found').isVisible();
    
    if (!emptyStateVisible) {
      const activeRow = page.locator('tbody tr').first();
      // Ensure row is visible
      if (await activeRow.isVisible()) {
        const countText = await activeRow.locator('td').nth(3).textContent();
        const orderCount = parseInt(countText || '0', 10);
        
        if (orderCount > 0) {
          await activeRow.locator('button:has-text("Orders")').click();
          await page.waitForSelector('text=Order ID:', { state: 'attached' });
          // Click the first order to see detail
          await page.locator('text=Order ID:').first().click();
          
          // Wait for the detail view to show up
          await page.waitForSelector('text=Order Details', { state: 'attached' });
          
          // Verify no mutation controls in this read-only view
          const detailContainer = page.locator('dialog').last();
          await expect(detailContainer.locator('button:has-text("Mark as Processed")')).toHaveCount(0);
          await expect(detailContainer.locator('button:has-text("Update Quantity")')).toHaveCount(0);
          await expect(detailContainer.locator('button:has-text("Mark Paid")')).toHaveCount(0);
        }
      }
    }
  });
});

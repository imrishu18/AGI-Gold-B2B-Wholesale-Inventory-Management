/* eslint-disable */
import { test, expect } from '@playwright/test';

const loginId = "TEST_AUTO_1783452821099_847525_admin";
const password = "TEST_AUTO_Strong!123";

test.describe.serial('Admin Integration - Categories and Products', () => {

  test('Category and Product Browser Flow', async ({ page }) => {
    test.setTimeout(60000); // 60s timeout

    // --- LOGIN ---
    await page.goto('/login');
    await page.fill('input[name="identifier"]', loginId);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/banners');

    // Navigate to Products
    await page.goto('/products');
    
    // Cleanup any leftovers first
    await page.evaluate(async () => {
      // @ts-ignore
      const { productGateway } = await import('/src/features/products/gateway.ts');
      // @ts-ignore
      const { categoryGateway } = await import('/src/features/categories/gateway.ts');
      
      const pRes = await productGateway.listProducts({ page: 1, limit: 100, search: 'TEST_AUTO_' });
      for (const p of pRes.items) await productGateway.deleteProduct(p.id);
      
      const cats = await categoryGateway.listCategories();
      for (const c of cats) {
        if (c.name.startsWith('TEST_AUTO_')) await categoryGateway.deleteCategory(c.id);
      }
    });

    // --- CATEGORY FLOW ---
    // Open Category Management
    await page.click('button:has-text("Manage Categories")');
    await page.waitForSelector('text=Manage Categories');

    // Create Category
    await page.click('button:has-text("Add Category")');
    await page.fill('label:has-text("Category Name") + input, input[name="name"]', 'TEST_AUTO_Cat1');
    
    await page.setInputFiles('input[type="file"]', { name: 'cat.png', mimeType: 'image/png', buffer: Buffer.from('fake image content') });
    
    await Promise.all([
      page.waitForResponse(res => res.url().includes('/categories') && res.request().method() === 'POST' && res.status() === 201),
      page.click('button:has-text("Create Category")')
    ]);
    await page.waitForSelector('text=TEST_AUTO_Cat1', { state: 'attached' });

    // Duplicate name test
    await page.click('button:has-text("Add Category")');
    await page.fill('label:has-text("Category Name") + input, input[name="name"]', 'test_auto_cat1');
    await page.setInputFiles('input[type="file"]', { name: 'cat2.png', mimeType: 'image/png', buffer: Buffer.from('fake image content') });
    await page.click('button:has-text("Create Category")');
    await page.waitForTimeout(1000); // Wait for response safely
    await page.click('button:has-text("Cancel")');

    // Close category manager
    await page.keyboard.press('Escape');

    // --- PRODUCT FLOW ---
    await page.click('button:has-text("Add Product")');
    await page.fill('label:has-text("Product Name") + input', 'TEST_AUTO_product_direct_1');
    await page.selectOption('#categoryId', { label: 'TEST_AUTO_Cat1' });
    await page.fill('label:has-text("Quantity") + input', '50');
    
    await page.fill('label:has-text("Price A") + input', '10');
    await page.fill('label:has-text("Price B") + input', '9');
    await page.fill('label:has-text("Price C") + input', '8');

    await page.setInputFiles('input[type="file"]', { name: 'prod.png', mimeType: 'image/png', buffer: Buffer.from('fake image content') });
    
    await page.click('button:has-text("Create Product")');
    try {
      await page.waitForSelector('text=TEST_AUTO_product_direct_1', { state: 'attached', timeout: 5000 });
    } catch (e) {
      const errors = await page.locator('.text-danger, [role="alert"]').allTextContents();
      throw new Error(`Product Creation failed. Errors: ${errors.join(', ')}`);
    }
    await page.waitForSelector('text=TEST_AUTO_product_direct_1', { state: 'attached' });

    // --- DISCOUNT PRODUCT FLOW ---
    await page.click('button:has-text("Add Product")');
    await page.fill('label:has-text("Product Name") + input', 'TEST_AUTO_product_discount_2');
    await page.selectOption('#categoryId', { label: 'TEST_AUTO_Cat1' });
    await page.fill('label:has-text("Quantity") + input', '20');
    
    await page.selectOption('#pricingMode', { label: 'Discount Pricing' });
    await page.fill('label:has-text("Base Price") + input', '100');
    await page.fill('label:has-text("Discount A") + input', '10');
    await page.fill('label:has-text("Discount B") + input', '15');
    await page.fill('label:has-text("Discount C") + input', '20');

    await page.setInputFiles('input[type="file"]', { name: 'prod_disc.png', mimeType: 'image/png', buffer: Buffer.from('fake image content') });
    await page.click('button:has-text("Create Product")');
    await page.waitForSelector('text=TEST_AUTO_product_discount_2', { state: 'attached' });

    // --- PRODUCT SEARCH & FILTER ---
    await page.fill('input[placeholder="Search products..."]', 'TEST_AUTO_product');
    await page.waitForTimeout(500); // debounce wait
    // Both should be visible
    await expect(page.locator('text=TEST_AUTO_product_direct_1').first()).toBeVisible();
    await expect(page.locator('text=TEST_AUTO_product_discount_2').first()).toBeVisible();

    await page.selectOption('select[aria-label="Category"]', { label: 'TEST_AUTO_Cat1' });
    await page.waitForTimeout(500); // Wait for query
    await expect(page.locator('text=TEST_AUTO_product_direct_1').first()).toBeVisible();

    // Clear filters
    await page.fill('input[placeholder="Search products..."]', '');
    await page.selectOption('select[aria-label="Category"]', { label: 'All Categories' });
    await page.waitForTimeout(500);

    // --- PRODUCT EDIT & IMAGE UPDATE ---
    await page.click('tr:has-text("TEST_AUTO_product_direct_1") button[aria-label="Edit product"]');
    await page.waitForSelector('text=Edit Product');
    await page.fill('label:has-text("Product Name") + input', 'TEST_AUTO_product_direct_1_edited');
    // Upload a new image to replace
    await page.setInputFiles('input[type="file"]', { name: 'prod_edit.png', mimeType: 'image/png', buffer: Buffer.from('fake edit image content') });
    await page.click('button:has-text("Save Changes")');
    await page.waitForSelector('text=TEST_AUTO_product_direct_1_edited', { state: 'attached' });

    // --- DELETE CONFLICT ---
    const res = await page.evaluate(async () => {
      // @ts-ignore
      const { categoryGateway } = await import('/src/features/categories/gateway.ts');
      const cats = await categoryGateway.listCategories();
      const cat = cats.find((c: any) => c.name === 'TEST_AUTO_Cat1');
      try {
        await categoryGateway.deleteCategory(cat.id);
        return false;
      } catch(e: any) {
        return e.status === 409 || e.message.includes('cannot be deleted');
      }
    });
    expect(res).toBe(true);

    // --- PRODUCT DELETE ---
    await page.click('tr:has-text("TEST_AUTO_product_direct_1_edited") button[aria-label="Delete product"]');
    await page.waitForSelector('text=Delete Product');
    await page.click('button:has-text("Delete"):not([title])'); // confirm delete
    await page.waitForSelector('text=TEST_AUTO_product_direct_1_edited', { state: 'detached' });

    await page.click('tr:has-text("TEST_AUTO_product_discount_2") button[aria-label="Delete product"]');
    await page.click('button:has-text("Delete"):not([title])'); // confirm delete
    await page.waitForSelector('text=TEST_AUTO_product_discount_2', { state: 'detached' });

    // --- CATEGORY FINAL DELETE ---
    await page.click('button:has-text("Manage Categories")');
    await page.click('div:has-text("TEST_AUTO_Cat1") button[aria-label="Delete TEST_AUTO_Cat1"]');
    // It might open a confirm modal
    await page.waitForSelector('text=Are you sure you want to delete');
    await page.click('button:has-text("Delete"):not([title])');
    await page.waitForSelector('text=TEST_AUTO_Cat1', { state: 'detached' });
    await page.keyboard.press('Escape'); // close manager

    // --- CLEANUP ---
    await page.evaluate(async () => {
      // @ts-ignore
      const { productGateway } = await import('/src/features/products/gateway.ts');
      // @ts-ignore
      const { categoryGateway } = await import('/src/features/categories/gateway.ts');
      
      const pRes = await productGateway.listProducts({ page: 1, limit: 100, search: 'TEST_AUTO_' });
      for (const p of pRes.items) await productGateway.deleteProduct(p.id);
      
      const cats = await categoryGateway.listCategories();
      for (const c of cats) {
        if (c.name.startsWith('TEST_AUTO_')) await categoryGateway.deleteCategory(c.id);
      }
    });
  });
});

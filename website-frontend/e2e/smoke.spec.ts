/* eslint-disable */
import { test, expect } from '@playwright/test';

const loginId = "TEST_AUTO_1783452821099_847525_admin";
const password = "TEST_AUTO_Strong!123";

test.describe.serial('Admin Integration Smoke', () => {

  test.afterAll(async ({ request }) => {
    // Perform cleanup by logging in again directly via request API if needed, 
    // or we can rely on the test itself for cleanup
  });

  test('Login and Cookie Verification', async ({ page, context }) => {
    await page.goto('/login');
    
    // Fill credentials
    await page.fill('input[name="identifier"], input[placeholder*="Email"], input[placeholder*="ID"]', loginId);
    await page.fill('input[name="password"], input[type="password"]', password);
    
    const [loginResponse] = await Promise.all([
      page.waitForResponse(res => res.url().includes('/auth/admin/login') && res.request().method() === 'POST'),
      page.click('button[type="submit"]')
    ]);

    if (loginResponse.status() !== 200) {
      console.error(await loginResponse.text());
    }
    expect(loginResponse.status()).toBe(200);

    // Verify Set-Cookie header exists
    const headers = await loginResponse.allHeaders();
    expect(headers['set-cookie']).toBeDefined();

    const cookies = await context.cookies();
    const refreshTokenCookie = cookies.find(c => c.name === 'admin_refresh_token');
    expect(refreshTokenCookie).toBeDefined();
    expect(refreshTokenCookie?.httpOnly).toBe(true);

    const ls = await page.evaluate(() => localStorage.getItem('access_token'));
    expect(ls).toBeNull();
    
    // Redirect to protected app
    await page.waitForURL('http://localhost:5173/banners');
  });

  test('Real Refresh Verification and Concurrent single-flight', async ({ page, context }) => {
    await page.goto('/login');
    await page.fill('input[name="identifier"], input[placeholder*="Email"], input[placeholder*="ID"]', loginId);
    await page.fill('input[name="password"], input[type="password"]', password);
    await Promise.all([
      page.waitForResponse(res => res.url().includes('/auth/admin/login')),
      page.click('button[type="submit"]')
    ]);
    await page.waitForURL('http://localhost:5173/banners');

    // To verify refresh and concurrent requests:
    // Reloading the page clears JS memory (so access token is lost), 
    // but the HttpOnly cookie is retained.
    let refreshCount = 0;
    page.on('request', req => {
      if (req.url().includes('/auth/refresh-token') && req.method() === 'POST') refreshCount++;
    });

    await page.reload();
    
    // Wait for /auth/me to succeed which should happen after a refresh
    const meRes = await page.waitForResponse(res => res.url().includes('/auth/me') && res.status() === 200);
    expect(refreshCount).toBe(1);

    // Now test concurrent single-flight explicitly
    // Invalidate the token manually in the API client and run 3 concurrent requests
    const metrics = await page.evaluate(async () => {
      // @ts-ignore
      const apiClient = await import('/src/api/client.ts');
      // @ts-ignore
      const { setAccessToken } = await import('/src/auth/token.ts');
      
      // Invalidate memory token
      setAccessToken('invalid_token');

      let refreshRequests = 0;
      const originalFetch = window.fetch;
      window.fetch = async (...args) => {
        if (args[0].toString().includes('/auth/refresh-token')) refreshRequests++;
        return originalFetch(...args);
      };

      // Ensure XHRs are also counted if axios uses XHR
      const originalOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function(method: string, url: string, ...rest: any[]) {
        if (url.includes('/auth/refresh-token')) refreshRequests++;
        // @ts-ignore
        return originalOpen.call(this, method, url, ...rest);
      };

      // Trigger 3 concurrent protected requests
      // @ts-ignore
      const { authGateway } = await import('/src/auth/gateway.ts');
      
      await Promise.allSettled([
        authGateway.restoreSession(),
        authGateway.restoreSession(),
        authGateway.restoreSession()
      ]);

      return refreshRequests;
    });

    expect(metrics).toBe(1); // exactly one refresh request should be made
  });

  test('Browser Logout and Revoked Session', async ({ page }) => {
    // Log in first
    await page.goto('/login');
    await page.fill('input[name="identifier"], input[placeholder*="Email"], input[placeholder*="ID"]', loginId);
    await page.fill('input[name="password"], input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5173/banners');

    // Click logout
    const [logoutRes] = await Promise.all([
      page.waitForResponse(res => res.url().includes('/auth/logout') && res.request().method() === 'POST'),
      page.click('button:has-text("Logout")')
    ]);
    
    expect(logoutRes.status()).toBe(200);
    await page.waitForURL('**/login');

    // Reload browser and attempt to go to protected route
    await page.goto('/');
    await page.waitForURL('**/login'); // Should redirect to login
  });

  test('Fourth-Banner Conflict and Invalid File Verification', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name="identifier"], input[placeholder*="Email"], input[placeholder*="ID"]', loginId);
    await page.fill('input[name="password"], input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5173/banners');

    const result = await page.evaluate(async () => {
      // @ts-ignore
      const { bannerGateway } = await import('/src/features/banners/gateway.ts');
      
      const results = {
        initialCount: 0,
        addedIds: [] as string[],
        conflictRejected: false,
        invalidFileRejected: false,
        finalCount: 0
      };

      try {
        const initial = await bannerGateway.listBanners();
        results.initialCount = initial.length;

        // Create dummy file for valid banners
        const validFile = new File([new Blob(['fake image content'], { type: 'image/png' })], 'dummy.png', { type: 'image/png' });
        
        // Add up to 3 banners
        while (results.addedIds.length + results.initialCount < 3) {
          const banner = await bannerGateway.addBanner(validFile);
          results.addedIds.push(banner.id);
          await new Promise(r => setTimeout(r, 1000));
        }

        // Now we should have 3 banners. Attempt fourth.
        try {
          await bannerGateway.addBanner(validFile);
        } catch (e: any) {
          if (e.status === 409 || (e.response && e.response.status === 409) || e.message.includes('Maximum')) {
            results.conflictRejected = true;
          }
        }

        await new Promise(r => setTimeout(r, 1000));

        // Test invalid file (oversized or bad type)
        // Let's create an invalid file (not image type)
        const invalidFile = new File([new Blob(['fake pdf content'], { type: 'application/pdf' })], 'dummy.pdf', { type: 'application/pdf' });
        try {
          // It might be rejected by client or server. If client rejects, we bypass client and test server
          await bannerGateway.addBanner(invalidFile);
        } catch (e: any) {
          results.invalidFileRejected = true;
        }

        await new Promise(r => setTimeout(r, 1000));

        // Cleanup what we added
        for (const id of results.addedIds) {
          await bannerGateway.deleteBanner(id);
          await new Promise(r => setTimeout(r, 1000));
        }

        const final = await bannerGateway.listBanners();
        results.finalCount = final.length;

      } catch (e: any) {
        throw new Error(e.message || e.toString());
      }

      return results;
    });

    expect(result.conflictRejected).toBe(true);
    expect(result.invalidFileRejected).toBe(true);
    expect(result.finalCount).toBe(result.initialCount);
  });
});

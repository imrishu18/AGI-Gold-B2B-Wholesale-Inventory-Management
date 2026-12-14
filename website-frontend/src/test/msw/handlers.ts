import { http, HttpResponse } from 'msw';

export const handlers = [
  http.get('/api/v1/auth/me', ({ request }) => {
    const authHeader = request.headers.get('Authorization');
    if (authHeader !== 'Bearer fake-access-token') {
      return HttpResponse.json(
        { success: false, message: 'Authentication required' },
        { status: 401 }
      );
    }
    return HttpResponse.json({
      success: true,
      message: 'Current user retrieved successfully',
      data: {
        user: {
          id: 'admin-123',
          name: 'System Admin',
          email: 'admin@hardware.local',
          role: 'admin',
        },
      },
    });
  }),

  http.post('/api/v1/auth/refresh-token', () => {
    // In MSW tests, we simulate no valid refresh token by default to let the app log out
    return HttpResponse.json({ success: false, message: 'Invalid refresh token' }, { status: 401 });
  }),

  http.post('/api/v1/auth/admin/login', async ({ request }) => {
    const body = (await request.json()) as { loginId?: string; email?: string };

    if (body.loginId === 'wrong' || body.email === 'wrong') {
      return HttpResponse.json(
        {
          success: false,
          message: 'Invalid credentials',
        },
        { status: 401 }
      );
    }

    if (body.loginId === 'rate' || body.email === 'rate') {
      return HttpResponse.json(
        {
          success: false,
          message: 'Too many attempts',
        },
        { status: 429 }
      );
    }

    return HttpResponse.json({
      success: true,
      message: 'Admin login successful',
      data: {
        user: {
          id: 'admin-123',
          name: 'System Admin',
          email: 'admin@hardware.local',
          role: 'admin',
        },
        tokens: { accessToken: 'fake-access-token' },
      },
    });
  }),

  http.post('/api/v1/auth/logout', () => {
    return HttpResponse.json({
      success: true,
      message: 'Logout successful',
      data: {},
    });
  }),

  http.post('/api/v1/auth/forgot-password/send-otp', () => {
    return HttpResponse.json({
      success: true,
      message: 'Password reset code sent successfully',
      data: {},
    });
  }),

  http.post('/api/v1/auth/forgot-password/verify-otp', async ({ request }) => {
    const body = (await request.json()) as { otp?: string; email?: string };
    if (body.otp === '000000') {
      return HttpResponse.json({ success: false, message: 'Too many attempts' }, { status: 429 });
    }
    if (body.otp !== '123456') {
      return HttpResponse.json({ success: false, message: 'Invalid OTP' }, { status: 400 });
    }
    return HttpResponse.json({
      success: true,
      message: 'Password reset code verified',
      data: { resetToken: 'fake-reset-token-' + body.email },
    });
  }),

  http.post('/api/v1/auth/forgot-password/reset-password', async ({ request }) => {
    const body = (await request.json()) as { resetToken?: string };
    if (body.resetToken === 'expired-token') {
      return HttpResponse.json(
        { success: false, message: 'Reset token has expired' },
        { status: 400 }
      );
    }
    return HttpResponse.json({
      success: true,
      message: 'Password reset successful',
      data: {},
    });
  }),

  // Categories
  http.get('/api/v1/categories', () => {
    return HttpResponse.json({
      success: true,
      message: 'Categories retrieved successfully',
      data: {
        categories: [
          {
            _id: 'cat-1',
            name: 'Power Tools',
            image: { url: 'img1.png' },
            updatedAt: new Date().toISOString(),
          },
        ],
      },
    });
  }),
  http.post('/api/v1/categories', async ({ request }) => {
    const formData = await request.formData();
    const name = formData.get('name');
    if (name === 'Power Tools') {
      return HttpResponse.json({ success: false, message: 'Name already exists' }, { status: 409 });
    }
    return HttpResponse.json({
      success: true,
      message: 'Category created successfully',
      data: {
        category: {
          _id: `cat-${Date.now()}`,
          name,
          image: { url: 'img-new.png' },
          updatedAt: new Date().toISOString(),
        },
      },
    });
  }),
  http.put('/api/v1/categories/:id', async ({ request, params }) => {
    const formData = await request.formData();
    const name = formData.get('name');
    if (name === 'Power Tools') {
      return HttpResponse.json({ success: false, message: 'Name already exists' }, { status: 409 });
    }
    return HttpResponse.json({
      success: true,
      message: 'Category updated successfully',
      data: {
        category: {
          _id: params.id,
          name: name || 'Updated Category',
          image: { url: 'img-updated.png' },
          updatedAt: new Date().toISOString(),
        },
      },
    });
  }),
  http.delete('/api/v1/categories/:id', () => {
    return HttpResponse.json({
      success: true,
      message: 'Category deleted successfully',
      data: {},
    });
  }),

  // Products
  http.get('/api/v1/products', () => {
    return HttpResponse.json({
      success: true,
      message: 'Products retrieved successfully',
      data: {
        products: [
          {
            _id: 'prod-1',
            name: 'Heavy Duty Drill',
            categoryId: { _id: 'cat-1', name: 'Power Tools' },
            images: [{ url: 'prod1.png' }],
            quantity: 50,
            reservedQuantity: 0,
            availableQuantity: 50,
            pricingMode: 'direct',
            priceA: 150.0,
            priceB: 140.0,
            priceC: 130.0,
            updatedAt: new Date().toISOString(),
          },
        ],
      },
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  }),
  http.get('/api/v1/products/:id', ({ params }) => {
    return HttpResponse.json({
      success: true,
      message: 'Product retrieved successfully',
      data: {
        product: {
          _id: params.id,
          name: 'Heavy Duty Drill',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'prod1.png' }],
          quantity: 50,
          reservedQuantity: 0,
          availableQuantity: 50,
          pricingMode: 'direct',
          priceA: 150.0,
          priceB: 140.0,
          priceC: 130.0,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  }),
  http.post('/api/v1/products', async ({ request }) => {
    const formData = await request.formData();
    return HttpResponse.json({
      success: true,
      message: 'Product created successfully',
      data: {
        product: {
          _id: `prod-${Date.now()}`,
          name: formData.get('name'),
          categoryId: { _id: formData.get('categoryId'), name: 'Mock Cat' },
          images: [{ url: 'prod-new.png' }],
          quantity: Number(formData.get('quantity')),
          reservedQuantity: 0,
          availableQuantity: Number(formData.get('quantity')),
          pricingMode: formData.get('pricingMode'),
          priceA: Number(formData.get('priceA') || 0),
          updatedAt: new Date().toISOString(),
        },
      },
    });
  }),
  http.put('/api/v1/products/:id', async ({ request, params }) => {
    const formData = await request.formData();
    return HttpResponse.json({
      success: true,
      message: 'Product updated successfully',
      data: {
        product: {
          _id: params.id,
          name: formData.get('name') || 'Updated Product',
          categoryId: { _id: formData.get('categoryId'), name: 'Mock Cat' },
          images: [{ url: 'prod-updated.png' }],
          quantity: Number(formData.get('quantity')),
          reservedQuantity: 0,
          availableQuantity: Number(formData.get('quantity')),
          pricingMode: formData.get('pricingMode'),
          priceA: Number(formData.get('priceA') || 0),
          updatedAt: new Date().toISOString(),
        },
      },
    });
  }),
  http.delete('/api/v1/products/:id', () => {
    return HttpResponse.json({
      success: true,
      message: 'Product deleted successfully',
      data: {},
    });
  }),

  // Notifications
  http.get('/api/v1/admin/notifications/unread-count', () => {
    return HttpResponse.json({
      success: true,
      data: { count: 2 },
    });
  }),
  http.get('/api/v1/admin/notifications', () => {
    return HttpResponse.json({
      success: true,
      data: {
        notifications: [
          {
            _id: 'n1',
            title: 'New Order #123',
            message: 'Order placed by John',
            type: 'order',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
          {
            _id: 'n2',
            title: 'Payment Received',
            message: 'Payment for order #122',
            type: 'payment',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        ],
        pagination: { page: 1, limit: 20, total: 2, pages: 1 },
      },
    });
  }),
  http.patch('/api/v1/admin/notifications/:id/read', () => {
    return HttpResponse.json({
      success: true,
      data: { notification: { _id: 'n1', isRead: true } },
    });
  }),
  http.patch('/api/v1/admin/notifications/read-all', () => {
    return HttpResponse.json({ success: true, data: {} });
  }),
];

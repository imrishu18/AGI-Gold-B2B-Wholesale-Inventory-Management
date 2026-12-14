/* eslint-disable react-refresh/only-export-components */
import { createBrowserRouter, Navigate, Link, Outlet } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AdminShell } from '../components/layout/AdminShell';
import { PageHeader } from '../components/layout/PageHeader';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { useAuth } from '../auth/AuthProvider';
import { RecoveryProvider } from '../features/auth/recovery/RecoveryContext';
import { PageLoadingState } from '../components/feedback/FeedbackStates';

const Login = lazy(() => import('../features/auth/Login').then((m) => ({ default: m.Login })));
const ForgotPassword = lazy(() => import('../features/auth/recovery/ForgotPassword').then((m) => ({ default: m.ForgotPassword })));
const VerifyOtp = lazy(() => import('../features/auth/recovery/VerifyOtp').then((m) => ({ default: m.VerifyOtp })));
const ResetPassword = lazy(() => import('../features/auth/recovery/ResetPassword').then((m) => ({ default: m.ResetPassword })));
const BannersPage = lazy(() => import('../features/banners/BannersPage').then((m) => ({ default: m.BannersPage })));
const ProductsPage = lazy(() => import('../features/categories/ProductsPage').then((m) => ({ default: m.ProductsPage })));
const CustomersPage = lazy(() => import('../features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const OrdersPage = lazy(() => import('../features/orders/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const OrderDetail = lazy(() => import('../features/orders/OrderDetail').then((m) => ({ default: m.OrderDetail })));
const SalespersonsPage = lazy(() => import('../features/salespersons/SalespersonsPage').then((m) => ({ default: m.SalespersonsPage })));
const Preview = lazy(() => import('../pages/Preview').then((m) => ({ default: m.Preview })));

const NotFoundPlaceholder = () => (
  <div className="p-8">
    <PageHeader title="404 Not Found" description="The page you are looking for does not exist." />
    <Link to="/preview" className="text-primary underline inline-block">
      Go to Component Preview
    </Link>
  </div>
);

// Redirect authenticated users away from unauthenticated routes
const UnauthenticatedRoute = () => {
  const { status } = useAuth();
  if (status === 'authenticated') {
    return <Navigate to="/banners" replace />;
  }
  return <Outlet />;
};

const RecoveryLayout = () => {
  return (
    <RecoveryProvider>
      <Outlet />
    </RecoveryProvider>
  );
};

const SuspenseWrapper = ({ children }: { children: React.ReactNode }) => (
  <Suspense fallback={<PageLoadingState />}>{children}</Suspense>
);

export const router = createBrowserRouter([
  {
    element: <UnauthenticatedRoute />,
    children: [
      {
        path: '/login',
        element: <SuspenseWrapper><Login /></SuspenseWrapper>,
      },
      {
        path: '/forgot-password',
        element: <RecoveryLayout />,
        children: [
          { index: true, element: <SuspenseWrapper><ForgotPassword /></SuspenseWrapper> },
          { path: 'verify', element: <SuspenseWrapper><VerifyOtp /></SuspenseWrapper> },
          { path: 'reset', element: <SuspenseWrapper><ResetPassword /></SuspenseWrapper> },
        ],
      },
    ],
  },
  {
    path: '/',
    element: <ProtectedRoute />,
    children: [
      {
        path: '',
        element: <AdminShell />,
        children: [
          {
            index: true,
            element: <Navigate to="/banners" replace />,
          },
          {
            path: 'banners',
            element: <SuspenseWrapper><BannersPage /></SuspenseWrapper>,
          },
          {
            path: 'products',
            element: <SuspenseWrapper><ProductsPage /></SuspenseWrapper>,
          },
          {
            path: 'customers',
            element: <SuspenseWrapper><CustomersPage /></SuspenseWrapper>,
          },
          {
            path: 'orders',
            children: [
              { index: true, element: <SuspenseWrapper><OrdersPage /></SuspenseWrapper> },
              { path: ':orderId', element: <SuspenseWrapper><OrderDetail /></SuspenseWrapper> },
            ],
          },
          {
            path: 'salespersons',
            element: <SuspenseWrapper><SalespersonsPage /></SuspenseWrapper>,
          },
          {
            path: 'notifications',
            element: <Navigate to="/banners" replace />,
          },
        ],
      },
    ],
  },
  {
    path: '/preview',
    element: <SuspenseWrapper><Preview /></SuspenseWrapper>,
  },
  {
    path: '*',
    element: <NotFoundPlaceholder />,
  },
]);

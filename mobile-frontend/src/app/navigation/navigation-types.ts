import type { PlacedOrder } from "@/features/orders";

export type RootAppState =
  | "BOOTSTRAPPING"
  | "UNAUTHENTICATED"
  | "AUTHENTICATED_CUSTOMER"
  | "AUTHENTICATED_SALESPERSON_ACTIVE"
  | "SALESPERSON_PENDING_INFORMATION"
  | "SALESPERSON_BLOCKED"
  | "SESSION_EXPIRED"
  | "FATAL_STARTUP_ERROR";

export type AuthStackParamList = {
  Splash: undefined;
  RoleSelection: undefined;
  CustomerLogin: undefined;
  CustomerSignup: undefined;
  SalespersonLogin: undefined;
  SalespersonSignup: undefined;
  ForgotPassword: { role: "customer" | "salesperson" };
  OtpVerification: { role: "customer" | "salesperson"; email: string };
  ResetPassword: { role: "customer" | "salesperson"; resetToken: string };
};

export type MainTabParamList = {
  Home: undefined;
  Products: { categoryId?: string; focusSearchToken?: number } | undefined;
  Cart: undefined;
  Orders: undefined;
  Profile: undefined;
};

export type ModalParamList = {
  CustomerSelection: undefined;
  LogoutConfirmation: undefined;
};

export type RootStackParamList = {
  Bootstrap: undefined;
  Auth: undefined;
  MainTabs: undefined;
  ProductDetail: { productId: string };
  OrderDetail: { orderId: string };
  OrderSuccess: { order: PlacedOrder };
  Notifications: undefined;
  EditCustomerProfile: undefined;
  SalespersonPendingInformation: undefined;
  SalespersonBlocked: undefined;
  SessionExpired: undefined;
  FatalStartupError: { message: string };
} & ModalParamList;

export const mainTabs = ["Home", "Products", "Cart", "Orders", "Profile"] as const;

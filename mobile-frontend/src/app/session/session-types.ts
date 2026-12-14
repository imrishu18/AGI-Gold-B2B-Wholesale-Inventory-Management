export const USER_ROLES = {
  admin: "admin",
  customer: "customer",
  salesperson: "salesperson",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const SALESPERSON_ACCOUNT_STATUSES = {
  pending: "pending",
  active: "active",
  blocked: "blocked",
} as const;

export type SalespersonAccountStatus =
  (typeof SALESPERSON_ACCOUNT_STATUSES)[keyof typeof SALESPERSON_ACCOUNT_STATUSES];

export type CustomerAccount = {
  role: "customer";
  isActive: boolean;
};

export type SalespersonAccount = {
  role: "salesperson";
  isActive: boolean;
  status: SalespersonAccountStatus;
};

export type UnsupportedAccount = {
  role: "admin";
  isActive?: boolean;
};

export type AuthenticatedAccount = CustomerAccount | SalespersonAccount;

export type AuthenticatedUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
} & (AuthenticatedAccount | UnsupportedAccount);

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
};

export type SessionStatus =
  | "BOOTSTRAPPING"
  | "UNAUTHENTICATED"
  | "AUTHENTICATED_CUSTOMER"
  | "AUTHENTICATED_SALESPERSON_ACTIVE"
  | "SALESPERSON_PENDING_INFORMATION"
  | "SALESPERSON_BLOCKED"
  | "SESSION_EXPIRED"
  | "FATAL_STARTUP_ERROR";

export type SessionState =
  | { status: "BOOTSTRAPPING"; user: null; isRefreshing: boolean; message?: string }
  | { status: "UNAUTHENTICATED"; user: null; isRefreshing: boolean; message?: string }
  | { status: "AUTHENTICATED_CUSTOMER"; user: AuthenticatedUser & CustomerAccount; isRefreshing: boolean }
  | { status: "AUTHENTICATED_SALESPERSON_ACTIVE"; user: AuthenticatedUser & SalespersonAccount & { status: "active" }; isRefreshing: boolean }
  | { status: "SALESPERSON_PENDING_INFORMATION"; user: (AuthenticatedUser & SalespersonAccount & { status: "pending" }) | null; isRefreshing: boolean; message?: string }
  | { status: "SALESPERSON_BLOCKED"; user: (AuthenticatedUser & SalespersonAccount & { status: "blocked" }) | null; isRefreshing: boolean; message?: string }
  | { status: "SESSION_EXPIRED"; user: null; isRefreshing: boolean; message?: string }
  | { status: "FATAL_STARTUP_ERROR"; user: null; isRefreshing: boolean; message: string };

export type SessionRestoreResult = {
  user: AuthenticatedUser;
  tokens: TokenPair;
};

export type RefreshFailureDisposition = "expired" | "blocked" | "pending" | "fatal";

export type RefreshFailure = {
  disposition: RefreshFailureDisposition;
  message?: string;
};

export type SessionListener = (state: SessionState) => void;

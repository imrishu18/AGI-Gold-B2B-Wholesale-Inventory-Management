import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { signupSalesperson } from "../api";
import type { SalespersonSignupInput, SalespersonSignupResult } from "../api/salesperson-signup-api";
import { SalespersonSignupScreen } from "./salesperson-signup-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, signupSalesperson: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedSignupSalesperson = signupSalesperson as jest.MockedFunction<typeof signupSalesperson>;

type SignupRender = Awaited<ReturnType<typeof renderSignup>>;

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </ThemeProvider>
  );
}

function successfulSignup(): SalespersonSignupResult {
  return {
    user: {
      id: "salesperson-1",
      name: "Rakesh Sharma",
      email: "sales@example.test",
      phone: "9876543210",
      role: "salesperson",
      status: "pending",
      isActive: true,
    },
  };
}

function normalizedError(kind: NormalizedError["kind"], fieldErrors: NormalizedError["fieldErrors"] = [], message = "Request failed"): NormalizedError {
  return { kind, message, fieldErrors, retryable: false };
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
}

function createNavigation() {
  return {
    navigate: jest.fn(),
    reset: jest.fn(),
    goBack: jest.fn(),
    canGoBack: jest.fn(() => false),
    setOptions: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
  };
}

function createSessionMock(): SessionContextValue {
  return {
    state: { status: "UNAUTHENTICATED", user: null, isRefreshing: false },
    apiClient: {} as ApiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "access-token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => null),
  };
}

async function renderSignup() {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedSignupSalesperson.mockResolvedValue(successfulSignup());

  const screen = await render(
    <TestProviders>
      <SalespersonSignupScreen navigation={navigation as never} route={{ key: "SalespersonSignup", name: "SalespersonSignup" } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function fillValidSignup(screen: SignupRender) {
  await fireEvent.changeText(screen.getByLabelText("Name"), " Rakesh Sharma ");
  await fireEvent.changeText(screen.getByLabelText("Phone"), "9876543210");
  await fireEvent.changeText(screen.getByLabelText("Email"), " SALES@Example.Test ");
  await fireEvent.changeText(screen.getByLabelText("Password"), "password123");
  await fireEvent.changeText(screen.getByLabelText("Confirm Password"), "password123");
}

async function submitValidSignup(screen: SignupRender) {
  await fillValidSignup(screen);
  await fireEvent.press(screen.getByLabelText("Create Account"));
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("SalespersonSignupScreen", () => {
  it("renders approved fields, helper copy and important accessibility labels", async () => {
    const screen = await renderSignup();

    expect(screen.getByLabelText("AGI GOLD")).toBeTruthy();
    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.getByLabelText("Phone")).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByLabelText("Confirm Password")).toBeTruthy();
    expect(screen.getByText("Personal information")).toBeTruthy();
    expect(screen.getByText("Account security")).toBeTruthy();
    expect(screen.getByLabelText("Show password")).toBeTruthy();
    expect(screen.getByLabelText("Show confirm password")).toBeTruthy();
    expect(screen.getByLabelText("Create Account")).toBeTruthy();
    expect(screen.getByText("Already registered?")).toBeTruthy();
    expect(screen.getByLabelText("Sign in")).toBeTruthy();
    expect(screen.getByLabelText("Back to role selection")).toBeTruthy();
    expect(screen.getByText("Salesperson access works only after admin approval.")).toBeTruthy();
    expect(screen.getByText("Your account request will be reviewed by an admin before login access is enabled.")).toBeTruthy();
  });

  it("omits prohibited customer, payment, document and admin fields", async () => {
    const screen = await renderSignup();

    expect(screen.queryByLabelText("PAN/GST Number")).toBeNull();
    expect(screen.queryByLabelText("Address")).toBeNull();
    expect(screen.queryByLabelText("Customer category")).toBeNull();
    expect(screen.queryByLabelText("Customer/shop selection")).toBeNull();
    expect(screen.queryByLabelText("Profile picture")).toBeNull();
    expect(screen.queryByLabelText("Documents")).toBeNull();
    expect(screen.queryByLabelText("Payment information")).toBeNull();
    expect(screen.queryByLabelText("Admin approval")).toBeNull();
  });

  it("returns to salesperson login or role selection", async () => {
    const screen = await renderSignup();

    await fireEvent.press(screen.getByLabelText("Sign in"));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("SalespersonLogin");

    await fireEvent.press(screen.getByLabelText("Back to role selection"));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("RoleSelection");
  });

  it("validates required fields", async () => {
    const screen = await renderSignup();

    await fireEvent.press(screen.getByLabelText("Create Account"));

    expect(await screen.findByText("Name must be 2 to 100 characters.")).toBeTruthy();
    expect(screen.getByText("Phone must be 7 to 20 characters.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
    expect(screen.getByText("Confirm password is required.")).toBeTruthy();
    expect(mockedSignupSalesperson).not.toHaveBeenCalled();
  });

  it("validates invalid email, phone, password and password mismatch", async () => {
    const screen = await renderSignup();

    await fireEvent.changeText(screen.getByLabelText("Name"), "Sales");
    await fireEvent.changeText(screen.getByLabelText("Phone"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Email"), "bad-email@");
    await fireEvent.changeText(screen.getByLabelText("Password"), "short");
    await fireEvent.changeText(screen.getByLabelText("Confirm Password"), "different-password");
    await fireEvent.press(screen.getByLabelText("Create Account"));

    expect(await screen.findByText("Phone must be 7 to 20 characters.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
    expect(screen.getByText("Passwords must match.")).toBeTruthy();
    expect(mockedSignupSalesperson).not.toHaveBeenCalled();
  });

  it("toggles password visibility controls", async () => {
    const screen = await renderSignup();

    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    expect(screen.getByLabelText("Confirm Password").props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByLabelText("Show password"));
    await waitFor(() => expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false));

    await fireEvent.press(screen.getByLabelText("Show confirm password"));
    await waitFor(() => expect(screen.getByLabelText("Confirm Password").props.secureTextEntry).toBe(false));
  });

  it("submits only the normalized backend salesperson-signup payload", async () => {
    const screen = await renderSignup();

    await submitValidSignup(screen);

    await waitFor(() => expect(mockedSignupSalesperson).toHaveBeenCalledWith(screen.session.apiClient, {
      name: "Rakesh Sharma",
      phone: "9876543210",
      email: "sales@example.test",
      password: "password123",
    } satisfies SalespersonSignupInput));
  });

  it("enters pending state without establishing an authenticated session or protected refresh", async () => {
    const screen = await renderSignup();

    await submitValidSignup(screen);

    await waitFor(() => expect(screen.session.enterSalespersonPending).toHaveBeenCalledWith(
      "Your salesperson account request has been submitted. You can login after admin approval.",
    ));
    expect(screen.session.establishSession).not.toHaveBeenCalled();
    expect(screen.session.refreshAccessToken).not.toHaveBeenCalled();
    expect(screen.session.getAccessToken).not.toHaveBeenCalled();
    expect(screen.navigation.reset).not.toHaveBeenCalledWith(expect.objectContaining({ routes: [{ name: "MainTabs" }] }));
  });

  it("maps backend validation errors to fields and preserves form input", async () => {
    const screen = await renderSignup();
    mockedSignupSalesperson.mockRejectedValue(normalizedError("validation", [{ path: "body.email", message: "Email is already invalid" }]));

    await submitValidSignup(screen);

    expect(await screen.findByText("Email is already invalid")).toBeTruthy();
    expect(screen.getByText("Request failed")).toBeTruthy();
    expect(screen.getByLabelText("Email").props.value).toBe(" SALES@Example.Test ");
    expect(screen.session.establishSession).not.toHaveBeenCalled();
    expect(screen.session.enterSalespersonPending).not.toHaveBeenCalled();
  });

  it("handles conflict, rate-limit, network, timeout, server and malformed-response errors safely", async () => {
    const cases: [NormalizedError["kind"], string][] = [
      ["conflict", "A salesperson with this phone or email already exists."],
      ["rate_limit", "Too many attempts. Please try again later."],
      ["network", "Network error. Check your connection and try again."],
      ["timeout", "The request timed out. Please try again."],
      ["server", "Signup is temporarily unavailable. Please try again later."],
      ["unknown", "We could not create your account. Please try again."],
    ];

    for (const [kind, message] of cases) {
      const screen = await renderSignup();
      mockedSignupSalesperson.mockRejectedValue(normalizedError(kind));

      await submitValidSignup(screen);

      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.session.establishSession).not.toHaveBeenCalled();
      expect(screen.session.enterSalespersonPending).not.toHaveBeenCalled();
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("prevents duplicate signup requests", async () => {
    const request = deferred<SalespersonSignupResult>();
    const screen = await renderSignup();
    mockedSignupSalesperson.mockReturnValue(request.promise);

    await fillValidSignup(screen);
    const signupButton = screen.getByLabelText("Create Account");

    await act(async () => {
      const firstSubmit = signupButton.props.onClick?.();
      const secondSubmit = signupButton.props.onClick?.();

      expect(mockedSignupSalesperson).toHaveBeenCalledTimes(1);

      request.resolve(successfulSignup());
      await request.promise;
      await firstSubmit;
      await secondSubmit;
    });

    await waitFor(() => expect(screen.session.enterSalespersonPending).toHaveBeenCalledTimes(1));
    expect(screen.session.establishSession).not.toHaveBeenCalled();
  });
});

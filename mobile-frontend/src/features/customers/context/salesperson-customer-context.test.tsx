import { act, render } from "@testing-library/react-native";
import { useEffect } from "react";

import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";

import { SalespersonCustomerProvider, useSalespersonCustomer, type SalespersonCustomerContextValue } from "./salesperson-customer-context";
import type { SelectableCustomer } from "../api/customer-search-api";

jest.mock("@/app/session", () => ({ useSession: jest.fn() }));

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const customer: SelectableCustomer & { phone?: string; email?: string } = {
  id: "customer-1",
  displayName: "Bharat Traders",
  category: "B",
  phone: "9999999999",
  email: "owner@example.test",
};

function session(status: SessionContextValue["state"]["status"], userId = "sales-1"): SessionContextValue {
  const base = {
    apiClient: {} as ApiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => null),
  };

  if (status === "AUTHENTICATED_CUSTOMER") {
    return { ...base, state: { status, user: { id: userId, role: "customer", isActive: true, name: "Customer" }, isRefreshing: false } };
  }
  if (status === "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return { ...base, state: { status, user: { id: userId, role: "salesperson", isActive: true, status: "active", name: "Sales" }, isRefreshing: false } };
  }
  if (status === "SALESPERSON_PENDING_INFORMATION") {
    return { ...base, state: { status, user: { id: userId, role: "salesperson", isActive: false, status: "pending", name: "Sales" }, isRefreshing: false } };
  }
  if (status === "SALESPERSON_BLOCKED") {
    return { ...base, state: { status, user: { id: userId, role: "salesperson", isActive: false, status: "blocked", name: "Sales" }, isRefreshing: false } };
  }
  if (status === "SESSION_EXPIRED") {
    return { ...base, state: { status, user: null, isRefreshing: false } };
  }
  return { ...base, state: { status: "UNAUTHENTICATED", user: null, isRefreshing: false } };
}
function Harness({ onValue }: { onValue: (value: SalespersonCustomerContextValue) => void }) {
  const value = useSalespersonCustomer();
  useEffect(() => onValue(value), [onValue, value]);
  return null;
}

async function renderContext(currentSession: SessionContextValue, onValue = jest.fn()) {
  mockedUseSession.mockReturnValue(currentSession);
  const view = await render(
    <SalespersonCustomerProvider>
      <Harness onValue={onValue} />
    </SalespersonCustomerProvider>,
  );
  return { view, onValue };
}

function latest(onValue: jest.Mock): SalespersonCustomerContextValue {
  return onValue.mock.calls.at(-1)![0] as SalespersonCustomerContextValue;
}

describe("SalespersonCustomerProvider", () => {
  beforeEach(() => jest.clearAllMocks());

  it("starts with no selected customer", async () => {
    const { view, onValue } = await renderContext(session("AUTHENTICATED_SALESPERSON_ACTIVE"));
    expect(latest(onValue).selectedCustomer).toBeNull();
    await view.unmount();
  });

  it("lets active salespersons select, switch, and clear approved customer fields", async () => {
    const { view, onValue } = await renderContext(session("AUTHENTICATED_SALESPERSON_ACTIVE"));
    await act(async () => latest(onValue).selectCustomer(customer));
    expect(latest(onValue).selectedCustomer).toEqual({ id: "customer-1", displayName: "Bharat Traders", customerCode: null, category: "B", city: null });
    expect("phone" in latest(onValue).selectedCustomer!).toBe(false);

    await act(async () => latest(onValue).selectCustomer({ id: "customer-2", displayName: "City Hardware", category: "A" }));
    expect(latest(onValue).selectedCustomer?.displayName).toBe("City Hardware");

    await act(async () => latest(onValue).clearSelectedCustomer());
    expect(latest(onValue).selectedCustomer).toBeNull();
    await view.unmount();
  });

  it.each([
    ["customer", session("AUTHENTICATED_CUSTOMER", "customer-1")],
    ["unauthenticated", session("UNAUTHENTICATED")],
    ["pending salesperson", session("SALESPERSON_PENDING_INFORMATION")],
    ["blocked salesperson", session("SALESPERSON_BLOCKED")],
    ["expired session", session("SESSION_EXPIRED")],
  ])("does not expose selection for %s sessions", async (_name, currentSession) => {
    const { view, onValue } = await renderContext(currentSession);
    await act(async () => latest(onValue).selectCustomer(customer));
    expect(latest(onValue).selectedCustomer).toBeNull();
    await view.unmount();
  });

  it("clears malformed selections instead of retaining incomplete customer state", async () => {
    const { view, onValue } = await renderContext(session("AUTHENTICATED_SALESPERSON_ACTIVE"));
    await act(async () => latest(onValue).selectCustomer(customer));
    expect(latest(onValue).selectedCustomer?.id).toBe("customer-1");

    await act(async () => latest(onValue).selectCustomer({ id: "   ", displayName: "Missing ID", category: "A" }));
    expect(latest(onValue).selectedCustomer).toBeNull();

    await act(async () => latest(onValue).selectCustomer({ id: "customer-2", displayName: "   ", category: "A" }));
    expect(latest(onValue).selectedCustomer).toBeNull();
    await view.unmount();
  });

  it("clears by exposure on logout, expiry, user change, and role/status change without cross-user leakage", async () => {
    const onValue = jest.fn();
    const { view } = await renderContext(session("AUTHENTICATED_SALESPERSON_ACTIVE", "sales-1"), onValue);
    await act(async () => latest(onValue).selectCustomer(customer));
    expect(latest(onValue).selectedCustomer?.id).toBe("customer-1");

    mockedUseSession.mockReturnValue(session("AUTHENTICATED_SALESPERSON_ACTIVE", "sales-2"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();

    mockedUseSession.mockReturnValue(session("AUTHENTICATED_CUSTOMER", "customer-1"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();

    mockedUseSession.mockReturnValue(session("UNAUTHENTICATED"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();

    mockedUseSession.mockReturnValue(session("SESSION_EXPIRED"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();

    mockedUseSession.mockReturnValue(session("SALESPERSON_PENDING_INFORMATION", "sales-1"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();

    mockedUseSession.mockReturnValue(session("SALESPERSON_BLOCKED", "sales-1"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();

    mockedUseSession.mockReturnValue(session("AUTHENTICATED_SALESPERSON_ACTIVE", "sales-1"));
    await view.rerender(<SalespersonCustomerProvider><Harness onValue={onValue} /></SalespersonCustomerProvider>);
    expect(latest(onValue).selectedCustomer).toBeNull();
    await view.unmount();
  });
});
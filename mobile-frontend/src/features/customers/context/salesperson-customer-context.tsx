import { createContext, PropsWithChildren, useCallback, useContext, useMemo, useState } from "react";

import { useSession, type SessionContextValue } from "@/app/session";

import type { SelectableCustomer } from "../api/customer-search-api";

export type SalespersonCustomerContextValue = {
  selectedCustomer: SelectableCustomer | null;
  selectCustomer: (customer: SelectableCustomer) => void;
  clearSelectedCustomer: () => void;
};

type SelectionRecord = {
  ownerUserId: string;
  ownerSessionState: SessionContextValue["state"];
  customer: SelectableCustomer;
};

const SalespersonCustomerContext = createContext<SalespersonCustomerContextValue | null>(null);

function approvedCustomer(customer: SelectableCustomer): SelectableCustomer {
  const id = customer.id.trim();
  const displayName = customer.displayName.trim();
  return {
    id,
    displayName,
    customerCode: customer.customerCode ?? null,
    category: customer.category ?? null,
    city: customer.city ?? null,
  };
}

function isCompleteCustomer(customer: SelectableCustomer): boolean {
  return customer.id.trim().length > 0 && customer.displayName.trim().length > 0;
}

export function SalespersonCustomerProvider({ children }: PropsWithChildren) {
  const session = useSession();
  const [record, setRecord] = useState<SelectionRecord | null>(null);
  const activeSalesperson = session.state.status === "AUTHENTICATED_SALESPERSON_ACTIVE" ? session.state.user : null;
  const selectedCustomer = activeSalesperson && record?.ownerUserId === activeSalesperson.id && record.ownerSessionState === session.state ? record.customer : null;

  const selectCustomer = useCallback((customer: SelectableCustomer) => {
    if (session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") return;
    if (!isCompleteCustomer(customer)) {
      setRecord(null);
      return;
    }
    setRecord({ ownerUserId: session.state.user.id, ownerSessionState: session.state, customer: approvedCustomer(customer) });
  }, [session.state]);

  const clearSelectedCustomer = useCallback(() => {
    setRecord(null);
  }, []);

  const value = useMemo<SalespersonCustomerContextValue>(() => ({
    selectedCustomer,
    selectCustomer,
    clearSelectedCustomer,
  }), [clearSelectedCustomer, selectCustomer, selectedCustomer]);

  return <SalespersonCustomerContext.Provider value={value}>{children}</SalespersonCustomerContext.Provider>;
}

export function useSalespersonCustomer(): SalespersonCustomerContextValue {
  const value = useContext(SalespersonCustomerContext);
  if (!value) throw new Error("useSalespersonCustomer must be used within SalespersonCustomerProvider");
  return value;
}
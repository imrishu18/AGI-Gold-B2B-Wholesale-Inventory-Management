import { focusManager } from "@tanstack/react-query";
import { AppState, AppStateStatus } from "react-native";
import { createContext, PropsWithChildren, useContext, useEffect, useState } from "react";

const AppLifecycleContext = createContext<AppStateStatus>(AppState.currentState);

const setQueryFocus = (status: AppStateStatus): void => {
  focusManager.setFocused(status === "active");
};

export function AppLifecycleProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    setQueryFocus(AppState.currentState);
    const subscription = AppState.addEventListener("change", (nextStatus) => {
      setStatus(nextStatus);
      setQueryFocus(nextStatus);
    });
    return () => subscription.remove();
  }, []);

  return <AppLifecycleContext.Provider value={status}>{children}</AppLifecycleContext.Provider>;
}

export function useAppLifecycleStatus(): AppStateStatus {
  return useContext(AppLifecycleContext);
}
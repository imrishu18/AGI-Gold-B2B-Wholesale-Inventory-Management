import NetInfo, { NetInfoState } from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from "react";

export type ConnectivitySnapshot = {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
  isInternetReachableKnown: boolean;
  isOffline: boolean;
  isLoading: boolean;
};

const initialConnectivity: ConnectivitySnapshot = {
  isConnected: null,
  isInternetReachable: null,
  isInternetReachableKnown: false,
  isOffline: false,
  isLoading: true,
};

const ConnectivityContext = createContext<ConnectivitySnapshot>(initialConnectivity);

export type ConnectivityProviderProps = PropsWithChildren<{
  initialState?: ConnectivitySnapshot;
}>;

export function mapNetInfoState(state: NetInfoState, isLoading = false): ConnectivitySnapshot {
  const isInternetReachableKnown = state.isInternetReachable !== null;
  const isOffline = isInternetReachableKnown
    ? state.isConnected === false || state.isInternetReachable === false
    : false;

  return {
    isConnected: state.isConnected,
    isInternetReachable: state.isInternetReachable,
    isInternetReachableKnown,
    isOffline,
    isLoading,
  };
}

export function ConnectivityProvider({ children, initialState }: ConnectivityProviderProps) {
  const [snapshot, setSnapshot] = useState<ConnectivitySnapshot>(initialState ?? initialConnectivity);

  useEffect(() => {
    let mounted = true;

    NetInfo.fetch().then((state) => {
      if (!mounted || initialState) return;
      const next = mapNetInfoState(state, false);
      setSnapshot(next);
      if (next.isInternetReachableKnown) onlineManager.setOnline(!next.isOffline);
    });

    const unsubscribe = NetInfo.addEventListener((state) => {
      if (initialState) return;
      const next = mapNetInfoState(state, false);
      setSnapshot(next);
      if (next.isInternetReachableKnown) onlineManager.setOnline(!next.isOffline);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [initialState]);

  const value = useMemo(() => snapshot, [snapshot]);

  return <ConnectivityContext.Provider value={value}>{children}</ConnectivityContext.Provider>;
}

export function useConnectivity(): ConnectivitySnapshot {
  return useContext(ConnectivityContext);
}
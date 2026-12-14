import { QueryClientProvider } from "@tanstack/react-query";
import { PropsWithChildren, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

import { AppErrorBoundary } from "../error-boundary/app-error-boundary";
import { ThemeProvider } from "../../shared/theme";
import { AppLifecycleProvider } from "./app-lifecycle-provider";
import { ConnectivityProvider, ConnectivityProviderProps } from "./connectivity-provider";
import { createAppQueryClient } from "./query-client";

type AppProvidersProps = PropsWithChildren<{
  connectivityInitialState?: ConnectivityProviderProps["initialState"];
}>;

export function AppProviders({ children, connectivityInitialState }: AppProvidersProps) {
  const [queryClient] = useState(createAppQueryClient);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <SafeAreaProvider>
          <AppErrorBoundary>
            <ConnectivityProvider initialState={connectivityInitialState}>
              <QueryClientProvider client={queryClient}>
                <AppLifecycleProvider>
                  {children}
                  <Toast />
                </AppLifecycleProvider>
              </QueryClientProvider>
            </ConnectivityProvider>
          </AppErrorBoundary>
        </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
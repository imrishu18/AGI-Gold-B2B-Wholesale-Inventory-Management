import { render, RenderOptions } from "@testing-library/react-native";
import { PropsWithChildren, ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConnectivityProvider, ConnectivitySnapshot } from "../../app/providers";
import { ThemeProvider } from "../../shared/theme";

type Options = Omit<RenderOptions, "wrapper"> & {
  connectivity?: ConnectivitySnapshot;
};

const defaultConnectivity: ConnectivitySnapshot = {
  isConnected: true,
  isInternetReachable: true,
  isInternetReachableKnown: true,
  isOffline: false,
  isLoading: false,
};

function TestProviders({ children, connectivity = defaultConnectivity }: PropsWithChildren<{ connectivity?: ConnectivitySnapshot }>) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <ConnectivityProvider initialState={connectivity}>{children}</ConnectivityProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

export function renderWithProviders(ui: ReactElement, options: Options = {}) {
  const { connectivity, ...renderOptions } = options;

  return render(ui, {
    wrapper: ({ children }) => <TestProviders connectivity={connectivity}>{children}</TestProviders>,
    ...renderOptions,
  });
}
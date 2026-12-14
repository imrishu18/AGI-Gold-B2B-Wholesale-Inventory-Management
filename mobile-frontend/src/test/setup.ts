import React from "react";
import "react-native-gesture-handler/jestSetup";

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(() =>
      Promise.resolve({
        isConnected: true,
        isInternetReachable: true,
        type: "wifi",
        details: null,
      }),
    ),
    addEventListener: jest.fn(() => jest.fn()),
  },
}));

const mockReact = React;
const mockSafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const mockSafeAreaFrame = { x: 0, y: 0, width: 390, height: 844 };

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaInsetsContext: mockReact.createContext(mockSafeAreaInsets),
  SafeAreaFrameContext: mockReact.createContext(mockSafeAreaFrame),
  initialWindowMetrics: { frame: mockSafeAreaFrame, insets: mockSafeAreaInsets },
  useSafeAreaFrame: () => mockSafeAreaFrame,
  useSafeAreaInsets: () => mockSafeAreaInsets,
}));
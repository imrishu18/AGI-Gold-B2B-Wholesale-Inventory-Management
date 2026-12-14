import { NetInfoState } from "@react-native-community/netinfo";

import { renderWithProviders } from "../../test/helpers/render";
import { AppOfflineBanner } from "../../shared/components";
import { mapNetInfoState } from "./connectivity-provider";

const netInfo = (isConnected: boolean | null, isInternetReachable: boolean | null): NetInfoState =>
  ({ isConnected, isInternetReachable, type: "unknown", details: null }) as NetInfoState;

describe("connectivity foundation", () => {
  it("does not treat unknown reachability as offline", () => {
    const snapshot = mapNetInfoState(netInfo(null, null), true);

    expect(snapshot.isLoading).toBe(true);
    expect(snapshot.isInternetReachableKnown).toBe(false);
    expect(snapshot.isOffline).toBe(false);
  });

  it("maps offline and online states", () => {
    expect(mapNetInfoState(netInfo(false, false)).isOffline).toBe(true);
    expect(mapNetInfoState(netInfo(true, true)).isOffline).toBe(false);
  });

  it("renders the reusable offline banner when offline", async () => {
    const { getByText } = await renderWithProviders(<AppOfflineBanner />, {
      connectivity: {
        isConnected: false,
        isInternetReachable: false,
        isInternetReachableKnown: true,
        isOffline: true,
        isLoading: false,
      },
    });

    expect(getByText(/You are offline/)).toBeTruthy();
  });
});
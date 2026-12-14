import { render } from "@testing-library/react-native";

import { AppText } from "../../shared/components";
import { AppProviders } from "./app-providers";

describe("AppProviders", () => {
  it("composes root providers around children", async () => {
    const { getByText } = await render(
      <AppProviders>
        <AppText>Provider smoke test</AppText>
      </AppProviders>,
    );

    expect(getByText("Provider smoke test")).toBeTruthy();
  });
});
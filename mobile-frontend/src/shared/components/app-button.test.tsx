import { fireEvent } from "@testing-library/react-native";

import { renderWithProviders } from "../../test/helpers/render";
import { AppButton } from "./app-button";

describe("AppButton", () => {
  it("prevents presses while disabled", async () => {
    const onPress = jest.fn();
    const { getByRole } = await renderWithProviders(<AppButton label="Save" disabled onPress={onPress} />);

    fireEvent.press(getByRole("button", { name: "Save" }));

    expect(onPress).not.toHaveBeenCalled();
  });

  it("prevents repeated presses while loading", async () => {
    const onPress = jest.fn();
    const { getByRole, getByTestId } = await renderWithProviders(<AppButton label="Save" loading onPress={onPress} />);

    fireEvent.press(getByRole("button", { name: "Save" }));

    expect(getByTestId("app-button-loader")).toBeTruthy();
    expect(onPress).not.toHaveBeenCalled();
  });
});
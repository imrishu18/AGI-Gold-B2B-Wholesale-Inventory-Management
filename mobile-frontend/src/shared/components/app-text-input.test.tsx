import { renderWithProviders } from "../../test/helpers/render";
import { AppTextInput } from "./app-text-input";

describe("AppTextInput", () => {
  it("exposes label accessibility and validation text", async () => {
    const { getByLabelText, getByRole, getByText } = await renderWithProviders(
      <AppTextInput label="Shop name" errorText="Shop name is required" value="" />,
    );

    expect(getByLabelText("Shop name")).toBeTruthy();
    expect(getByText("Shop name")).toBeTruthy();
    expect(getByRole("alert")).toBeTruthy();
  });
});
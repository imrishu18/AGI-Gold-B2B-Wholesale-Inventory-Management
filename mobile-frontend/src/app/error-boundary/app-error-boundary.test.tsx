import { fireEvent } from "@testing-library/react-native";

import { renderWithProviders } from "../../test/helpers/render";
import { AppErrorBoundary } from "./app-error-boundary";

let consoleError: jest.SpyInstance;

function BrokenComponent(): never {
  throw new Error("Sensitive stack details");
}

beforeEach(() => {
  consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
});

describe("AppErrorBoundary", () => {
  it("shows a safe fallback and retry action", async () => {
    const { getByRole, getByText, queryByText } = await renderWithProviders(
      <AppErrorBoundary>
        <BrokenComponent />
      </AppErrorBoundary>,
    );

    expect(getByText("AGI GOLD could not continue")).toBeTruthy();
    expect(queryByText("Sensitive stack details")).toBeNull();

    fireEvent.press(getByRole("button", { name: "Reload screen" }));
  });
});

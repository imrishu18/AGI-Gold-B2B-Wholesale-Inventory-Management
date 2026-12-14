import { render } from "@testing-library/react-native";

import { validateEnv } from "../../shared/constants/env";
import { AppBootstrap, resolveBootstrapState } from "./app-bootstrap";

describe("AppBootstrap", () => {
  it("keeps startup state explicit for invalid env", () => {
    const result = resolveBootstrapState(validateEnv({}));

    expect(result).toEqual({ state: "FATAL_STARTUP_ERROR", fatalMessage: "API base URL is not configured." });
  });

  it("renders controlled fatal startup when env is missing", async () => {
    const { getByText } = await render(<AppBootstrap />);

    expect(getByText("AGI GOLD cannot start")).toBeTruthy();
  });
});

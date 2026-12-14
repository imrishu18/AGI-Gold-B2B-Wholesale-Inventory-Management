import { Linking } from "react-native";

import { openExternalUrlSafely, validateExternalUrl } from "./secure-external-url";

describe("secure external URL opening", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it("rejects missing, malformed, insecure, and credentialed URLs before Linking", async () => {
    const canOpenURL = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);

    expect(validateExternalUrl(null)).toEqual({ ok: false, message: "Invoice link is unavailable." });
    expect(validateExternalUrl("not a url")).toEqual({ ok: false, message: "Invoice link is invalid." });
    expect(validateExternalUrl("http://example.test/invoice.pdf")).toEqual({ ok: false, message: "Invoice link must use HTTPS." });
    expect(validateExternalUrl("https://user:pass@example.test/invoice.pdf")).toEqual({ ok: false, message: "Invoice link is invalid." });
    expect(await openExternalUrlSafely("not a url")).toEqual({ ok: false, message: "Invoice link is invalid." });
    expect(canOpenURL).not.toHaveBeenCalled();
  });

  it("opens normalized HTTPS URLs through Linking", async () => {
    const canOpenURL = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

    await expect(openExternalUrlSafely(" https://example.test/invoice.pdf ")).resolves.toEqual({ ok: true });

    expect(canOpenURL).toHaveBeenCalledWith("https://example.test/invoice.pdf");
    expect(openURL).toHaveBeenCalledWith("https://example.test/invoice.pdf");
  });

  it("returns safe messages when the device cannot open or Linking throws", async () => {
    jest.spyOn(Linking, "canOpenURL").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    jest.spyOn(Linking, "openURL").mockRejectedValueOnce(new Error("denied"));

    await expect(openExternalUrlSafely("https://example.test/invoice.pdf")).resolves.toEqual({ ok: false, message: "This device cannot open the invoice link." });
    await expect(openExternalUrlSafely("https://example.test/invoice.pdf")).resolves.toEqual({ ok: false, message: "Could not open the invoice. Please try again later." });
  });
});
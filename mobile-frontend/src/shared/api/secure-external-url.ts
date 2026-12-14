import { Linking } from "react-native";

export type SafeOpenResult = { ok: true } | { ok: false; message: string };

export function validateExternalUrl(value: string | null | undefined): { ok: true; url: string } | { ok: false; message: string } {
  const trimmed = value?.trim();
  if (!trimmed) return { ok: false, message: "Invoice link is unavailable." };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, message: "Invoice link is invalid." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, message: "Invoice link is invalid." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, message: "Invoice link must use HTTPS." };
  }

  return { ok: true, url: parsed.toString() };
}

export async function openExternalUrlSafely(value: string | null | undefined): Promise<SafeOpenResult> {
  const validation = validateExternalUrl(value);
  if (!validation.ok) return validation;

  try {
    const canOpen = await Linking.canOpenURL(validation.url);
    if (!canOpen) return { ok: false, message: "This device cannot open the invoice link." };
    await Linking.openURL(validation.url);
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not open the invoice. Please try again later." };
  }
}
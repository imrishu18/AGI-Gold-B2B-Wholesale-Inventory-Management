export function safeUrl(url?: string | null): string | undefined {
  if (!url) return undefined;

  try {
    const parsed = new URL(url, window.location.origin);
    // Allow standard safe protocols
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:' || parsed.protocol === 'tel:') {
      return parsed.href;
    }
    // Block all other protocols (e.g. javascript:, data:, vbscript:)
    return undefined;
  } catch {
    // If it's a relative URL without a base, we can allow it if it starts with '/'
    if (url.startsWith('/')) {
      return url;
    }
    return undefined;
  }
}

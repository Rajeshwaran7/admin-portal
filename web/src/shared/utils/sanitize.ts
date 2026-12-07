const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Strips angle brackets and ASCII control characters from untrusted display strings.
 */
export function sanitizePlainText(input: string): string {
  let cleaned = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (ch !== '<' && ch !== '>' && code >= 32 && code !== 127) {
      cleaned += ch;
    }
  }
  return cleaned.trim();
}

/**
 * Validates external URLs against an allow-list of safe protocols to block `javascript:` XSS links.
 */
export function toSafeHref(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    return SAFE_URL_PROTOCOLS.has(parsed.protocol) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

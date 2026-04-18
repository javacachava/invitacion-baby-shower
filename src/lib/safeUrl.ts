const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const IMG_PROTOCOLS     = new Set(['http:', 'https:', 'data:', 'blob:']);

/**
 * Validate any user-facing link / anchor target. Rejects javascript:,
 * vbscript:, file:, chrome-extension:, etc. — the classic XSS vectors.
 * Also returns null on malformed URLs so callers render nothing.
 */
export function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * SEC-008: Validate a URL for use as an <img src>. Accepts the `data:`
 * and `blob:` schemes that legitimate inline thumbnails use, but still
 * rejects `javascript:`, `vbscript:`, `file:`, and any other scheme.
 * Also accepts relative paths ("/images/foo.jpg") which the app uses
 * heavily for bundled assets.
 */
export function safeImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Relative paths are safe (served by our own origin).
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const url = new URL(trimmed);
    if (!IMG_PROTOCOLS.has(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * SEC-014: strict Spotify playlist URL matcher. Returns the 22-char
 * playlist ID only if the scanned URL really points at open.spotify.com.
 */
export function extractSpotifyPlaylistId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (url.hostname !== 'open.spotify.com' && url.hostname !== 'spotify.com') return null;
    const match = url.pathname.match(/\/playlist\/([A-Za-z0-9]{22})$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

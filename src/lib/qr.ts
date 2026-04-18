import QRCode from 'qrcode';

function resolveAppUrl(): string {
  const fromEnv = import.meta.env.VITE_APP_URL?.trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  // In the browser, prefer the current origin when the env points to localhost
  // but we're running on a real domain (prevents bad prod builds from leaking localhost links)
  if (origin && !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(origin)) {
    if (!fromEnv || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(fromEnv)) {
      return origin.replace(/\/+$/, '');
    }
  }
  const base = fromEnv || origin;
  return (base || '').replace(/\/+$/, '');
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Set of origins the QR scanner will accept as "ours" when extracting
 * tokens from scanned URLs. Computed once per module load.
 */
function allowedOrigins(): Set<string> {
  const origins = new Set<string>();
  try { origins.add(new URL(resolveAppUrl()).origin); } catch { /* noop */ }
  if (typeof window !== 'undefined') origins.add(window.location.origin);
  // Permit localhost variants during development.
  if (import.meta.env.DEV) {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }
  return origins;
}

/**
 * Generate the full invitation URL for a guest token
 */
export function getInvitationUrl(token: string): string {
  return `${resolveAppUrl()}/pass/${token}`;
}

/**
 * Generate a QR code as a data URL (base64 PNG)
 */
export async function generateQrDataUrl(token: string): Promise<string> {
  const url = getInvitationUrl(token);
  return QRCode.toDataURL(url, {
    width: 400,
    margin: 2,
    color: { dark: '#1a1a2e', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}

/**
 * Generate a QR code as an SVG string
 */
export async function generateQrSvg(token: string): Promise<string> {
  const url = getInvitationUrl(token);
  return QRCode.toString(url, {
    type: 'svg',
    width: 400,
    margin: 2,
    color: { dark: '#1a1a2e', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}

/**
 * SEC-011: Extract the token from a scanned QR code URL.
 * Rejects URLs whose origin is not our own app — prevents a malicious
 * QR like https://attacker.example.com/pass/<uuid> from feeding the
 * scanner a valid-looking token it would otherwise try to redeem.
 *
 * Falls back to treating the raw scan as a UUID (for QR codes that
 * embed the token directly without a URL wrapper).
 */
export function extractTokenFromUrl(scannedText: string): string | null {
  if (!scannedText) return null;
  const trimmed = scannedText.trim();
  try {
    const url = new URL(trimmed);
    if (!allowedOrigins().has(url.origin)) return null;
    const parts = url.pathname.split('/');
    const passIndex = parts.indexOf('pass');
    if (passIndex !== -1 && parts[passIndex + 1]) {
      const token = parts[passIndex + 1];
      return UUID_REGEX.test(token) ? token : null;
    }
    return null;
  } catch {
    // Not a URL; accept only if it's a bare UUID.
    return UUID_REGEX.test(trimmed) ? trimmed : null;
  }
}

/**
 * Export multiple QR codes as a ZIP file
 */
export async function exportQrZip(
  guests: Array<{ token: string; name: string; group_name?: string | null }>,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (let i = 0; i < guests.length; i++) {
    const g = guests[i];
    const dataUrl = await generateQrDataUrl(g.token);
    const base64 = dataUrl.split(',')[1];
    const safeName = g.name.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚüÜñÑ\s]/g, '').trim();
    const folder = g.group_name ? g.group_name.replace(/[/\\?%*:|"<>]/g, '-') : 'Sin grupo';
    zip.folder(folder)!.file(`${safeName}.png`, base64, { base64: true });
    onProgress?.(i + 1, guests.length);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qr-invitados.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Download a QR code image for a guest
 */
export async function downloadQrImage(token: string, guestName: string): Promise<void> {
  const dataUrl = await generateQrDataUrl(token);
  const link = document.createElement('a');
  link.download = `qr-${guestName.replace(/\s+/g, '-').toLowerCase()}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

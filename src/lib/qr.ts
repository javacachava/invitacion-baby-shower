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
    color: {
      dark: '#1a1a2e',
      light: '#ffffff',
    },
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
    color: {
      dark: '#1a1a2e',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });
}

/**
 * Extract the token from a scanned QR code URL
 */
export function extractTokenFromUrl(scannedText: string): string | null {
  try {
    const url = new URL(scannedText);
    const parts = url.pathname.split('/');
    const passIndex = parts.indexOf('pass');
    if (passIndex !== -1 && parts[passIndex + 1]) {
      return parts[passIndex + 1];
    }
    return null;
  } catch {
    // If it's not a URL, try to use it as a token directly (UUID format)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (uuidRegex.test(scannedText)) {
      return scannedText;
    }
    return null;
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
    // Strip base64 prefix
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

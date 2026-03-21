import QRCode from 'qrcode';

const APP_URL = import.meta.env.VITE_APP_URL || window.location.origin;

/**
 * Generate the full invitation URL for a guest token
 */
export function getInvitationUrl(token: string): string {
  return `${APP_URL}/pass/${token}`;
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

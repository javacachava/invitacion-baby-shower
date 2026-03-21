// Utility to apply event color config as runtime CSS custom properties
// Tailwind v4 @theme variables are real CSS vars, so setProperty overrides work at runtime.

export interface EventColorConfig {
  color_accent?: string | null;
  admin_color_accent?: string | null;
}

export function applyEventColors(cfg: EventColorConfig): void {
  const root = document.documentElement;
  if (cfg.color_accent) {
    root.style.setProperty('--color-accent', cfg.color_accent);
    root.style.setProperty('--color-accent-hover', darken(cfg.color_accent, 15));
    root.style.setProperty('--color-accent-light', lighten(cfg.color_accent, 40));
  }
  if (cfg.admin_color_accent) {
    root.style.setProperty('--color-admin-accent', cfg.admin_color_accent);
    root.style.setProperty('--color-admin-accent-hover', darken(cfg.admin_color_accent, 15));
  }
}

function darken(hex: string, amount: number): string {
  return adjustHex(hex, -amount);
}
function lighten(hex: string, amount: number): string {
  return adjustHex(hex, amount);
}
function adjustHex(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, parseInt(h.slice(0, 2), 16) + amount));
  const g = Math.max(0, Math.min(255, parseInt(h.slice(2, 4), 16) + amount));
  const b = Math.max(0, Math.min(255, parseInt(h.slice(4, 6), 16) + amount));
  return '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('');
}

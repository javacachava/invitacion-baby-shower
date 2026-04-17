import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useLocation, Outlet, Link } from 'react-router-dom';
import { getSession, signOut } from '../lib/auth';
import { isAuthBypassEnabled } from '../lib/supabase';
import { fetchDefaultEvent } from '../services/events';
import { fetchAllGuests } from '../services/guests';

type NavItem = {
  path: string;
  label: string;
  icon: string;
  isFab?: boolean;
  badge?: number;
};

const topNavItems: Omit<NavItem, 'badge'>[] = [
  { path: '/admin/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { path: '/admin/guests',    label: 'Invitados', icon: 'people' },
  { path: '/admin/scan',      label: 'Escanear',  icon: 'qr_code_scanner' },
  { path: '/admin/activity',  label: 'Actividad', icon: 'history' },
  { path: '/admin/bot',       label: 'Asistente', icon: 'smart_toy' },
  { path: '/admin/broadcast', label: 'Difusión',  icon: 'campaign' },
  { path: '/admin/seats',     label: 'Mesas',     icon: 'event_seat' },
  { path: '/admin/settings',  label: 'Ajustes',   icon: 'settings' },
];

// Bottom nav uses a 5-slot layout with Scan as the centered FAB
const mobileNavItems: NavItem[] = [
  { path: '/admin/dashboard', label: 'Inicio',    icon: 'dashboard' },
  { path: '/admin/guests',    label: 'Invitados', icon: 'people' },
  { path: '/admin/scan',      label: 'Escanear',  icon: 'qr_code_scanner', isFab: true },
  { path: '/admin/activity',  label: 'Actividad', icon: 'history' },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [eventName, setEventName] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const checkAuth = useCallback(async () => {
    if (isAuthBypassEnabled) { setLoading(false); loadMeta(); return; }
    try {
      const session = await getSession();
      if (!session) { navigate('/admin/login', { replace: true }); return; }
      loadMeta();
    } catch {
      navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  async function loadMeta() {
    try {
      const ev = await fetchDefaultEvent();
      setEventName(ev.title || '');
      const gs = await fetchAllGuests(ev.id);
      setPendingCount(gs.filter(g => g.status === 'invited').length);
    } catch (err) {
      if (import.meta.env.DEV) console.warn('loadMeta failed', err);
    }
  }

  useEffect(() => { checkAuth(); }, [checkAuth]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center admin-root">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/15 flex items-center justify-center animate-pulse-soft">
            <span className="material-symbols-outlined text-primary">child_care</span>
          </div>
          <p className="text-on-surface-variant text-sm">Cargando...</p>
        </div>
      </div>
    );
  }

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body admin-root flex">
      {/* ── Sidebar (desktop) ───────────────────────────────── */}
      <nav className="hidden lg:flex flex-col py-8 h-screen w-72 border-r border-white/5 bg-surface-container-low/50 backdrop-blur-md shadow-2xl shrink-0 sticky top-0 z-40">
        <div className="px-6 mb-8">
          <h1 className="font-headline text-2xl text-primary font-black italic tracking-tight">BabyPass Admin</h1>
          <div className="flex items-center gap-3 mt-6">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-primary-container flex items-center justify-center text-on-primary border-2 border-primary/30">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>child_care</span>
            </div>
            <div className="min-w-0">
              <h2 className="font-body font-semibold text-primary tracking-tight truncate">Host Admin</h2>
              <p className="text-xs text-on-surface-variant truncate">{eventName || 'BabyPass Premium'}</p>
            </div>
          </div>
        </div>

        <ul className="flex-1 space-y-1 overflow-y-auto">
          {topNavItems.map(({ path, label, icon }) => {
            const active = isActive(path);
            const badge = path === '/admin/activity' && pendingCount > 0 ? pendingCount : 0;
            return (
              <li key={path}>
                <Link
                  to={path}
                  className={`flex items-center gap-3 py-3 px-6 transition-all duration-300 ease-in-out font-body font-semibold tracking-tight relative
                    ${active
                      ? 'bg-gradient-to-r from-primary/20 to-transparent text-primary border-l-4 border-primary'
                      : 'text-on-surface-variant/70 hover:bg-white/5 hover:text-primary'}`}
                >
                  <span className="material-symbols-outlined" style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}>
                    {icon}
                  </span>
                  <span className="flex-1">{label}</span>
                  {badge > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-tertiary-container text-on-tertiary-container text-[10px] font-bold flex items-center justify-center">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="px-6 mt-4 flex items-center justify-between">
          <p className="text-[10px] text-on-surface-variant/50 uppercase tracking-widest">v2.1.0</p>
          {!isAuthBypassEnabled && (
            <button
              onClick={async () => { await signOut(); navigate('/admin/login'); }}
              className="text-on-surface-variant/60 hover:text-error transition-colors text-xs font-medium flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-sm">logout</span>
              Salir
            </button>
          )}
        </div>
      </nav>

      {/* ── Main column ─────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-h-screen relative overflow-x-hidden">
        {/* Top bar (mobile) */}
        <header
          className="lg:hidden sticky top-0 z-30 bg-surface-container-low/80 backdrop-blur-xl border-b border-white/5 shadow-xl"
          style={{
            paddingTop: 'max(12px, env(safe-area-inset-top))',
            paddingLeft: 'max(16px, env(safe-area-inset-left))',
            paddingRight: 'max(16px, env(safe-area-inset-right))',
            paddingBottom: '12px',
          }}
        >
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary-container flex items-center justify-center text-on-primary">
                <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>child_care</span>
              </div>
              <div className="leading-tight min-w-0">
                <p className="font-headline text-primary font-black italic text-base tracking-tight">BabyPass</p>
                {eventName ? (
                  <p className="text-on-surface-variant text-[11px] truncate max-w-[180px]">{eventName}</p>
                ) : (
                  <p className="text-on-surface-variant/60 text-[11px]">Panel Admin</p>
                )}
              </div>
              {isAuthBypassEnabled && (
                <span className="text-[10px] font-bold text-amber-300 bg-amber-300/10 px-2 py-0.5 rounded-full border border-amber-300/20 tracking-wider">DEV</span>
              )}
            </div>
            <Link
              to="/admin/live"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-all active:scale-95
                ${isActive('/admin/live') ? 'text-green-400 bg-green-500/10' : 'text-on-surface-variant hover:text-primary'}`}
            >
              <span className="live-dot w-2 h-2" />
            </Link>
          </div>
        </header>

        {/* Top bar (desktop) */}
        <header className="hidden lg:block sticky top-0 z-30 bg-surface/60 backdrop-blur-xl border-b border-white/5">
          <div className="flex justify-between items-center px-8 py-4">
            <h1 className="font-headline text-2xl font-bold tracking-tight text-on-surface capitalize">
              {topNavItems.find(i => isActive(i.path))?.label || 'Admin'}
            </h1>
            <div className="flex items-center gap-4">
              <Link
                to="/admin/live"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-colors
                  ${isActive('/admin/live') ? 'bg-green-500/15 text-green-400' : 'text-on-surface-variant hover:text-primary hover:bg-white/5'}`}
              >
                <span className="live-dot w-2 h-2" />
                <span className="text-xs font-semibold">En vivo</span>
              </Link>
              {!isAuthBypassEnabled && (
                <button
                  onClick={async () => { await signOut(); navigate('/admin/login'); }}
                  className="text-on-surface-variant hover:text-error transition-colors"
                >
                  <span className="material-symbols-outlined">logout</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Page canvas */}
        <main
          className="flex-1 overflow-y-auto overflow-x-hidden"
          style={{ paddingBottom: 'calc(84px + env(safe-area-inset-bottom, 0px))' }}
        >
          <div
            className="max-w-7xl mx-auto w-full py-6 lg:py-8"
            style={{
              paddingLeft: 'max(16px, env(safe-area-inset-left))',
              paddingRight: 'max(16px, env(safe-area-inset-right))',
            }}
          >
            <Outlet />
          </div>
        </main>
      </div>

      {/* ── Bottom nav (mobile) ─────────────────────────────── */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 rounded-t-[2rem] bg-surface-container-low/80 backdrop-blur-xl border-t border-white/5 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <ul className="flex justify-around items-center w-full px-4 h-20 max-w-xl mx-auto">
          {mobileNavItems.map(({ path, label, icon, isFab }) => {
            const active = isActive(path);
            const showBadge = path === '/admin/activity' && pendingCount > 0;

            if (isFab) {
              return (
                <li key={path} className="flex-1 flex justify-center">
                  <Link
                    to={path}
                    aria-label={label}
                    className="bg-gradient-to-br from-primary to-primary-container text-on-primary rounded-full p-4 -translate-y-4 shadow-lg shadow-primary/30 active:scale-90 transition-transform flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[28px]" style={{ fontVariationSettings: "'FILL' 1" }}>{icon}</span>
                  </Link>
                </li>
              );
            }

            return (
              <li key={path} className="flex-1">
                <Link
                  to={path}
                  aria-label={label}
                  className={`flex flex-col items-center gap-1 py-2 relative transition-all active:scale-90
                    ${active ? 'text-primary' : 'text-on-surface-variant/60 hover:text-primary'}`}
                >
                  <div className="relative">
                    <span
                      className="material-symbols-outlined text-[24px]"
                      style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    >
                      {icon}
                    </span>
                    {showBadge && (
                      <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-tertiary-container text-on-tertiary-container text-[9px] font-bold flex items-center justify-center border-2 border-surface-container-low">
                        {pendingCount > 9 ? '9+' : pendingCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold leading-none tracking-tight">{label}</span>
                </Link>
              </li>
            );
          })}
          {/* Menu Hamburger Item */}
          <li className="flex-1">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Menú"
              className="w-full flex flex-col items-center gap-1 py-2 relative transition-all active:scale-90 text-on-surface-variant/60 hover:text-primary"
            >
              <span className="material-symbols-outlined text-[24px]">menu</span>
              <span className="text-[10px] font-semibold leading-none tracking-tight">Más</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* ── Off-Canvas Mobile Menu ─────────────────────────────── */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-sm bg-surface h-full shadow-2xl flex flex-col pt-8 pb-4 animate-slide-right">
            <div className="px-6 mb-8 flex justify-between items-center">
              <h1 className="font-headline text-2xl text-primary font-black italic tracking-tight">Menú</h1>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
            <ul className="flex-1 space-y-2 overflow-y-auto px-4">
              {topNavItems.map(({ path, label, icon }) => {
                const active = isActive(path);
                const badge = path === '/admin/activity' && pendingCount > 0 ? pendingCount : 0;
                return (
                  <li key={path}>
                    <Link
                      to={path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 py-3 px-4 rounded-2xl transition-colors font-body font-semibold tracking-tight relative
                        ${active
                          ? 'bg-primary/10 text-primary'
                          : 'text-on-surface hover:bg-surface-container text-opacity-80 hover:text-opacity-100'}`}
                    >
                      <span className="material-symbols-outlined" style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}>
                        {icon}
                      </span>
                      <span className="flex-1">{label}</span>
                      {badge > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-tertiary-container text-on-tertiary-container text-[10px] font-bold flex items-center justify-center">
                          {badge > 9 ? '9+' : badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="px-6 mt-4">
              {!isAuthBypassEnabled && (
                <button
                  onClick={async () => { await signOut(); navigate('/admin/login'); }}
                  className="w-full py-3.5 rounded-2xl bg-error/10 text-error hover:bg-error/20 transition-colors text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">logout</span>
                  Cerrar sesión
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

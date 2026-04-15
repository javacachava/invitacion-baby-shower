import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useLocation, Outlet, Link } from 'react-router-dom';
import {
  LayoutDashboard, Camera, Users, Bell, Bot, Settings,
  LogOut, Baby,
} from 'lucide-react';
import { getSession, signOut } from '../lib/auth';
import { isAuthBypassEnabled } from '../lib/supabase';
import { fetchDefaultEvent } from '../services/events';
import { fetchAllGuests } from '../services/guests';

// 5 primary tabs — Settings in header
const navItems = [
  { path: '/admin/dashboard', label: 'Inicio',    Icon: LayoutDashboard },
  { path: '/admin/scan',      label: 'Escanear',  Icon: Camera },
  { path: '/admin/guests',    label: 'Invitados', Icon: Users },
  { path: '/admin/activity',  label: 'Actividad', Icon: Bell },
  { path: '/admin/bot',       label: 'Asistente', Icon: Bot },
];

export default function AdminLayout() {
  const navigate   = useNavigate();
  const location   = useLocation();
  const [loading, setLoading]       = useState(true);
  const [eventName, setEventName]   = useState('');
  const [pendingCount, setPendingCount] = useState(0);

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
      <div className="min-h-screen gradient-admin flex items-center justify-center admin-root">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-admin-accent/15 flex items-center justify-center animate-pulse-soft">
            <Baby size={22} className="text-admin-accent" />
          </div>
          <p className="text-white/40 text-sm">Cargando...</p>
        </div>
      </div>
    );
  }

  const isSettingsActive = location.pathname.startsWith('/admin/settings');
  const isLiveActive     = location.pathname.startsWith('/admin/live');

  return (
    <div className="min-h-screen gradient-admin flex flex-col admin-root">

      {/* ── Top Header ─────────────────────────────────────── */}
      <header
        className="flex-none flex items-center justify-between border-b border-white/[0.06] bg-[#080C14]/80 backdrop-blur-xl z-30"
        style={{
          paddingTop:    'max(12px, env(safe-area-inset-top))',
          paddingLeft:   'max(16px, env(safe-area-inset-left))',
          paddingRight:  'max(16px, env(safe-area-inset-right))',
          paddingBottom: '12px',
        }}
      >
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-admin-accent/30 to-admin-accent/10 border border-admin-accent/20 flex items-center justify-center flex-none">
            <Baby size={15} className="text-admin-accent" />
          </div>
          <div className="leading-tight">
            <p className="text-white font-semibold text-sm leading-none">BabyPass</p>
            {eventName ? (
              <p className="text-white/45 text-[11px] mt-0.5 max-w-[160px] truncate">{eventName}</p>
            ) : (
              <p className="text-white/30 text-[11px] mt-0.5">Panel Admin</p>
            )}
          </div>
          {isAuthBypassEnabled && (
            <span className="text-[10px] font-bold text-amber-300 bg-amber-300/10 px-2 py-0.5 rounded-full border border-amber-300/20 tracking-wider">
              DEV
            </span>
          )}
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1">
          {/* Live mode shortcut */}
          <Link
            to="/admin/live"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl transition-all active:scale-95
              ${isLiveActive
                ? 'bg-green-500/15 text-green-400 border border-green-500/20'
                : 'text-white/45 hover:text-white hover:bg-white/8'}`}
          >
            <span className="live-dot w-1.5 h-1.5" />
            <span className="text-[11px] font-semibold hidden xs:block">En vivo</span>
          </Link>

          {/* Settings */}
          <Link
            to="/admin/settings"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-all active:scale-95
              ${isSettingsActive
                ? 'bg-admin-accent/15 text-admin-accent border border-admin-accent/20'
                : 'text-white/45 hover:text-white hover:bg-white/8'}`}
          >
            <Settings size={19} strokeWidth={isSettingsActive ? 2.2 : 1.8} />
          </Link>

          {/* Sign out */}
          {!isAuthBypassEnabled && (
            <button
              onClick={async () => { await signOut(); navigate('/admin/login'); }}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white/40 hover:text-danger hover:bg-danger/8 transition-all active:scale-95"
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      </header>

      {/* ── Main content ────────────────────────────────────── */}
      <main
        className="flex-1 overflow-y-auto overflow-x-hidden"
        style={{ paddingBottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' }}
      >
        <div
          className="max-w-xl mx-auto py-5"
          style={{
            paddingLeft:  'max(16px, env(safe-area-inset-left))',
            paddingRight: 'max(16px, env(safe-area-inset-right))',
          }}
        >
          <Outlet />
        </div>
      </main>

      {/* ── Bottom Navigation ───────────────────────────────── */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.06]"
        style={{
          background: 'rgba(8,12,20,0.97)',
          backdropFilter: 'blur(24px) saturate(160%)',
          WebkitBackdropFilter: 'blur(24px) saturate(160%)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div
          className="flex items-stretch max-w-xl mx-auto"
          style={{
            paddingLeft:  'max(4px, env(safe-area-inset-left))',
            paddingRight: 'max(4px, env(safe-area-inset-right))',
          }}
        >
          {navItems.map(({ path, label, Icon }) => {
            const isActive = location.pathname === path || location.pathname.startsWith(path + '/');
            const showBadge = path === '/admin/activity' && pendingCount > 0;

            return (
              <Link
                key={path}
                to={path}
                className={`flex flex-col items-center justify-center flex-1 min-h-[60px] py-2 gap-1 relative transition-all duration-200 active:scale-95 select-none
                  ${isActive ? 'text-admin-accent' : 'text-white/45 active:text-white/70'}`}
              >
                {/* Active indicator */}
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-admin-accent rounded-full nav-indicator" />
                )}

                {/* Icon with optional glow */}
                <div className="relative">
                  <Icon
                    size={22}
                    strokeWidth={isActive ? 2.2 : 1.7}
                    className={isActive ? 'drop-shadow-[0_0_8px_rgba(212,130,106,0.6)]' : ''}
                  />
                  {showBadge && (
                    <span className="absolute -top-1 -right-1.5 w-4 h-4 bg-admin-accent rounded-full flex items-center justify-center text-[9px] font-bold text-white border-2 border-[#080C14]">
                      {pendingCount > 9 ? '9+' : pendingCount}
                    </span>
                  )}
                </div>

                <span className={`text-xs font-medium leading-none ${isActive ? 'text-admin-accent' : 'text-white/45'}`}>
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

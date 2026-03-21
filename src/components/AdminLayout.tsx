import { useEffect, useState } from 'react';
import { useNavigate, useLocation, Outlet, Link } from 'react-router-dom';
import { LayoutDashboard, Camera, Users, Bell, Baby, Settings } from 'lucide-react';
import { getSession, signOut } from '../lib/auth';
import { isAuthBypassEnabled } from '../lib/supabase';

const navItems = [
  { path: '/admin/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { path: '/admin/scan',      label: 'Escanear',  Icon: Camera },
  { path: '/admin/guests',    label: 'Invitados', Icon: Users },
  { path: '/admin/activity',  label: 'Actividad', Icon: Bell },
  { path: '/admin/settings',  label: 'Config',    Icon: Settings },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  async function checkAuth() {
    if (isAuthBypassEnabled) { setLoading(false); return; }
    try {
      const session = await getSession();
      if (!session) navigate('/admin/login', { replace: true });
    } catch {
      navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen gradient-admin flex items-center justify-center admin-root">
        <div className="animate-pulse-soft text-white text-lg">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen gradient-admin flex flex-col admin-root">
      {/* Top header */}
      <header
        className="flex-none flex items-center justify-between px-4 py-3 border-b border-white/10"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-2">
          <Baby size={20} className="text-admin-accent flex-none" />
          <div>
            <p className="text-white font-bold text-sm leading-tight">Baby Shower</p>
            <p className="text-white/40 text-[10px] leading-tight">Panel de Administración</p>
          </div>
          {isAuthBypassEnabled && (
            <span className="text-[9px] text-amber-300 bg-amber-300/10 px-1.5 py-0.5 rounded-full border border-amber-300/20">
              DEV
            </span>
          )}
        </div>
        {!isAuthBypassEnabled && (
          <button
            onClick={async () => { await signOut(); navigate('/admin/login'); }}
            className="text-xs text-white/40 hover:text-white/70 transition-colors px-3 py-2 rounded-lg hover:bg-white/5"
          >
            Salir
          </button>
        )}
      </header>

      {/* Main scrollable content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden" style={{ paddingBottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="max-w-xl mx-auto px-4 py-5">
          <Outlet />
        </div>
      </main>

      {/* Bottom navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#0d1220]/95 backdrop-blur-xl border-t border-white/10"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex items-stretch max-w-xl mx-auto">
          {navItems.map(({ path, label, Icon }) => {
            const isActive = location.pathname === path || location.pathname.startsWith(path + '/');
            return (
              <Link
                key={path}
                to={path}
                className={`flex flex-col items-center justify-center flex-1 py-2.5 gap-1 relative transition-all duration-150
                  ${isActive ? 'text-admin-accent' : 'text-white/35 active:text-white/60'}`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-admin-accent rounded-full nav-indicator" />
                )}
                <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
                <span className={`text-[10px] font-medium leading-none ${isActive ? 'text-admin-accent' : 'text-white/35'}`}>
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

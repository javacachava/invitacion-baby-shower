import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { fetchDefaultEvent } from '../../services/events';
import { getRedemptionStats } from '../../services/redemptions';
import { fetchActivity, fetchAllGuests } from '../../services/guests';
import type { DashboardStats, Event, ActivityItem, GuestWithRedemptions } from '../../types';

const AUTO_REFRESH = 30_000;

function getDaysLeft(d: string) {
  return Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86400000));
}
function timeAgo(ts: string) {
  const m = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h}h`;
  return `hace ${Math.floor(h / 24)}d`;
}
function pct(n: number, t: number) { return t > 0 ? Math.round((n / t) * 100) : 0; }

function initial(name: string) {
  return name.trim().charAt(0).toUpperCase() || '?';
}

function avatarPalette(name: string): string {
  const colors = ['bg-primary/20 text-primary', 'bg-secondary/20 text-secondary', 'bg-tertiary-container/20 text-tertiary', 'bg-primary-container/20 text-primary-fixed'];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % colors.length;
  return colors[h];
}

function DashSkeleton() {
  return (
    <div className="animate-fade-in space-y-6">
      <div className="skeleton h-10 w-48 rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="skeleton md:col-span-8 h-64 rounded-3xl" />
        <div className="skeleton md:col-span-4 h-64 rounded-3xl" />
        <div className="skeleton md:col-span-4 h-32 rounded-3xl" />
        <div className="skeleton md:col-span-8 h-32 rounded-3xl" />
        <div className="skeleton md:col-span-12 h-52 rounded-3xl" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [event, setEvent] = useState<Event | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [guests, setGuests] = useState<GuestWithRedemptions[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSec, setLastSec] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      const ev = await fetchDefaultEvent();
      setEvent(ev);
      const [st, act, gs] = await Promise.all([
        getRedemptionStats(ev.id),
        fetchActivity(ev.id),
        fetchAllGuests(ev.id),
      ]);
      setStats(st);
      setActivity(act.slice(0, 5));
      setGuests(gs);
      setLastSec(0);
    } catch (err) { if (import.meta.env.DEV) console.error(err); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => {
    if (autoRefresh) {
      timerRef.current = setInterval(() => load(true), AUTO_REFRESH);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [autoRefresh, load]);

  useEffect(() => {
    secRef.current = setInterval(() => setLastSec(s => s + 1), 1000);
    return () => { if (secRef.current) clearInterval(secRef.current); };
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <DashSkeleton />;

  const daysLeft = event ? getDaysLeft(event.event_date) : null;
  const totalSeats = event?.total_seats || 0;
  const totalPersonas = guests.reduce((s, g) => s + 1 + g.plus_ones, 0);
  const rsvpPct = pct(stats?.confirmedRsvp ?? 0, stats?.totalGuests ?? 1);
  const seatPct = totalSeats > 0 ? pct(stats?.seatsAssigned ?? 0, totalSeats) : 0;
  const venuePct = stats && stats.confirmedRsvp > 0 ? pct(stats.checkedIn, stats.confirmedRsvp) : 0;
  const ring = 2 * Math.PI * 15.9155;
  const ringFill = (venuePct / 100) * ring;

  const lastUpdLabel = () => {
    if (lastSec < 5) return 'ahora mismo';
    if (lastSec < 60) return `hace ${lastSec}s`;
    return `hace ${Math.floor(lastSec / 60)}m`;
  };

  const sinSilla = guests.filter(g => !g.seat_number && (g.status === 'confirmed' || g.status === 'attended')).length;

  const isLive = event ? (() => {
    const now = Date.now();
    const start = new Date(event.event_date).getTime();
    return now >= start - 2 * 3600_000 && now <= start + 6 * 3600_000;
  })() : false;

  return (
    <div className="animate-fade-in pb-36">
      {/* Header */}
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-4xl md:text-5xl font-medium text-on-surface tracking-tight mb-2">Pulse</h1>
          <p className="text-on-surface-variant font-body text-sm md:text-base">
            {event?.title || 'Resumen del evento'} · <span className="text-on-surface-variant/60">{lastUpdLabel()}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`rounded-full px-4 py-2 flex items-center gap-3 shadow-[0_8px_32px_0_rgba(0,0,0,0.15)] ${isLive ? 'bg-green-500/15' : 'bg-surface-container-highest'}`}>
            <span className={`w-3 h-3 rounded-full ${isLive ? 'bg-green-400' : 'bg-tertiary-container'} animate-pulse shadow-[0_0_10px_rgba(247,81,161,0.6)]`} />
            <span className="font-body font-semibold text-sm tracking-wide text-on-surface">
              {isLive ? 'Evento en curso' : daysLeft === 0 ? 'Hoy' : `En ${daysLeft} días`}
            </span>
          </div>
          <button
            onClick={() => setAutoRefresh(a => !a)}
            title={autoRefresh ? 'Auto-refresh activo' : 'Pausado'}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border transition-all active:scale-95
              ${autoRefresh ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-surface-container border-outline-variant/15 text-on-surface-variant'}`}
          >
            <span className="material-symbols-outlined text-lg">{autoRefresh ? 'wifi' : 'wifi_off'}</span>
          </button>
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface-container border border-outline-variant/15 text-on-surface-variant hover:text-primary transition-all active:scale-95 disabled:opacity-30"
          >
            <span className={`material-symbols-outlined text-lg ${refreshing ? 'animate-spin' : ''}`}>refresh</span>
          </button>
        </div>
      </div>

      {/* Alert pendientes */}
      {stats && stats.pendingRsvp > 0 && (
        <Link
          to="/admin/guests?filter=invited"
          className="mb-6 flex items-center gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/15 active:scale-[0.99] transition-all"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center flex-none text-amber-400">
            <span className="material-symbols-outlined">schedule</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-amber-300 text-sm font-semibold">{stats.pendingRsvp} personas sin confirmar</p>
            <p className="text-amber-400/70 text-xs">Toca para ver la lista</p>
          </div>
          <span className="material-symbols-outlined text-amber-400/60">chevron_right</span>
        </Link>
      )}

      {/* Bento Grid 12-col */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-12 auto-rows-[minmax(120px,auto)] gap-4 md:gap-6 mb-12">
          {/* Main: Confirmados */}
          <div className="md:col-span-8 md:row-span-2 bg-surface-container-low rounded-[1.5rem] p-6 relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-surface-container to-surface-container-lowest opacity-50 pointer-events-none" />
            <div className="relative z-10 flex flex-col h-full justify-between">
              <div className="flex justify-between items-start mb-6">
                <h2 className="font-headline text-xl md:text-2xl text-on-surface">Invitados confirmados</h2>
                <span className="material-symbols-outlined text-outline-variant text-3xl">groups</span>
              </div>
              <div>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="font-headline text-5xl md:text-7xl text-primary font-medium tabular-nums">{stats.confirmedRsvp}</span>
                  <span className="text-on-surface-variant text-lg">/ {stats.totalGuests}</span>
                </div>
                <div className="w-full bg-surface-container-highest rounded-full h-3 mt-4 overflow-hidden shadow-inner">
                  <div
                    className="bg-gradient-to-r from-primary to-primary-container h-full rounded-full shadow-[0_0_15px_rgba(124,106,247,0.3)] transition-[width] duration-1000 ease-out"
                    style={{ width: `${rsvpPct}%` }}
                  />
                </div>
                <p className="text-xs text-outline mt-3 uppercase tracking-[0.05em] font-semibold">{rsvpPct}% capacidad · {totalPersonas} personas totales</p>
              </div>
            </div>
          </div>

          {/* Check-ins counter */}
          <div className="md:col-span-4 md:row-span-2 bg-surface-container rounded-[1.5rem] p-6 flex flex-col justify-center items-center text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <span className="material-symbols-outlined text-6xl">how_to_reg</span>
            </div>
            <h3 className="font-body text-sm text-on-surface-variant uppercase tracking-widest font-bold mb-4 z-10">Check-ins Totales</h3>
            <div className="font-headline text-7xl text-secondary z-10 drop-shadow-md tabular-nums">{stats.checkedIn}</div>
            {stats.confirmedRsvp > 0 && (
              <p className="text-xs text-outline mt-4 z-10 bg-surface-container-highest px-3 py-1 rounded-full border border-outline-variant/30">
                {Math.round((stats.checkedIn / stats.confirmedRsvp) * 100)}% del RSVP
              </p>
            )}
          </div>

          {/* Venue status — circular ring */}
          <div className="md:col-span-4 bg-surface-container-highest rounded-[1.5rem] p-5 flex items-center justify-between relative overflow-hidden">
            <div className="absolute right-0 bottom-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -mr-10 -mb-10 pointer-events-none" />
            <div className="min-w-0">
              <h3 className="font-body text-xs text-on-surface-variant uppercase tracking-widest font-bold mb-1">Venue</h3>
              <p className="font-headline text-lg text-on-surface truncate">{event?.location_name || 'Salón principal'}</p>
            </div>
            <div className="relative w-16 h-16 flex items-center justify-center flex-none">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <path className="text-surface-container-lowest" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" />
                <path className="text-secondary" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeDasharray={`${ringFill}, ${ring}`} strokeLinecap="round" strokeWidth="3" />
              </svg>
              <span className="absolute text-xs font-bold text-on-surface">{venuePct}%</span>
            </div>
          </div>

          {/* Quota mini cards */}
          <div className="md:col-span-8 grid grid-cols-3 gap-4">
            {[
              { icon: 'restaurant', val: stats.foodTotalQuantity,  label: 'Comida' },
              { icon: 'local_bar',  val: stats.drinkTotalQuantity, label: 'Bebidas' },
              { icon: 'cake',       val: stats.cakeTotalQuantity,  label: 'Pastel' },
            ].map(q => (
              <div key={q.label} className="bg-surface-container-low rounded-[1.25rem] p-4 flex flex-col justify-between items-center text-center">
                <span className="material-symbols-outlined text-outline-variant mb-2">{q.icon}</span>
                <span className="font-headline text-xl text-on-surface tabular-nums">{q.val}</span>
                <span className="text-[10px] text-on-surface-variant uppercase tracking-wider mt-1">{q.label}</span>
              </div>
            ))}
          </div>

          {/* Timeline mini */}
          <div className="md:col-span-12 bg-surface-container-low rounded-[1.5rem] p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-headline text-lg text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-xl">history</span>
                Últimos check-ins
              </h3>
              <Link to="/admin/activity" className="text-xs text-primary uppercase tracking-widest font-semibold hover:text-primary-fixed">Ver todo</Link>
            </div>
            {activity.length === 0 ? (
              <div className="py-10 text-center">
                <span className="material-symbols-outlined text-on-surface-variant/30 text-4xl mb-2">schedule</span>
                <p className="text-on-surface-variant/60 text-sm">Sin actividad aún</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {activity.map(item => (
                  <div key={item.id} className="flex items-center justify-between p-3 rounded-xl bg-surface-container hover:bg-surface-container-highest transition-colors">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`w-10 h-10 rounded-full ${avatarPalette(item.guestName)} flex items-center justify-center font-bold flex-none`}>
                        {initial(item.guestName)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-body font-semibold text-on-surface truncate">{item.guestName}</p>
                        <p className="text-xs text-on-surface-variant">
                          {item.type === 'rsvp_confirmed' ? 'Confirmó RSVP' : item.type === 'rsvp_declined' ? 'Declinó' : 'Check-in'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-outline font-medium whitespace-nowrap">{timeAgo(item.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sillas + alerta sin silla */}
          {totalSeats > 0 && (
            <div className="md:col-span-6 bg-surface-container-low rounded-[1.5rem] p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-headline text-lg text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-indigo-400">event_seat</span>
                  Sillas asignadas
                </h3>
                <span className="text-sm text-on-surface-variant tabular-nums">{stats.seatsAssigned}/{totalSeats}</span>
              </div>
              <div className="w-full bg-surface-container-highest rounded-full h-3 overflow-hidden">
                <div className="bg-gradient-to-r from-indigo-400 to-indigo-500 h-full rounded-full transition-[width] duration-700" style={{ width: `${seatPct}%` }} />
              </div>
              {sinSilla > 0 && (
                <p className="text-amber-400/80 text-xs mt-3">⚠ {sinSilla} confirmados sin silla</p>
              )}
            </div>
          )}

          {/* Conversiones */}
          {stats.checkedIn > 0 && (
            <div className={`${totalSeats > 0 ? 'md:col-span-6' : 'md:col-span-12'} bg-surface-container-low rounded-[1.5rem] p-6`}>
              <h3 className="font-headline text-lg text-on-surface mb-4">Conversiones</h3>
              <div className="space-y-3">
                {[
                  { label: 'RSVP → Llegada', val: stats.checkedIn,       base: stats.confirmedRsvp, grad: 'from-blue-400 to-blue-500' },
                  { label: 'Llegada → Comida', val: stats.foodDelivered, base: stats.checkedIn,     grad: 'from-orange-400 to-orange-500' },
                  { label: 'Llegada → Bebida', val: stats.drinksDelivered, base: stats.checkedIn,   grad: 'from-cyan-400 to-cyan-500' },
                ].map(item => {
                  const p = item.base > 0 ? Math.round((item.val / item.base) * 100) : 0;
                  return (
                    <div key={item.label}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-on-surface-variant">{item.label}</span>
                        <span className="text-on-surface font-bold tabular-nums">{p}%</span>
                      </div>
                      <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
                        <div className={`h-full rounded-full bg-gradient-to-r ${item.grad} transition-[width] duration-1000`} style={{ width: `${p}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* FAB Escanear QR */}
      <Link
        to="/admin/scan"
        className="fixed bottom-24 lg:bottom-12 right-6 lg:right-12 z-40 w-fit max-w-[240px] bg-gradient-to-br from-primary to-primary-container text-on-primary rounded-2xl p-4 shadow-[0_8px_24px_rgba(124,106,247,0.28)] inline-flex items-center gap-3 hover:scale-105 active:scale-95 transition-transform duration-200 group overflow-hidden"
      >
        <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
        <span className="material-symbols-outlined text-3xl drop-shadow-sm">qr_code_scanner</span>
        <span className="font-body font-bold tracking-wide pr-2 hidden sm:inline drop-shadow-sm">Escanear QR</span>
      </Link>
    </div>
  );
}

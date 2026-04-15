import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  RefreshCw, Users, CheckCircle2, ClipboardList, Utensils,
  GlassWater, Cake, XCircle, PartyPopper, Clock, Armchair,
  Wifi, WifiOff, ChevronRight, Zap, TrendingUp,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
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
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
function pct(n: number, t: number) { return t > 0 ? Math.round((n / t) * 100) : 0; }

const activityMeta: Record<string, { Icon: LucideIcon; color: string; bg: string; label: string }> = {
  rsvp_confirmed: { Icon: CheckCircle2, color: 'text-green-400',  bg: 'bg-green-500/10',  label: 'Confirmó' },
  rsvp_declined:  { Icon: XCircle,      color: 'text-red-400',    bg: 'bg-red-500/10',    label: 'Declinó' },
  checked_in:     { Icon: PartyPopper,  color: 'text-blue-400',   bg: 'bg-blue-500/10',   label: 'Check-in' },
};

/* ── Skeleton ──────────────────────────────────────────── */
function DashSkeleton() {
  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex justify-between">
        <div className="space-y-2"><div className="skeleton h-7 w-32 rounded-xl" /><div className="skeleton h-3 w-24 rounded-lg" /></div>
        <div className="flex gap-2"><div className="skeleton w-11 h-11 rounded-2xl" /><div className="skeleton w-11 h-11 rounded-2xl" /></div>
      </div>
      <div className="skeleton h-24 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        {[0,1,2,3].map(i => <div key={i} className="skeleton h-28 rounded-2xl" />)}
      </div>
      <div className="skeleton h-24 rounded-2xl" />
      <div className="skeleton h-52 rounded-2xl" />
    </div>
  );
}

/* ── Stat Card ─────────────────────────────────────────── */
function StatCard({
  Icon, value, label, color, pct: p, barColor, sublabel,
}: {
  Icon: LucideIcon; value: number; label: string; color: string;
  pct?: number | null; barColor?: string; sublabel?: string;
}) {
  return (
    <div className="stat-card group">
      <div className={`w-8 h-8 rounded-xl ${color.replace('text-', 'bg-').replace('400','500/15')} flex items-center justify-center mb-3`}>
        <Icon size={16} className={color} />
      </div>
      <p className={`text-2xl font-bold tracking-tight ${color} animate-fade-in`}>{value.toLocaleString()}</p>
      <p className="text-white/55 text-xs mt-1 font-medium">{label}</p>
      {sublabel && <p className="text-white/35 text-[10px] mt-0.5">{sublabel}</p>}
      {p != null && barColor && (
        <div className="mt-3">
          <div className="progress-bar-sm">
            <div className={`h-full rounded-full ${barColor} transition-all duration-1000`} style={{ width: `${p}%` }} />
          </div>
          <p className="text-white/40 text-[10px] mt-1">{p}%</p>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [stats,    setStats]    = useState<DashboardStats | null>(null);
  const [event,    setEvent]    = useState<Event | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [guests,   setGuests]   = useState<GuestWithRedemptions[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSec,  setLastSec]  = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secRef   = useRef<ReturnType<typeof setInterval> | null>(null);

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
      setActivity(act.slice(0, 8));
      setGuests(gs);
      setLastSec(0);
    } catch (err) { if (import.meta.env.DEV) console.error(err); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => {
    if (autoRefresh) {
      timerRef.current = setInterval(() => load(true), AUTO_REFRESH);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [autoRefresh, load]);

  useEffect(() => {
    secRef.current = setInterval(() => setLastSec(s => s + 1), 1000);
    return () => { if (secRef.current) clearInterval(secRef.current); };
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <DashSkeleton />;

  const daysLeft  = event ? getDaysLeft(event.event_date) : null;
  const totalSeats = event?.total_seats || 0;
  const totalPersonas = guests.reduce((s, g) => s + 1 + g.plus_ones, 0);

  const rsvpPct    = pct(stats?.confirmedRsvp ?? 0, stats?.totalGuests ?? 1);
  const checkinPct = pct(stats?.checkedIn ?? 0, stats?.confirmedRsvp ?? 1);
  const seatPct    = totalSeats > 0 ? pct(stats?.seatsAssigned ?? 0, totalSeats) : 0;

  const groupStats = (() => {
    const map = new Map<string, { confirmed: number; total: number }>();
    guests.forEach(g => {
      const k = g.group_name || '(Sin grupo)';
      if (!map.has(k)) map.set(k, { confirmed: 0, total: 0 });
      const e = map.get(k)!;
      e.total++;
      if (g.status === 'confirmed' || g.status === 'attended') e.confirmed++;
    });
    return Array.from(map.entries())
      .map(([name, s]) => ({ name, ...s }))
      .sort((a, b) => {
        if (a.name === '(Sin grupo)') return 1;
        if (b.name === '(Sin grupo)') return -1;
        return b.confirmed - a.confirmed;
      });
  })();

  const lastUpdLabel = () => {
    if (lastSec < 5)  return 'ahora mismo';
    if (lastSec < 60) return `hace ${lastSec}s`;
    return `hace ${Math.floor(lastSec / 60)}m`;
  };

  const sinSilla = guests.filter(g => !g.seat_number && (g.status === 'confirmed' || g.status === 'attended')).length;

  return (
    <div className="animate-fade-in space-y-5">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Dashboard</h1>
          <div className="flex items-center gap-2 mt-1">
            {event && <p className="text-white/50 text-xs truncate max-w-[180px]">{event.title}</p>}
            <span className="text-white/20 text-xs">·</span>
            <p className="text-white/35 text-xs flex-none">{lastUpdLabel()}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-none">
          <button
            onClick={() => setAutoRefresh(a => !a)}
            title={autoRefresh ? 'Auto-refresh activo' : 'Auto-refresh pausado'}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl border transition-all active:scale-95
              ${autoRefresh
                ? 'bg-green-500/10 border-green-500/20 text-green-400'
                : 'bg-white/5 border-white/10 text-white/35'}`}
          >
            {autoRefresh ? <Wifi size={16} className="animate-pulse" /> : <WifiOff size={16} />}
          </button>
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl bg-white/5 border border-white/10 text-white/55 hover:text-white hover:bg-white/10 active:scale-95 transition-all disabled:opacity-30"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* ── Countdown hero ── */}
      {event && daysLeft !== null && (
        <div className="card-admin-accent p-5 flex items-center justify-between overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-r from-admin-accent/5 to-transparent pointer-events-none" />
          <div className="relative z-10">
            <p className="section-label mb-1"><Clock size={10} /> Cuenta regresiva</p>
            <p className="text-white font-semibold text-sm leading-snug mt-1 line-clamp-1">{event.location_name}</p>
            {sinSilla > 0 && (
              <div className="flex items-center gap-1.5 mt-2">
                <span className="badge-warning text-[10px]">⚠️ {sinSilla} sin silla</span>
              </div>
            )}
          </div>
          <div className="text-right flex-none ml-6 relative z-10">
            <p className="text-5xl font-black text-admin-accent leading-none tabular-nums"
               style={{ textShadow: '0 0 32px rgba(212,130,106,0.4)' }}>
              {daysLeft}
            </p>
            <p className="text-white/50 text-xs mt-1 font-medium">{daysLeft === 1 ? 'día' : 'días'}</p>
          </div>
        </div>
      )}

      {/* ── Alert si hay pendientes ── */}
      {stats && stats.pendingRsvp > 0 && (
        <Link to="/admin/guests?filter=invited"
          className="flex items-center gap-3 p-3.5 rounded-2xl bg-amber-500/8 border border-amber-500/18 active:scale-[0.99] transition-all">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center flex-none">
            <Clock size={15} className="text-amber-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-amber-300 text-sm font-semibold">{stats.pendingRsvp} personas sin confirmar</p>
            <p className="text-amber-400/60 text-xs">Toca para ver la lista</p>
          </div>
          <ChevronRight size={16} className="text-amber-400/50 flex-none" />
        </Link>
      )}

      {/* ── Stats 2×2 ── */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 stagger">
          <StatCard Icon={Users}        value={totalPersonas}       label="Personas"   color="text-white"        sublabel={`${guests.length} invitaciones`} />
          <StatCard Icon={CheckCircle2} value={stats.confirmedRsvp} label="RSVP Sí"    color="text-green-400"  pct={rsvpPct}    barColor="bg-green-400" />
          <StatCard Icon={ClipboardList}value={stats.checkedIn}     label="Check-in"   color="text-blue-400"   pct={checkinPct} barColor="bg-blue-400" />
          <StatCard Icon={XCircle}      value={stats.declinedRsvp}  label="Declinaron" color="text-red-400"    sublabel={`${pct(stats.declinedRsvp, stats.totalGuests)}% del total`} />
        </div>
      )}

      {/* ── Mini stats: pendientes/bebidas/pastel/sillas ── */}
      {stats && (
        <div className="card-admin p-4">
          <p className="section-label mb-4"><TrendingUp size={10} /> Resumen rápido</p>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { Icon: Clock,      val: stats.pendingRsvp,        label: 'Pendientes', color: 'text-amber-400',  bg: 'bg-amber-500/12' },
              { Icon: GlassWater, val: stats.drinkTotalQuantity,  label: 'Bebidas',   color: 'text-cyan-400',   bg: 'bg-cyan-500/12' },
              { Icon: Cake,       val: stats.cakeTotalQuantity,   label: 'Pastel',    color: 'text-pink-400',   bg: 'bg-pink-500/12' },
              { Icon: Armchair,   val: stats.seatsAssigned,       label: totalSeats > 0 ? `/${totalSeats}` : 'Sillas', color: 'text-indigo-400', bg: 'bg-indigo-500/12' },
            ].map(s => (
              <div key={s.label} className="text-center min-w-0">
                <div className={`w-8 h-8 rounded-xl ${s.bg} flex items-center justify-center mx-auto mb-1.5`}>
                  <s.Icon size={14} className={s.color} />
                </div>
                <p className={`text-lg font-bold ${s.color} tabular-nums leading-none`}>{s.val}</p>
                <p className="text-white/45 text-[9px] mt-0.5 leading-tight truncate">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Sillas progress ── */}
      {stats && totalSeats > 0 && (
        <div className="card-admin p-4">
          <div className="flex justify-between items-center mb-3">
            <p className="section-label"><Armchair size={10} /> Sillas asignadas</p>
            <span className="text-white/55 text-xs font-semibold tabular-nums">{stats.seatsAssigned}/{totalSeats} — {seatPct}%</span>
          </div>
          <div className="progress-bar">
            <div className="progress-bar-fill bg-indigo-400" style={{ width: `${seatPct}%` }} />
          </div>
          {sinSilla > 0 && (
            <p className="text-amber-400/70 text-xs mt-2">{sinSilla} confirmados sin silla</p>
          )}
        </div>
      )}

      {/* ── Conversiones ── */}
      {stats && stats.checkedIn > 0 && (
        <div className="card-admin p-4 space-y-3">
          <p className="section-label"><Utensils size={10} /> Conversiones del evento</p>
          {[
            { label: 'RSVP → Llegada',   val: stats.checkedIn,      base: stats.confirmedRsvp, color: 'bg-blue-400' },
            { label: 'Llegada → Comida', val: stats.foodDelivered,   base: stats.checkedIn,     color: 'bg-orange-400' },
            { label: 'Llegada → Bebida', val: stats.drinksDelivered, base: stats.checkedIn,     color: 'bg-cyan-400' },
          ].map(item => {
            const p = item.base > 0 ? Math.round((item.val / item.base) * 100) : 0;
            return (
              <div key={item.label}>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-white/60">{item.label}</span>
                  <span className="text-white font-bold tabular-nums">{p}%</span>
                </div>
                <div className="progress-bar-sm">
                  <div className={`h-full rounded-full ${item.color} transition-all duration-1000`} style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Grupos ── */}
      {groupStats.length > 1 && (
        <div className="card-admin p-4">
          <p className="section-label mb-4"><Users size={10} /> Por grupo</p>
          <div className="space-y-3">
            {groupStats.slice(0, 7).map(g => {
              const p = pct(g.confirmed, g.total);
              return (
                <div key={g.name}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-white/75 truncate max-w-[55%] font-medium">{g.name}</span>
                    <span className="text-white/45 flex-none tabular-nums">{g.confirmed}/{g.total} <span className="text-white/30">({p}%)</span></span>
                  </div>
                  <div className="progress-bar-sm">
                    <div
                      className={`h-full rounded-full transition-all duration-1000 ${p >= 80 ? 'bg-green-400' : p >= 50 ? 'bg-amber-400' : 'bg-red-400'}`}
                      style={{ width: `${p}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {groupStats.length > 7 && (
              <p className="text-white/30 text-[11px] text-center">+{groupStats.length - 7} grupos más</p>
            )}
          </div>
        </div>
      )}

      {/* ── Actividad reciente ── */}
      <div className="card-admin p-4">
        <div className="flex items-center justify-between mb-4">
          <p className="section-label">Actividad reciente</p>
          <Link to="/admin/activity" className="text-admin-accent/70 text-[11px] font-semibold hover:text-admin-accent transition-colors flex items-center gap-0.5">
            Ver todo <ChevronRight size={12} />
          </Link>
        </div>
        {activity.length === 0 ? (
          <div className="py-8 text-center">
            <Clock size={24} className="mx-auto text-white/15 mb-2" />
            <p className="text-white/35 text-sm">Sin actividad aún</p>
          </div>
        ) : (
          <div className="space-y-1">
            {activity.map(item => {
              const meta = activityMeta[item.type];
              return (
                <div key={item.id} className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-white/[0.03] transition-colors">
                  <div className={`w-7 h-7 rounded-xl ${meta.bg} flex items-center justify-center flex-none`}>
                    <meta.Icon size={13} className={meta.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate leading-tight">{item.guestName}</p>
                    <p className={`text-[11px] ${meta.color} leading-tight`}>{meta.label}</p>
                  </div>
                  <span className="text-white/35 text-[11px] flex-none">{timeAgo(item.timestamp)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Quick actions ── */}
      <div className="grid grid-cols-2 gap-3 pb-2">
        <Link to="/admin/scan"
          className="flex items-center gap-3 p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 active:scale-95 transition-all">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center flex-none">
            <ClipboardList size={17} className="text-blue-400" />
          </div>
          <div>
            <p className="text-white text-sm font-semibold">Check-in</p>
            <p className="text-blue-400/70 text-xs">Escanear QR</p>
          </div>
        </Link>
        <Link to="/admin/live"
          className="flex items-center gap-3 p-4 rounded-2xl bg-green-500/10 border border-green-500/20 active:scale-95 transition-all">
          <div className="w-9 h-9 rounded-xl bg-green-500/15 flex items-center justify-center flex-none">
            <Zap size={17} className="text-green-400" />
          </div>
          <div>
            <p className="text-white text-sm font-semibold">En Vivo</p>
            <p className="text-green-400/70 text-xs">Llegadas</p>
          </div>
        </Link>
      </div>
    </div>
  );
}

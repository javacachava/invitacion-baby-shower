import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Users, CheckCircle2, ClipboardList, Utensils, GlassWater, Cake, XCircle, PartyPopper, Clock, Armchair } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { fetchDefaultEvent } from '../../services/events';
import { getRedemptionStats } from '../../services/redemptions';
import { fetchActivity } from '../../services/guests';
import type { DashboardStats, Event, ActivityItem } from '../../types';

function getDaysLeft(dateStr: string): number {
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'ahora mismo';
  if (m < 60) return `hace ${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h}h`;
  return `hace ${Math.floor(h / 24)}d`;
}

const activityMeta: Record<string, { Icon: LucideIcon; color: string; label: string }> = {
  rsvp_confirmed: { Icon: CheckCircle2, color: 'text-green-400',  label: 'Confirmó asistencia' },
  rsvp_declined:  { Icon: XCircle,      color: 'text-red-400',    label: 'Declinó la invitación' },
  checked_in:     { Icon: PartyPopper,  color: 'text-blue-400',   label: 'Hizo check-in' },
};

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [event, setEvent] = useState<Event | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      const ev = await fetchDefaultEvent();
      setEvent(ev);
      const [st, act] = await Promise.all([
        getRedemptionStats(ev.id),
        fetchActivity(ev.id),
      ]);
      setStats(st);
      setActivity(act.slice(0, 6));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
      </div>
    );
  }

  const daysLeft = event ? getDaysLeft(event.event_date) : null;
  const rsvpPct    = stats && stats.totalGuests > 0 ? Math.round((stats.confirmedRsvp / stats.totalGuests) * 100) : 0;
  const checkinPct = stats && stats.totalGuests > 0 ? Math.round((stats.checkedIn     / stats.totalGuests) * 100) : 0;
  const totalSeats = event?.total_seats || 0;
  const seatPct    = totalSeats > 0 && stats ? Math.round((stats.seatsAssigned / totalSeats) * 100) : 0;

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          {event && <p className="text-white/40 text-xs mt-0.5">{event.title}</p>}
        </div>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-white/50
                     hover:text-white hover:bg-white/10 transition-all disabled:opacity-30"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Countdown */}
      {event && daysLeft !== null && (
        <div className="glass-dark rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-white/40 text-xs">Faltan para el evento</p>
            <p className="text-white text-sm font-medium mt-0.5 leading-snug line-clamp-2 max-w-[200px]">
              {event.location_name}
            </p>
          </div>
          <div className="text-right flex-none ml-4">
            <p className="text-5xl font-bold text-admin-accent leading-none">{daysLeft}</p>
            <p className="text-white/40 text-xs mt-1">días</p>
          </div>
        </div>
      )}

      {/* Stats 2x2 — Total / RSVP / Check-in / Declinados */}
      {stats && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { Icon: Users,        val: stats.totalGuests,   label: 'Invitados',    color: 'text-white',       pct: null as number | null, barColor: '' },
            { Icon: CheckCircle2, val: stats.confirmedRsvp, label: 'RSVP Sí',      color: 'text-green-400',   pct: rsvpPct,               barColor: 'bg-green-400' },
            { Icon: ClipboardList,val: stats.checkedIn,     label: 'Check-in',     color: 'text-blue-400',    pct: checkinPct,            barColor: 'bg-blue-400' },
            { Icon: XCircle,      val: stats.declinedRsvp,  label: 'Declinaron',   color: 'text-red-400',     pct: null as number | null, barColor: '' },
          ].map(s => (
            <div key={s.label} className="glass-dark rounded-2xl p-4">
              <s.Icon size={18} className="mb-1.5 text-white/50" />
              <p className={`text-3xl font-bold ${s.color}`}>{s.val}</p>
              <p className="text-white/45 text-xs mt-0.5">{s.label}</p>
              {s.pct !== null && (
                <>
                  <div className="mt-2 h-1 rounded-full bg-white/10">
                    <div className={`h-full rounded-full ${s.barColor} transition-all duration-700`} style={{ width: `${s.pct}%` }} />
                  </div>
                  <p className="text-white/25 text-[10px] mt-0.5">{s.pct}%</p>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pendientes / Bebidas / Pastel / Sillas */}
      {stats && (
        <div className="glass-dark rounded-2xl p-4 grid grid-cols-4 gap-3">
          <div className="text-center">
            <Clock size={16} className="mx-auto text-yellow-400/60 mb-1" />
            <p className="text-xl font-bold text-yellow-400">{stats.pendingRsvp}</p>
            <p className="text-white/40 text-[10px]">Pendientes</p>
          </div>
          <div className="text-center">
            <GlassWater size={16} className="mx-auto text-cyan-400/60 mb-1" />
            <p className="text-xl font-bold text-cyan-400">{stats.drinkTotalQuantity}</p>
            <p className="text-white/40 text-[10px]">Bebidas</p>
          </div>
          <div className="text-center">
            <Cake size={16} className="mx-auto text-pink-400/60 mb-1" />
            <p className="text-xl font-bold text-pink-400">{stats.cakeTotalQuantity}</p>
            <p className="text-white/40 text-[10px]">Pastel</p>
          </div>
          <div className="text-center">
            <Armchair size={16} className="mx-auto text-indigo-400/60 mb-1" />
            <p className="text-xl font-bold text-indigo-400">{stats.seatsAssigned}</p>
            <p className="text-white/40 text-[10px]">
              {totalSeats > 0 ? `/${totalSeats} sillas` : 'Con silla'}
            </p>
          </div>
        </div>
      )}

      {/* Seats progress bar */}
      {stats && totalSeats > 0 && (
        <div className="glass-dark rounded-2xl p-4">
          <div className="flex justify-between items-center mb-2">
            <p className="text-white/60 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Armchair size={13} /> Sillas asignadas
            </p>
            <span className="text-white/60 text-xs">{stats.seatsAssigned}/{totalSeats} — {seatPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10">
            <div className="h-full rounded-full bg-indigo-400 transition-all duration-700" style={{ width: `${seatPct}%` }} />
          </div>
        </div>
      )}

      {/* Comida entregada + Conversiones */}
      {stats && stats.confirmedRsvp > 0 && (
        <div className="glass-dark rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between mb-1">
            <p className="text-white/60 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Utensils size={13} /> Comida: {stats.foodTotalQuantity} entregadas
            </p>
          </div>
          <p className="text-white/60 text-xs font-semibold uppercase tracking-wider">Conversiones</p>
          {[
            { label: 'RSVP → Llegada',    value: stats.checkedIn,          base: stats.confirmedRsvp, color: 'bg-blue-400' },
            { label: 'Llegada → Comida',  value: stats.foodDelivered,       base: stats.checkedIn,    color: 'bg-orange-400' },
            { label: 'Llegada → Bebida',  value: stats.drinksDelivered,     base: stats.checkedIn,    color: 'bg-cyan-400' },
          ].map(item => {
            const pct = item.base > 0 ? Math.round((item.value / item.base) * 100) : 0;
            return (
              <div key={item.label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-white/60">{item.label}</span>
                  <span className="text-white font-semibold">{pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10">
                  <div className={`h-full rounded-full ${item.color} transition-all duration-700`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent activity */}
      <div className="glass-dark rounded-2xl p-4">
        <p className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-3">Actividad reciente</p>
        {activity.length === 0 ? (
          <p className="text-white/30 text-sm text-center py-4">Sin actividad aún</p>
        ) : (
          <div className="space-y-3">
            {activity.map(item => {
              const meta = activityMeta[item.type];
              return (
                <div key={item.id} className="flex items-center gap-3">
                  <meta.Icon size={18} className={`flex-none ${meta.color}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{item.guestName}</p>
                    <p className={`text-xs ${meta.color}`}>{meta.label}</p>
                  </div>
                  <span className="text-white/25 text-[10px] flex-none whitespace-nowrap">{timeAgo(item.timestamp)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

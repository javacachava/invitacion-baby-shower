import { useEffect, useState, useCallback, useRef } from 'react';
import { Users, UserCheck, Clock, Wifi, WifiOff, RefreshCw, PartyPopper, TrendingUp } from 'lucide-react';
import { fetchDefaultEvent } from '../../services/events';
import { fetchAllGuests } from '../../services/guests';
import type { GuestWithRedemptions } from '../../types';

interface ArrivalEntry {
  id: string;
  name: string;
  groupName: string | null;
  plusOnes: number;
  checkedInAt: string;
}

function formatTime(ts: string): string {
  return new Date(ts).toLocaleTimeString('es-GT', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
  });
}

function formatTimeShort(ts: string): string {
  return new Date(ts).toLocaleTimeString('es-GT', {
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function elapsed(ts: string): string {
  const secs = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (secs < 60) return `hace ${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `hace ${mins}m`;
  return `hace ${Math.floor(mins / 60)}h`;
}

export default function LivePage() {
  const [arrivals, setArrivals] = useState<ArrivalEntry[]>([]);
  const [totalConfirmed, setTotalConfirmed] = useState(0);
  const [totalCapacity, setTotalCapacity] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [refreshing, setRefreshing] = useState(false);
  const [newArrivalIds, setNewArrivalIds] = useState<Set<string>>(new Set());
  const prevIdsRef = useRef<Set<string>>(new Set());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (isAuto = false) => {
    if (!isAuto) setRefreshing(true);
    try {
      const ev = await fetchDefaultEvent();
      const guests = await fetchAllGuests(ev.id);

      const attended = guests.filter((g: GuestWithRedemptions) => g.status === 'attended' && g.checked_in_at);
      const confirmed = guests.filter((g: GuestWithRedemptions) => g.status === 'confirmed' || g.status === 'attended');

      const entries: ArrivalEntry[] = attended
        .sort((a, b) => new Date(b.checked_in_at!).getTime() - new Date(a.checked_in_at!).getTime())
        .map(g => ({
          id: g.id,
          name: g.name,
          groupName: g.group_name,
          plusOnes: g.plus_ones,
          checkedInAt: g.checked_in_at!,
        }));

      // Detect newly arrived guests
      const newIds = new Set<string>();
      if (prevIdsRef.current.size > 0) {
        entries.forEach(e => {
          if (!prevIdsRef.current.has(e.id)) newIds.add(e.id);
        });
      }
      prevIdsRef.current = new Set(entries.map(e => e.id));

      if (newIds.size > 0) {
        setNewArrivalIds(newIds);
        setTimeout(() => setNewArrivalIds(new Set()), 3000);
      }

      // Total people (guests + companions)
      const totalPeople = attended.reduce((sum, g) => sum + g.plus_ones + 1, 0);
      const confirmedPeople = confirmed.reduce((sum, g) => sum + g.plus_ones + 1, 0);

      setArrivals(entries);
      setTotalConfirmed(totalPeople);
      setTotalCapacity(confirmedPeople);
      setLastRefresh(new Date());
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    intervalRef.current = setInterval(() => load(true), 15000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [load]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, []);

  const pct = totalCapacity > 0 ? Math.round((totalConfirmed / totalCapacity) * 100) : 0;
  const recentArrivals = arrivals.slice(0, 3);

  if (loading) {
    return (
      <div className="animate-fade-in space-y-4">
        <div className="skeleton h-10 w-40 rounded-xl" />
        <div className="grid grid-cols-2 gap-3">
          {[0,1].map(i => <div key={i} className="skeleton h-32 rounded-2xl" />)}
        </div>
        <div className="skeleton h-4 rounded-full" />
        <div className="skeleton h-8 w-48 rounded-xl" />
        <div className="space-y-2">
          {[0,1,2,3,4].map(i => <div key={i} className="skeleton h-16 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <span className="live-dot w-2.5 h-2.5" />
          </div>
          <h1 className="text-2xl font-bold text-white">En Vivo</h1>
        </div>
        <div className="flex items-center gap-2">
          {/* Online indicator */}
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border
            ${online
              ? 'text-green-400 bg-green-500/10 border-green-500/20'
              : 'text-red-400 bg-red-500/10 border-red-500/20'}`}
          >
            {online ? <Wifi size={12} /> : <WifiOff size={12} />}
            {online ? 'En línea' : 'Sin conexión'}
          </div>
          <button
            onClick={() => load(false)}
            disabled={refreshing}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 border border-white/10
                       text-white/60 hover:text-white hover:bg-white/10 active:scale-95 transition-all disabled:opacity-30"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Last refresh */}
      {lastRefresh && (
        <p className="text-white/35 text-xs -mt-2">
          Actualizado {lastRefresh.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
          <span className="text-white/20"> · auto cada 15s</span>
        </p>
      )}

      {/* Big counters */}
      <div className="grid grid-cols-2 gap-3">
        {/* Arrived */}
        <div className="card-admin rounded-2xl p-5 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/8 to-transparent pointer-events-none" />
          <div className="w-10 h-10 rounded-2xl bg-green-500/15 border border-green-500/20 flex items-center justify-center mx-auto mb-3">
            <UserCheck size={18} className="text-green-400" />
          </div>
          <p className="text-5xl font-black text-green-400 leading-none tracking-tight tabular-nums">
            {totalConfirmed}
          </p>
          <p className="text-white/55 text-xs mt-2 font-medium">Personas llegaron</p>
          <p className="text-white/30 text-[10px] mt-0.5">{arrivals.length} invitados</p>
        </div>

        {/* Pending */}
        <div className="card-admin rounded-2xl p-5 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-admin-accent/8 to-transparent pointer-events-none" />
          <div className="w-10 h-10 rounded-2xl bg-admin-accent/15 border border-admin-accent/20 flex items-center justify-center mx-auto mb-3">
            <Users size={18} className="text-admin-accent" />
          </div>
          <p className="text-5xl font-black text-admin-accent leading-none tracking-tight tabular-nums">
            {Math.max(0, totalCapacity - totalConfirmed)}
          </p>
          <p className="text-white/55 text-xs mt-2 font-medium">Por llegar</p>
          <p className="text-white/30 text-[10px] mt-0.5">de {totalCapacity} confirmados</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="card-admin rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp size={14} className="text-admin-accent" />
            <span className="text-white/70 text-sm font-medium">Asistencia</span>
          </div>
          <span className="text-white font-bold text-sm tabular-nums">{pct}%</span>
        </div>
        <div className="progress-bar" style={{ height: 10 }}>
          <div
            className="h-full rounded-full bg-gradient-to-r from-admin-accent to-admin-accent/70 transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-white/35 text-xs">
          {totalConfirmed} de {totalCapacity} personas confirmadas
        </p>
      </div>

      {/* Recent arrivals highlight */}
      {recentArrivals.length > 0 && (
        <div>
          <p className="section-label mb-2">Últimas llegadas</p>
          <div className="space-y-2">
            {recentArrivals.map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all duration-500
                  ${newArrivalIds.has(entry.id)
                    ? 'bg-green-500/20 border-green-400/40 shadow-[0_0_20px_rgba(34,197,94,0.2)]'
                    : idx === 0
                      ? 'bg-green-500/10 border-green-500/20'
                      : 'glass-dark border-white/[0.06]'
                  }`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-none font-bold text-sm
                  ${idx === 0 ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-white/6 text-white/50 border border-white/10'}`}
                >
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{entry.name}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {entry.groupName && (
                      <span className="text-white/45 text-xs truncate max-w-[100px]">{entry.groupName}</span>
                    )}
                    {entry.plusOnes > 0 && (
                      <span className="text-white/35 text-xs">+{entry.plusOnes}</span>
                    )}
                  </div>
                </div>
                <div className="text-right flex-none">
                  <p className={`text-xs font-medium ${idx === 0 ? 'text-green-400' : 'text-white/55'}`}>
                    {formatTimeShort(entry.checkedInAt)}
                  </p>
                  <p className="text-white/30 text-[10px] mt-0.5">{elapsed(entry.checkedInAt)}</p>
                </div>
                {newArrivalIds.has(entry.id) && (
                  <PartyPopper size={16} className="text-green-400 flex-none animate-bounce" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full arrivals list */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="section-label">Todos los check-ins</p>
          <span className="text-white/35 text-xs">{arrivals.length} total</span>
        </div>

        {arrivals.length === 0 ? (
          <div className="glass-dark rounded-2xl p-10 text-center border border-white/[0.06]">
            <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-3">
              <Clock size={24} className="text-white/20" />
            </div>
            <p className="text-white/50 text-sm font-medium">Sin llegadas aún</p>
            <p className="text-white/25 text-xs mt-1">Aparecerán aquí cuando los invitados hagan check-in</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {arrivals.map((entry) => (
              <div
                key={entry.id}
                className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border transition-all duration-500
                  ${newArrivalIds.has(entry.id)
                    ? 'bg-green-500/15 border-green-400/30'
                    : 'glass-dark border-white/[0.05]'
                  }`}
              >
                <div className="w-7 h-7 rounded-lg bg-green-500/15 border border-green-500/20 flex items-center justify-center flex-none">
                  <UserCheck size={13} className="text-green-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white/90 text-sm font-medium truncate">{entry.name}</p>
                  {(entry.groupName || entry.plusOnes > 0) && (
                    <p className="text-white/35 text-xs truncate">
                      {entry.groupName}{entry.plusOnes > 0 ? ` · +${entry.plusOnes}` : ''}
                    </p>
                  )}
                </div>
                <p className="text-white/45 text-xs flex-none">{formatTime(entry.checkedInAt)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}

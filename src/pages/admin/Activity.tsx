import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, CheckCircle2, XCircle, PartyPopper, Inbox } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { fetchActivity } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import type { ActivityItem } from '../../types';

const meta: Record<string, { Icon: LucideIcon; color: string; bg: string; label: string }> = {
  rsvp_confirmed: { Icon: CheckCircle2, color: 'text-green-400', bg: 'bg-green-500/15 border-green-500/20', label: 'Confirmó asistencia' },
  rsvp_declined:  { Icon: XCircle,      color: 'text-red-400',   bg: 'bg-red-500/15 border-red-500/20',   label: 'Declinó la invitación' },
  checked_in:     { Icon: PartyPopper,  color: 'text-blue-400',  bg: 'bg-blue-500/15 border-blue-500/20', label: 'Registró check-in' },
};

function formatDate(ts: string): string {
  const d = new Date(ts);
  return d.toLocaleString('es-GT', {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

type FilterKey = 'all' | 'rsvp_confirmed' | 'rsvp_declined' | 'checked_in';

export default function Activity() {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('all');

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      const ev = await fetchDefaultEvent();
      const data = await fetchActivity(ev.id);
      setItems(data);
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = filter === 'all' ? items : items.filter(i => i.type === filter);
  const counts: Record<FilterKey, number> = {
    all: items.length,
    rsvp_confirmed: items.filter(i => i.type === 'rsvp_confirmed').length,
    rsvp_declined: items.filter(i => i.type === 'rsvp_declined').length,
    checked_in: items.filter(i => i.type === 'checked_in').length,
  };

  if (loading) {
    return (
      <div className="animate-fade-in space-y-4">
        <div className="flex items-center justify-between">
          <div className="skeleton h-8 w-28 rounded-xl" />
          <div className="skeleton w-11 h-11 rounded-xl" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[0,1,2].map(i => <div key={i} className="skeleton h-16 rounded-xl" />)}
        </div>
        <div className="flex gap-2">
          {[0,1,2,3].map(i => <div key={i} className="skeleton h-11 w-24 rounded-xl" />)}
        </div>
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
        <h1 className="text-2xl font-bold text-white">Actividad</h1>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-white/60
                     hover:text-white hover:bg-white/10 active:scale-95 transition-all disabled:opacity-30"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="glass-dark rounded-xl p-3 text-center">
          <p className="text-2xl font-bold text-green-400">{counts.rsvp_confirmed}</p>
          <p className="text-xs text-white/60 mt-0.5">Confirmaron</p>
        </div>
        <div className="glass-dark rounded-xl p-3 text-center">
          <p className="text-2xl font-bold text-red-400">{counts.rsvp_declined}</p>
          <p className="text-xs text-white/60 mt-0.5">Declinaron</p>
        </div>
        <div className="glass-dark rounded-xl p-3 text-center">
          <p className="text-2xl font-bold text-blue-400">{counts.checked_in}</p>
          <p className="text-xs text-white/60 mt-0.5">Check-in</p>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex gap-2 flex-wrap">
        {([
          { key: 'all' as FilterKey,            label: 'Todo' },
          { key: 'rsvp_confirmed' as FilterKey, label: 'Confirmaron' },
          { key: 'rsvp_declined' as FilterKey,  label: 'Declinaron' },
          { key: 'checked_in' as FilterKey,     label: 'Check-in' },
        ]).map(f => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border min-h-[44px] active:scale-95
              ${filter === f.key
                ? 'bg-admin-accent/20 text-admin-accent border-admin-accent/30'
                : 'bg-white/5 text-white/55 border-white/10 hover:bg-white/10 hover:text-white/75'
              }`}
          >
            {f.label} <span className="opacity-60 text-xs">({counts[f.key]})</span>
          </button>
        ))}
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <div className="glass-dark rounded-2xl p-10 text-center">
          <Inbox size={32} className="mx-auto text-white/20 mb-2" />
          <p className="text-white/40 text-sm">Sin actividad que mostrar</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(item => {
            const m = meta[item.type];
            return (
              <div key={item.id} className={`flex items-center gap-3 p-3.5 rounded-2xl border ${m.bg}`}>
                <m.Icon size={18} className={`flex-none ${m.color}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{item.guestName}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <p className={`text-xs ${m.color}`}>{m.label}</p>
                    {item.groupName && (
                      <span className="text-white/55 text-xs truncate max-w-[100px]">· {item.groupName}</span>
                    )}
                  </div>
                </div>
                <p className="text-white/55 text-xs flex-none text-right">{formatDate(item.timestamp)}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

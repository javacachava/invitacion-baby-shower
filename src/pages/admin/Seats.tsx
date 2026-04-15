import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Armchair, X, Search, ChevronDown, ChevronRight, MoreVertical, SortAsc, Filter } from 'lucide-react';
import { fetchAllGuests, updateGuest } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import type { GuestWithRedemptions } from '../../types';

// --- Seat prefix color system ---
// Prefix rules (order matters — longer match first):
//   ARO → Rosario  (rose)
//   AR  → Reina    (violet)
//   AL  → Luis     (sky)
//   (anything else) → gray
interface PrefixConfig {
  prefix: string;
  label: string;
  bg: string;       // badge bg
  text: string;     // badge text
  border: string;   // badge border
  ring: string;     // input ring color
  inputBg: string;
  inputText: string;
}

const PREFIX_CONFIGS: PrefixConfig[] = [
  {
    prefix: 'ARO',
    label: 'Rosario',
    bg: 'bg-rose-500/20',
    text: 'text-rose-300',
    border: 'border-rose-500/30',
    ring: 'focus:border-rose-400/60',
    inputBg: 'bg-rose-500/10 border-rose-500/20',
    inputText: 'text-rose-300',
  },
  {
    prefix: 'AR',
    label: 'Reina',
    bg: 'bg-violet-500/20',
    text: 'text-violet-300',
    border: 'border-violet-500/30',
    ring: 'focus:border-violet-400/60',
    inputBg: 'bg-violet-500/10 border-violet-500/20',
    inputText: 'text-violet-300',
  },
  {
    prefix: 'AL',
    label: 'Luis',
    bg: 'bg-sky-500/20',
    text: 'text-sky-300',
    border: 'border-sky-500/30',
    ring: 'focus:border-sky-400/60',
    inputBg: 'bg-sky-500/10 border-sky-500/20',
    inputText: 'text-sky-300',
  },
];

function getSeatConfig(seat: string | null): PrefixConfig | null {
  if (!seat) return null;
  const upper = seat.toUpperCase();
  return PREFIX_CONFIGS.find(c => upper.startsWith(c.prefix)) ?? null;
}

type ViewMode = 'grid' | 'table';

export default function Seats() {
  const [guests, setGuests] = useState<GuestWithRedemptions[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [search, setSearch] = useState('');
  const [showOnlyEmpty, setShowOnlyEmpty] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Draft system
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [pendingSaves, setPendingSaves] = useState<Set<string>>(new Set());

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const load = useCallback(async () => {
    try {
      const ev = await fetchDefaultEvent();
      const g = await fetchAllGuests(ev.id);
      setGuests(g);
    } catch (e) {
      if (import.meta.env.DEV) console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  async function saveDraft(guestId: string) {
    const val = drafts[guestId] ?? '';
    const current = guests.find(g => g.id === guestId)?.seat_number ?? '';
    if (val === current) return;
    setPendingSaves(prev => new Set([...prev, guestId]));
    try {
      await updateGuest(guestId, { seat_number: val.trim() || null });
      setGuests(prev => prev.map(g => g.id === guestId ? { ...g, seat_number: val.trim() || null } : g));
      setDrafts(prev => { const n = { ...prev }; delete n[guestId]; return n; });
    } catch {
      notify('Error al guardar silla');
    } finally {
      setPendingSaves(prev => { const n = new Set(prev); n.delete(guestId); return n; });
    }
  }

  async function saveAllDrafts() {
    const entries = Object.entries(drafts);
    if (entries.length === 0) return;
    setSavingAll(true);
    try {
      await Promise.all(entries.map(([id, val]) =>
        updateGuest(id, { seat_number: val.trim() || null })
      ));
      setGuests(prev => prev.map(g => {
        if (drafts[g.id] !== undefined) return { ...g, seat_number: drafts[g.id].trim() || null };
        return g;
      }));
      setDrafts({});
      notify(`✅ ${entries.length} sillas guardadas`);
    } catch {
      notify('Error al guardar');
    } finally {
      setSavingAll(false);
    }
  }

  const withSeat = guests.filter(g => g.seat_number);
  const withoutSeat = guests.filter(g => !g.seat_number);

  const statusDot: Record<string, string> = {
    invited: 'bg-blue-400',
    confirmed: 'bg-green-400',
    declined: 'bg-red-400',
    attended: 'bg-purple-400',
  };

  const filteredGuests = useMemo(() => {
    const q = search.toLowerCase();
    return guests
      .filter(g => {
        const matchSearch = !q
          || g.name.toLowerCase().includes(q)
          || (g.group_name?.toLowerCase() ?? '').includes(q)
          || (g.seat_number?.toLowerCase() ?? '').includes(q);
        const matchEmpty = !showOnlyEmpty || !g.seat_number;
        return matchSearch && matchEmpty;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [guests, search, showOnlyEmpty]);

  const groupedForTable = useMemo(() => {
    const map = new Map<string, GuestWithRedemptions[]>();
    filteredGuests.forEach(g => {
      const key = g.group_name || '(Sin grupo)';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(g);
    });
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === '(Sin grupo)') return 1;
      if (b === '(Sin grupo)') return -1;
      return a.localeCompare(b, 'es');
    });
  }, [filteredGuests]);

  // Grid mode: seats sorted & colored
  const gridSeats = useMemo(() => {
    return [...filteredGuests].sort((a, b) => {
      const sa = a.seat_number ?? '';
      const sb = b.seat_number ?? '';
      if (!sa && !sb) return a.name.localeCompare(b.name, 'es');
      if (!sa) return 1;
      if (!sb) return -1;
      // Sort by prefix config order then numeric
      const ca = PREFIX_CONFIGS.findIndex(c => sa.toUpperCase().startsWith(c.prefix));
      const cb = PREFIX_CONFIGS.findIndex(c => sb.toUpperCase().startsWith(c.prefix));
      if (ca !== cb) return (ca === -1 ? 99 : ca) - (cb === -1 ? 99 : cb);
      const na = parseInt(sa.replace(/\D/g, ''));
      const nb = parseInt(sb.replace(/\D/g, ''));
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return sa.localeCompare(sb);
    });
  }, [filteredGuests]);

  const pendingDraftCount = Object.keys(drafts).length;
  const assignPct = guests.length > 0 ? Math.round((withSeat.length / guests.length) * 100) : 0;

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-3 pb-4">
      {toast && (
        <div className="fixed left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl
                        bg-green-600/90 text-white text-sm font-medium text-center animate-slide-up shadow-xl"
          style={{ bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-white">Sillas</h1>
          <p className="text-white/40 text-xs mt-0.5 truncate">
            {withSeat.length} asignadas · {withoutSeat.length} pendientes
          </p>
        </div>

        {/* Save drafts button */}
        {pendingDraftCount > 0 && (
          <button onClick={saveAllDrafts} disabled={savingAll}
            className="px-3 min-h-[44px] rounded-xl bg-indigo-500 text-white text-sm font-semibold
                       hover:bg-indigo-400 transition-all disabled:opacity-50 flex items-center gap-1.5 flex-none">
            {savingAll ? '...' : `Guardar ${pendingDraftCount}`}
          </button>
        )}

        {/* Hamburger menu */}
        <div className="relative flex-none" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(o => !o)}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 border border-white/10
                       text-white/60 hover:bg-white/10 transition-all flex items-center justify-center">
            <MoreVertical size={18} />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl bg-[#1A2235] border border-white/10
                            shadow-2xl z-40 overflow-hidden animate-fade-in">
              <div className="p-1.5 space-y-0.5">
                <p className="text-white/30 text-[10px] font-semibold uppercase tracking-wider px-3 pt-2 pb-1">Vista</p>
                <button
                  onClick={() => { setViewMode('table'); setMenuOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors
                    ${viewMode === 'table' ? 'bg-indigo-500/20 text-indigo-300' : 'text-white/70 hover:bg-white/5'}`}>
                  <SortAsc size={15} />
                  Por grupo
                  {viewMode === 'table' && <span className="ml-auto text-indigo-400 text-xs">✓</span>}
                </button>
                <button
                  onClick={() => { setViewMode('grid'); setMenuOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors
                    ${viewMode === 'grid' ? 'bg-indigo-500/20 text-indigo-300' : 'text-white/70 hover:bg-white/5'}`}>
                  <Armchair size={15} />
                  Por silla
                  {viewMode === 'grid' && <span className="ml-auto text-indigo-400 text-xs">✓</span>}
                </button>

                <div className="my-1 border-t border-white/5" />
                <p className="text-white/30 text-[10px] font-semibold uppercase tracking-wider px-3 pt-1 pb-1">Filtros</p>
                <button
                  onClick={() => { setShowOnlyEmpty(s => !s); setMenuOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors
                    ${showOnlyEmpty ? 'bg-orange-500/20 text-orange-300' : 'text-white/70 hover:bg-white/5'}`}>
                  <Filter size={15} />
                  Sin silla
                  {showOnlyEmpty && <span className="ml-auto text-orange-400 text-xs">✓</span>}
                </button>
              </div>

              {/* Legend */}
              <div className="border-t border-white/5 p-3">
                <p className="text-white/30 text-[10px] font-semibold uppercase tracking-wider mb-2">Prefijos</p>
                <div className="space-y-1.5">
                  {PREFIX_CONFIGS.map(c => (
                    <div key={c.prefix} className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${c.bg} ${c.text} ${c.border}`}>
                        {c.prefix}xx
                      </span>
                      <span className="text-white/50 text-xs">{c.label}</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg text-xs font-bold border bg-white/5 text-white/40 border-white/10">
                      otros
                    </span>
                    <span className="text-white/50 text-xs">Sin grupo</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="glass-dark rounded-2xl p-3.5">
        <div className="flex justify-between text-xs text-white/50 mb-2">
          <span className="flex items-center gap-1.5">
            <Armchair size={12} /> Asignación
          </span>
          <span>{withSeat.length}/{guests.length} — {assignPct}%</span>
        </div>
        <div className="h-2 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-indigo-400 transition-all duration-700"
            style={{ width: `${assignPct}%` }}
          />
        </div>
        {/* Color legend mini */}
        <div className="flex flex-wrap gap-2 mt-3">
          {PREFIX_CONFIGS.map(c => {
            const count = guests.filter(g => g.seat_number?.toUpperCase().startsWith(c.prefix)).length;
            return (
              <div key={c.prefix} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs ${c.bg} ${c.text} ${c.border}`}>
                <span className="font-bold">{c.prefix}</span>
                <span className="text-white/40">·</span>
                <span>{c.label}</span>
                <span className="opacity-60 ml-0.5">({count})</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
        <input
          ref={searchRef}
          type="text"
          placeholder="Buscar nombre, grupo o silla..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-8 pr-8 py-3 rounded-xl bg-white/5 border border-white/10 text-white
                     placeholder-white/25 focus:outline-none focus:border-admin-accent/40 text-sm min-h-[44px]"
        />
        {search && (
          <button onClick={() => setSearch('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors p-1">
            <X size={13} />
          </button>
        )}
      </div>

      {/* Pending drafts bar */}
      {pendingDraftCount > 0 && (
        <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
          <p className="text-indigo-300 text-xs">{pendingDraftCount} cambios sin guardar</p>
          <div className="flex gap-3">
            <button onClick={() => setDrafts({})} className="text-white/40 text-xs hover:text-white/60 transition-colors">
              Descartar
            </button>
            <button onClick={saveAllDrafts} disabled={savingAll}
              className="text-indigo-300 text-xs font-semibold hover:text-indigo-200 transition-colors">
              {savingAll ? 'Guardando...' : 'Guardar todo'}
            </button>
          </div>
        </div>
      )}

      {/* GRID MODE — visual seat chips */}
      {viewMode === 'grid' && (
        <div className="space-y-2">
          {gridSeats.length === 0 ? (
            <div className="glass-dark rounded-2xl p-8 text-center">
              <Armchair size={28} className="mx-auto text-white/20 mb-2" />
              <p className="text-white/40 text-sm">Sin resultados</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {gridSeats.map(g => {
                const draftVal = drafts[g.id];
                const displayVal = draftVal !== undefined ? draftVal : (g.seat_number ?? '');
                const isDirty = draftVal !== undefined && draftVal !== (g.seat_number ?? '');
                const isSavingThis = pendingSaves.has(g.id);
                const cfg = getSeatConfig(displayVal);
                return (
                  <div key={g.id}
                    className={`glass-dark rounded-2xl px-3.5 py-2.5 flex items-center gap-3
                      ${isDirty ? 'ring-1 ring-indigo-500/30' : ''}`}>
                    {/* Seat chip */}
                    <div className={`flex-none w-16 text-center px-2 py-2 rounded-xl border font-bold text-sm
                      ${cfg
                        ? `${cfg.bg} ${cfg.text} ${cfg.border}`
                        : displayVal
                          ? 'bg-white/10 text-white/70 border-white/15'
                          : 'bg-orange-500/10 text-orange-400 border-dashed border-orange-500/25'
                      }`}>
                      {displayVal || '–'}
                    </div>

                    {/* Guest info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full flex-none ${statusDot[g.status] || 'bg-gray-400'}`} />
                        <p className="text-white text-sm font-semibold truncate">{g.name}</p>
                        {g.plus_ones > 0 && (
                          <span className="text-purple-400 text-xs flex-none">+{g.plus_ones}</span>
                        )}
                      </div>
                      {cfg && (
                        <p className={`text-xs mt-0.5 ${cfg.text} opacity-70`}>{cfg.label}</p>
                      )}
                    </div>

                    {/* Input */}
                    <div className="flex items-center gap-1.5 flex-none">
                      <input
                        type="text"
                        inputMode="text"
                        value={displayVal}
                        placeholder="AL01"
                        onChange={e => setDrafts(prev => ({ ...prev, [g.id]: e.target.value }))}
                        onBlur={() => saveDraft(g.id)}
                        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                        className={`w-20 px-2 py-2.5 rounded-xl text-xs font-bold text-center
                                    focus:outline-none transition-all min-h-[44px]
                                    ${isDirty
                                      ? 'bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 focus:border-indigo-400/70'
                                      : cfg
                                        ? `border ${cfg.inputBg} ${cfg.inputText} ${cfg.ring}`
                                        : displayVal
                                          ? 'bg-white/10 border border-white/15 text-white/70 focus:border-white/30'
                                          : 'bg-orange-500/10 border border-dashed border-orange-500/20 text-orange-400 focus:border-orange-400/50'
                                    }`}
                      />
                      {isSavingThis && (
                        <span className="w-3 h-3 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TABLE MODE — grouped by group_name */}
      {viewMode === 'table' && (
        <div className="space-y-2">
          {groupedForTable.map(([groupName, groupGuests]) => {
            const isCollapsed = collapsedGroups.has(groupName);
            const assigned = groupGuests.filter(g => (drafts[g.id] ?? g.seat_number)).length;
            return (
              <div key={groupName} className="glass-dark rounded-2xl overflow-hidden">
                <button
                  onClick={() => setCollapsedGroups(prev => {
                    const n = new Set(prev);
                    if (n.has(groupName)) n.delete(groupName); else n.add(groupName);
                    return n;
                  })}
                  className="w-full flex items-center gap-2.5 px-4 py-3 hover:bg-white/5 transition-colors min-h-[48px]">
                  {isCollapsed
                    ? <ChevronRight size={14} className="text-white/40 flex-none" />
                    : <ChevronDown size={14} className="text-white/40 flex-none" />}
                  <p className="text-white text-sm font-semibold flex-1 text-left truncate">{groupName}</p>
                  <span className="text-white/30 text-xs flex-none">{assigned}/{groupGuests.length}</span>
                </button>

                {!isCollapsed && (
                  <div className="border-t border-white/5">
                    {groupGuests.map((g, idx) => {
                      const draftVal = drafts[g.id];
                      const displayVal = draftVal !== undefined ? draftVal : (g.seat_number ?? '');
                      const isDirty = draftVal !== undefined && draftVal !== (g.seat_number ?? '');
                      const isSavingThis = pendingSaves.has(g.id);
                      const cfg = getSeatConfig(displayVal);
                      return (
                        <div key={g.id}
                          className={`flex items-center gap-3 px-4 py-2.5 transition-colors
                            ${idx > 0 ? 'border-t border-white/5' : ''}
                            ${isDirty ? 'bg-indigo-500/5' : ''}`}>
                          <span className={`w-1.5 h-1.5 rounded-full flex-none ${statusDot[g.status] || 'bg-gray-400'}`} />

                          {/* Name */}
                          <div className="flex-1 min-w-0">
                            <p className="text-white text-sm truncate">{g.name}</p>
                          </div>
                          {g.plus_ones > 0 && (
                            <span className="text-purple-400 text-xs flex-none">+{g.plus_ones}</span>
                          )}

                          {/* Seat number chip (read) */}
                          {displayVal && !isDirty && (
                            <span className={`flex-none px-2 py-0.5 rounded-lg text-xs font-bold border
                              ${cfg ? `${cfg.bg} ${cfg.text} ${cfg.border}` : 'bg-white/10 text-white/60 border-white/15'}`}>
                              {displayVal}
                            </span>
                          )}

                          {/* Input */}
                          <div className="flex items-center gap-1.5 flex-none">
                            <input
                              type="text"
                              inputMode="text"
                              value={displayVal}
                              placeholder="AL01"
                              onChange={e => setDrafts(prev => ({ ...prev, [g.id]: e.target.value }))}
                              onBlur={() => saveDraft(g.id)}
                              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                              className={`w-20 px-2 py-2.5 rounded-xl text-xs font-bold text-center
                                          focus:outline-none transition-all min-h-[44px]
                                          ${isDirty
                                            ? 'bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 focus:border-indigo-400/70'
                                            : cfg
                                              ? `border ${cfg.inputBg} ${cfg.inputText} ${cfg.ring}`
                                              : displayVal
                                                ? 'bg-white/10 border border-white/15 text-white/70 focus:border-white/30'
                                                : 'bg-orange-500/10 border border-dashed border-orange-500/20 text-orange-400 focus:border-orange-400/50'
                                          }`}
                            />
                            {isSavingThis && (
                              <span className="w-3 h-3 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {groupedForTable.length === 0 && (
            <div className="glass-dark rounded-2xl p-8 text-center">
              <Armchair size={28} className="mx-auto text-white/20 mb-2" />
              <p className="text-white/40 text-sm">Sin resultados</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

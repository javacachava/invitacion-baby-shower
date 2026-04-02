import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Armchair, X, LayoutList, Table2, Search, ChevronDown, ChevronRight } from 'lucide-react';
import { fetchAllGuests, updateGuest } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import type { GuestWithRedemptions } from '../../types';

type ViewMode = 'list' | 'table';

export default function Seats() {
  const [guests, setGuests] = useState<GuestWithRedemptions[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [search, setSearch] = useState('');
  const [showOnlyEmpty, setShowOnlyEmpty] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  // Table mode: all seats drafted locally before saving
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
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function saveSeat(guestId: string, seat: string) {
    setSavingId(guestId);
    try {
      await updateGuest(guestId, { seat_number: seat.trim() || null });
      setGuests(prev => prev.map(g => g.id === guestId ? { ...g, seat_number: seat.trim() || null } : g));
      setEditingId(null);
      notify('Silla actualizada');
    } catch {
      notify('Error al guardar');
    } finally {
      setSavingId(null);
    }
  }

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

  const withSeat = guests.filter(g => g.seat_number).sort((a, b) => {
    const na = parseInt(a.seat_number!);
    const nb = parseInt(b.seat_number!);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return (a.seat_number!).localeCompare(b.seat_number!);
  });
  const withoutSeat = guests.filter(g => !g.seat_number).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const statusDot: Record<string, string> = {
    invited: 'bg-blue-400', confirmed: 'bg-green-400',
    declined: 'bg-red-400', attended: 'bg-purple-400',
  };

  // Filtered guests for table mode
  const filteredGuests = useMemo(() => {
    const q = search.toLowerCase();
    return guests
      .filter(g => {
        const matchSearch = !q || g.name.toLowerCase().includes(q)
          || (g.group_name?.toLowerCase() ?? '').includes(q);
        const matchEmpty = !showOnlyEmpty || !g.seat_number;
        return matchSearch && matchEmpty;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [guests, search, showOnlyEmpty]);

  // Grouped for table mode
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

  const pendingDraftCount = Object.keys(drafts).length;

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-4">
      {toast && (
        <div className="fixed left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl
                        bg-green-600/90 text-white text-sm font-medium text-center animate-slide-up shadow-xl"
          style={{ bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">Sillas</h1>
          <p className="text-white/40 text-xs mt-0.5">
            {withSeat.length} asignadas · {withoutSeat.length} pendientes
          </p>
        </div>
        <div className="flex gap-2">
          {pendingDraftCount > 0 && (
            <button onClick={saveAllDrafts} disabled={savingAll}
              className="px-3 min-h-[44px] rounded-xl bg-indigo-500 text-white text-sm font-semibold
                         hover:bg-indigo-400 transition-all disabled:opacity-50 flex items-center gap-1.5">
              {savingAll ? 'Guardando...' : `Guardar ${pendingDraftCount}`}
            </button>
          )}
          <button onClick={() => setViewMode(v => v === 'list' ? 'table' : 'list')}
            className={`min-w-[44px] min-h-[44px] p-2.5 rounded-xl border transition-all flex items-center justify-center
              ${viewMode === 'table' ? 'bg-indigo-500/20 border-indigo-500/30 text-indigo-300' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}
            title={viewMode === 'table' ? 'Vista lista' : 'Vista tabla'}>
            {viewMode === 'table' ? <Table2 size={16} /> : <LayoutList size={16} />}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="glass-dark rounded-2xl p-4">
        <div className="flex justify-between text-xs text-white/50 mb-2">
          <span className="flex items-center gap-1.5"><Armchair size={12} /> Asignación</span>
          <span>{withSeat.length}/{guests.length} — {guests.length > 0 ? Math.round((withSeat.length / guests.length) * 100) : 0}%</span>
        </div>
        <div className="h-2 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-indigo-400 transition-all duration-700"
            style={{ width: `${guests.length > 0 ? (withSeat.length / guests.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* TABLE MODE */}
      {viewMode === 'table' && (
        <div className="space-y-3">
          {/* Toolbar */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                placeholder="Buscar invitado o grupo..."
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
            <button
              onClick={() => setShowOnlyEmpty(s => !s)}
              className={`px-3 py-3 rounded-xl border text-xs font-semibold transition-all min-h-[44px]
                ${showOnlyEmpty ? 'bg-orange-500/20 border-orange-500/30 text-orange-300' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}>
              Sin silla
            </button>
          </div>

          {pendingDraftCount > 0 && (
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
              <p className="text-indigo-300 text-xs">{pendingDraftCount} cambios sin guardar</p>
              <div className="flex gap-2">
                <button onClick={() => setDrafts({})} className="text-white/40 text-xs hover:text-white/60 transition-colors">Descartar</button>
                <button onClick={saveAllDrafts} disabled={savingAll}
                  className="text-indigo-300 text-xs font-semibold hover:text-indigo-200 transition-colors">
                  {savingAll ? 'Guardando...' : 'Guardar todo'}
                </button>
              </div>
            </div>
          )}

          {/* Groups */}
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
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-white/5 transition-colors">
                    {isCollapsed ? <ChevronRight size={14} className="text-white/40 flex-none" /> : <ChevronDown size={14} className="text-white/40 flex-none" />}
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
                        return (
                          <div key={g.id}
                            className={`flex items-center gap-3 px-4 py-2.5 transition-colors
                              ${idx > 0 ? 'border-t border-white/5' : ''}
                              ${isDirty ? 'bg-indigo-500/5' : ''}`}>
                            <span className={`w-1.5 h-1.5 rounded-full flex-none ${statusDot[g.status] || 'bg-gray-400'}`} />
                            <p className="text-white text-sm flex-1 truncate min-w-0">{g.name}</p>
                            {g.plus_ones > 0 && (
                              <span className="text-purple-400 text-xs flex-none">+{g.plus_ones}</span>
                            )}
                            <div className="flex items-center gap-1.5 flex-none">
                              <input
                                type="text"
                                inputMode="text"
                                value={displayVal}
                                placeholder="AL01"
                                maxLength={10}
                                onChange={e => setDrafts(prev => ({ ...prev, [g.id]: e.target.value }))}
                                onBlur={() => saveDraft(g.id)}
                                onKeyDown={e => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); } }}
                                className={`w-24 px-2 py-2.5 rounded-xl text-sm font-semibold text-center
                                            focus:outline-none transition-all min-h-[44px]
                                            ${isDirty
                                              ? 'bg-indigo-500/20 border border-indigo-400/40 text-indigo-200'
                                              : displayVal
                                                ? 'bg-indigo-500/10 border border-indigo-500/20 text-indigo-300'
                                                : 'bg-orange-500/10 border border-dashed border-orange-500/20 text-orange-400'}
                                            focus:border-indigo-400/60 focus:bg-indigo-500/20`}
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
        </div>
      )}

      {/* LIST MODE */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          {withSeat.length > 0 && (
            <div className="space-y-2">
              <p className="text-white/50 text-xs font-semibold uppercase tracking-wider">Con silla asignada</p>
              {withSeat.map(g => (
                <GuestSeatRow
                  key={g.id}
                  guest={g}
                  editingId={editingId}
                  editValue={editValue}
                  savingId={savingId}
                  statusDot={statusDot}
                  onEdit={(id, val) => { setEditingId(id); setEditValue(val); }}
                  onSave={saveSeat}
                  onCancel={() => setEditingId(null)}
                  onEditValueChange={setEditValue}
                />
              ))}
            </div>
          )}
          {withoutSeat.length > 0 && (
            <div className="space-y-2">
              <p className="text-orange-400/80 text-xs font-semibold uppercase tracking-wider">Sin silla asignada ({withoutSeat.length})</p>
              {withoutSeat.map(g => (
                <GuestSeatRow
                  key={g.id}
                  guest={g}
                  editingId={editingId}
                  editValue={editValue}
                  savingId={savingId}
                  statusDot={statusDot}
                  onEdit={(id, val) => { setEditingId(id); setEditValue(val); }}
                  onSave={saveSeat}
                  onCancel={() => setEditingId(null)}
                  onEditValueChange={setEditValue}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function GuestSeatRow({
  guest, editingId, editValue, savingId, statusDot,
  onEdit, onSave, onCancel, onEditValueChange,
}: {
  guest: GuestWithRedemptions;
  editingId: string | null;
  editValue: string;
  savingId: string | null;
  statusDot: Record<string, string>;
  onEdit: (id: string, val: string) => void;
  onSave: (id: string, val: string) => void;
  onCancel: () => void;
  onEditValueChange: (val: string) => void;
}) {
  const isEditing = editingId === guest.id;
  const isSaving  = savingId === guest.id;

  return (
    <div className="glass-dark rounded-2xl p-3.5 flex items-center gap-3">
      <span className={`w-2 h-2 rounded-full flex-none ${statusDot[guest.status] || 'bg-gray-400'}`} />
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-semibold truncate">{guest.name}</p>
        {guest.group_name && <p className="text-white/35 text-xs">{guest.group_name}</p>}
      </div>

      {isEditing ? (
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="text"
            value={editValue}
            maxLength={10}
            onChange={e => onEditValueChange(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') onSave(guest.id, editValue);
              if (e.key === 'Escape') onCancel();
            }}
            placeholder="Ej: AL01"
            autoFocus
            className="w-28 px-2 py-2.5 rounded-xl bg-white/10 border border-white/20 text-white text-sm
                       text-center focus:outline-none focus:border-indigo-400/60 placeholder-white/25 min-h-[44px]"
          />
          <button onClick={() => onSave(guest.id, editValue)} disabled={isSaving}
            className="px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-xs font-semibold
                       disabled:opacity-50 hover:bg-indigo-400 transition-all min-h-[44px]">
            {isSaving ? '...' : 'OK'}
          </button>
          <button onClick={onCancel}
            className="p-2.5 rounded-xl bg-white/10 text-white/50 hover:bg-white/15 transition-all flex items-center justify-center min-h-[44px]">
            <X size={16} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => onEdit(guest.id, guest.seat_number || '')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all min-h-[44px]
            ${guest.seat_number
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/30'
              : 'bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20'}`}
        >
          <Armchair size={14} /> {guest.seat_number || 'Asignar'}
        </button>
      )}
    </div>
  );
}

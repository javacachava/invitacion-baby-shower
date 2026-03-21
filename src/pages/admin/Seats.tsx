import { useEffect, useState, useCallback } from 'react';
import { Armchair, X } from 'lucide-react';
import { fetchAllGuests, updateGuest } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import type { GuestWithRedemptions } from '../../types';

export default function Seats() {
  const [guests, setGuests] = useState<GuestWithRedemptions[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
      await updateGuest(guestId, { seat_number: seat.trim() || undefined });
      setGuests(prev => prev.map(g => g.id === guestId ? { ...g, seat_number: seat.trim() || null } : g));
      setEditingId(null);
      notify('Silla actualizada');
    } catch {
      notify('Error al guardar');
    } finally {
      setSavingId(null);
    }
  }

  const withSeat    = guests.filter(g => g.seat_number).sort((a, b) => {
    // Sort numerically if possible
    const na = parseInt(a.seat_number!);
    const nb = parseInt(b.seat_number!);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return (a.seat_number!).localeCompare(b.seat_number!);
  });
  const withoutSeat = guests.filter(g => !g.seat_number).sort((a, b) => a.name.localeCompare(b.name));

  const statusDot: Record<string, string> = {
    invited: 'bg-blue-400', confirmed: 'bg-green-400',
    declined: 'bg-red-400', attended: 'bg-purple-400',
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-4">
      {toast && (
        <div className="fixed bottom-24 left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl
                        bg-green-600/90 text-white text-sm font-medium text-center animate-slide-up shadow-xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Mapa de Sillas</h1>
        <p className="text-white/40 text-xs mt-0.5">
          {withSeat.length} asignadas · {withoutSeat.length} sin asignar
        </p>
      </div>

      {/* Progress bar */}
      <div className="glass-dark rounded-2xl p-4">
        <div className="flex justify-between text-xs text-white/50 mb-2">
          <span>Asignación de sillas</span>
          <span>{guests.length > 0 ? Math.round((withSeat.length / guests.length) * 100) : 0}%</span>
        </div>
        <div className="h-2 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-indigo-400 transition-all duration-700"
            style={{ width: `${guests.length > 0 ? (withSeat.length / guests.length) * 100 : 0}%` }}
          />
        </div>
        <p className="text-white/30 text-xs mt-2">{withSeat.length} de {guests.length} invitados tienen silla asignada</p>
      </div>

      {/* Assigned seats */}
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

      {/* Without seat */}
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
            value={editValue}
            onChange={e => onEditValueChange(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') onSave(guest.id, editValue);
              if (e.key === 'Escape') onCancel();
            }}
            placeholder="Ej: 14"
            autoFocus
            className="w-20 px-2 py-1.5 rounded-lg bg-white/10 border border-white/20 text-white text-sm
                       text-center focus:outline-none focus:border-indigo-400/60 placeholder-white/25"
          />
          <button onClick={() => onSave(guest.id, editValue)} disabled={isSaving}
            className="px-3 py-1.5 rounded-lg bg-indigo-500 text-white text-xs font-semibold
                       disabled:opacity-50 hover:bg-indigo-400 transition-all">
            {isSaving ? '...' : 'OK'}
          </button>
          <button onClick={onCancel}
            className="p-1.5 rounded-lg bg-white/10 text-white/50 hover:bg-white/15 transition-all flex items-center justify-center">
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => onEdit(guest.id, guest.seat_number || '')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all
            ${guest.seat_number
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/30'
              : 'bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20'}`}
        >
          <Armchair size={13} /> {guest.seat_number || 'Asignar'}
        </button>
      )}
    </div>
  );
}

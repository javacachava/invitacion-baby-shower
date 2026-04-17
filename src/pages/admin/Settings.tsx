import { useEffect, useState, useCallback, useRef } from 'react';
import { Trash2, Upload, AlertTriangle } from 'lucide-react';
import { fetchDefaultEvent, updateEvent } from '../../services/events';
import { batchRecalculateQuotas, fetchAllGuests } from '../../services/guests';
import { supabase } from '../../lib/supabase';
import { applyEventColors } from '../../lib/eventColors';
import WelcomeScreen from '../../components/WelcomeScreen';
import type { Event } from '../../types';

/* ============================================================
   Helper sub-components (iOS-style)
   ============================================================ */

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-surface-container rounded-2xl overflow-hidden shadow-sm border border-outline-variant/10">
      <div className="px-4 py-2 bg-surface-container-low/50">
        <span className="text-[10px] uppercase tracking-widest font-bold text-on-surface-variant">{label}</span>
      </div>
      <div className="divide-y divide-outline-variant/10">{children}</div>
    </div>
  );
}

function Row({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={`p-4 ${className ?? ''}`}>{children}</div>;
}

function FieldRow({
  label, value, onChange, type = 'text', placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <Row>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-on-surface">{label}</span>
        <input
          type={type}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-surface-container-highest text-on-surface px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 border-0 placeholder:text-on-surface-variant/50 transition-all text-sm"
        />
      </label>
    </Row>
  );
}

function TextAreaRow({
  label, value, onChange, rows = 3, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <Row>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-on-surface">{label}</span>
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder}
          className="w-full bg-surface-container-highest text-on-surface px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 border-0 placeholder:text-on-surface-variant/50 transition-all text-sm resize-none"
        />
      </label>
    </Row>
  );
}

function ToggleRow({
  title, description, checked, onChange,
}: {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Row className="flex justify-between items-center">
      <div className="min-w-0 flex-1 pr-4">
        <span className="block text-on-surface font-medium text-sm">{title}</span>
        {description && <span className="text-xs text-on-surface-variant">{description}</span>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-surface-container-highest'}`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform translate-y-0.5 ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`}
        />
      </button>
    </Row>
  );
}

function StepperRow({
  label, value, onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <Row className="flex justify-between items-center">
      <span className="text-on-surface font-medium text-sm">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, value - 1))}
          className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-primary hover:bg-surface-bright transition-colors"
        >
          <span className="material-symbols-outlined text-sm">remove</span>
        </button>
        <span className="text-on-surface font-bold w-5 text-center tabular-nums">{value}</span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-primary hover:bg-surface-bright transition-colors"
        >
          <span className="material-symbols-outlined text-sm">add</span>
        </button>
      </div>
    </Row>
  );
}

function ColorRow({
  label, value, onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Row className="flex items-center gap-3">
      <input
        type="color"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-10 h-10 rounded-xl border border-outline-variant/20 cursor-pointer bg-transparent shrink-0"
        style={{ padding: '2px' }}
      />
      <div className="flex-1 min-w-0">
        <p className="text-on-surface font-medium text-sm">{label}</p>
        <input
          type="text"
          value={value}
          onChange={e => { if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) onChange(e.target.value); }}
          className="bg-transparent text-on-surface-variant text-xs font-mono focus:outline-none focus:text-on-surface transition-colors w-24"
        />
      </div>
    </Row>
  );
}

function ImageCard({
  label, src, onUpload, onClear, uploading,
}: {
  label: string;
  src: string | null | undefined;
  onUpload: (file: File) => void;
  onClear: () => void;
  uploading?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-on-surface-variant font-medium">{label}</span>
      <div className="relative rounded-xl overflow-hidden bg-surface-container-highest border border-outline-variant/15 aspect-video flex items-center justify-center">
        {src ? (
          <>
            <img src={src} alt={label} className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={onClear}
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-500/80 transition-all"
            >
              <Trash2 size={13} />
            </button>
          </>
        ) : (
          <div className="text-on-surface-variant/50 text-xs text-center px-4">
            <span className="material-symbols-outlined text-3xl block mb-1 opacity-50">image</span>
            Sin imagen
          </div>
        )}
        {uploading && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="flex items-center justify-center gap-2 py-2 rounded-xl bg-surface-container-highest text-on-surface-variant text-xs hover:bg-surface-bright transition-all disabled:opacity-50"
      >
        <Upload size={13} />
        {uploading ? 'Subiendo...' : 'Subir imagen'}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) { onUpload(f); e.target.value = ''; } }}
      />
    </div>
  );
}

const DEFAULT_COLORS = {
  color_primary:    '#c47a8a',
  color_secondary:  '#9b7fa6',
  color_background: '#fdf6f0',
  color_accent:     '#b5836e',
  color_text:       '#3d2c2c',
  admin_color_accent: '#c97d6e',
};

function formatPreviewDate(iso: string): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  try {
    const d = new Date(iso);
    const date = d.toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'America/El_Salvador' });
    const time = d.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/El_Salvador' });
    return { date: date.charAt(0).toUpperCase() + date.slice(1), time };
  } catch {
    return { date: '', time: '' };
  }
}

/* ============================================================
   Main Settings
   ============================================================ */
export default function Settings() {
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [seatCount, setSeatCount] = useState(0);
  const [showPreview, setShowPreview] = useState(false);
  const [showRecalcModal, setShowRecalcModal] = useState(false);
  const [recalcLoading, setRecalcLoading] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Dirty tracking
  const [initial, setInitial] = useState<Partial<Event> | null>(null);

  // ── General ──
  const [title, setTitle] = useState('');
  const [babyName, setBabyName] = useState('');
  const [parentsNames, setParentsNames] = useState('');
  const [eventDatePart, setEventDatePart] = useState('');
  const [eventTimePart, setEventTimePart] = useState('');
  const [locationName, setLocationName] = useState('');
  const [locationMapsUrl, setLocationMapsUrl] = useState('');
  const [dressCode, setDressCode] = useState('');
  const [dressCodeDetail, setDressCodeDetail] = useState('');
  const [description, setDescription] = useState('');
  const [parentsMessage, setParentsMessage] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [whatsappMessage, setWhatsappMessage] = useState('');

  // ── Media ──
  const [coverUrl, setCoverUrl] = useState('');
  const [parentsPhoto1, setParentsPhoto1] = useState('');
  const [parentsPhoto2, setParentsPhoto2] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);
  const dragItem = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);

  // ── Colors ──
  const [colorPrimary, setColorPrimary] = useState(DEFAULT_COLORS.color_primary);
  const [colorSecondary, setColorSecondary] = useState(DEFAULT_COLORS.color_secondary);
  const [colorBackground, setColorBackground] = useState(DEFAULT_COLORS.color_background);
  const [colorAccent, setColorAccent] = useState(DEFAULT_COLORS.color_accent);
  const [colorText, setColorText] = useState(DEFAULT_COLORS.color_text);
  const [adminColorAccent, setAdminColorAccent] = useState(DEFAULT_COLORS.admin_color_accent);

  // ── Quotas ──
  const [foodPer, setFoodPer] = useState(1);
  const [drinkPer, setDrinkPer] = useState(2);
  const [cakePer, setCakePer] = useState(1);
  const [totalSeats, setTotalSeats] = useState(80);
  const [seatPrefix, setSeatPrefix] = useState('');

  // ── Welcome ──
  const [welcomeEnabled, setWelcomeEnabled] = useState(true);
  const [harmonyMsg, setHarmonyMsg] = useState('');
  const [gamesMsg, setGamesMsg] = useState('');

  // ── Visibility ──
  const [showGallery, setShowGallery] = useState(true);
  const [showPlaylist, setShowPlaylist] = useState(true);
  const [showGiftList, setShowGiftList] = useState(false);
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [giftListUrl, setGiftListUrl] = useState('');

  const notify = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      const ev = await fetchDefaultEvent();
      setEvent(ev);

      const d = new Date(ev.event_date);
      setEventDatePart(d.toLocaleDateString('en-CA', { timeZone: 'America/El_Salvador' }));
      setEventTimePart(d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' }));

      setTitle(ev.title ?? '');
      setBabyName(ev.baby_name ?? '');
      setParentsNames(ev.parents_names ?? '');
      setLocationName(ev.location_name ?? '');
      setLocationMapsUrl(ev.location_maps_url ?? '');
      setDressCode(ev.dress_code ?? '');
      setDressCodeDetail(ev.dress_code_detail ?? '');
      setDescription(ev.description ?? '');
      setParentsMessage(ev.parents_message ?? '');
      setWhatsappNumber(ev.whatsapp_number ?? '');
      setWhatsappMessage(ev.whatsapp_message ?? '');

      setCoverUrl(ev.cover_image_url ?? '');
      setParentsPhoto1(ev.parents_photo_url ?? '');
      setParentsPhoto2(ev.parents_photo_2_url ?? '');
      setGallery(ev.gallery_photos ?? []);

      setColorPrimary(ev.color_primary ?? DEFAULT_COLORS.color_primary);
      setColorSecondary(ev.color_secondary ?? DEFAULT_COLORS.color_secondary);
      setColorBackground(ev.color_background ?? DEFAULT_COLORS.color_background);
      setColorAccent(ev.color_accent ?? DEFAULT_COLORS.color_accent);
      setColorText(ev.color_text ?? DEFAULT_COLORS.color_text);
      setAdminColorAccent(ev.admin_color_accent ?? DEFAULT_COLORS.admin_color_accent);

      setFoodPer(ev.food_per_person ?? 1);
      setDrinkPer(ev.drink_per_person ?? 2);
      setCakePer(ev.cake_per_person ?? 1);
      setTotalSeats(ev.total_seats ?? 80);
      setSeatPrefix(ev.seat_prefix ?? '');

      setWelcomeEnabled(ev.welcome_enabled !== false);
      setHarmonyMsg(ev.welcome_harmony_msg ?? '');
      setGamesMsg(ev.welcome_games_msg ?? '');

      setShowGallery(ev.show_gallery !== false);
      setShowPlaylist(ev.show_playlist !== false);
      setShowGiftList(ev.show_gift_list === true);
      setPlaylistUrl(ev.playlist_url ?? '');
      setGiftListUrl(ev.gift_list_url ?? '');

      setInitial({ ...ev });

      const guests = await fetchAllGuests(ev.id);
      setSeatCount(guests.filter(g => g.seat_number != null).length);
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      notify('Error al cargar la configuración', false);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    applyEventColors({ color_accent: colorAccent, admin_color_accent: adminColorAccent });
  }, [colorAccent, adminColorAccent]);

  const buildUpdates = useCallback((): Partial<Event> => {
    const dateTime = eventDatePart && eventTimePart
      ? new Date(`${eventDatePart}T${eventTimePart}:00-06:00`).toISOString()
      : event?.event_date ?? '';
    return {
      title, baby_name: babyName, parents_names: parentsNames,
      event_date: dateTime,
      location_name: locationName, location_maps_url: locationMapsUrl || null,
      dress_code: dressCode || null, dress_code_detail: dressCodeDetail || null,
      description: description || null, parents_message: parentsMessage || null,
      whatsapp_number: whatsappNumber || null, whatsapp_message: whatsappMessage || null,
      cover_image_url: coverUrl || null,
      parents_photo_url: parentsPhoto1 || null,
      parents_photo_2_url: parentsPhoto2 || null,
      gallery_photos: gallery,
      color_primary: colorPrimary, color_secondary: colorSecondary,
      color_background: colorBackground, color_accent: colorAccent,
      color_text: colorText, admin_color_accent: adminColorAccent,
      food_per_person: foodPer, drink_per_person: drinkPer, cake_per_person: cakePer,
      total_seats: totalSeats, seat_prefix: seatPrefix || null,
      welcome_enabled: welcomeEnabled,
      welcome_harmony_msg: harmonyMsg || null,
      welcome_games_msg: gamesMsg || null,
      show_gallery: showGallery,
      show_playlist: showPlaylist,
      playlist_url: playlistUrl || null,
      show_gift_list: showGiftList,
      gift_list_url: giftListUrl || null,
    };
  }, [title, babyName, parentsNames, eventDatePart, eventTimePart, locationName, locationMapsUrl,
      dressCode, dressCodeDetail, description, parentsMessage, whatsappNumber, whatsappMessage,
      coverUrl, parentsPhoto1, parentsPhoto2, gallery,
      colorPrimary, colorSecondary, colorBackground, colorAccent, colorText, adminColorAccent,
      foodPer, drinkPer, cakePer, totalSeats, seatPrefix,
      welcomeEnabled, harmonyMsg, gamesMsg,
      showGallery, showPlaylist, playlistUrl, showGiftList, giftListUrl,
      event]);

  async function saveAll() {
    if (!event) return;
    setSaving(true);
    try {
      await updateEvent(event.id, buildUpdates());
      notify('Cambios guardados');
      await load();
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      notify('Error al guardar', false);
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    if (initial && event) {
      const d = new Date(initial.event_date ?? event.event_date);
      setEventDatePart(d.toLocaleDateString('en-CA', { timeZone: 'America/El_Salvador' }));
      setEventTimePart(d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' }));
      setTitle(initial.title ?? '');
      setBabyName(initial.baby_name ?? '');
      setParentsNames(initial.parents_names ?? '');
      setLocationName(initial.location_name ?? '');
      setLocationMapsUrl(initial.location_maps_url ?? '');
      setDressCode(initial.dress_code ?? '');
      setDressCodeDetail(initial.dress_code_detail ?? '');
      setDescription(initial.description ?? '');
      setParentsMessage(initial.parents_message ?? '');
      setWhatsappNumber(initial.whatsapp_number ?? '');
      setWhatsappMessage(initial.whatsapp_message ?? '');
      setCoverUrl(initial.cover_image_url ?? '');
      setParentsPhoto1(initial.parents_photo_url ?? '');
      setParentsPhoto2(initial.parents_photo_2_url ?? '');
      setGallery(initial.gallery_photos ?? []);
      setColorPrimary(initial.color_primary ?? DEFAULT_COLORS.color_primary);
      setColorSecondary(initial.color_secondary ?? DEFAULT_COLORS.color_secondary);
      setColorBackground(initial.color_background ?? DEFAULT_COLORS.color_background);
      setColorAccent(initial.color_accent ?? DEFAULT_COLORS.color_accent);
      setColorText(initial.color_text ?? DEFAULT_COLORS.color_text);
      setAdminColorAccent(initial.admin_color_accent ?? DEFAULT_COLORS.admin_color_accent);
      setFoodPer(initial.food_per_person ?? 1);
      setDrinkPer(initial.drink_per_person ?? 2);
      setCakePer(initial.cake_per_person ?? 1);
      setTotalSeats(initial.total_seats ?? 80);
      setSeatPrefix(initial.seat_prefix ?? '');
      setWelcomeEnabled(initial.welcome_enabled !== false);
      setHarmonyMsg(initial.welcome_harmony_msg ?? '');
      setGamesMsg(initial.welcome_games_msg ?? '');
      setShowGallery(initial.show_gallery !== false);
      setShowPlaylist(initial.show_playlist !== false);
      setShowGiftList(initial.show_gift_list === true);
      setPlaylistUrl(initial.playlist_url ?? '');
      setGiftListUrl(initial.gift_list_url ?? '');
      notify('Cambios descartados');
    }
  }

  // Upload helpers
  async function uploadToStorage(file: File, path: string): Promise<string> {
    const { error } = await supabase.storage.from('event-media').upload(path, file, { upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('event-media').getPublicUrl(path);
    return data.publicUrl;
  }
  async function handleImageUpload(field: string, file: File, onSuccess: (url: string) => void) {
    setUploadingField(field);
    try {
      const ext = file.name.split('.').pop();
      const path = `${field}-${Date.now()}.${ext}`;
      const url = await uploadToStorage(file, path);
      onSuccess(url);
    } catch {
      notify('Error al subir imagen. Verifica el bucket "event-media" en Supabase.', false);
    } finally {
      setUploadingField(null);
    }
  }
  async function handleGalleryUpload(file: File) {
    setUploadingField('gallery');
    try {
      const ext = file.name.split('.').pop();
      const path = `gallery-${Date.now()}.${ext}`;
      const url = await uploadToStorage(file, path);
      setGallery(prev => [...prev, url]);
    } catch {
      notify('Error al subir imagen de galería', false);
    } finally {
      setUploadingField(null);
    }
  }
  function handleGalleryDrop(dropIndex: number) {
    if (dragItem.current === null) return;
    const arr = [...gallery];
    const dragged = arr.splice(dragItem.current, 1)[0];
    arr.splice(dropIndex, 0, dragged);
    setGallery(arr);
    dragItem.current = null;
    dragOver.current = null;
  }
  async function handleRecalc() {
    if (!event) return;
    setRecalcLoading(true);
    setShowRecalcModal(false);
    try {
      const count = await batchRecalculateQuotas(event.id, foodPer, drinkPer, cakePer);
      notify(`${count} invitado${count !== 1 ? 's' : ''} actualizado${count !== 1 ? 's' : ''}`);
    } catch {
      notify('Error al recalcular', false);
    } finally {
      setRecalcLoading(false);
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-pulse-soft text-on-surface-variant text-sm">Cargando...</div>
    </div>
  );

  // Live preview values
  const preview = formatPreviewDate(eventDatePart && eventTimePart
    ? new Date(`${eventDatePart}T${eventTimePart}:00-06:00`).toISOString()
    : event?.event_date ?? '');
  const firstAddressLine = (locationMapsUrl?.match(/place\/([^/@]+)/i)?.[1] || '').replace(/\+/g, ' ').slice(0, 48);

  return (
    <div className="animate-fade-in pb-40">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-24 left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-xl text-white text-sm font-medium text-center animate-slide-up ${toast.ok ? 'bg-green-600/90' : 'bg-red-500/90'}`}
        >
          {toast.msg}
        </div>
      )}

      {/* Recalc modal */}
      {showRecalcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-6">
          <div className="bg-surface-container border border-outline-variant/15 rounded-2xl p-6 max-w-sm w-full space-y-4 animate-fade-in">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-on-surface font-semibold text-sm">¿Recalcular cuotas?</p>
                <p className="text-on-surface-variant text-xs mt-1 leading-relaxed">
                  Esta acción actualizará food_quota, drink_quota y cake_quota de cada invitado sin canjes,
                  según personas totales × cuota base. No se puede deshacer.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowRecalcModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-surface-container-highest text-on-surface text-sm font-medium hover:bg-surface-bright transition-all"
              >Cancelar</button>
              <button
                type="button"
                onClick={handleRecalc}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 transition-all"
              >Recalcular</button>
            </div>
          </div>
        </div>
      )}

      {/* Welcome preview overlay */}
      {showPreview && (
        <WelcomeScreen
          onContinue={() => setShowPreview(false)}
          harmonyMsg={harmonyMsg || undefined}
          gamesMsg={gamesMsg || undefined}
        />
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <p className="font-label text-[11px] uppercase tracking-[0.2em] text-primary-fixed-dim mb-2">Evento</p>
          <h1 className="font-headline text-3xl md:text-4xl text-on-surface leading-tight">Configuración</h1>
          {event && <p className="text-on-surface-variant text-sm mt-2 truncate">{event.title}</p>}
        </div>
        <div className="flex w-full md:w-auto gap-3 flex-none sticky top-16 md:static bg-surface/90 md:bg-transparent backdrop-blur-xl md:backdrop-blur-none z-20 py-2 md:py-0">
          <button
            type="button"
            onClick={discard}
            disabled={saving}
            className="flex-1 md:flex-none px-5 py-2.5 rounded-xl bg-surface-variant text-on-surface font-semibold text-sm hover:bg-surface-container-highest transition-colors disabled:opacity-50"
          >Descartar</button>
          <button
            type="button"
            onClick={saveAll}
            disabled={saving}
            className="flex-1 md:flex-none px-5 py-2.5 rounded-xl bg-gradient-to-br from-primary to-primary-container text-on-primary-fixed font-bold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:opacity-90 transition-opacity disabled:opacity-50"
          >{saving ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-6">
        {/* LEFT — settings groups */}
        <div className="flex-1 max-w-2xl space-y-6">
          {/* Info básica */}
          <Group label="Info básica">
            <FieldRow label="Nombre del evento" value={title} onChange={setTitle} />
            <FieldRow label="Nombre del bebé" value={babyName} onChange={setBabyName} />
            <FieldRow label="Nombre de los padres" value={parentsNames} onChange={setParentsNames} />
            <TextAreaRow label="Descripción" value={description} onChange={setDescription} rows={3} />
            <TextAreaRow label="Mensaje de los padres" value={parentsMessage} onChange={setParentsMessage} rows={3} placeholder="Frase especial para los invitados…" />
          </Group>

          {/* Fecha / Hora */}
          <Group label="Fecha / Hora">
            <Row>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-on-surface-variant">Fecha</span>
                  <input
                    type="date"
                    value={eventDatePart}
                    onChange={e => setEventDatePart(e.target.value)}
                    className="bg-surface-container-highest text-on-surface px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 border-0 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-on-surface-variant">Hora</span>
                  <input
                    type="time"
                    value={eventTimePart}
                    onChange={e => setEventTimePart(e.target.value)}
                    className="bg-surface-container-highest text-on-surface px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 border-0 text-sm"
                  />
                </label>
              </div>
            </Row>
          </Group>

          {/* Ubicación */}
          <Group label="Ubicación">
            <Row>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-container-highest flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>location_on</span>
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    value={locationName}
                    onChange={e => setLocationName(e.target.value)}
                    placeholder="Venue"
                    className="w-full bg-transparent text-on-surface font-medium focus:outline-none border-b border-outline-variant/20 focus:border-primary/50 py-1 transition-colors text-sm"
                  />
                  <input
                    type="text"
                    value={locationMapsUrl}
                    onChange={e => setLocationMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/…"
                    className="w-full bg-transparent text-on-surface-variant text-xs focus:outline-none border-b border-outline-variant/10 focus:border-primary/50 py-1 transition-colors"
                  />
                </div>
              </div>
            </Row>
            <FieldRow label="Dress code (resumen)" value={dressCode} onChange={setDressCode} placeholder="Blanco o pastel" />
            <FieldRow label="Detalle del dress code" value={dressCodeDetail} onChange={setDressCodeDetail} placeholder="Opcional" />
          </Group>

          {/* WhatsApp */}
          <Group label="WhatsApp">
            <FieldRow label="Número" value={whatsappNumber} onChange={setWhatsappNumber} placeholder="+503 XXXX XXXX" />
            <FieldRow label="Mensaje prellenado" value={whatsappMessage} onChange={setWhatsappMessage} placeholder="Hola, tengo una consulta sobre el Baby Shower…" />
          </Group>

          {/* Fotos */}
          <Group label="Fotos">
            <Row>
              <p className="text-on-surface-variant text-xs mb-4 flex items-center gap-1 flex-wrap">
                <span>Requiere bucket</span>
                <code className="text-on-surface bg-surface-container-highest px-1 rounded">event-media</code>
                <span>público en Supabase Storage.</span>
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <ImageCard
                    label="Foto de portada (hero)"
                    src={coverUrl}
                    onUpload={f => handleImageUpload('cover', f, url => setCoverUrl(url))}
                    onClear={() => setCoverUrl('')}
                    uploading={uploadingField === 'cover'}
                  />
                </div>
                <ImageCard
                  label="Foto de padres 1"
                  src={parentsPhoto1}
                  onUpload={f => handleImageUpload('parents1', f, url => setParentsPhoto1(url))}
                  onClear={() => setParentsPhoto1('')}
                  uploading={uploadingField === 'parents1'}
                />
                <ImageCard
                  label="Foto de padres 2"
                  src={parentsPhoto2}
                  onUpload={f => handleImageUpload('parents2', f, url => setParentsPhoto2(url))}
                  onClear={() => setParentsPhoto2('')}
                  uploading={uploadingField === 'parents2'}
                />
              </div>

              <div className="mt-5 space-y-2">
                <p className="text-on-surface-variant text-xs font-medium">Galería (arrastra para reordenar)</p>
                <div className="grid grid-cols-3 md:grid-cols-4 gap-2.5">
                  {gallery.map((url, i) => (
                    <div
                      key={url + i}
                      draggable
                      onDragStart={() => { dragItem.current = i; }}
                      onDragOver={e => { e.preventDefault(); dragOver.current = i; }}
                      onDrop={() => handleGalleryDrop(i)}
                      onDragEnd={() => { dragItem.current = null; dragOver.current = null; }}
                      className="relative rounded-xl overflow-hidden bg-surface-container-highest border border-outline-variant/15 aspect-square cursor-grab active:cursor-grabbing group"
                    >
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setGallery(prev => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-500/80 transition-all"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = 'image/*';
                      input.onchange = e => {
                        const f = (e.target as HTMLInputElement).files?.[0];
                        if (f) handleGalleryUpload(f);
                      };
                      input.click();
                    }}
                    disabled={uploadingField === 'gallery'}
                    className="aspect-square rounded-xl border-2 border-dashed border-outline-variant/30 flex flex-col items-center justify-center gap-1 text-on-surface-variant hover:border-primary/50 hover:text-on-surface transition-all disabled:opacity-50"
                  >
                    {uploadingField === 'gallery' ? (
                      <div className="w-5 h-5 border-2 border-on-surface-variant border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Upload size={18} />
                        <span className="text-[10px]">Agregar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </Row>
          </Group>

          {/* Colores */}
          <Group label="Colores · invitación">
            <ColorRow label="Color primario" value={colorPrimary} onChange={setColorPrimary} />
            <ColorRow label="Color secundario" value={colorSecondary} onChange={setColorSecondary} />
            <ColorRow label="Color acento" value={colorAccent} onChange={setColorAccent} />
            <ColorRow label="Color de texto" value={colorText} onChange={setColorText} />
          </Group>
          <Group label="Colores · panel admin">
            <ColorRow label="Color acento admin" value={adminColorAccent} onChange={setAdminColorAccent} />
            <Row>
              <button
                type="button"
                onClick={() => {
                  setColorPrimary(DEFAULT_COLORS.color_primary);
                  setColorSecondary(DEFAULT_COLORS.color_secondary);
                  setColorBackground(DEFAULT_COLORS.color_background);
                  setColorAccent(DEFAULT_COLORS.color_accent);
                  setColorText(DEFAULT_COLORS.color_text);
                  setAdminColorAccent(DEFAULT_COLORS.admin_color_accent);
                }}
                className="w-full py-2.5 rounded-xl bg-surface-container-highest text-on-surface-variant text-sm flex items-center justify-center gap-2 hover:bg-surface-bright transition-all"
              >
                <span className="material-symbols-outlined text-sm">restart_alt</span>
                Restaurar colores por defecto
              </button>
            </Row>
          </Group>

          {/* Cuotas */}
          <Group label="Cuotas por persona">
            <StepperRow label="Comida" value={foodPer} onChange={setFoodPer} />
            <StepperRow label="Bebida" value={drinkPer} onChange={setDrinkPer} />
            <StepperRow label="Pastel" value={cakePer} onChange={setCakePer} />
            <Row>
              <button
                type="button"
                onClick={() => setShowRecalcModal(true)}
                disabled={recalcLoading}
                className="w-full py-2.5 rounded-xl bg-surface-container-highest text-on-surface text-sm font-medium flex items-center justify-center gap-2 hover:bg-surface-bright transition-all disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-sm ${recalcLoading ? 'animate-spin' : ''}`}>refresh</span>
                {recalcLoading ? 'Recalculando…' : 'Recalcular cuotas de invitados'}
              </button>
            </Row>
          </Group>

          {/* Sillas */}
          <Group label="Sillas">
            <Row>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-on-surface">Total de sillas</span>
                <input
                  type="number"
                  min={0}
                  value={totalSeats}
                  onChange={e => setTotalSeats(parseInt(e.target.value) || 0)}
                  className="w-full bg-surface-container-highest text-on-surface px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 border-0 text-sm"
                />
              </label>
            </Row>
            <FieldRow label="Prefijo de silla" value={seatPrefix} onChange={setSeatPrefix} placeholder="A, B, Silla — opcional" />
            <Row>
              <div className="flex justify-between text-xs mb-2">
                <span className="text-on-surface-variant">Asignadas</span>
                <span className="text-on-surface font-medium tabular-nums">{seatCount} / {totalSeats}</span>
              </div>
              <div className="h-2 bg-surface-container-highest rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-primary-container rounded-full transition-[width] duration-700"
                  style={{ width: totalSeats > 0 ? `${Math.min(100, (seatCount / totalSeats) * 100)}%` : '0%' }}
                />
              </div>
              <p className="text-on-surface-variant text-[11px] mt-2">{Math.max(0, totalSeats - seatCount)} sillas disponibles</p>
            </Row>
          </Group>

          {/* Bienvenida */}
          <Group label="Pantalla de bienvenida">
            <ToggleRow
              title="Mostrar pantalla de bienvenida"
              description="Los invitados la verán la primera vez que abran su invitación."
              checked={welcomeEnabled}
              onChange={setWelcomeEnabled}
            />
            {welcomeEnabled && (
              <>
                <TextAreaRow label="Texto: Ambiente y armonía" value={harmonyMsg} onChange={setHarmonyMsg} rows={4} placeholder="Queremos un ambiente de respeto y cordialidad…" />
                <TextAreaRow label="Texto: ¡Ven listo para jugar!" value={gamesMsg} onChange={setGamesMsg} rows={4} placeholder="Ven con actitud, energía y ganas de ganar." />
                <Row>
                  <button
                    type="button"
                    onClick={() => setShowPreview(true)}
                    className="w-full py-2.5 rounded-xl bg-surface-container-highest text-on-surface text-sm flex items-center justify-center gap-2 hover:bg-surface-bright transition-all"
                  >
                    <span className="material-symbols-outlined text-sm">visibility</span>
                    Ver preview
                  </button>
                </Row>
              </>
            )}
          </Group>

          {/* Secciones */}
          <Group label="Secciones visibles">
            <ToggleRow
              title="Galería de fotos"
              description="Muestra la galería en la invitación pública."
              checked={showGallery}
              onChange={setShowGallery}
            />
            <ToggleRow
              title="Playlist de Spotify"
              description="Muestra la sección de playlist."
              checked={showPlaylist}
              onChange={setShowPlaylist}
            />
            {showPlaylist && (
              <FieldRow label="URL de Spotify playlist" value={playlistUrl} onChange={setPlaylistUrl} placeholder="https://open.spotify.com/playlist/…" />
            )}
            <ToggleRow
              title="Lista de regalos"
              description="Muestra la lista de regalos."
              checked={showGiftList}
              onChange={setShowGiftList}
            />
            {showGiftList && (
              <FieldRow label="URL de la lista" value={giftListUrl} onChange={setGiftListUrl} placeholder="https://…" />
            )}
          </Group>

          {/* Mobile save/discard */}
          <div className="md:hidden flex gap-3 pt-2">
            <button
              type="button"
              onClick={discard}
              disabled={saving}
              className="flex-1 py-3 rounded-xl bg-surface-variant text-on-surface font-semibold text-sm hover:bg-surface-container-highest transition-colors disabled:opacity-50"
            >Descartar</button>
            <button
              type="button"
              onClick={saveAll}
              disabled={saving}
              className="flex-1 py-3 rounded-xl bg-gradient-to-br from-primary to-primary-container text-on-primary-fixed font-bold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:opacity-90 transition-opacity disabled:opacity-50"
            >{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>

        {/* RIGHT — Live Preview */}
        <aside className="xl:w-[380px] xl:flex-none">
          <div className="xl:sticky xl:top-6 bg-surface-container-low rounded-2xl border border-outline-variant/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant/10 bg-surface-container-low/50 backdrop-blur-md flex justify-between items-center">
              <span className="text-[10px] uppercase tracking-widest font-bold text-on-surface-variant">Live Preview</span>
            </div>
            <div className="p-6 flex justify-center items-start bg-gradient-to-b from-surface-container-low to-surface-container-lowest">
              {/* Mock phone */}
              <div className="w-[280px] bg-surface rounded-[2.5rem] border-[8px] border-surface-container p-2 shadow-2xl relative overflow-hidden ring-1 ring-white/10">
                <div className="absolute top-0 inset-x-0 h-6 bg-surface-container rounded-b-xl w-24 mx-auto z-20" />
                <div className="bg-background rounded-[2rem] h-[520px] overflow-hidden relative">
                  {/* Hero */}
                  <div className="h-44 bg-surface-container-high relative">
                    {coverUrl ? (
                      <img src={coverUrl} alt="" className="w-full h-full object-cover opacity-75" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-primary/40 to-secondary/30" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-background to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4">
                      {babyName && (
                        <span className="px-2 py-0.5 bg-primary/30 text-primary text-[10px] uppercase tracking-wider font-bold rounded mb-1.5 inline-block backdrop-blur-sm">
                          {babyName}
                        </span>
                      )}
                      <h3 className="font-headline text-xl font-bold text-white leading-tight truncate">
                        {title || 'Nombre del evento'}
                      </h3>
                    </div>
                  </div>
                  <div className="p-4 space-y-4">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-primary text-lg mt-0.5" style={{ fontVariationSettings: "'FILL' 1" }}>calendar_today</span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-on-surface truncate">{preview.date || 'Fecha'}</p>
                        <p className="text-[10px] text-on-surface-variant">{preview.time || 'Hora'}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-primary text-lg mt-0.5" style={{ fontVariationSettings: "'FILL' 1" }}>location_on</span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-on-surface truncate">{locationName || 'Lugar'}</p>
                        <p className="text-[10px] text-on-surface-variant truncate">{firstAddressLine || ''}</p>
                      </div>
                    </div>
                    <div className="h-px bg-outline-variant/20" />
                    <div>
                      <h4 className="text-[9px] uppercase tracking-widest font-bold text-on-surface-variant mb-1.5">Detalles</h4>
                      <p className="text-[11px] text-on-surface-variant leading-relaxed line-clamp-4">
                        {description || parentsMessage || 'Descripción del evento aparecerá aquí.'}
                      </p>
                    </div>
                    {dressCode && (
                      <div>
                        <h4 className="text-[9px] uppercase tracking-widest font-bold text-on-surface-variant mb-1">Dress code</h4>
                        <p className="text-[11px] text-on-surface">{dressCode}</p>
                      </div>
                    )}
                    <button className="w-full py-2.5 rounded-xl bg-gradient-to-br from-primary to-primary-container text-on-primary-fixed font-bold text-xs shadow-lg">
                      Confirmar asistencia
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Info, Image as ImageIcon, Palette, Users as UsersIcon, Layout, Eye,
  Save, RefreshCw, Utensils, GlassWater, Cake, Trash2, Upload, Armchair, AlertTriangle,
} from 'lucide-react';
import { fetchDefaultEvent, updateEvent } from '../../services/events';
import { batchRecalculateQuotas, fetchAllGuests } from '../../services/guests';
import { supabase } from '../../lib/supabase';
import { applyEventColors } from '../../lib/eventColors';
import WelcomeScreen from '../../components/WelcomeScreen';
import type { Event } from '../../types';

/* ============================================================
   Helper sub-components
   ============================================================ */

function Inp({
  label, value, onChange, type = 'text', placeholder, className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 ${className ?? ''}`}>
      <span className="text-white/60 text-xs font-medium">{label}</span>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-white/10 border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-white/30 focus:bg-white/15 transition-all"
      />
    </label>
  );
}

function TextareaField({
  label, value, onChange, rows = 3, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1 col-span-2">
      <span className="text-white/60 text-xs font-medium">{label}</span>
      <textarea
        value={value}
        onChange={e => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="bg-white/10 border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-white/30 focus:bg-white/15 transition-all resize-none"
      />
    </label>
  );
}

function Toggle({
  label, description, checked, onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-white text-sm font-medium">{label}</p>
        {description && <p className="text-white/40 text-xs mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${checked ? 'bg-admin-accent' : 'bg-white/20'}`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform ring-0 transition-transform duration-200 ${checked ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
    </div>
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
    <div className="flex items-center gap-3">
      <input
        type="color"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-10 h-10 rounded-xl border border-white/20 cursor-pointer bg-transparent"
        style={{ padding: '2px' }}
      />
      <div className="flex-1">
        <p className="text-white text-sm">{label}</p>
        <input
          type="text"
          value={value}
          onChange={e => { if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) onChange(e.target.value); }}
          className="bg-transparent text-white/50 text-xs font-mono focus:outline-none focus:text-white/80 transition-colors w-24"
        />
      </div>
    </div>
  );
}

function Stepper({
  label, icon: Icon, value, onChange,
}: {
  label: string;
  icon: React.ElementType;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <Icon size={16} className="text-white/50" />
        <span className="text-white text-sm">{label}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, value - 1))}
          className="w-8 h-8 rounded-xl bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-all"
        >−</button>
        <span className="text-white font-bold w-6 text-center">{value}</span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          className="w-8 h-8 rounded-xl bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-all"
        >+</button>
      </div>
    </div>
  );
}

function SaveBtn({ saving, onClick }: { saving: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      className="w-full py-3 rounded-xl bg-admin-accent text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-all hover:bg-admin-accent/90"
    >
      <Save size={16} />
      {saving ? 'Guardando...' : 'Guardar cambios'}
    </button>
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
      <span className="text-white/60 text-xs font-medium">{label}</span>
      <div className="relative rounded-xl overflow-hidden bg-white/5 border border-white/10 aspect-video flex items-center justify-center">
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
          <div className="text-white/30 text-xs text-center px-4">
            <ImageIcon size={24} className="mx-auto mb-1 opacity-40" />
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
        className="flex items-center justify-center gap-2 py-2 rounded-xl bg-white/10 border border-white/15 text-white text-xs hover:bg-white/15 transition-all disabled:opacity-50"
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

/* ============================================================
   Tab definitions
   ============================================================ */
const TABS = [
  { id: 'info',       label: 'General',    Icon: Info },
  { id: 'media',      label: 'Fotos',      Icon: ImageIcon },
  { id: 'colors',     label: 'Colores',    Icon: Palette },
  { id: 'quotas',     label: 'Cupos',      Icon: UsersIcon },
  { id: 'welcome',    label: 'Bienvenida', Icon: Layout },
  { id: 'visibility', label: 'Secciones',  Icon: Eye },
] as const;

type TabId = typeof TABS[number]['id'];

const DEFAULT_COLORS = {
  color_primary:    '#c47a8a',
  color_secondary:  '#9b7fa6',
  color_background: '#fdf6f0',
  color_accent:     '#b5836e',
  color_text:       '#3d2c2c',
  admin_color_accent: '#c97d6e',
};

/* ============================================================
   Main Settings component
   ============================================================ */
export default function Settings() {
  const [activeTab, setActiveTab] = useState<TabId>('info');
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [seatCount, setSeatCount] = useState(0);

  // ── TAB 1: General ──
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

  // ── TAB 2: Media ──
  const [coverUrl, setCoverUrl] = useState('');
  const [parentsPhoto1, setParentsPhoto1] = useState('');
  const [parentsPhoto2, setParentsPhoto2] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const dragItem = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);

  // ── TAB 3: Colors ──
  const [colorPrimary, setColorPrimary] = useState(DEFAULT_COLORS.color_primary);
  const [colorSecondary, setColorSecondary] = useState(DEFAULT_COLORS.color_secondary);
  const [colorBackground, setColorBackground] = useState(DEFAULT_COLORS.color_background);
  const [colorAccent, setColorAccent] = useState(DEFAULT_COLORS.color_accent);
  const [colorText, setColorText] = useState(DEFAULT_COLORS.color_text);
  const [adminColorAccent, setAdminColorAccent] = useState(DEFAULT_COLORS.admin_color_accent);

  // ── TAB 4: Quotas ──
  const [foodPer, setFoodPer] = useState(1);
  const [drinkPer, setDrinkPer] = useState(2);
  const [cakePer, setCakePer] = useState(1);
  const [totalSeats, setTotalSeats] = useState(80);
  const [seatPrefix, setSeatPrefix] = useState('');
  const [recalcLoading, setRecalcLoading] = useState(false);
  const [showRecalcModal, setShowRecalcModal] = useState(false);

  // ── TAB 5: Welcome ──
  const [welcomeEnabled, setWelcomeEnabled] = useState(true);
  const [harmonyMsg, setHarmonyMsg] = useState('');
  const [gamesMsg, setGamesMsg] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  // ── TAB 6: Visibility ──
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

      // Parse date/time
      const d = new Date(ev.event_date);
      setEventDatePart(d.toLocaleDateString('en-CA', { timeZone: 'America/El_Salvador' }));
      setEventTimePart(d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' }));

      // General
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

      // Media
      setCoverUrl(ev.cover_image_url ?? '');
      setParentsPhoto1(ev.parents_photo_url ?? '');
      setParentsPhoto2(ev.parents_photo_2_url ?? '');
      setGallery(ev.gallery_photos ?? []);

      // Colors
      setColorPrimary(ev.color_primary ?? DEFAULT_COLORS.color_primary);
      setColorSecondary(ev.color_secondary ?? DEFAULT_COLORS.color_secondary);
      setColorBackground(ev.color_background ?? DEFAULT_COLORS.color_background);
      setColorAccent(ev.color_accent ?? DEFAULT_COLORS.color_accent);
      setColorText(ev.color_text ?? DEFAULT_COLORS.color_text);
      setAdminColorAccent(ev.admin_color_accent ?? DEFAULT_COLORS.admin_color_accent);

      // Quotas
      setFoodPer(ev.food_per_person ?? 1);
      setDrinkPer(ev.drink_per_person ?? 2);
      setCakePer(ev.cake_per_person ?? 1);
      setTotalSeats(ev.total_seats ?? 80);
      setSeatPrefix(ev.seat_prefix ?? '');

      // Welcome
      setWelcomeEnabled(ev.welcome_enabled !== false);
      setHarmonyMsg(ev.welcome_harmony_msg ?? '');
      setGamesMsg(ev.welcome_games_msg ?? '');

      // Visibility
      setShowGallery(ev.show_gallery !== false);
      setShowPlaylist(ev.show_playlist !== false);
      setShowGiftList(ev.show_gift_list === true);
      setPlaylistUrl(ev.playlist_url ?? '');
      setGiftListUrl(ev.gift_list_url ?? '');

      // Seat count
      const guests = await fetchAllGuests(ev.id);
      setSeatCount(guests.filter(g => g.seat_number != null).length);
    } catch (err) {
      console.error(err);
      notify('Error al cargar la configuración', false);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  // Apply colors live as they change
  useEffect(() => {
    applyEventColors({ color_accent: colorAccent, admin_color_accent: adminColorAccent });
  }, [colorAccent, adminColorAccent]);

  async function save(updates: Partial<Event>) {
    if (!event) return;
    setSaving(true);
    try {
      await updateEvent(event.id, updates);
      notify('Cambios guardados');
      await load();
    } catch (err) {
      console.error(err);
      notify('Error al guardar', false);
    } finally {
      setSaving(false);
    }
  }

  // ── Upload helper ──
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
      <div className="animate-pulse-soft text-white/50 text-sm">Cargando...</div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-5 pb-8">
      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-24 left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-xl
                         text-white text-sm font-medium text-center animate-slide-up
                         ${toast.ok ? 'bg-green-600/90' : 'bg-red-500/90'}`}>
          {toast.msg}
        </div>
      )}

      {/* Recalc Confirmation Modal */}
      {showRecalcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-6">
          <div className="bg-[#1e1228] border border-white/15 rounded-2xl p-6 max-w-sm w-full space-y-4 animate-fade-in">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-white font-semibold text-sm">¿Recalcular cuotas?</p>
                <p className="text-white/60 text-xs mt-1 leading-relaxed">
                  ¿Recalcular cuotas para todos los invitados sin canjes? Esta acción actualizará
                  food_quota, drink_quota, cake_quota de cada invitado según personas totales × cuota base.
                  No se puede deshacer.
                </p>
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowRecalcModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-white text-sm font-medium hover:bg-white/15 transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRecalc}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 transition-all"
              >
                Recalcular
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Welcome Preview */}
      {showPreview && (
        <WelcomeScreen
          onContinue={() => setShowPreview(false)}
          harmonyMsg={harmonyMsg || undefined}
          gamesMsg={gamesMsg || undefined}
        />
      )}

      {/* Header */}
      <div className="flex items-center gap-2">
        <div>
          <h1 className="text-2xl font-bold text-white">Configuración</h1>
          {event && <p className="text-white/40 text-xs mt-0.5">{event.title}</p>}
        </div>
      </div>

      {/* Tab navigation */}
      <div className="overflow-x-auto -mx-4 px-4">
        <div className="flex gap-1 w-max">
          {TABS.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-admin-accent text-white shadow-lg'
                  : 'bg-white/10 text-white/60 hover:bg-white/15 hover:text-white'
              }`}
            >
              <tab.Icon size={13} />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: General ─────────────────────────────────────── */}
      {activeTab === 'info' && (
        <div className="glass-dark rounded-2xl p-5 space-y-4">
          <p className="text-white text-sm font-semibold">Información general del evento</p>
          <div className="grid grid-cols-2 gap-3">
            <Inp label="Título del evento" value={title} onChange={setTitle} />
            <Inp label="Nombre del bebé" value={babyName} onChange={setBabyName} />
            <Inp label="Nombre de los padres" value={parentsNames} onChange={setParentsNames} className="col-span-2" />
            <Inp label="Fecha" value={eventDatePart} onChange={setEventDatePart} type="date" />
            <Inp label="Hora" value={eventTimePart} onChange={setEventTimePart} type="time" />
            <Inp label="Lugar / Nombre del venue" value={locationName} onChange={setLocationName} className="col-span-2" />
            <Inp label="URL de Google Maps" value={locationMapsUrl} onChange={setLocationMapsUrl} placeholder="https://maps.google.com/..." className="col-span-2" />
            <Inp label="Dress code (resumen)" value={dressCode} onChange={setDressCode} placeholder="Blanco o Colores Pastel" />
            <Inp label="Detalle del dress code" value={dressCodeDetail} onChange={setDressCodeDetail} placeholder="Opcional" />
            <TextareaField label="Descripción del evento" value={description} onChange={setDescription} rows={3} />
            <TextareaField label="Mensaje de los padres" value={parentsMessage} onChange={setParentsMessage} rows={3} placeholder="Frase especial para los invitados..." />
            <Inp label="Número de WhatsApp" value={whatsappNumber} onChange={setWhatsappNumber} placeholder="+503 XXXX XXXX" />
            <Inp
              label="Mensaje de WhatsApp"
              value={whatsappMessage}
              onChange={setWhatsappMessage}
              placeholder={`Hola, tengo una consulta sobre el Baby Shower...`}
              className="col-span-2"
            />
          </div>
          <SaveBtn saving={saving} onClick={() => {
            const dateTime = eventDatePart && eventTimePart
              ? new Date(`${eventDatePart}T${eventTimePart}:00-06:00`).toISOString()
              : event?.event_date ?? '';
            save({
              title, baby_name: babyName, parents_names: parentsNames,
              event_date: dateTime,
              location_name: locationName, location_maps_url: locationMapsUrl || null,
              dress_code: dressCode || null, dress_code_detail: dressCodeDetail || null,
              description: description || null, parents_message: parentsMessage || null,
              whatsapp_number: whatsappNumber || null, whatsapp_message: whatsappMessage || null,
            });
          }} />
        </div>
      )}

      {/* ── TAB 2: Media ───────────────────────────────────────── */}
      {activeTab === 'media' && (
        <div className="glass-dark rounded-2xl p-5 space-y-5">
          <div>
            <p className="text-white text-sm font-semibold">Fotos del evento</p>
            <p className="text-white/40 text-xs mt-0.5 flex items-center gap-1">
              <span>Requiere bucket</span>
              <code className="text-white/60 bg-white/10 px-1 rounded">event-media</code>
              <span>público en Supabase Storage</span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Cover — full width */}
            <div className="col-span-2">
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

          {/* Gallery */}
          <div className="space-y-2">
            <p className="text-white/60 text-xs font-medium">Galería de fotos (arrastra para reordenar)</p>
            <div className="grid grid-cols-2 gap-2.5">
              {gallery.map((url, i) => (
                <div
                  key={url + i}
                  draggable
                  onDragStart={() => { dragItem.current = i; }}
                  onDragOver={e => { e.preventDefault(); dragOver.current = i; }}
                  onDrop={() => handleGalleryDrop(i)}
                  onDragEnd={() => { dragItem.current = null; dragOver.current = null; }}
                  className="relative rounded-xl overflow-hidden bg-white/5 border border-white/10 aspect-square cursor-grab active:cursor-grabbing group"
                >
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setGallery(prev => prev.filter((_, idx) => idx !== i))}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-500/80 transition-all"
                  >
                    <Trash2 size={12} />
                  </button>
                  <div className="absolute bottom-1.5 left-1.5 bg-black/40 text-white text-[10px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-all">
                    {i + 1}
                  </div>
                </div>
              ))}
              {/* Add new photo */}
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
                className="aspect-square rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center gap-1 text-white/40 hover:border-white/40 hover:text-white/60 transition-all disabled:opacity-50"
              >
                {uploadingField === 'gallery' ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Upload size={20} />
                    <span className="text-[10px]">Agregar foto</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <SaveBtn saving={saving} onClick={() => save({
            cover_image_url: coverUrl || null,
            parents_photo_url: parentsPhoto1 || null,
            parents_photo_2_url: parentsPhoto2 || null,
            gallery_photos: gallery,
          })} />
        </div>
      )}

      {/* ── TAB 3: Colors ──────────────────────────────────────── */}
      {activeTab === 'colors' && (
        <div className="space-y-4">
          {/* Public invitation */}
          <div className="glass-dark rounded-2xl p-5 space-y-4">
            <p className="text-white text-sm font-semibold">Invitación pública</p>
            <ColorRow label="Color primario" value={colorPrimary} onChange={setColorPrimary} />
            <ColorRow label="Color secundario" value={colorSecondary} onChange={setColorSecondary} />
            <ColorRow label="Color acento" value={colorAccent} onChange={setColorAccent} />
            <ColorRow label="Color de texto" value={colorText} onChange={setColorText} />
          </div>

          {/* Admin panel */}
          <div className="glass-dark rounded-2xl p-5 space-y-4">
            <p className="text-white text-sm font-semibold">Panel admin</p>
            <ColorRow label="Color acento admin" value={adminColorAccent} onChange={setAdminColorAccent} />
          </div>

          {/* Restore defaults */}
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
            className="w-full py-2.5 rounded-xl bg-white/10 border border-white/15 text-white/70 text-sm flex items-center justify-center gap-2 hover:bg-white/15 transition-all"
          >
            <RefreshCw size={14} />
            Restaurar colores por defecto
          </button>

          <SaveBtn saving={saving} onClick={() => save({
            color_primary: colorPrimary,
            color_secondary: colorSecondary,
            color_background: colorBackground,
            color_accent: colorAccent,
            color_text: colorText,
            admin_color_accent: adminColorAccent,
          })} />
        </div>
      )}

      {/* ── TAB 4: Quotas ──────────────────────────────────────── */}
      {activeTab === 'quotas' && (
        <div className="space-y-4">
          {/* Per-person quotas */}
          <div className="glass-dark rounded-2xl p-5 space-y-4">
            <div>
              <p className="text-white text-sm font-semibold">Cuotas por persona</p>
              <p className="text-white/40 text-xs mt-0.5 leading-relaxed">
                Unidades asignadas por persona (invitado + acompañantes) al agregar o recalcular.
              </p>
            </div>
            <Stepper label="Comida por persona"  icon={Utensils}    value={foodPer}  onChange={setFoodPer} />
            <Stepper label="Bebida por persona"  icon={GlassWater}  value={drinkPer} onChange={setDrinkPer} />
            <Stepper label="Pastel por persona"  icon={Cake}        value={cakePer}  onChange={setCakePer} />
            <button
              type="button"
              onClick={() => setShowRecalcModal(true)}
              disabled={recalcLoading}
              className="w-full py-3 rounded-xl bg-white/10 border border-white/15 text-white font-medium flex items-center justify-center gap-2 disabled:opacity-50 transition-all hover:bg-white/15"
            >
              <RefreshCw size={16} className={recalcLoading ? 'animate-spin' : ''} />
              {recalcLoading ? 'Recalculando...' : 'Recalcular cuotas de invitados'}
            </button>
          </div>

          {/* Seats */}
          <div className="glass-dark rounded-2xl p-5 space-y-4">
            <p className="text-white text-sm font-semibold">Asientos</p>
            <label className="flex flex-col gap-1">
              <span className="text-white/60 text-xs font-medium">Total de sillas</span>
              <input
                type="number"
                min={0}
                value={totalSeats}
                onChange={e => setTotalSeats(parseInt(e.target.value) || 0)}
                className="bg-white/10 border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-white/30 transition-all"
              />
            </label>
            <Inp label="Prefijo de silla (ej: A, B, Silla)" value={seatPrefix} onChange={setSeatPrefix} placeholder="Opcional — dejar vacío para números solos" />
            {/* Progress */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-white/60">Sillas asignadas</span>
                <span className="text-white font-medium">{seatCount} de {totalSeats}</span>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-admin-accent rounded-full transition-all"
                  style={{ width: totalSeats > 0 ? `${Math.min(100, (seatCount / totalSeats) * 100)}%` : '0%' }}
                />
              </div>
              <div className="flex items-center gap-1">
                <Armchair size={12} className="text-white/40" />
                <span className="text-white/40 text-[11px]">{Math.max(0, totalSeats - seatCount)} sillas disponibles</span>
              </div>
            </div>
          </div>

          <SaveBtn saving={saving} onClick={() => save({
            food_per_person: foodPer,
            drink_per_person: drinkPer,
            cake_per_person: cakePer,
            total_seats: totalSeats,
            seat_prefix: seatPrefix || null,
          })} />
        </div>
      )}

      {/* ── TAB 5: Welcome ─────────────────────────────────────── */}
      {activeTab === 'welcome' && (
        <div className="glass-dark rounded-2xl p-5 space-y-4">
          <p className="text-white text-sm font-semibold">Pantalla de bienvenida</p>

          <Toggle
            label="Mostrar pantalla de bienvenida"
            description="Los invitados verán esta pantalla la primera vez que abran su invitación."
            checked={welcomeEnabled}
            onChange={setWelcomeEnabled}
          />

          {welcomeEnabled && (
            <>
              <div className="h-px bg-white/10" />
              <TextareaField
                label="Texto: Ambiente y armonía"
                value={harmonyMsg}
                onChange={setHarmonyMsg}
                rows={4}
                placeholder="Este es un día muy especial para nuestra familia y queremos que todos lo disfruten plenamente. Les pedimos de la manera más atenta mantener un ambiente de respeto y cordialidad durante todo el evento.&#10;&#10;Nos reservamos el derecho de solicitar la salida de cualquier persona cuya conducta afecte la armonía de la celebración, sin excepción."
              />
              <TextareaField
                label="Texto: ¡Ven listo para jugar!"
                value={gamesMsg}
                onChange={setGamesMsg}
                rows={4}
                placeholder="Tenemos juegos y dinámicas preparados para que te diviertas al máximo. No te quedes atrás — ¡los tímidos también participan! 😄&#10;Ven con actitud, energía y ganas de ganar."
              />
              <p className="text-white/40 text-xs">
                Dress code y fecha se toman automáticamente de la pestaña General.
              </p>
              <button
                type="button"
                onClick={() => setShowPreview(true)}
                className="w-full py-2.5 rounded-xl bg-white/10 border border-white/15 text-white/80 text-sm flex items-center justify-center gap-2 hover:bg-white/15 transition-all"
              >
                <Eye size={14} />
                Ver preview
              </button>
            </>
          )}

          <SaveBtn saving={saving} onClick={() => save({
            welcome_enabled: welcomeEnabled,
            welcome_harmony_msg: harmonyMsg || null,
            welcome_games_msg: gamesMsg || null,
          })} />
        </div>
      )}

      {/* ── TAB 6: Visibility ──────────────────────────────────── */}
      {activeTab === 'visibility' && (
        <div className="glass-dark rounded-2xl p-5 space-y-4">
          <p className="text-white text-sm font-semibold">Visibilidad de secciones</p>

          <Toggle
            label="Galería de fotos"
            description="Muestra la sección de galería en la invitación pública."
            checked={showGallery}
            onChange={setShowGallery}
          />

          <div className="h-px bg-white/10" />

          <Toggle
            label="Playlist de Spotify"
            description="Muestra la sección de playlist en la invitación pública."
            checked={showPlaylist}
            onChange={setShowPlaylist}
          />
          {showPlaylist && (
            <Inp label="URL de Spotify playlist" value={playlistUrl} onChange={setPlaylistUrl} placeholder="https://open.spotify.com/playlist/..." className="col-span-2" />
          )}

          <div className="h-px bg-white/10" />

          <Toggle
            label="Lista de regalos"
            description="Muestra la sección de lista de regalos."
            checked={showGiftList}
            onChange={setShowGiftList}
          />
          {showGiftList && (
            <Inp label="URL de lista de regalos" value={giftListUrl} onChange={setGiftListUrl} placeholder="https://..." className="col-span-2" />
          )}

          <SaveBtn saving={saving} onClick={() => save({
            show_gallery: showGallery,
            show_playlist: showPlaylist,
            playlist_url: playlistUrl || null,
            show_gift_list: showGiftList,
            gift_list_url: giftListUrl || null,
          })} />
        </div>
      )}
    </div>
  );
}

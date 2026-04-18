import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Calendar, Clock, MapPin, Shirt, Music2, Mail, Check,
  Download, Share2, Heart, ArrowDown, Images,
  ClipboardList, Utensils, GlassWater, Cake, Armchair,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { fetchGuestByToken, confirmRsvp } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import { generateQrDataUrl, getInvitationUrl } from '../../lib/qr';
import { useScrollReveal, useCountdown } from '../../hooks/useAnimations';
import WelcomeScreen from '../../components/WelcomeScreen';
import { applyEventColors } from '../../lib/eventColors';
import { safeUrl, safeImageUrl, extractSpotifyPlaylistId } from '../../lib/safeUrl';
import type { GuestWithRedemptions, Event } from '../../types';

const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '+50375398164';

/* ============================================================
   Main Component
   ============================================================ */
export default function PassPage() {
  const { token } = useParams<{ token: string }>();
  const [guest, setGuest] = useState<GuestWithRedemptions | null>(null);
  const [event, setEvent] = useState<Event | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rsvpDone, setRsvpDone] = useState(false);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [rsvpError, setRsvpError] = useState<string | null>(null);
  const passRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [showWelcome, setShowWelcome] = useState(() =>
    token ? !localStorage.getItem(`invitacion_leida_${token}`) : false
  );

  function handleWelcomeContinue() {
    if (token) localStorage.setItem(`invitacion_leida_${token}`, 'true');
    setShowWelcome(false);
  }

  useScrollReveal();

  useEffect(() => { loadData(); }, [token]);

  async function loadData(attempt = 1) {
    if (!token) { setError('Token no valido'); setLoading(false); return; }
    try {
      const [g, e, qr] = await Promise.all([
        fetchGuestByToken(token),
        fetchDefaultEvent(),
        generateQrDataUrl(token),
      ]);
      setGuest(g); setEvent(e); setQrDataUrl(qr);
      setError(null);
      applyEventColors({ color_accent: e.color_accent, admin_color_accent: e.admin_color_accent });
      if (e.welcome_enabled === false) setShowWelcome(false);
    } catch (err: unknown) {
      // Auto-retry up to 3 times with exponential backoff for network errors
      const isNetworkError = err instanceof Error && (
        err.message.includes('fetch') || err.message.includes('network') ||
        err.message.includes('Failed') || err.message.includes('timeout') ||
        err.message.includes('NetworkError')
      );
      if (attempt < 3 && isNetworkError) {
        await new Promise(r => setTimeout(r, attempt * 1200));
        return loadData(attempt + 1);
      }
      setError('No se pudo cargar la invitacion.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRsvp(confirmed: boolean) {
    if (!token) return;
    setRsvpLoading(true);
    setRsvpError(null);
    try {
      await confirmRsvp(token, confirmed);
      setRsvpDone(true);
      if (guest) setGuest({ ...guest, rsvp_confirmed: confirmed, status: confirmed ? 'confirmed' : 'declined' });
    } catch (err) {
      setRsvpError(err instanceof Error ? err.message : 'No se pudo confirmar. Intenta de nuevo.');
    } finally {
      setRsvpLoading(false);
    }
  }

  async function handleShare() {
    if (!cardRef.current) return;
    try {
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        backgroundColor: '#fdf6f0',
        useCORS: true,
      });
      const blob = await new Promise<Blob>(resolve =>
        canvas.toBlob(b => resolve(b!), 'image/png')
      );
      const file = new File([blob], 'mi-invitacion.png', { type: 'image/png' });
      if (navigator.share && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: event?.title || 'Baby Shower', files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        try {
          const a = document.createElement('a');
          a.href = url; a.download = 'mi-invitacion.png'; a.click();
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    } catch { /* cancelled */ }
  }

  function handleDownloadPass() {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.download = `pase-${guest?.name?.replace(/\s+/g, '-')}.png`;
    link.href = qrDataUrl;
    link.click();
  }

  /* Loading */
  if (loading) return (
    <div className="min-h-screen bg-pastel-pearl flex items-center justify-center">
      <div className="text-center animate-pulse-soft">
        <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-text-muted text-sm tracking-wide">Cargando invitacion...</p>
      </div>
    </div>
  );

  /* Error */
  if (error || !guest || !event) return (
    <div className="min-h-screen bg-pastel-pearl flex items-center justify-center px-6">
      <div className="bg-white rounded-2xl p-10 text-center max-w-sm shadow-card animate-fade-in">
        <div className="w-12 h-12 rounded-full bg-pastel-blush flex items-center justify-center mx-auto mb-4">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#B07D62" strokeWidth="1.5"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>
        </div>
        <h2 className="text-xl text-text-primary font-family-heading">No se pudo cargar</h2>
        <p className="text-text-muted mt-2 text-sm">Revisa tu conexión e intenta de nuevo.</p>
        <button
          onClick={() => { setLoading(true); setError(null); loadData(); }}
          className="mt-6 w-full py-3.5 rounded-xl bg-accent text-white font-medium text-sm hover:bg-accent-hover transition-all active:scale-95"
        >
          Reintentar
        </button>
      </div>
    </div>
  );

  const eventDate = new Date(event.event_date);
  const dateStr = eventDate.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/El_Salvador' });
  const timeStr = eventDate.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' });

  // SEC-008: every URL rendered as <img src> or <a href> runs through
  // safeImageUrl / safeUrl. Admin-controlled text fields (cover, parents
  // photos, gallery) could otherwise carry a javascript: payload.
  const heroImage = safeImageUrl(event.cover_image_url) || '/images/hero-parents.jpeg';
  const parentsImg1 = safeImageUrl(event.parents_photo_url) || '/images/galeria.jpeg';
  const parentsImg2 = safeImageUrl(event.parents_photo_2_url) || '/images/galeria2.jpeg';
  const parentsQuote = event.parents_message || '"Estamos muy felices de compartir con ustedes este momento tan especial mientras esperamos la llegada de nuestro bebé."';
  const dressCodeText = event.dress_code || 'Blanco o Colores Pastel';
  const galleryPhotos = event.gallery_photos?.length
    ? event.gallery_photos.map(safeImageUrl).filter((u): u is string => !!u)
    : null;
  const waNumber = event.whatsapp_number || WHATSAPP_NUMBER;
  const waMessage = event.whatsapp_message || `Hola, tengo una consulta sobre el Baby Shower de ${event.baby_name || 'Eren Gabriel'}`;
  const mapsHref = safeUrl(event.location_maps_url);
  const godparentPhotoHref = safeImageUrl(guest.godparent_photo_url);
  // SEC-012: share only the canonical pass URL, never window.location.href
  // (which could include query/hash params leaking app state).
  const shareUrl = token ? getInvitationUrl(token) : '';
  const qrGradient = `linear-gradient(135deg, ${event.color_primary || '#c47a8a'}55 0%, ${event.color_secondary || '#9b7fa6'}55 100%)`;
  const qrBorder = `${event.color_primary || '#c47a8a'}44`;
  const qrLabelColor = event.color_secondary || '#9b7fa6';
  const qrNameColor = event.color_text || '#3d2c2c';

  return (
    <>
      {showWelcome && (
        <WelcomeScreen
          onContinue={handleWelcomeContinue}
          harmonyMsg={event?.welcome_harmony_msg || undefined}
          gamesMsg={event?.welcome_games_msg || undefined}
          dressCode={event?.dress_code || undefined}
          eventDate={event?.event_date}
          locationName={event?.location_name || undefined}
        />
      )}

      <div className="min-h-screen bg-pastel-pearl">

      {/* ── 1. HERO ────────────────────────────── */}
      <section className="relative min-h-[100svh] flex flex-col items-center justify-center overflow-hidden">
        <div className="absolute inset-0">
          <img src={heroImage} alt={event.parents_names || ''} className="w-full h-full object-cover object-top"
            onError={e => { const t = e.currentTarget; if (t.dataset.retry !== '1') { t.dataset.retry='1'; setTimeout(() => { t.src = heroImage + '?r=' + Date.now(); }, 1500); } }} />
          <div className="absolute inset-0 bg-gradient-to-b from-white/50 via-pastel-pearl/60 to-pastel-pearl/95" />
        </div>

        <div className="relative z-10 text-center px-8 max-w-md mx-auto animate-fade-in">
          {guest.is_godparent ? (
            <div className="inline-flex items-center gap-2 mb-6 px-4 py-1.5 rounded-full border"
              style={{ background: 'linear-gradient(135deg, #fef9c3 0%, #fde68a 100%)', borderColor: '#f59e0b' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
              <span className="text-[11px] tracking-[0.3em] uppercase font-semibold" style={{ color: '#92400e' }}>Invitación de Honor</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            </div>
          ) : (
            <p className="text-text-muted text-[11px] tracking-[0.35em] uppercase mb-6 font-medium">Estás invitado/a</p>
          )}
          <h1 className="text-[clamp(1.8rem,8vw,2.5rem)] leading-[1.15] text-text-primary font-family-heading">
            Baby Shower
          </h1>
          <p className="text-[clamp(1.5rem,6.5vw,2rem)] leading-[1.15] text-text-primary font-family-heading italic mt-1">
            de {event.baby_name || 'Eren Gabriel'}
          </p>
          <div className="w-12 h-[1px] bg-accent mx-auto my-6" />
          <p className="text-text-secondary text-sm leading-relaxed max-w-xs mx-auto">
            {event.description}
          </p>
          <button
            onClick={() => document.getElementById('rsvp-section')?.scrollIntoView({ behavior: 'smooth' })}
            className="inline-block mt-8 px-7 py-4 rounded-full bg-accent text-white text-sm font-medium tracking-wide shadow-elevated hover:bg-accent-hover transition-all duration-300 hover:scale-[1.03] active:scale-95" style={{ minHeight: '52px' }}>
            Confirmar Asistencia
          </button>
        </div>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 animate-float text-text-muted">
          <ArrowDown size={20} strokeWidth={1.5} />
        </div>
      </section>

      {/* ── 2. COUNTDOWN ──────────────────────── */}
      <CountdownSection targetDate={event.event_date} />

      {/* ── 3. PARENTS ────────────────────────── */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-md mx-auto text-center reveal">
          <p className="text-text-muted text-[11px] tracking-[0.35em] uppercase mb-2">Con amor</p>
          <h2 className="text-2xl text-text-primary font-family-heading">{event.parents_names}</h2>

          <div className="mt-8 flex justify-center gap-3">
            <img src={parentsImg1} alt={event.parents_names || 'Padres'} loading="lazy" className="w-[42vw] max-w-[176px] aspect-[4/5] object-cover object-top rounded-xl shadow-card"
              onError={e => { const t = e.currentTarget; if (!t.dataset.retry) { t.dataset.retry='1'; setTimeout(() => { t.src = parentsImg1 + '?r=' + Date.now(); }, 1500); } }} />
            <img src={parentsImg2} alt={event.parents_names || 'Padres'} loading="lazy" className="w-[42vw] max-w-[176px] aspect-[4/5] object-cover object-top rounded-xl shadow-card"
              onError={e => { const t = e.currentTarget; if (!t.dataset.retry) { t.dataset.retry='1'; setTimeout(() => { t.src = parentsImg2 + '?r=' + Date.now(); }, 1500); } }} />
          </div>

          <p className="text-text-secondary mt-8 text-sm leading-relaxed max-w-sm mx-auto italic font-light">
            {parentsQuote}
          </p>
        </div>
      </section>

      {/* ── 3b. HONOR SECTION (godparents only) ── */}
      {guest.is_godparent && (
      <section className="py-20 px-6" style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)' }}>
        <div className="max-w-md mx-auto text-center reveal">
          <div className="flex items-center justify-center gap-2 mb-2" style={{ color: '#d97706' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="#f59e0b" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
          </div>
          <p className="text-[11px] tracking-[0.35em] uppercase mb-1 font-semibold" style={{ color: '#d97706' }}>Padrino / Madrina</p>
          <h2 className="text-2xl font-family-heading mb-2" style={{ color: '#78350f' }}>Invitación de Honor</h2>
          <p className="text-sm leading-relaxed max-w-xs mx-auto mb-8" style={{ color: '#92400e' }}>
            Tu presencia es muy especial para nosotros. Gracias por acompañarnos en este momento tan importante.
          </p>
          {godparentPhotoHref ? (
            <div className="flex justify-center">
              <div className="relative inline-block">
                <img
                  src={godparentPhotoHref}
                  alt={guest.name}
                  loading="lazy"
                  className="w-[46vw] max-w-[192px] aspect-[6/7] object-cover object-top rounded-2xl shadow-elevated"
                  style={{ border: '4px solid #f59e0b' }}
                />
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full shadow-md whitespace-nowrap"
                  style={{ background: 'linear-gradient(135deg, #fef9c3, #fde68a)', border: '1px solid #f59e0b' }}>
                  <span className="text-xs font-bold" style={{ color: '#78350f' }}>{guest.name}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="w-32 h-32 rounded-full mx-auto flex items-center justify-center shadow-md"
              style={{ background: 'linear-gradient(135deg, #fde68a, #fcd34d)', border: '3px solid #f59e0b' }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
              </svg>
            </div>
          )}
        </div>
      </section>
      )}

      {/* ── 4. EVENT DETAILS ──────────────────── */}
      <section className="py-20 px-6 bg-pastel-cream">
        <div className="max-w-md mx-auto reveal">
          <p className="text-center text-text-muted text-[11px] tracking-[0.35em] uppercase mb-2">Detalles</p>
          <h2 className="text-2xl text-text-primary font-family-heading text-center mb-10">Te esperamos</h2>

          <div className="space-y-3">
            <DetailRow icon={<Calendar size={22} strokeWidth={1.5} />} label="Fecha" value={dateStr} />
            <DetailRow icon={<Clock size={22} strokeWidth={1.5} />} label="Hora" value={`${timeStr} hrs`} />
            <DetailRow icon={<MapPin size={22} strokeWidth={1.5} />} label="Lugar" value={event.location_name} />
            <DetailRow icon={<Shirt size={22} strokeWidth={1.5} />} label="Dress Code" value={dressCodeText} />
          </div>

          {mapsHref && (
            <div className="text-center mt-8">
              <a href={mapsHref} target="_blank" rel="noopener noreferrer"
                 className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-text-primary text-sm font-medium shadow-soft hover:shadow-card transition-all duration-300 hover:scale-[1.02]">
                <MapPin size={16} strokeWidth={1.5} className="text-accent" />
                Ver en Google Maps
              </a>
            </div>
          )}
        </div>
      </section>

      {/* ── 5. GALLERY ────────────────────────── */}
      {(event.show_gallery !== false) && (
      <section className="py-20 px-6 bg-white">
        <div className="max-w-lg mx-auto reveal">
          <div className="flex items-center justify-center gap-2 mb-2 text-accent"><Images size={28} strokeWidth={1.5} /></div>
          <h2 className="text-2xl text-text-primary font-family-heading text-center mb-8">Galeria</h2>

          {galleryPhotos && galleryPhotos.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {galleryPhotos.map((url, i) => (
                <div key={i} className={`${i === 0 || i === galleryPhotos.length - 1 ? 'col-span-2' : ''} rounded-xl overflow-hidden group cursor-pointer shadow-sm`}>
                  <img src={url} alt={`Foto ${i + 1} del evento`} loading="lazy" className={`w-full object-cover object-top transition-transform duration-700 group-hover:scale-105 ${i === 0 || i === galleryPhotos.length - 1 ? 'aspect-[16/9]' : 'aspect-[4/5]'}`}
                    onError={e => { const t = e.currentTarget; if (!t.dataset.retry) { t.dataset.retry='1'; setTimeout(() => { t.src = url + '?r=' + Date.now(); }, 1500); } }} />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { src: '/images/galeria.jpeg',  aspect: 'aspect-[16/9]', span: 'col-span-2' },
                { src: '/images/galeria3.jpeg', aspect: 'aspect-[4/5]',  span: '' },
                { src: '/images/galeria7.jpeg', aspect: 'aspect-[4/5]',  span: '' },
                { src: '/images/galeria4.jpeg', aspect: 'aspect-square', span: '' },
                { src: '/images/galeria5.png',  aspect: 'aspect-square', span: '' },
                { src: '/images/galeria6.jpeg', aspect: 'aspect-[16/9]', span: 'col-span-2 mt-1' },
              ].map(({ src, aspect, span }, i) => (
                <div key={src} className={`${span} rounded-xl overflow-hidden group cursor-pointer shadow-sm`}>
                  <img src={src} alt={`Foto ${i + 1} del evento`} loading="lazy" className={`w-full ${aspect} object-cover object-top transition-transform duration-700 group-hover:scale-105`} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}

      {/* ── 6. PLAYLIST ───────────────────────── */}
      {event.show_playlist !== false && safeUrl(event.playlist_url) && (
        <section className="py-20 px-6 bg-pastel-warm">
          <div className="max-w-sm mx-auto text-center reveal">
            <div className="flex items-center justify-center mb-4 text-accent"><Music2 size={28} strokeWidth={1.5} /></div>
            <h2 className="text-2xl text-text-primary font-family-heading">Playlist del Evento</h2>
            <p className="text-text-secondary mt-4 mb-6 text-sm leading-relaxed">
              Escucha la musica que sonara en el Baby Shower.
            </p>
            <SpotifyEmbed url={event.playlist_url!} />
          </div>
        </section>
      )}

      {/* ── 7. DIGITAL PASS ───────────────────── */}
      <section className="py-20 px-6 bg-pastel-cream">
        <div className="max-w-sm mx-auto reveal" ref={passRef}>
          <p className="text-center text-text-muted text-[11px] tracking-[0.35em] uppercase mb-6">Tu pase de acceso</p>

          <div ref={cardRef} className="bg-white rounded-2xl overflow-hidden" style={{ border: `1px solid ${qrBorder}`, boxShadow: '0 8px 32px rgba(0,0,0,0.08)' }}>
            {/* Header */}
            <div className="p-8 text-center" style={{ background: guest.is_godparent ? 'linear-gradient(135deg, #fef9c3 0%, #fde68a 60%, #fcd34d 100%)' : qrGradient }}>
              {guest.is_godparent ? (
                <>
                  {godparentPhotoHref && (
                    <img
                      src={godparentPhotoHref}
                      alt={guest.name}
                      className="w-20 h-20 rounded-full object-cover mx-auto mb-3 shadow-md"
                      style={{ border: '3px solid #f59e0b' }}
                    />
                  )}
                  <div className="inline-flex items-center gap-1.5 mb-2 px-3 py-1 rounded-full" style={{ background: '#f59e0b22', border: '1px solid #f59e0b66' }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                    <span className="text-[9px] uppercase tracking-[0.25em] font-bold" style={{ color: '#92400e' }}>Invitación de Honor</span>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="#d97706" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                  </div>
                </>
              ) : (
                <p className="text-[10px] uppercase tracking-[0.3em] mb-1" style={{ color: qrLabelColor }}>Invitado/a</p>
              )}
              <h3 className="text-2xl font-family-heading" style={{ color: guest.is_godparent ? '#78350f' : qrNameColor }}>{guest.name}</h3>
              {guest.seat_number && (
                <div className="inline-flex items-center gap-1.5 mt-3 px-4 py-1.5 rounded-full bg-white/70 border border-indigo-200">
                  <Armchair size={16} className="text-indigo-600" />
                  <span className="text-indigo-700 font-bold text-lg">Silla #{guest.seat_number}</span>
                </div>
              )}
              {guest.plus_ones > 0 && (
                <div className="inline-flex items-center gap-1.5 mt-3 px-4 py-1.5 rounded-full bg-white/70" style={{ border: '1px solid #d4c5e2' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7b5ea7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                  <span className="text-xs font-semibold" style={{ color: '#7b5ea7' }}>
                    {1 + guest.plus_ones} personas
                  </span>
                </div>
              )}
            </div>

            {/* Tear */}
            <div className="relative h-5">
              <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-pastel-cream" />
              <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-5 h-5 rounded-full bg-pastel-cream" />
              <div className="border-t border-dashed border-gray-200 w-3/4 mx-auto mt-2.5" />
            </div>

            {/* Info */}
            <div className="px-8 pt-2 pb-1 text-center">
              <p className="font-medium text-text-primary text-sm">{event.title}</p>
              <p className="text-xs text-text-secondary capitalize mt-0.5">{dateStr}</p>
              <p className="text-xs text-text-secondary">{timeStr} hrs</p>
            </div>

            {/* QR */}
            <div className="flex justify-center py-5">
              {qrDataUrl && <img src={qrDataUrl} alt="QR" className="w-36 h-36 sm:w-40 sm:h-40 rounded-lg" />}
            </div>
            {/* Status */}
            <div className="px-5 pb-4 pt-1">
              <p className="text-center text-xs text-text-secondary mb-2 leading-relaxed">
                Presenta este QR al llegar.<br />
                Solo válido para {1 + guest.plus_ones} persona{1 + guest.plus_ones > 1 ? 's' : ''}.
                No se permiten invitados adicionales.
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                <StatusBadge Icon={ClipboardList} label="Check-in" done={guest.redemptions?.find(r => r.type === 'check_in')?.redeemed || false} quota={1} redeemed={guest.redemptions?.filter(r => r.type === 'check_in' && r.redeemed).length || 0} />
                <StatusBadge Icon={Utensils}      label="Comida"   done={guest.redemptions?.find(r => r.type === 'food')?.redeemed   || false} quota={guest.food_quota}  redeemed={guest.redemptions?.filter(r => r.type === 'food'  && r.redeemed).length || 0} />
                <StatusBadge Icon={GlassWater}    label="Bebida"   done={guest.redemptions?.find(r => r.type === 'drink')?.redeemed  || false} quota={guest.drink_quota} redeemed={guest.redemptions?.filter(r => r.type === 'drink' && r.redeemed).length || 0} />
                <StatusBadge Icon={Cake}          label="Pastel"   done={guest.redemptions?.find(r => r.type === 'cake')?.redeemed   || false} quota={guest.cake_quota}  redeemed={guest.redemptions?.filter(r => r.type === 'cake'  && r.redeemed).length || 0} />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-3 gap-2 mt-4">
            <button onClick={handleDownloadPass}
              className="min-h-[56px] flex flex-col items-center justify-center gap-1 px-2 py-3 rounded-2xl bg-white text-text-primary text-xs font-medium shadow-soft hover:shadow-card active:scale-95 transition-all">
              <Download size={18} strokeWidth={1.5} /> Descargar
            </button>
            <button onClick={handleShare}
              className="min-h-[56px] flex flex-col items-center justify-center gap-1 px-2 py-3 rounded-2xl bg-white text-text-primary text-xs font-medium shadow-soft hover:shadow-card active:scale-95 transition-all">
              <Share2 size={18} strokeWidth={1.5} /> Compartir
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Te comparto tu pase para el ${event?.title || 'Baby Shower'}: ${shareUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[56px] flex flex-col items-center justify-center gap-1 px-2 py-3 rounded-2xl bg-green-500 text-white text-xs font-medium shadow-soft hover:shadow-card active:scale-95 transition-all"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
              WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* ── 8. RSVP ───────────────────────────── */}
      <section id="rsvp-section" className="py-20 px-6 bg-white">
        <div className="max-w-sm mx-auto text-center reveal">
          <div className="flex items-center justify-center mb-4 text-accent"><Mail size={28} strokeWidth={1.5} /></div>
          <h2 className="text-2xl text-text-primary font-family-heading">Confirma tu Asistencia</h2>
          <p className="text-text-secondary mt-2 text-sm">¿Nos acompañarás en este día tan especial?</p>

          {(guest.rsvp_confirmed || rsvpDone) ? (
            <div className="mt-8 p-6 rounded-xl bg-success-light animate-slide-up">
              <div className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center mx-auto mb-3 text-success"><Check size={16} strokeWidth={2.5} /></div>
              <p className="text-success font-medium text-sm">
                {guest.status === 'declined' ? 'Tu respuesta fue registrada' : 'Asistencia confirmada'}
              </p>
              <p className="text-success/70 text-xs mt-1">Gracias, {guest.name}</p>
            </div>
          ) : (
            <div className="mt-8 space-y-3">
              <button onClick={() => handleRsvp(true)} disabled={rsvpLoading}
                className="w-full py-4 rounded-xl bg-accent text-white font-medium shadow-card hover:bg-accent-hover transition-all duration-300 hover:scale-[1.01] active:scale-95 disabled:opacity-50">
                {rsvpLoading ? 'Enviando...' : 'Sí, ahí estaré'}
              </button>
              <button onClick={() => handleRsvp(false)} disabled={rsvpLoading}
                className="w-full py-4 rounded-xl border border-gray-200 text-text-secondary font-medium hover:bg-surface-dim transition-all duration-300 disabled:opacity-50">
                No podré asistir
              </button>
              {rsvpError && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">
                  {rsvpError}
                </p>
              )}
            </div>
          )}
        </div>
      </section>



      {/* ── 10. THANK YOU ─────────────────────── */}
      <section className="py-24 px-6 bg-white">
        <div className="max-w-sm mx-auto text-center reveal">
          <div className="flex items-center justify-center mb-4 text-accent/50"><Heart size={28} strokeWidth={1.5} /></div>
          <h2 className="text-2xl text-text-primary font-family-heading">Gracias</h2>
          <p className="text-text-secondary mt-4 text-sm leading-relaxed">
            Gracias por acompañarnos en este momento tan especial para nuestra familia.
          </p>
          <p className="mt-6 text-text-secondary text-xs tracking-[0.2em] uppercase">
            Con amor, {event.parents_names}
          </p>
        </div>
      </section>

      {/* WhatsApp flotante */}
      <a
        href={`https://wa.me/${waNumber.replace(/\D/g, '')}?text=${encodeURIComponent(waMessage)}`}
        target="_blank"
        rel="noopener noreferrer"
        title="¿Tienes dudas? Escríbenos"
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform"
        style={{ background: '#25D366' }}
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="white">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
        </svg>
      </a>

      {/* Footer */}
      <footer className="py-5 text-center text-text-secondary text-xs tracking-wide border-t border-gray-100">
        <p>Hecho con amor para {event.baby_name || 'nuestro bebé'}</p>
      </footer>
    </div>
    </>
  );
}

/* ============================================================
   Sub-components
   ============================================================ */

function CountdownSection({ targetDate }: { targetDate: string }) {
  const { days, hours, minutes, seconds } = useCountdown(targetDate);
  return (
    <section className="py-16 px-6 bg-pastel-cream">
      <div className="max-w-sm mx-auto text-center reveal">
        <p className="text-text-secondary text-xs tracking-[0.25em] uppercase mb-2">Cuenta regresiva</p>
        <h2 className="text-xl text-text-primary font-family-heading mb-8">
          Faltan pocos dias para el Baby Shower
        </h2>
        <div className="grid grid-cols-4 gap-2">
          <CountUnit value={days} label="Dias" />
          <CountUnit value={hours} label="Horas" />
          <CountUnit value={minutes} label="Min" />
          <CountUnit value={seconds} label="Seg" />
        </div>
      </div>
    </section>
  );
}

function CountUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="bg-white rounded-xl py-4 px-2 shadow-soft">
      <p className="text-2xl font-light text-text-primary font-family-heading">{value}</p>
      <p className="text-xs text-text-secondary mt-1 uppercase tracking-[0.15em]">{label}</p>
    </div>
  );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 bg-white rounded-xl px-5 py-4 shadow-soft">
      <div className="text-accent flex-shrink-0">{icon}</div>
      <div className="text-left">
        <p className="text-xs text-text-secondary uppercase tracking-[0.15em]">{label}</p>
        <p className="text-sm font-medium text-text-primary capitalize">{value}</p>
      </div>
    </div>
  );
}

function StatusBadge({ Icon, label, done, quota, redeemed }: {
  Icon: LucideIcon; label: string; done: boolean; quota: number; redeemed: number;
}) {
  const full = redeemed >= quota;
  return (
    <div
      className="text-center py-2.5 px-1 rounded-xl text-[10px] transition-all"
      style={{
        background: full || done ? '#f0faf0' : '#fdf6f0',
        border: `1px solid ${full || done ? '#b8ddb8' : '#e8d0d0'}`,
      }}
    >
      <Icon size={14} strokeWidth={1.8} className={`mx-auto mb-0.5 ${full || done ? 'text-success' : 'text-text-muted'}`} />
      <span className={`block font-medium ${full || done ? 'text-success' : 'text-text-muted'}`}>{label}</span>
      <span className={`block mt-0.5 text-[9px] ${full ? 'text-success font-bold' : 'text-text-muted'}`}>
        {redeemed}/{quota}
      </span>
    </div>
  );
}

function SpotifyEmbed({ url }: { url: string }) {
  // SEC-014: strict Spotify validation — hostname must be open.spotify.com
  // and the playlist id must be exactly 22 base62 chars. The previous
  // regex (playlist[/:]([a-zA-Z0-9]+)) matched arbitrary URLs like
  // https://evil.example/playlist/<js> which would then be spliced into
  // an iframe src attribute.
  const playlistId = extractSpotifyPlaylistId(url);
  if (playlistId) {
    return (
      <div className="rounded-xl overflow-hidden shadow-card">
        <iframe
          src={`https://open.spotify.com/embed/playlist/${playlistId}?utm_source=generator&theme=0`}
          width="100%"
          height="352"
          frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          className="rounded-xl"
          title="Spotify Playlist"
        />
      </div>
    );
  }
  // Fallback: the configured URL isn't a recognizable Spotify playlist.
  // Only render an anchor if it passes safeUrl().
  const safe = safeUrl(url);
  if (!safe) return null;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer"
       className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-pastel-sky text-text-primary text-sm font-medium shadow-soft hover:shadow-card transition-all duration-300 hover:scale-[1.02]">
      Escuchar Playlist
    </a>
  );
}

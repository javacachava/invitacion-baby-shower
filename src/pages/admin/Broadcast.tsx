import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchDefaultEvent } from '../../services/events';
import { fetchAllGuests } from '../../services/guests';
import {
  listBroadcasts, createBroadcast, incrementBroadcastSent, deleteBroadcast,
  type Broadcast, type RecipientFilter, type RecipientFilterKind,
} from '../../services/broadcasts';
import { getInvitationUrl } from '../../lib/qr';
import type { Event, GuestWithRedemptions } from '../../types';

type StatusValue = NonNullable<RecipientFilter['status']>;

const DEFAULT_TEMPLATE = `¡Hola {nombre}! 🎉

Te recordamos que nuestro Baby Shower es el {fecha}.
Confirma tu asistencia aquí: {link}

¡Te esperamos!`;

const STATUS_LABEL: Record<StatusValue, string> = {
  invited: 'Pendientes',
  confirmed: 'Confirmados',
  declined: 'Declinaron',
  attended: 'Asistieron',
};

function formatEventDate(event: Event | null): string {
  if (!event) return '—';
  return new Date(event.event_date).toLocaleDateString('es-SV', {
    day: 'numeric', month: 'long',
    timeZone: 'America/El_Salvador',
  });
}

function renderTemplate(template: string, guest: GuestWithRedemptions, event: Event | null): string {
  return template
    .replace(/\{nombre\}/g, guest.name)
    .replace(/\{link\}/g, getInvitationUrl(guest.token))
    .replace(/\{fecha\}/g, formatEventDate(event));
}

function normalizePhone(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return null;
  return digits;
}

function matchesFilter(guest: GuestWithRedemptions, filter: RecipientFilter): boolean {
  if (filter.kind === 'all') return true;
  if (filter.kind === 'group') return (guest.group_name || '') === (filter.group || '');
  if (filter.kind === 'status') return guest.status === filter.status;
  return false;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Ahora';
  if (m < 60) return `Hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `Hace ${d} d`;
  return new Date(iso).toLocaleDateString('es-SV', { day: 'numeric', month: 'short' });
}

export default function Broadcast() {
  const [event, setEvent] = useState<Event | null>(null);
  const [guests, setGuests] = useState<GuestWithRedemptions[]>([]);
  const [history, setHistory] = useState<Broadcast[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [filterKind, setFilterKind] = useState<RecipientFilterKind>('all');
  const [filterGroup, setFilterGroup] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<StatusValue>('invited');

  const [sending, setSending] = useState<{ broadcastId: string; index: number; matched: GuestWithRedemptions[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const ev = await fetchDefaultEvent();
      setEvent(ev);
      const [gs, hist] = await Promise.all([fetchAllGuests(ev.id), listBroadcasts(ev.id)]);
      setGuests(gs);
      setHistory(hist);
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    guests.forEach(g => { if (g.group_name) set.add(g.group_name); });
    return Array.from(set).sort();
  }, [guests]);

  const currentFilter: RecipientFilter = useMemo(() => {
    if (filterKind === 'all') return { kind: 'all' };
    if (filterKind === 'group') return { kind: 'group', group: filterGroup };
    return { kind: 'status', status: filterStatus };
  }, [filterKind, filterGroup, filterStatus]);

  const matched = useMemo(() => guests.filter(g => matchesFilter(g, currentFilter)), [guests, currentFilter]);
  const withPhone = useMemo(() => matched.filter(g => normalizePhone(g.phone)), [matched]);
  const withoutPhone = matched.length - withPhone.length;

  const previewGuest: GuestWithRedemptions | null = matched[0] || guests[0] || null;
  const previewText = previewGuest ? renderTemplate(template, previewGuest, event) : template;

  function insertToken(token: string) {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const next = template.slice(0, start) + token + template.slice(end);
    setTemplate(next);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + token.length;
      ta.setSelectionRange(pos, pos);
    });
  }

  async function startBroadcast() {
    setError(null);
    if (!event) return;
    if (!template.trim()) { setError('Escribe un mensaje.'); return; }
    if (withPhone.length === 0) { setError('Ningún destinatario tiene teléfono registrado.'); return; }

    try {
      const saved = await createBroadcast({
        event_id: event.id,
        name: name.trim() || `Difusión ${new Date().toLocaleDateString('es-SV')}`,
        template,
        recipient_filter: currentFilter,
        recipient_count: withPhone.length,
      });
      setHistory(h => [saved, ...h]);
      setSending({ broadcastId: saved.id, index: 0, matched: withPhone });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la difusión.');
    }
  }

  async function sendCurrent() {
    if (!sending) return;
    const guest = sending.matched[sending.index];
    const phone = normalizePhone(guest.phone);
    if (!phone) { advance(); return; }
    const text = renderTemplate(template, guest, event);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    try {
      await incrementBroadcastSent(sending.broadcastId, sending.index);
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    }
    advance();
  }

  function advance() {
    if (!sending) return;
    const next = sending.index + 1;
    if (next >= sending.matched.length) {
      setHistory(h => h.map(b =>
        b.id === sending.broadcastId
          ? { ...b, sent_count: sending.matched.length, sent_at: new Date().toISOString() }
          : b
      ));
      setSending(null);
      return;
    }
    setSending({ ...sending, index: next });
  }

  function cancelBroadcast() {
    if (!sending) return;
    setHistory(h => h.map(b =>
      b.id === sending.broadcastId ? { ...b, sent_count: sending.index } : b
    ));
    setSending(null);
  }

  async function removeBroadcast(id: string) {
    if (!confirm('¿Eliminar esta difusión del historial?')) return;
    try {
      await deleteBroadcast(id);
      setHistory(h => h.filter(b => b.id !== id));
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    }
  }

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-10 w-60 bg-surface-container-high rounded-xl" />
        <div className="h-80 bg-surface-container-low rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <header className="mb-8">
        <p className="font-label text-[11px] uppercase tracking-[0.2em] text-primary-fixed-dim mb-2">Difusión</p>
        <h1 className="font-headline text-3xl md:text-4xl text-on-surface leading-tight">Difusión WhatsApp</h1>
        <p className="font-body text-on-surface-variant text-sm md:text-base mt-2">
          Envía mensajes personalizados a tus invitados usando <code className="text-primary-fixed-dim">wa.me</code>.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Composer */}
        <section className="lg:col-span-7 bg-surface-container-low rounded-2xl p-6 md:p-8 flex flex-col gap-6 border border-outline-variant/10">
          <div className="flex items-end justify-between border-b border-white/5 pb-4 gap-3">
            <div className="min-w-0">
              <h3 className="font-headline text-xl md:text-2xl text-on-surface truncate">Redactar Mensaje</h3>
              <p className="text-xs text-on-surface-variant mt-1">Usa los tags para personalizar cada envío.</p>
            </div>
            <div className="flex gap-2 flex-wrap justify-end">
              {(['{nombre}', '{link}', '{fecha}'] as const).map(tok => (
                <button
                  key={tok}
                  onClick={() => insertToken(tok)}
                  className="px-3 py-1 bg-surface-container-highest text-primary rounded-full text-[11px] font-bold tracking-widest uppercase hover:bg-white/10 transition-colors border border-outline-variant/15"
                >
                  {tok}
                </button>
              ))}
            </div>
          </div>

          {/* Campaign name */}
          <div>
            <label className="text-xs text-on-surface-variant font-semibold tracking-wide mb-2 block">
              Nombre de la difusión <span className="font-normal opacity-60">(opcional)</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ej. Recordatorio final"
              className="w-full bg-surface-container-highest text-on-surface placeholder:text-on-surface-variant/50 border border-outline-variant/15 focus:border-primary/50 rounded-xl py-3 px-4 focus:outline-none transition-colors font-body text-sm"
            />
          </div>

          {/* Message */}
          <div>
            <label className="text-xs text-on-surface-variant font-semibold tracking-wide mb-2 block">Mensaje</label>
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={template}
                onChange={e => setTemplate(e.target.value)}
                className="w-full h-48 bg-surface-container-highest text-on-surface font-body p-4 rounded-xl border border-outline-variant/15 focus:border-primary/50 focus:outline-none resize-none transition-colors placeholder:text-on-surface-variant/50 text-sm leading-relaxed"
                placeholder="Escribe tu mensaje..."
              />
              <div className="absolute bottom-3 right-3 text-[10px] text-on-surface-variant/70 bg-surface/60 px-2 py-0.5 rounded">
                {template.length}/1024
              </div>
            </div>
          </div>

          {/* Recipient filter */}
          <div className="flex flex-col gap-3">
            <label className="text-xs text-on-surface-variant font-semibold tracking-wide uppercase">Destinatarios</label>
            <div className="grid grid-cols-3 gap-2">
              {(['all', 'group', 'status'] as RecipientFilterKind[]).map(k => {
                const label = k === 'all' ? 'Todos' : k === 'group' ? 'Por Grupo' : 'Por Estado';
                const active = filterKind === k;
                return (
                  <button
                    key={k}
                    onClick={() => setFilterKind(k)}
                    className={`text-center px-3 py-3 rounded-lg border transition-all font-body text-sm ${
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-outline-variant/15 bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {filterKind === 'group' && (
              <select
                value={filterGroup}
                onChange={e => setFilterGroup(e.target.value)}
                className="w-full bg-surface-container-highest text-on-surface border border-outline-variant/15 focus:border-primary/50 rounded-xl py-3 px-4 focus:outline-none text-sm"
              >
                <option value="">Elige un grupo…</option>
                {groups.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            )}

            {filterKind === 'status' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(STATUS_LABEL) as StatusValue[]).map(s => {
                  const active = filterStatus === s;
                  return (
                    <button
                      key={s}
                      onClick={() => setFilterStatus(s)}
                      className={`py-2 px-3 rounded-lg text-xs font-medium transition-all border ${
                        active
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-outline-variant/15 bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                      }`}
                    >
                      {STATUS_LABEL[s]}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Recipient summary */}
            <div className="flex items-center justify-between text-xs bg-surface-container rounded-lg px-4 py-3 border border-outline-variant/10">
              <span className="text-on-surface-variant">
                <span className="text-on-surface font-semibold">{withPhone.length}</span> destinatarios
                {withoutPhone > 0 && (
                  <span className="text-amber-300 ml-2">• {withoutPhone} sin teléfono</span>
                )}
              </span>
              <span className="text-on-surface-variant/60">{matched.length} coinciden</span>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-300 text-sm text-center">
              {error}
            </div>
          )}

          <button
            onClick={startBroadcast}
            disabled={withPhone.length === 0 || !template.trim() || !!sending}
            className="w-full mt-auto py-4 bg-gradient-to-br from-primary to-primary-container text-on-primary-container font-bold rounded-xl shadow-lg shadow-primary/20 hover:opacity-90 transition-opacity flex justify-center items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>send</span>
            Iniciar difusión
          </button>
          <p className="text-[11px] text-on-surface-variant/70 text-center -mt-2">
            Abrirá WhatsApp Web una vez por invitado. Debes confirmar el envío manualmente.
          </p>
        </section>

        {/* Sidebar */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          {/* Preview */}
          <div className="bg-surface-container-low rounded-2xl p-6 relative overflow-hidden border border-outline-variant/10">
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
            <h3 className="font-headline text-lg text-on-surface mb-4 flex items-center gap-2 relative">
              <span className="material-symbols-outlined text-primary">visibility</span>
              Vista Previa
              {previewGuest && (
                <span className="ml-auto text-[11px] text-on-surface-variant font-body font-normal truncate max-w-[140px]">
                  → {previewGuest.name}
                </span>
              )}
            </h3>
            <div className="bg-[#0b141a] rounded-xl p-4 shadow-inner border border-white/5 min-h-[120px]">
              <div className="bg-[#005c4b] text-[#e9edef] p-3 rounded-lg rounded-tr-none inline-block max-w-[90%] text-sm shadow-sm relative">
                <p className="whitespace-pre-wrap break-words leading-relaxed">{previewText || '—'}</p>
                <span className="text-[10px] text-white/40 absolute bottom-1 right-2">
                  {new Date().toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' })}
                </span>
              </div>
            </div>
          </div>

          {/* History */}
          <div className="bg-surface-container-low rounded-2xl p-6 flex-1 flex flex-col border border-outline-variant/10 min-h-[260px]">
            <h3 className="font-headline text-lg text-on-surface mb-4">Historial</h3>
            {history.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                <span className="material-symbols-outlined text-on-surface-variant/30 text-4xl mb-2">inbox</span>
                <p className="text-on-surface-variant/60 text-sm">Aún no hay difusiones</p>
              </div>
            ) : (
              <div className="flex-1 space-y-3 overflow-y-auto pr-1 max-h-[320px]">
                {history.map(b => {
                  const done = b.sent_at && b.sent_count >= b.recipient_count;
                  return (
                    <div key={b.id} className="bg-surface-container rounded-lg p-4 flex flex-col gap-2 border border-outline-variant/10 group">
                      <div className="flex justify-between items-start gap-2">
                        <span className="font-body text-sm font-semibold text-on-surface truncate">{b.name}</span>
                        <span className={`px-2 py-0.5 text-[10px] rounded uppercase tracking-wider font-bold shrink-0 ${
                          done
                            ? 'bg-green-500/20 text-green-400'
                            : b.sent_count > 0
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-surface-container-highest text-on-surface-variant'
                        }`}>
                          {done ? 'Completado' : b.sent_count > 0 ? 'Parcial' : 'Sin enviar'}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant line-clamp-1">{b.template}</p>
                      <div className="flex justify-between items-center mt-1 text-[11px] text-on-surface-variant/80">
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">group</span>
                          {b.sent_count}/{b.recipient_count}
                        </span>
                        <div className="flex items-center gap-3">
                          <span>{timeAgo(b.created_at)}</span>
                          <button
                            onClick={() => removeBroadcast(b.id)}
                            className="text-on-surface-variant/40 hover:text-error transition-colors opacity-0 group-hover:opacity-100"
                            aria-label="Eliminar"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Sending modal */}
      {sending && (() => {
        const guest = sending.matched[sending.index];
        const phone = normalizePhone(guest.phone);
        const text = renderTemplate(template, guest, event);
        const progress = Math.round((sending.index / sending.matched.length) * 100);
        return (
          <div className="fixed inset-0 z-50 bg-surface-dim/80 backdrop-blur-sm flex items-end md:items-center justify-center p-4" role="dialog">
            <div className="w-full max-w-md bg-surface-container rounded-3xl md:rounded-2xl p-6 border border-outline-variant/15 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold">Enviando</p>
                  <h3 className="font-headline text-xl text-on-surface mt-1">{sending.index + 1} de {sending.matched.length}</h3>
                </div>
                <button
                  onClick={cancelBroadcast}
                  className="w-10 h-10 rounded-full bg-surface-container-highest text-on-surface-variant hover:text-error transition-colors flex items-center justify-center"
                  aria-label="Detener"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden mb-4">
                <div className="h-full bg-gradient-to-r from-primary to-primary-container transition-all" style={{ width: `${progress}%` }} />
              </div>

              <div className="bg-surface-container-low rounded-xl p-4 border border-outline-variant/10 mb-4">
                <p className="font-body text-on-surface font-semibold">{guest.name}</p>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {phone ? `+${phone}` : <span className="text-amber-300">Sin teléfono válido</span>}
                  {guest.group_name && <> • {guest.group_name}</>}
                </p>
              </div>

              <div className="bg-[#0b141a] rounded-xl p-3 mb-5 border border-white/5 max-h-32 overflow-y-auto">
                <p className="text-xs text-[#e9edef] whitespace-pre-wrap leading-relaxed">{text}</p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={advance}
                  className="flex-1 py-3 rounded-xl bg-surface-container-highest text-on-surface font-medium text-sm hover:bg-white/5 transition-colors"
                >
                  Saltar
                </button>
                <button
                  onClick={sendCurrent}
                  disabled={!phone}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-br from-primary to-primary-container text-on-primary-container font-bold text-sm shadow-lg shadow-primary/20 hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>send</span>
                  Abrir WhatsApp
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

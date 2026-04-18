import { useState, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import QrScanner from '../../components/QrScanner';
import GuestCard from '../../components/GuestCard';
import RedemptionButtons from '../../components/RedemptionButtons';
import { fetchGuestByToken, fetchAllGuests } from '../../services/guests';
import { fetchDefaultEvent } from '../../services/events';
import { redeemItem } from '../../services/redemptions';
import { getCurrentUser } from '../../lib/auth';
import type { GuestWithRedemptions } from '../../types';

type Mode = 'checkin' | 'delivery' | 'lista';

interface HistoryEntry {
  id: string;
  token: string;
  name: string;
  seat: string | null;
  group: string | null;
  status: string;
  ts: string;
}

function timeStr(ts: string) {
  return new Date(ts).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

function avatarColor(name: string): string {
  const palette = ['from-primary to-primary-container', 'from-secondary to-secondary-container', 'from-tertiary to-tertiary-container'];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % palette.length;
  return palette[h];
}

export default function Scan() {
  const [mode, setMode] = useState<Mode>('checkin');
  const [guest, setGuest] = useState<GuestWithRedemptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminId, setAdminId] = useState('');
  const [scanKey, setScanKey] = useState(0);
  const [manualToken, setManualToken] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [successToast, setSuccessToast] = useState<{ name: string; group: string | null } | null>(null);
  // Lista mode
  const [allGuests, setAllGuests] = useState<GuestWithRedemptions[]>([]);
  const [listSearch, setListSearch] = useState('');
  const [listLoading, setListLoading] = useState(false);
  const [checkingIn, setCheckingIn] = useState<string | null>(null);
  const [listToast, setListToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // SEC-016: the "Check-in manual" button used to call window.prompt().
  // Browser native prompts can be spoofed with CSS/HTML overlays, and
  // they halt the event loop. We focus the inline manual input instead.
  const manualInputRef = useRef<HTMLInputElement>(null);

  const totals = (() => {
    const inside = allGuests.filter(g => g.status === 'attended').length;
    const confirmed = allGuests.filter(g => g.status === 'confirmed' || g.status === 'attended').length;
    return { inside, confirmed };
  })();

  const lookupGuest = useCallback(async (token: string) => {
    if (!token.trim() || loading) return;
    setLoading(true);
    setError(null);
    setGuest(null);
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(100);
      const [guestData, user] = await Promise.all([
        fetchGuestByToken(token.trim()),
        getCurrentUser(),
      ]);
      setGuest(guestData);
      setAdminId(user?.id || '');
      setSuccessToast({ name: guestData.name, group: guestData.group_name });
      setTimeout(() => setSuccessToast(null), 2500);
      setHistory(prev => {
        const entry: HistoryEntry = {
          id: guestData.id,
          token: guestData.token,
          name: guestData.name,
          seat: guestData.seat_number ?? null,
          group: guestData.group_name,
          status: guestData.status,
          ts: new Date().toISOString(),
        };
        return [entry, ...prev.filter(h => h.id !== guestData.id)].slice(0, 10);
      });
    } catch {
      setError('QR no válido o invitado no encontrado.');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate([100, 50, 100]);
    } finally {
      setLoading(false);
    }
  }, [loading]);

  async function refreshGuest() {
    if (!guest) return;
    try {
      const refreshed = await fetchGuestByToken(guest.token);
      setGuest(refreshed);
    } catch (err) {
      if (import.meta.env.DEV) console.warn('refreshGuest failed', err);
    }
  }

  function resetScan() {
    setGuest(null);
    setError(null);
    setManualToken('');
    setScanKey(k => k + 1);
  }

  async function loadListGuests() {
    setListLoading(true);
    try {
      const ev = await fetchDefaultEvent();
      const gs = await fetchAllGuests(ev.id);
      setAllGuests(gs);
    } catch (err) {
      notifyList(err instanceof Error ? err.message : 'No se pudo cargar la lista.', false);
    } finally {
      setListLoading(false);
    }
  }

  useEffect(() => {
    if (mode === 'lista' && allGuests.length === 0) loadListGuests();
    if (mode === 'lista') setTimeout(() => searchRef.current?.focus(), 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Initial load for counters header
  useEffect(() => {
    if (allGuests.length === 0) loadListGuests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function notifyList(msg: string, ok = true) {
    setListToast({ msg, ok });
    setTimeout(() => setListToast(null), 2500);
  }

  async function handleQuickCheckin(g: GuestWithRedemptions) {
    if (checkingIn) return;
    setCheckingIn(g.id);
    try {
      const user = await getCurrentUser();
      await redeemItem(g.id, 'check_in', user?.id || '', 1);
      setAllGuests(prev => prev.map(x => x.id === g.id
        ? { ...x, status: 'attended', checked_in_at: new Date().toISOString() }
        : x));
      notifyList(`✅ ${g.name} — check-in registrado`);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(100);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Error al registrar';
      notifyList(msg, false);
    } finally {
      setCheckingIn(null);
    }
  }

  return (
    <div className="animate-fade-in max-w-4xl mx-auto flex flex-col gap-6 relative z-10 pb-36">
      {/* Success toast */}
      {successToast && createPortal(
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 w-[90%] max-w-sm bg-surface-container-highest rounded-2xl p-4 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.5)] border border-green-500/20 backdrop-blur-xl z-50 flex items-center gap-4 animate-slide-up">
          <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center shrink-0 text-green-400">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          </div>
          <div className="min-w-0">
            <h4 className="font-headline text-on-surface text-lg leading-tight">¡Check-in Exitoso!</h4>
            <p className="font-body text-sm text-on-surface-variant truncate">
              {successToast.name}{successToast.group ? ` · ${successToast.group}` : ''}
            </p>
          </div>
        </div>,
        document.body
      )}

      {/* List toast */}
      {listToast && createPortal(
        <div
          className={`fixed left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-xl text-white text-sm font-medium text-center animate-slide-up
            ${listToast.ok ? 'bg-green-600/90' : 'bg-red-500/90'}`}
          style={{ bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))' }}
        >
          {listToast.msg}
        </div>,
        document.body
      )}

      {/* Context Header */}
      <div className="flex justify-between items-end mb-2">
        <div>
          <p className="font-label text-[11px] uppercase tracking-[0.2em] text-primary-fixed-dim mb-2">Check-In</p>
          <h1 className="font-headline text-3xl md:text-4xl text-on-surface leading-tight">Escanear acceso</h1>
          <p className="text-on-surface-variant text-sm flex items-center gap-2 mt-2">
            <span className="w-2 h-2 rounded-full bg-primary-fixed-dim shadow-[0_0_8px_rgba(184,169,255,0.7)] animate-pulse" />
            {mode === 'lista' ? 'Modo lista' : mode === 'delivery' ? 'Entrega de consumo' : 'Cámara activa'}
          </p>
        </div>
        <div className="text-right">
          <p className="font-headline text-4xl text-primary-fixed-dim leading-none tabular-nums">{totals.inside}</p>
          <p className="text-on-surface-variant text-xs uppercase tracking-widest mt-1">
            de {totals.confirmed} dentro
          </p>
        </div>
      </div>

      {/* Mode selector */}
      <div className="flex gap-1.5 p-1 bg-surface-container-low rounded-2xl border border-outline-variant/10">
        {([
          { key: 'checkin',  label: 'Check-in', icon: 'how_to_reg',   grad: 'from-blue-500 to-blue-600' },
          { key: 'delivery', label: 'Entrega',  icon: 'redeem',       grad: 'from-orange-500 to-orange-600' },
          { key: 'lista',    label: 'Lista',    icon: 'format_list_bulleted', grad: 'from-purple-500 to-purple-600' },
        ] as const).map(m => (
          <button
            key={m.key}
            onClick={() => { setMode(m.key); resetScan(); }}
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-1.5 min-h-[44px]
              ${mode === m.key ? `bg-gradient-to-br ${m.grad} text-white shadow-lg` : 'text-on-surface-variant hover:text-on-surface'}`}
          >
            <span className="material-symbols-outlined text-base">{m.icon}</span>
            {m.label}
          </button>
        ))}
      </div>

      {/* LISTA MODE */}
      {mode === 'lista' && (
        <div className="space-y-3">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline pointer-events-none text-lg">search</span>
            <input
              ref={searchRef}
              type="text"
              placeholder="Buscar invitado, grupo o silla..."
              value={listSearch}
              onChange={e => setListSearch(e.target.value)}
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-surface-container-highest text-on-surface
                         placeholder-on-surface-variant/50 focus:outline-none focus:ring-1 focus:ring-primary/50 text-sm border-none"
            />
            {listSearch && (
              <button
                onClick={() => setListSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between px-1">
            <p className="text-on-surface-variant text-xs">
              {allGuests.filter(g => g.status === 'confirmed').length} confirmados pendientes
            </p>
            <button
              onClick={loadListGuests}
              className="text-on-surface-variant hover:text-primary transition-colors text-xs flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-sm">refresh</span> Actualizar
            </button>
          </div>

          {listLoading ? (
            <div className="bg-surface-container-low rounded-2xl p-8 text-center animate-pulse-soft">
              <p className="text-on-surface-variant text-sm">Cargando invitados...</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {(() => {
                const q = listSearch.toLowerCase();
                const filtered = allGuests
                  .filter(g => g.status === 'confirmed' || g.status === 'invited' || g.status === 'attended')
                  .filter(g => !q || g.name.toLowerCase().includes(q)
                    || (g.group_name?.toLowerCase() ?? '').includes(q)
                    || (g.seat_number?.toLowerCase() ?? '').includes(q))
                  .sort((a, b) => a.name.localeCompare(b.name, 'es'));

                if (filtered.length === 0) {
                  return (
                    <div className="bg-surface-container-low rounded-2xl p-8 text-center">
                      <span className="material-symbols-outlined text-on-surface-variant/30 text-4xl mb-2">groups</span>
                      <p className="text-on-surface-variant text-sm">Sin resultados</p>
                    </div>
                  );
                }

                return filtered.map(g => {
                  const checkedIn = g.status === 'attended';
                  const isLoading = checkingIn === g.id;
                  return (
                    <div
                      key={g.id}
                      className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all
                        ${checkedIn ? 'bg-purple-500/10 border border-purple-500/20' : 'bg-surface-container-low border border-outline-variant/10'}`}
                    >
                      <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${avatarColor(g.name)} text-on-primary flex items-center justify-center font-bold flex-none`}>
                        {initials(g.name)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${checkedIn ? 'text-purple-300' : 'text-on-surface'}`}>
                          {g.name}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {g.group_name && <span className="text-on-surface-variant text-[11px] truncate">{g.group_name}</span>}
                          {g.seat_number && (
                            <span className="text-indigo-300 text-[11px] flex items-center gap-0.5">
                              <span className="material-symbols-outlined text-[12px]">event_seat</span> {g.seat_number}
                            </span>
                          )}
                          {g.plus_ones > 0 && (
                            <span className="text-purple-400 text-[11px]">+{g.plus_ones}</span>
                          )}
                        </div>
                      </div>
                      {checkedIn ? (
                        <span className="flex items-center gap-1 text-purple-400 text-xs font-semibold flex-none">
                          <span className="material-symbols-outlined text-sm">check_circle</span> Dentro
                        </span>
                      ) : (
                        <button
                          onClick={() => handleQuickCheckin(g)}
                          disabled={!!checkingIn}
                          className="flex-none px-3.5 py-2 rounded-xl bg-blue-500/20 border border-blue-500/30 text-blue-300 text-xs font-semibold hover:bg-blue-500/30 transition-all disabled:opacity-40 active:scale-95 flex items-center gap-1.5 min-h-[36px]"
                        >
                          {isLoading ? (
                            <span className="w-3 h-3 rounded-full border-2 border-blue-300 border-t-transparent animate-spin" />
                          ) : (
                            <span className="material-symbols-outlined text-sm">how_to_reg</span>
                          )}
                          Check-in
                        </button>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}

      {/* SCANNER */}
      {mode !== 'lista' && !guest && (
        <>
          <QrScanner key={scanKey} onScanSuccess={lookupGuest} autoStart />

          {/* SEC-016: "Check-in manual" now shifts focus to the inline
              input below instead of calling window.prompt(). The native
              prompt dialog can be spoofed by CSS overlays (address-bar
              phishing) and halts the JS event loop. */}
          <div className="w-full">
            <button
              type="button"
              onClick={() => {
                manualInputRef.current?.focus();
                manualInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="w-full bg-surface-container-highest hover:bg-surface-bright transition-colors rounded-xl p-4 flex items-center justify-center gap-3 border border-outline-variant/15 group min-h-[56px]"
            >
              <span className="material-symbols-outlined text-secondary group-hover:scale-110 transition-transform" aria-hidden="true">search</span>
              <span className="font-body text-on-surface font-semibold">Check-in manual</span>
            </button>
          </div>

          {/* Inline manual input */}
          <div className="bg-surface-container-low rounded-2xl p-4 border border-outline-variant/10">
            <label htmlFor="manual-token-input" className="block font-body text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-3">
              Entrada manual
            </label>
            <div className="flex gap-2">
              <input
                id="manual-token-input"
                ref={manualInputRef}
                type="text"
                placeholder="Token UUID..."
                value={manualToken}
                onChange={e => setManualToken(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && lookupGuest(manualToken)}
                autoComplete="off"
                spellCheck={false}
                className="flex-1 px-4 py-3 rounded-xl bg-surface-container text-on-surface placeholder-on-surface-variant/40 text-sm border border-outline-variant/15 focus:outline-none focus:border-primary/40 min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => lookupGuest(manualToken)}
                disabled={!manualToken.trim() || loading}
                className="px-5 py-3 rounded-xl bg-gradient-to-br from-primary to-primary-container text-on-primary font-semibold text-sm disabled:opacity-40 active:scale-95 transition-all min-h-[44px]"
              >
                Buscar
              </button>
            </div>
          </div>
        </>
      )}

      {/* Loading */}
      {mode !== 'lista' && loading && (
        <div className="bg-surface-container-low rounded-2xl p-6 text-center border border-outline-variant/10">
          <div className="w-10 h-10 rounded-2xl bg-primary/15 flex items-center justify-center mx-auto mb-3 animate-pulse-soft text-primary">
            <span className="material-symbols-outlined">search</span>
          </div>
          <p className="text-on-surface-variant text-sm">Buscando invitado...</p>
        </div>
      )}

      {/* Error */}
      {mode !== 'lista' && error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-center space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-red-500/15 flex items-center justify-center mx-auto text-red-400">
            <span className="material-symbols-outlined">warning</span>
          </div>
          <p className="text-red-300 text-sm font-medium">{error}</p>
          <button
            onClick={resetScan}
            className="text-xs text-on-surface-variant hover:text-on-surface underline transition-colors"
          >
            Intentar de nuevo
          </button>
        </div>
      )}

      {/* Guest result */}
      {mode !== 'lista' && guest && (
        <div className="space-y-3 animate-slide-up">
          <div className="bg-surface-container-low rounded-2xl p-5 border border-outline-variant/10">
            <div className="flex items-start gap-3 mb-4">
              <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${avatarColor(guest.name)} text-on-primary flex items-center justify-center font-bold text-base flex-none shadow-lg`}>
                {initials(guest.name)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-on-surface font-headline font-bold text-xl leading-tight truncate">{guest.name}</p>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {guest.seat_number && (
                    <span className="text-xs bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                      <span className="material-symbols-outlined text-[12px]">event_seat</span> Silla {guest.seat_number}
                    </span>
                  )}
                  {guest.group_name && (
                    <span className="text-xs text-on-surface-variant">{guest.group_name}</span>
                  )}
                  {guest.plus_ones > 0 && (
                    <span className="text-xs text-on-surface-variant/70">+{guest.plus_ones} acomp.</span>
                  )}
                </div>
              </div>
            </div>
            <GuestCard guest={guest} compact />
          </div>

          <div className="bg-surface-container-low rounded-2xl p-5 border border-outline-variant/10">
            <p className="font-body text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-3">
              {mode === 'checkin' ? 'Registrar llegada' : 'Registrar entrega'}
            </p>
            <RedemptionButtons guest={guest} adminId={adminId} onRedeemed={refreshGuest} focusMode={mode} />
          </div>

          <button
            onClick={resetScan}
            className="w-full py-3.5 rounded-2xl bg-surface-container-highest border border-outline-variant/20 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright transition-all text-sm font-medium min-h-[48px]"
          >
            Escanear otro invitado
          </button>
        </div>
      )}

      {/* Recent check-ins horizontal */}
      {mode !== 'lista' && history.length > 0 && !guest && (
        <div className="w-full">
          <div className="flex justify-between items-end mb-4 px-1">
            <h3 className="font-headline text-lg text-on-surface">Últimos accesos</h3>
            <button
              onClick={() => setHistory([])}
              className="text-xs text-primary uppercase tracking-widest font-semibold hover:text-primary-fixed"
            >
              Limpiar
            </button>
          </div>
          <div className="flex overflow-x-auto gap-4 pb-4 -mx-4 px-4 md:mx-0 md:px-0" style={{ scrollbarWidth: 'none' }}>
            {history.map(h => (
              <button
                key={h.id + h.ts}
                onClick={() => lookupGuest(h.token)}
                className="min-w-[140px] bg-surface-container-low rounded-xl p-3 flex flex-col items-center gap-2 border border-white/5 relative overflow-hidden active:scale-95 transition-transform"
              >
                <div className="absolute top-0 right-0 w-8 h-8 bg-green-500/10 rounded-bl-xl flex items-center justify-center text-green-400">
                  <span className="material-symbols-outlined text-xs">check_circle</span>
                </div>
                <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${avatarColor(h.name)} text-on-primary flex items-center justify-center font-bold mt-2 ring-2 ring-surface-container-highest`}>
                  {initials(h.name)}
                </div>
                <div className="text-center min-w-0 w-full">
                  <p className="font-body text-sm font-semibold text-on-surface truncate">{h.name.split(' ').slice(0, 2).join(' ')}</p>
                  <p className="text-[10px] text-on-surface-variant uppercase tracking-wide">{timeStr(h.ts)}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

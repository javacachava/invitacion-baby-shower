import { useState, useCallback, useEffect, useRef } from 'react';
import { ClipboardList, Gift, AlertTriangle, Armchair, List, Search, X, CheckCircle2, Users } from 'lucide-react';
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

function Avatar({ name }: { name: string }) {
  const initials = name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  return (
    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-admin-accent to-pink-500 flex items-center justify-center text-white font-bold text-sm flex-none">
      {initials}
    </div>
  );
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
  // Lista mode
  const [allGuests, setAllGuests] = useState<GuestWithRedemptions[]>([]);
  const [listSearch, setListSearch] = useState('');
  const [listLoading, setListLoading] = useState(false);
  const [checkingIn, setCheckingIn] = useState<string | null>(null);
  const [listToast, setListToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
      // Add to history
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

  // Load guests for list mode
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
  }, [mode]);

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

  const statusDot: Record<string, string> = {
    invited: 'bg-blue-400', confirmed: 'bg-green-400',
    declined: 'bg-red-400', attended: 'bg-purple-400',
  };

  return (
    <div className="animate-fade-in space-y-4">
      {/* Toast for list mode */}
      {listToast && (
        <div className={`fixed left-4 right-4 z-50 max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-xl
                         text-white text-sm font-medium text-center animate-slide-up
                         ${listToast.ok ? 'bg-green-600/90' : 'bg-red-500/90'}`}
          style={{ bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' }}>
          {listToast.msg}
        </div>
      )}

      {/* Mode selector */}
      <div>
        <h1 className="text-2xl font-bold text-white mb-3">Escanear QR</h1>
        <div className="flex gap-1.5 p-1 bg-white/5 rounded-2xl border border-white/10">
          {([
            { key: 'checkin',  label: 'Check-in', Icon: ClipboardList, active: 'bg-blue-500/80' },
            { key: 'delivery', label: 'Entrega',   Icon: Gift,          active: 'bg-orange-500/80' },
            { key: 'lista',    label: 'Lista',     Icon: List,          active: 'bg-purple-500/80' },
          ] as const).map(m => (
            <button key={m.key} onClick={() => { setMode(m.key); resetScan(); }}
              className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-1.5
                ${mode === m.key ? `${m.active} text-white shadow-lg` : 'text-white/40 hover:text-white/70'}`}>
              <m.Icon size={15} strokeWidth={2} />
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── LISTA MODE ─────────────────────────────────────────────────── */}
      {mode === 'lista' && (
        <div className="space-y-3">
          {/* Search */}
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              placeholder="Buscar invitado, grupo o silla..."
              value={listSearch}
              onChange={e => setListSearch(e.target.value)}
              className="w-full pl-9 pr-9 py-3 rounded-xl bg-white/5 border border-white/10 text-white
                         placeholder-white/25 focus:outline-none focus:border-admin-accent/40 text-sm"
            />
            {listSearch && (
              <button onClick={() => setListSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors">
                <X size={14} />
              </button>
            )}
          </div>

          {/* Refresh */}
          <div className="flex items-center justify-between px-1">
            <p className="text-white/30 text-xs">{allGuests.filter(g => g.status === 'confirmed').length} confirmados pendientes de check-in</p>
            <button onClick={loadListGuests} className="text-white/30 hover:text-white/60 transition-colors text-xs flex items-center gap-1">
              <Search size={11} /> Actualizar
            </button>
          </div>

          {listLoading ? (
            <div className="glass-dark rounded-2xl p-8 text-center animate-pulse-soft">
              <p className="text-white/40 text-sm">Cargando invitados...</p>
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
                    <div className="glass-dark rounded-2xl p-8 text-center">
                      <Users size={28} className="mx-auto text-white/20 mb-2" />
                      <p className="text-white/40 text-sm">Sin resultados</p>
                    </div>
                  );
                }

                return filtered.map(g => {
                  const checkedIn = g.status === 'attended';
                  const isLoading = checkingIn === g.id;
                  return (
                    <div key={g.id}
                      className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all
                        ${checkedIn ? 'bg-purple-500/10 border border-purple-500/20' : 'glass-dark'}`}>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${checkedIn ? 'text-purple-300' : 'text-white'}`}>
                          {g.name}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {g.group_name && <span className="text-white/40 text-[11px]">{g.group_name}</span>}
                          {g.seat_number && (
                            <span className="text-indigo-300 text-[11px] flex items-center gap-0.5">
                              <Armchair size={12} /> {g.seat_number}
                            </span>
                          )}
                          {g.plus_ones > 0 && (
                            <span className="text-purple-400 text-[11px]">+{g.plus_ones}</span>
                          )}
                        </div>
                      </div>
                      {checkedIn ? (
                        <span className="flex items-center gap-1 text-purple-400 text-xs font-semibold flex-none">
                          <CheckCircle2 size={14} /> Check-in
                        </span>
                      ) : (
                        <button
                          onClick={() => handleQuickCheckin(g)}
                          disabled={!!checkingIn}
                          className="flex-none px-3.5 py-2 rounded-xl bg-blue-500/20 border border-blue-500/30
                                     text-blue-300 text-xs font-semibold hover:bg-blue-500/30 transition-all
                                     disabled:opacity-40 active:scale-95 flex items-center gap-1.5">
                          {isLoading ? (
                            <span className="w-3 h-3 rounded-full border-2 border-blue-300 border-t-transparent animate-spin" />
                          ) : (
                            <ClipboardList size={13} />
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

      {/* Scanner + manual input — only when no guest */}
      {mode !== 'lista' && !guest && (
        <>
          <div className="card-admin rounded-2xl overflow-hidden border border-white/[0.07]">
            <QrScanner key={scanKey} onScanSuccess={lookupGuest} autoStart />
          </div>

          {/* Manual token input */}
          <div className="card-admin rounded-2xl p-4">
            <p className="section-label mb-3">Entrada manual</p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Pega el token UUID aquí..."
                value={manualToken}
                onChange={e => setManualToken(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && lookupGuest(manualToken)}
                className="input-admin flex-1 text-sm"
              />
              <button
                onClick={() => lookupGuest(manualToken)}
                disabled={!manualToken.trim() || loading}
                className="btn-primary px-4 disabled:opacity-40"
              >
                Buscar
              </button>
            </div>
          </div>
        </>
      )}

      {/* Loading (QR modes only) */}
      {mode !== 'lista' && loading && (
        <div className="card-admin rounded-2xl p-6 text-center">
          <div className="w-10 h-10 rounded-2xl bg-admin-accent/15 flex items-center justify-center mx-auto mb-3 animate-pulse-soft">
            <Search size={18} className="text-admin-accent" />
          </div>
          <p className="text-white/60 text-sm">Buscando invitado...</p>
        </div>
      )}

      {/* Error (QR modes only) */}
      {mode !== 'lista' && error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-center space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-red-500/15 flex items-center justify-center mx-auto">
            <AlertTriangle size={18} className="text-red-400" />
          </div>
          <p className="text-red-300 text-sm font-medium">{error}</p>
          <button onClick={resetScan} className="text-xs text-white/45 hover:text-white/70 underline transition-colors">
            Intentar de nuevo
          </button>
        </div>
      )}

      {/* Guest result (QR modes only) */}
      {mode !== 'lista' && guest && (
        <div className="space-y-3 animate-slide-up">
          {/* Guest card with avatar and seat */}
          <div className="card-admin rounded-2xl p-4">
            <div className="flex items-start gap-3 mb-4">
              <Avatar name={guest.name} />
              <div className="flex-1 min-w-0">
                <p className="text-white font-bold text-lg leading-tight truncate">{guest.name}</p>
                <div className="flex flex-wrap gap-2 mt-1">
                  {guest.seat_number && (
                    <span className="text-xs bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 w-fit">
                      <Armchair size={11} /> Silla {guest.seat_number}
                    </span>
                  )}
                  {guest.group_name && (
                    <span className="text-xs text-white/50">{guest.group_name}</span>
                  )}
                  {guest.plus_ones > 0 && (
                    <span className="text-xs text-white/40">+{guest.plus_ones} acomp.</span>
                  )}
                </div>
              </div>
            </div>
            <GuestCard guest={guest} compact />
          </div>

          {/* Action buttons */}
          <div className="card-admin rounded-2xl p-4">
            <p className="section-label mb-3">
              {mode === 'checkin' ? 'Registrar llegada' : 'Registrar entrega'}
            </p>
            <RedemptionButtons guest={guest} adminId={adminId} onRedeemed={refreshGuest} focusMode={mode} />
          </div>

          <button onClick={resetScan}
            className="w-full py-3.5 rounded-2xl bg-white/5 border border-white/10
                       text-white/50 hover:text-white hover:bg-white/10 transition-all text-sm font-medium">
            Escanear otro invitado
          </button>
        </div>
      )}

      {/* Scan history (QR modes only) */}
      {mode !== 'lista' && history.length > 0 && !guest && (
        <div className="card-admin rounded-2xl p-4">
          <p className="section-label mb-3">Últimos escaneos ({history.length})</p>
          <div className="space-y-2">
            {history.map(h => (
              <button
                key={h.id + h.ts}
                onClick={() => lookupGuest(h.token)}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-all text-left"
              >
                <span className={`w-2 h-2 rounded-full flex-none ${statusDot[h.status] || 'bg-gray-400'}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-medium truncate">{h.name}</p>
                  <div className="flex gap-2 mt-0.5">
                    {h.seat && <span className="text-indigo-300 text-xs flex items-center gap-0.5"><Armchair size={10} /> {h.seat}</span>}
                    {h.group && <span className="text-white/35 text-xs">{h.group}</span>}
                  </div>
                </div>
                <span className="text-white/40 text-xs flex-none">{timeStr(h.ts)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

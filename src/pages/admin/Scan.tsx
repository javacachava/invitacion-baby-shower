import { useState, useCallback } from 'react';
import { ClipboardList, Gift, AlertTriangle, Armchair } from 'lucide-react';
import QrScanner from '../../components/QrScanner';
import GuestCard from '../../components/GuestCard';
import RedemptionButtons from '../../components/RedemptionButtons';
import { fetchGuestByToken } from '../../services/guests';
import { getCurrentUser } from '../../lib/auth';
import type { GuestWithRedemptions } from '../../types';

type Mode = 'checkin' | 'delivery';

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
    } catch { /* silent */ }
  }

  function resetScan() {
    setGuest(null);
    setError(null);
    setManualToken('');
    setScanKey(k => k + 1);
  }

  const statusDot: Record<string, string> = {
    invited: 'bg-blue-400', confirmed: 'bg-green-400',
    declined: 'bg-red-400', attended: 'bg-purple-400',
  };

  return (
    <div className="animate-fade-in space-y-4">
      {/* Mode selector */}
      <div>
        <h1 className="text-2xl font-bold text-white mb-3">Escanear QR</h1>
        <div className="flex gap-2 p-1 bg-white/5 rounded-2xl border border-white/10">
          {([
            { key: 'checkin',  label: 'Check-in', Icon: ClipboardList, active: 'bg-blue-500/80' },
            { key: 'delivery', label: 'Entrega',   Icon: Gift,          active: 'bg-orange-500/80' },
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

      {/* Scanner + manual input — only when no guest */}
      {!guest && (
        <>
          <div className="glass-dark rounded-2xl overflow-hidden">
            <QrScanner key={scanKey} onScanSuccess={lookupGuest} autoStart />
          </div>

          {/* Manual token input */}
          <div className="glass-dark rounded-2xl p-4">
            <p className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-2">
              Entrada manual (si la cámara falla)
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Pega el token UUID aquí..."
                value={manualToken}
                onChange={e => setManualToken(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && lookupGuest(manualToken)}
                className="flex-1 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white
                           text-sm placeholder-white/25 focus:outline-none focus:border-admin-accent/40"
              />
              <button
                onClick={() => lookupGuest(manualToken)}
                disabled={!manualToken.trim() || loading}
                className="px-4 py-2.5 rounded-xl bg-admin-accent text-white text-sm font-semibold
                           disabled:opacity-40 hover:bg-admin-accent/90 transition-all"
              >
                Buscar
              </button>
            </div>
          </div>
        </>
      )}

      {/* Loading */}
      {loading && (
        <div className="glass-dark rounded-2xl p-5 text-center animate-pulse-soft">
          <p className="text-white/60 text-sm">Buscando invitado...</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-center space-y-2">
          <p className="text-red-400 text-sm flex items-center justify-center gap-1.5"><AlertTriangle size={14} /> {error}</p>
          <button onClick={resetScan} className="text-xs text-white/50 hover:text-white underline">
            Intentar de nuevo
          </button>
        </div>
      )}

      {/* Guest result */}
      {guest && (
        <div className="space-y-3 animate-slide-up">
          {/* Guest card with avatar and seat */}
          <div className="glass-dark rounded-2xl p-4">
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
          <div className="glass-dark rounded-2xl p-4">
            <p className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-3">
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

      {/* Scan history */}
      {history.length > 0 && !guest && (
        <div className="glass-dark rounded-2xl p-4">
          <p className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-3">
            Últimos escaneos ({history.length})
          </p>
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
                <span className="text-white/30 text-[10px] flex-none">{timeStr(h.ts)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

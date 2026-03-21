import { useState } from 'react';
import QrScanner from '../../components/QrScanner';
import GuestCard from '../../components/GuestCard';
import RedemptionButtons from '../../components/RedemptionButtons';
import { fetchGuestByToken } from '../../services/guests';
import { getCurrentUser } from '../../lib/auth';
import type { GuestWithRedemptions } from '../../types';

export default function Redemptions() {
  const [guest, setGuest] = useState<GuestWithRedemptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminId, setAdminId] = useState<string>('');

  async function handleScan(token: string) {
    setLoading(true);
    setError(null);
    setGuest(null);

    try {
      const [guestData, user] = await Promise.all([
        fetchGuestByToken(token),
        getCurrentUser(),
      ]);
      setGuest(guestData);
      setAdminId(user?.id || '');
    } catch {
      setError('Invitado no encontrado. Verifica el código QR.');
    } finally {
      setLoading(false);
    }
  }

  async function refreshGuest() {
    if (!guest) return;
    try {
      const refreshed = await fetchGuestByToken(guest.token);
      setGuest(refreshed);
    } catch {
      // Silent refresh fail
    }
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white font-[family-name:var(--font-family-heading)]">
          🎁 Entregas
        </h1>
        <p className="text-white/50 mt-1">Escanea el QR para entregar comida, bebida o pastel</p>
      </div>

      {/* Scanner */}
      <div className="glass-dark rounded-2xl p-6 mb-6">
        <QrScanner onScanSuccess={handleScan} />
      </div>

      {/* Loading */}
      {loading && (
        <div className="glass-dark rounded-2xl p-6 text-center">
          <div className="animate-pulse-soft text-white/60">Buscando invitado...</div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-center">
          {error}
        </div>
      )}

      {/* Guest Info + Actions */}
      {guest && (
        <div className="space-y-4 animate-slide-up">
          <GuestCard guest={guest} />
          <div className="glass-dark rounded-2xl p-6">
            <h3 className="text-white font-semibold mb-4">Entregar</h3>
            <RedemptionButtons guest={guest} adminId={adminId} onRedeemed={refreshGuest} />
          </div>
          <button
            onClick={() => { setGuest(null); setError(null); }}
            className="w-full py-3 rounded-xl bg-white/5 border border-white/10
                       text-white/60 hover:text-white hover:bg-white/10
                       transition-all duration-300"
          >
            Escanear otro invitado
          </button>
        </div>
      )}
    </div>
  );
}

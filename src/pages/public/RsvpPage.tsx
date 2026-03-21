import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { fetchGuestByToken, confirmRsvp } from '../../services/guests';
import type { GuestWithRedemptions } from '../../types';

export default function RsvpPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [guest, setGuest] = useState<GuestWithRedemptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    loadGuest();
  }, [token]);

  async function loadGuest() {
    if (!token) {
      setError('Token no válido');
      setLoading(false);
      return;
    }
    try {
      const data = await fetchGuestByToken(token);
      setGuest(data);
    } catch {
      setError('Invitación no encontrada');
    } finally {
      setLoading(false);
    }
  }

  async function handleRsvp(confirmed: boolean) {
    if (!token) return;
    setSubmitting(true);
    try {
      await confirmRsvp(token, confirmed);
      setSuccess(true);
      setTimeout(() => navigate(`/pass/${token}`), 2000);
    } catch {
      setError('Error al confirmar. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen gradient-baby flex items-center justify-center">
        <div className="animate-pulse-soft text-text-secondary">Cargando...</div>
      </div>
    );
  }

  if (error || !guest) {
    return (
      <div className="min-h-screen gradient-baby flex items-center justify-center p-4">
        <div className="glass rounded-3xl p-8 text-center max-w-md">
          <p className="text-4xl mb-4">😕</p>
          <h2 className="text-xl font-bold text-text-primary mb-2">Error</h2>
          <p className="text-text-secondary">{error}</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen gradient-baby flex items-center justify-center p-4">
        <div className="glass rounded-3xl p-8 text-center max-w-md animate-slide-up">
          <p className="text-5xl mb-4">🎉</p>
          <h2 className="text-2xl font-bold text-text-primary mb-2 font-[family-name:var(--font-family-heading)]">
            ¡Gracias!
          </h2>
          <p className="text-text-secondary">Tu respuesta ha sido registrada. Redirigiendo a tu invitación...</p>
        </div>
      </div>
    );
  }

  if (guest.rsvp_confirmed) {
    return (
      <div className="min-h-screen gradient-baby flex items-center justify-center p-4">
        <div className="glass rounded-3xl p-8 text-center max-w-md animate-fade-in">
          <p className="text-5xl mb-4">✅</p>
          <h2 className="text-2xl font-bold text-text-primary mb-2 font-[family-name:var(--font-family-heading)]">
            Ya confirmaste
          </h2>
          <p className="text-text-secondary mb-4">Tu asistencia ya fue registrada, {guest.name}.</p>
          <a
            href={`/pass/${token}`}
            className="inline-block px-6 py-3 bg-gradient-to-r from-baby-pink to-baby-rose
                       text-white font-semibold rounded-xl shadow-lg hover:shadow-xl
                       transition-all duration-300"
          >
            Ver mi invitación
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen gradient-baby flex items-center justify-center p-4">
      <div className="glass rounded-3xl p-8 max-w-md w-full animate-slide-up">
        <div className="text-center mb-8">
          <p className="text-4xl mb-3">🍼</p>
          <h2 className="text-2xl font-bold text-text-primary font-[family-name:var(--font-family-heading)]">
            ¡Hola, {guest.name}!
          </h2>
          <p className="text-text-secondary mt-2">¿Nos acompañarás en el Baby Shower?</p>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => handleRsvp(true)}
            disabled={submitting}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-green-500 to-green-600
                       text-white font-semibold text-lg shadow-lg
                       hover:shadow-xl transition-all duration-300 hover:scale-[1.02]
                       active:scale-[0.98] disabled:opacity-50"
          >
            {submitting ? 'Enviando...' : '¡Sí, ahí estaré! 🎉'}
          </button>

          <button
            onClick={() => handleRsvp(false)}
            disabled={submitting}
            className="w-full py-4 rounded-2xl bg-white border-2 border-gray-200
                       text-text-secondary font-semibold text-lg
                       hover:bg-gray-50 transition-all duration-300
                       disabled:opacity-50"
          >
            No podré asistir 😔
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { User, QrCode, Shirt, Calendar, Heart, Sparkles } from 'lucide-react';

interface WelcomeScreenProps {
  onContinue: () => void;
  harmonyMsg?: string;
  gamesMsg?: string;
  dressCode?: string;
  eventDate?: string;
  locationName?: string;
}

const DEFAULT_HARMONY_MSG =
  'Este es un día muy especial para nuestra familia y queremos que todos lo disfruten plenamente. Les pedimos de la manera más atenta mantener un ambiente de respeto y cordialidad durante todo el evento.\n\nNos reservamos el derecho de solicitar la salida de cualquier persona cuya conducta afecte la armonía de la celebración, sin excepción.';

const DEFAULT_GAMES_MSG =
  'Tenemos juegos y dinámicas preparados para que te diviertas al máximo. No te quedes atrás — ¡los tímidos también participan! 😄\nVen con actitud, energía y ganas de ganar.';

const STATIC_SECTIONS = [
  {
    Icon: User,
    title: 'Tu invitación es personal',
    text: 'Esta invitación fue creada específicamente para ti y es válida únicamente para el número de personas indicado. No se permitirá el ingreso de personas adicionales.',
  },
  {
    Icon: QrCode,
    title: 'Guarda tu código QR',
    text: 'Tu código QR será escaneado al llegar al evento para registrar tu ingreso. También se usará para recibir tu comida, bebida y pastel. Guárdalo o compártelo contigo mismo antes del evento.',
  },
];

function formatEventDate(isoDate: string): string {
  const d = new Date(isoDate);
  const datePart = d.toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/El_Salvador',
  });
  const timePart = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' });
  return `${datePart.charAt(0).toUpperCase()}${datePart.slice(1)} a las ${timePart} hrs`;
}

export default function WelcomeScreen({
  onContinue, harmonyMsg, gamesMsg, dressCode, eventDate, locationName,
}: WelcomeScreenProps) {
  const dressText = dressCode || 'Blanco o Colores Pastel';
  const dateText  = eventDate
    ? formatEventDate(eventDate)
    : 'Sábado 18 de Abril de 2026 a las 2:30 P.M.';
  const locText = locationName || '6a Avenida Norte Entre 14 y 16 Calle Poniente, Casa Comunal Reparto IVU Los 44.';

  const sections = [
    ...STATIC_SECTIONS,
    {
      Icon: Shirt,
      title: 'Dress code',
      text: `Recuerda que el código de vestimenta es ${dressText}. ¡Queremos una foto grupal preciosa!`,
    },
    {
      Icon: Calendar,
      title: 'No olvides la fecha',
      text: `${dateText}\n${locText}`,
    },
    {
      Icon: Heart,
      title: 'Un ambiente de amor y armonía',
      text: harmonyMsg || DEFAULT_HARMONY_MSG,
    },
    {
      Icon: Sparkles,
      title: '¡Ven lista/o para jugar!',
      text: gamesMsg || DEFAULT_GAMES_MSG,
    },
  ];

  const [leaving, setLeaving] = useState(false);

  function handleContinue() {
    setLeaving(true);
    setTimeout(onContinue, 350);
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{
        background: 'rgba(253,246,240,0.97)',
        animation: leaving ? 'fadeOut 0.35s ease forwards' : 'fadeIn 0.4s ease',
      }}
    >
      <style>{`
        @keyframes fadeIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      <div className="max-w-md mx-auto px-6 py-10 pb-16">

        {/* Header */}
        <div className="text-center mb-8" style={{ animation: 'slideUp 0.5s ease 0.05s both' }}>
          <div className="text-5xl mb-4">🎀</div>
          <h1 className="text-2xl font-family-heading text-text-primary">Antes de continuar...</h1>
          <p className="text-text-muted text-sm mt-1">Por favor lee esto con atención</p>
        </div>

        {/* Sections */}
        <div className="space-y-3">
          {sections.map((s, i) => (
            <div
              key={s.title}
              className="bg-white rounded-2xl p-4 flex gap-4 items-start shadow-soft"
              style={{ animation: `slideUp 0.45s ease ${0.1 + i * 0.07}s both` }}
            >
              <div
                className="flex-none w-9 h-9 rounded-xl flex items-center justify-center mt-0.5"
                style={{ background: '#fde8e8' }}
              >
                <s.Icon size={18} style={{ color: '#c47a8a' }} strokeWidth={1.8} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-text-primary text-sm leading-snug">{s.title}</p>
                <p className="text-text-secondary text-xs mt-1 leading-relaxed whitespace-pre-line">{s.text}</p>
              </div>
            </div>
          ))}
        </div>

        {/* CTA button */}
        <div style={{ animation: 'slideUp 0.45s ease 0.56s both' }}>
          <button
            onClick={handleContinue}
            className="w-full mt-8 py-4 rounded-2xl text-white font-semibold text-sm tracking-wide shadow-elevated
                       transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg, #c47a8a 0%, #a85f72 100%)' }}
          >
            ✓ Entendido, ver mi invitación
          </button>
        </div>

      </div>
    </div>
  );
}

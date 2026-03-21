import type { Event } from '../types';

interface EventInfoProps {
  event: Event;
  compact?: boolean;
}

export default function EventInfo({ event, compact = false }: EventInfoProps) {
  const eventDate = new Date(event.event_date);
  const formattedDate = eventDate.toLocaleDateString('es-MX', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const formattedTime = eventDate.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className={`${compact ? '' : 'space-y-4'}`}>
      {/* Date & Time */}
      <div className="flex items-center gap-3 text-text-secondary">
        <span className="text-xl">📅</span>
        <div>
          <p className="font-semibold text-text-primary capitalize">{formattedDate}</p>
          <p className="text-sm">{formattedTime} hrs</p>
        </div>
      </div>

      {/* Location */}
      <div className="flex items-center gap-3 text-text-secondary mt-3">
        <span className="text-xl">📍</span>
        <div>
          <p className="font-semibold text-text-primary">{event.location_name}</p>
          {event.location_maps_url && (
            <a
              href={event.location_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-500 hover:text-blue-700 underline decoration-dotted transition-colors"
            >
              Ver en Google Maps →
            </a>
          )}
        </div>
      </div>

      {/* Links */}
      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          {event.gift_list_url && (
            <LinkButton href={event.gift_list_url} emoji="🎁" label="Mesa de regalos" />
          )}
          {event.playlist_url && (
            <LinkButton href={event.playlist_url} emoji="🎵" label="Playlist" />
          )}
          {event.photos_album_url && (
            <LinkButton href={event.photos_album_url} emoji="📸" label="Álbum de fotos" />
          )}
        </div>
      )}
    </div>
  );
}

function LinkButton({ href, emoji, label }: { href: string; emoji: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 p-3 rounded-xl bg-white/60 border border-white/40
                 hover:bg-white/80 transition-all duration-300 hover:shadow-soft
                 text-text-secondary hover:text-text-primary group"
    >
      <span className="text-lg group-hover:scale-110 transition-transform">{emoji}</span>
      <span className="text-sm font-medium">{label}</span>
    </a>
  );
}

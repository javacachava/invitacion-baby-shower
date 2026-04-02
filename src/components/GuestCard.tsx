import { Mail, CheckCircle2, XCircle, PartyPopper, Armchair, ClipboardList, Utensils, GlassWater, Cake } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { GuestWithRedemptions } from '../types';

interface GuestCardProps {
  guest: GuestWithRedemptions;
  compact?: boolean;
}

const statusColors: Record<string, string> = {
  invited:   'bg-blue-100 text-blue-700',
  confirmed: 'bg-green-100 text-green-700',
  declined:  'bg-red-100 text-red-700',
  attended:  'bg-purple-100 text-purple-700',
};

const statusMeta: Record<string, { Icon: LucideIcon; label: string }> = {
  invited:   { Icon: Mail,         label: 'Invitado' },
  confirmed: { Icon: CheckCircle2, label: 'Confirmado' },
  declined:  { Icon: XCircle,      label: 'Declinado' },
  attended:  { Icon: PartyPopper,  label: 'Asistió' },
};

export default function GuestCard({ guest, compact = false }: GuestCardProps) {
  const checkIn = guest.redemptions?.find(r => r.type === 'check_in');
  const food    = guest.redemptions?.find(r => r.type === 'food');
  const drink   = guest.redemptions?.find(r => r.type === 'drink');
  const cake    = guest.redemptions?.find(r => r.type === 'cake');

  const redeemedFood  = guest.redemptions?.filter(r => r.type === 'food'  && r.redeemed).length ?? 0;
  const redeemedDrink = guest.redemptions?.filter(r => r.type === 'drink' && r.redeemed).length ?? 0;
  const redeemedCake  = guest.redemptions?.filter(r => r.type === 'cake'  && r.redeemed).length ?? 0;

  const sm = statusMeta[guest.status] ?? statusMeta.invited;

  return (
    <div
      className={`rounded-2xl overflow-hidden shadow-card animate-fade-in ${compact ? 'p-4' : 'p-5'}`}
      style={{ background: 'linear-gradient(135deg, #fff 0%, #fef9f0 100%)' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-bold text-text-primary leading-tight truncate">
            {guest.name}
          </h3>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {guest.group_name && (
              <p className="text-xs text-text-secondary">Grupo: {guest.group_name}</p>
            )}
            {guest.plus_ones > 0 && (
              <p className="text-xs text-text-muted">+{guest.plus_ones} acomp.</p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 flex-none ml-3">
          <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${statusColors[guest.status] || 'bg-gray-100 text-gray-600'}`}>
            <sm.Icon size={11} />
            {sm.label}
          </span>
          {guest.seat_number && (
            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold">
              <Armchair size={11} /> {guest.seat_number}
            </span>
          )}
        </div>
      </div>

      {/* Redemption badges */}
      <div className="grid grid-cols-2 gap-1 mt-2">
        <RedemptionBadge Icon={ClipboardList} label="Check-in" redeemed={checkIn?.redeemed || false} count={checkIn?.redeemed ? 1 : 0} quota={1} />
        <RedemptionBadge Icon={Utensils}      label="Comida"   redeemed={food?.redeemed    || false} count={redeemedFood}  quota={guest.food_quota}  />
        <RedemptionBadge Icon={GlassWater}    label="Bebida"   redeemed={drink?.redeemed   || false} count={redeemedDrink} quota={guest.drink_quota} />
        <RedemptionBadge Icon={Cake}          label="Pastel"   redeemed={cake?.redeemed    || false} count={redeemedCake}  quota={guest.cake_quota}  />
      </div>
    </div>
  );
}

function RedemptionBadge({ Icon, label, count, quota }: {
  Icon: LucideIcon; label: string; redeemed?: boolean; count: number; quota: number;
}) {
  const full = count >= quota;
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-all
      ${full ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-100'}`}>
      <Icon size={14} className={`flex-none ${full ? 'text-green-600' : 'text-gray-400'}`} />
      <div className="min-w-0">
        <p className={`text-xs font-medium leading-tight truncate ${full ? 'text-green-700' : 'text-gray-500'}`}>{label}</p>
        <p className={`text-xs leading-tight ${full ? 'text-green-600 font-semibold' : 'text-gray-400'}`}>{count}/{quota}</p>
      </div>
    </div>
  );
}

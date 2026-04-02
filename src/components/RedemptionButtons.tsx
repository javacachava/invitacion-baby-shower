import { useState, useEffect, useRef } from 'react';
import { ClipboardList, Utensils, GlassWater, Cake, Check, AlertTriangle, Users, RotateCcw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { GuestWithRedemptions, RedemptionType } from '../types';
import { redeemItem, unredeemItem } from '../services/redemptions';

interface RedemptionButtonsProps {
  guest: GuestWithRedemptions;
  adminId: string;
  onRedeemed: () => void;
  focusMode?: 'checkin' | 'delivery';
}

interface ButtonConfig {
  type: RedemptionType;
  label: string;
  Icon: LucideIcon;
  gradient: string;
  quota: number;
}

export default function RedemptionButtons({ guest, adminId, onRedeemed, focusMode }: RedemptionButtonsProps) {
  const [loading, setLoading]         = useState<RedemptionType | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [successType, setSuccessType] = useState<RedemptionType | null>(null);
  const [undoType, setUndoType]       = useState<RedemptionType | null>(null);
  const [groupMode, setGroupMode]     = useState(false);
  const undoTimerRef                  = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalPersons = guest.plus_ones + 1;
  const hasGroup     = guest.plus_ones > 0;

  const buttons: ButtonConfig[] = [
    { type: 'check_in', label: 'Check-in', Icon: ClipboardList, gradient: 'from-blue-500 to-blue-600',    quota: 1 },
    { type: 'food',     label: 'Comida',   Icon: Utensils,      gradient: 'from-orange-500 to-orange-600', quota: guest.food_quota },
    { type: 'drink',    label: 'Bebida',   Icon: GlassWater,    gradient: 'from-cyan-500 to-cyan-600',     quota: guest.drink_quota },
    { type: 'cake',     label: 'Pastel',   Icon: Cake,          gradient: 'from-pink-500 to-pink-600',     quota: guest.cake_quota },
  ];

  // Clear undo timer on unmount
  useEffect(() => () => { if (undoTimerRef.current) clearTimeout(undoTimerRef.current); }, []);

  function getRedeemedCount(type: RedemptionType): number {
    return guest.redemptions?.filter(r => r.type === type && r.redeemed).length ?? 0;
  }

  const handleRedeem = async (type: RedemptionType) => {
    const redeemedCount = getRedeemedCount(type);
    const btn = buttons.find(b => b.type === type)!;
    const remaining = btn.quota - redeemedCount;
    if (remaining <= 0) return;

    const times = (groupMode && type !== 'check_in') ? remaining : 1;

    setLoading(type);
    setError(null);
    setSuccessType(null);
    setUndoType(null);
    try {
      for (let i = 0; i < times; i++) {
        await redeemItem(guest.id, type, adminId, 1);
      }
      setSuccessType(type);
      // Show undo button for 8 seconds
      setUndoType(type);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      undoTimerRef.current = setTimeout(() => {
        setSuccessType(null);
        setUndoType(null);
      }, 8000);
      onRedeemed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al canjear');
    } finally {
      setLoading(null);
    }
  };

  const handleUndo = async () => {
    if (!undoType) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoType(null);
    setSuccessType(null);
    try {
      await unredeemItem(guest.id, undoType);
      onRedeemed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al deshacer');
    }
  };

  const isRelevant = (type: RedemptionType) => {
    if (!focusMode) return true;
    if (focusMode === 'checkin') return type === 'check_in';
    return type !== 'check_in';
  };

  return (
    <div>
      {/* Group mode toggle */}
      {hasGroup && (
        <button
          onClick={() => setGroupMode(v => !v)}
          className={`w-full mb-3 py-3 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all min-h-[44px]
            ${groupMode
              ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
              : 'bg-white/5 border-white/15 text-white/50 hover:text-white/70 hover:bg-white/10'
            }`}
        >
          <Users size={13} />
          {groupMode
            ? `Canjear para todo el grupo (${totalPersons} personas) — activo`
            : `Canjear para todo el grupo (${totalPersons} personas)`
          }
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        {buttons.map(btn => {
          const redeemedCount = getRedeemedCount(btn.type);
          const quota         = btn.quota;
          const isFull        = redeemedCount >= quota;
          const isLoading     = loading === btn.type;
          const isSuccess     = successType === btn.type;
          const dimmed        = !isRelevant(btn.type);

          return (
            <button
              key={btn.type}
              onClick={() => handleRedeem(btn.type)}
              disabled={isLoading || isFull}
              className={`
                relative p-4 rounded-2xl font-semibold text-white w-full min-h-[80px]
                transition-all duration-300 flex flex-col items-center gap-1.5
                ${dimmed ? 'opacity-40' : ''}
                ${isFull
                  ? 'bg-gray-200 cursor-not-allowed'
                  : isSuccess
                    ? 'bg-green-500 shadow-lg scale-[1.02]'
                    : `bg-gradient-to-r ${btn.gradient} shadow-lg hover:shadow-xl hover:scale-[1.03] active:scale-[0.97]`
                }
                ${isLoading ? 'animate-pulse-soft' : ''}
              `}
            >
              {isSuccess
                ? <Check size={24} strokeWidth={2.5} />
                : <btn.Icon size={24} strokeWidth={1.8} />
              }
              <span className="text-sm font-semibold leading-tight text-center">
                {isLoading ? 'Procesando...' : isSuccess ? '¡Listo!' : btn.label}
              </span>
              <span className={`text-[11px] font-normal px-2 py-0.5 rounded-full leading-tight
                ${isFull ? 'bg-gray-300 text-gray-600' : 'bg-black/20 text-white/90'}`}>
                {redeemedCount}/{quota}{isFull ? ' Agotado' : ''}
              </span>
            </button>
          );
        })}
      </div>

      {/* Undo last redemption */}
      {undoType && (
        <button
          onClick={handleUndo}
          className="mt-3 w-full py-3 rounded-xl bg-yellow-500/15 border border-yellow-500/30 text-yellow-300
                     text-sm font-semibold flex items-center justify-center gap-2 hover:bg-yellow-500/25 transition-all min-h-[44px]"
        >
          <RotateCcw size={13} /> Deshacer canje de {buttons.find(b => b.type === undoType)?.label}
        </button>
      )}

      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm text-center flex items-center justify-center gap-2">
          <AlertTriangle size={14} /> {error}
        </div>
      )}
    </div>
  );
}

interface StatsCardProps {
  label: string;
  value: number;
  total?: number;
  emoji: string;
  color: string;
}

export default function StatsCard({ label, value, total, emoji, color }: StatsCardProps) {
  const percentage = total && total > 0 ? Math.round((value / total) * 100) : null;

  return (
    <div className="glass-dark rounded-2xl p-5 transition-all duration-300 hover:scale-[1.02] hover:shadow-elevated">
      <div className="flex items-center justify-between mb-3">
        <span className="text-2xl">{emoji}</span>
        {percentage !== null && (
          <span className="text-xs font-medium px-2 py-1 rounded-full bg-white/10 text-white/70">
            {percentage}%
          </span>
        )}
      </div>
      <p className={`text-3xl font-bold ${color}`}>
        {value}
        {total !== undefined && (
          <span className="text-sm font-normal text-white/40 ml-1">/ {total}</span>
        )}
      </p>
      <p className="text-sm text-white/60 mt-1">{label}</p>
    </div>
  );
}

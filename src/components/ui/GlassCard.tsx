import { type HTMLAttributes, type ReactNode } from 'react';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: 'low' | 'container' | 'high' | 'lowest';
  padding?: 'sm' | 'md' | 'lg' | 'none';
  rounded?: 'xl' | '2xl' | '3xl';
  hover?: boolean;
  glow?: boolean;
}

const variantMap = {
  lowest: 'bg-surface-container-lowest',
  low: 'bg-surface-container-low',
  container: 'bg-surface-container',
  high: 'bg-surface-container-high',
};

const paddingMap = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

const roundedMap = {
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  '3xl': 'rounded-[1.5rem]',
};

export default function GlassCard({
  children,
  variant = 'low',
  padding = 'md',
  rounded = '2xl',
  hover = false,
  glow = false,
  className = '',
  ...rest
}: GlassCardProps) {
  const base = [
    variantMap[variant],
    paddingMap[padding],
    roundedMap[rounded],
    'border border-outline-variant/10',
    'relative overflow-hidden',
    hover ? 'transition-colors hover:bg-surface-container-high cursor-pointer' : '',
    glow ? 'shadow-lg shadow-primary/10' : 'shadow-lg',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={base} {...rest}>
      {children}
    </div>
  );
}

import { View } from 'react-native';

export type ProgressTone = 'forest' | 'amber' | 'danger';

const FILL_CLASS: Record<ProgressTone, string> = {
  forest: 'bg-forest-700',
  amber: 'bg-amber-400',
  danger: 'bg-safety-500',
};

type Props = {
  /** Ratio entre 0 et 1. */
  progress: number;
  tone?: ProgressTone;
  heightClass?: string;
};

/**
 * Barre de progression strictement lisse (sans poignée/curseur rond de slider),
 * conforme aux maquettes Lovart Projets & Charge du groupe.
 */
export function SmoothProgressBar({ progress, tone = 'forest', heightClass = 'h-2' }: Props) {
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const pct = Math.round(clamped * 100);

  return (
    <View className={`w-full overflow-hidden rounded-full bg-mineral-200 ${heightClass}`}>
      {pct > 0 ? <View className={`h-full rounded-full ${FILL_CLASS[tone]}`} style={{ width: `${pct}%` }} /> : null}
    </View>
  );
}

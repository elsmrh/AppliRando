import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { palette } from '@/theme';

type Tone = 'default' | 'raised' | 'highlight' | 'brand' | 'danger';

const TONES: Record<Tone, string> = {
  default: 'border-border bg-surface',
  raised: 'border-border bg-surface-raised',
  highlight: 'border-forest-200 bg-forest-50',
  brand: 'border-forest-800 bg-forest-700',
  danger: 'border-danger-200 bg-danger-50',
};

const LIGHT_SHADOW: ViewStyle = {
  shadowColor: palette.mineral[900],
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.04,
  shadowRadius: 8,
  elevation: 1,
};

type Props = {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  /** Rend la carte tactile (zone ≥ 44 pt, retour visuel à l'appui). */
  onPress?: () => void;
  accessibilityLabel?: string;
};

export function Card({ children, tone = 'default', className = '', onPress, accessibilityLabel }: Props) {
  const base = `rounded-2xl border p-4 ${TONES[tone]} ${className}`;
  const shadow = tone === 'default' || tone === 'brand' ? LIGHT_SHADOW : undefined;
  if (!onPress) return <View className={base} style={shadow}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={shadow}
      className={`min-h-[44px] ${base} active:bg-surface-raised`}
    >
      {children}
    </Pressable>
  );
}

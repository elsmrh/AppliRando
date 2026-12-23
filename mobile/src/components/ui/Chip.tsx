import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /** Effectif affiché dans la pastille (ex. « Tout (14) »). */
  count?: number;
  /** Petite icône colorée à gauche (catégories du casier). */
  leading?: ReactNode;
};

/** Pastille sélectionnable — 44 pt de haut, active en Vert Forêt profond (#1B4332), inactive en blanc bordé. */
export function Chip({ label, selected = false, onPress, disabled = false, count, leading }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress?.();
      }}
      className={`h-11 flex-row items-center justify-center gap-2 rounded-full border px-4 ${
        selected ? 'border-forest-700 bg-forest-700' : 'border-border bg-surface active:bg-surface-raised'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      {leading ? <View>{leading}</View> : null}
      <Text className={`text-label ${selected ? 'font-bold text-mineral-50' : 'text-content'}`}>
        {label}
        {count !== undefined ? ` (${count})` : ''}
      </Text>
    </Pressable>
  );
}

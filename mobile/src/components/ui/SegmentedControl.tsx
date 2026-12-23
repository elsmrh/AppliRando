import type { LucideIcon } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { colors, palette } from '@/theme';

type Option<T extends string> = { value: T; label: string; icon?: LucideIcon };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/** Choix exclusif entre 2-3 modes. Segment actif en Vert Forêt profond (texte blanc pur). */
export function SegmentedControl<T extends string>({ options, value, onChange, disabled = false, accessibilityLabel }: Props<T>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={`flex-row gap-1 rounded-full border border-border bg-surface-raised p-1 ${disabled ? 'opacity-50' : ''}`}
    >
      {options.map((o) => {
        const selected = o.value === value;
        const Icon = o.icon;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (!selected) {
                haptic.select();
                onChange(o.value);
              }
            }}
            className={`min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-full px-3 ${
              selected ? 'bg-forest-700' : 'bg-transparent active:bg-surface'
            }`}
          >
            {Icon ? <Icon size={16} color={selected ? palette.mineral[50] : colors.textMuted} /> : null}
            <Text className={`text-label ${selected ? 'font-bold text-mineral-50' : 'text-content-muted'}`}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

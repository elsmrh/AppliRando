import { Minus, Plus } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { colors } from '@/theme';

type Props = {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Rendu de la valeur (ex. « +2 °C »). */
  format?: (value: number) => string;
  decrementLabel: string;
  incrementLabel: string;
  /** counter : − [valeur] + (quantité) · track : − [jauge Vert Forêt] + (préférences maquette). */
  variant?: 'counter' | 'track';
};

function StepButton({
  label,
  icon: Icon,
  disabled,
  round,
  onPress,
}: {
  label: string;
  icon: typeof Plus;
  disabled: boolean;
  round: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      className={`h-11 w-11 items-center justify-center border border-border-strong bg-surface-raised active:bg-mineral-200 ${
        round ? 'rounded-full' : 'rounded-xl'
      } ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon size={18} color={colors.text} />
    </Pressable>
  );
}

/** Pas à pas − / + (cibles 44 pt, chiffres tabulaires), en compteur ou avec jauge Vert Forêt. */
export function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  decrementLabel,
  incrementLabel,
  variant = 'counter',
}: Props) {
  const dec = () => onChange(Math.max(min, value - step));
  const inc = () => onChange(Math.min(max, value + step));

  if (variant === 'track') {
    const ratio = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
    const pct = Math.round(ratio * 100);
    return (
      <View className="flex-row items-center gap-3">
        <StepButton label={decrementLabel} icon={Minus} disabled={value <= min} round onPress={dec} />
        <View className="h-8 flex-1 justify-center">
          <View className="h-1.5 w-full rounded-full bg-mineral-200" />
          <View className="absolute left-0 h-1.5 rounded-full bg-forest-700" style={{ width: `${pct}%` }} />
          <View
            className="absolute h-4 w-4 -translate-x-2 rounded-full border-2 border-surface bg-forest-700"
            style={{ left: `${pct}%` }}
          />
        </View>
        <StepButton label={incrementLabel} icon={Plus} disabled={value >= max} round onPress={inc} />
      </View>
    );
  }

  return (
    <View className="flex-row items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-2">
      <StepButton label={decrementLabel} icon={Minus} disabled={value <= min} round={false} onPress={dec} />
      <Text accessibilityLiveRegion="polite" className="text-heading tabular-nums text-content">
        {format ? format(value) : value}
      </Text>
      <StepButton label={incrementLabel} icon={Plus} disabled={value >= max} round={false} onPress={inc} />
    </View>
  );
}

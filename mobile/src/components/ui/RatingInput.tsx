import { Star } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { palette } from '@/theme';

type Props = {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Ligne compacte : libellé à gauche, étoiles à droite (4 notes sans surcharge visuelle). */
  compact?: boolean;
};

/** Note 1–5 ; toucher l'étoile déjà sélectionnée efface la note (la base accepte NULL). */
export function RatingInput({ label, value, onChange, compact = false }: Props) {
  const size = compact ? 24 : 28;
  const stars = (
    <View className="flex-row" accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value !== null && n <= value;
        return (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={`${label} : ${n} sur 5`}
            accessibilityState={{ selected: value === n }}
            hitSlop={{ left: 2, right: 2 }}
            className={`h-11 items-center justify-center ${compact ? 'w-10' : 'w-11'}`}
            onPress={() => {
              haptic.select();
              onChange(value === n ? null : n);
            }}
          >
            <Star
              size={size}
              color={on ? palette.amber[400] : palette.mineral[300]}
              fill={on ? palette.amber[400] : 'transparent'}
            />
          </Pressable>
        );
      })}
    </View>
  );

  if (compact) {
    return (
      <View className="min-h-[48px] flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-body text-content">{label}</Text>
        {stars}
      </View>
    );
  }
  return (
    <View className="gap-2">
      <Text className="text-label text-content-muted">{label}</Text>
      {stars}
    </View>
  );
}

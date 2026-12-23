import type { LucideIcon } from 'lucide-react-native';
import { Switch, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { palette } from '@/theme';

type Props = {
  label: string;
  description?: string;
  icon?: LucideIcon;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** forest (défaut) ou safety (Orange Balise) pour varier sans surcharger. */
  accent?: 'forest' | 'safety';
};

export function SwitchRow({ label, description, icon: Icon, value, onValueChange, accent = 'forest' }: Props) {
  const activeTrack = accent === 'safety' ? palette.safety[500] : palette.forest[700];
  return (
    <View className="min-h-[52px] flex-row items-center gap-3 py-1">
      {Icon ? <Icon size={20} color={value ? activeTrack : palette.mineral[400]} /> : null}
      <View className="flex-1 gap-0.5">
        <Text className="text-body text-content">{label}</Text>
        {description ? <Text className="text-caption text-content-muted">{description}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={(v) => {
          haptic.select();
          onValueChange(v);
        }}
        trackColor={{ false: palette.mineral[300], true: activeTrack }}
        thumbColor={palette.mineral[50]}
      />
    </View>
  );
}

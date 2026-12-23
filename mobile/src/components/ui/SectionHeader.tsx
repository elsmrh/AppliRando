import type { LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { palette } from '@/theme';

type Props = {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** danger : titre et icône rouges (zone sensible). */
  tone?: 'default' | 'danger';
};

export function SectionHeader({ title, subtitle, icon: Icon, tone = 'default' }: Props) {
  const danger = tone === 'danger';
  return (
    <View className="flex-row items-center gap-3">
      {Icon ? (
        <View
          className={`h-10 w-10 items-center justify-center rounded-xl border ${
            danger ? 'border-danger-200 bg-danger-100' : 'border-forest-100 bg-forest-50'
          }`}
        >
          <Icon size={20} color={danger ? palette.danger[500] : palette.forest[700]} />
        </View>
      ) : null}
      <View className="flex-1">
        <Text accessibilityRole="header" className={`text-heading ${danger ? 'text-danger-500' : 'text-content'}`}>
          {title}
        </Text>
        {subtitle ? <Text className="text-caption text-content-muted">{subtitle}</Text> : null}
      </View>
    </View>
  );
}

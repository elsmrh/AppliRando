import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { haptic } from '@/lib/haptics';
import { colors, palette } from '@/theme';

type Props = {
  icon: LucideIcon;
  title: string;
  description: string;
  onPress: () => void;
  /** primary : pastille Orange Balise (action recommandée) · default : pastille vert sauge. */
  accent?: 'primary' | 'default';
};

/** Grande carte-choix tactile (icône, titre, explication, chevron). */
export function OptionCard({ icon: Icon, title, description, onPress, accent = 'default' }: Props) {
  const primary = accent === 'primary';
  return (
    <Card
      accessibilityLabel={`${title}. ${description}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      className="min-h-[76px] flex-row items-center gap-4"
    >
      <View
        className={`h-12 w-12 items-center justify-center rounded-2xl ${
          primary ? 'bg-primary' : 'border border-forest-100 bg-forest-50'
        }`}
      >
        <Icon size={24} color={primary ? palette.mineral[50] : palette.forest[700]} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-body font-bold text-content">{title}</Text>
        <Text className="text-caption text-content-muted">{description}</Text>
      </View>
      <ChevronRight size={20} color={colors.textDisabled} />
    </Card>
  );
}

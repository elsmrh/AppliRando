import { Sparkles, type LucideIcon } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { palette } from '@/theme';

type Feature = { icon: LucideIcon; title: string; text: string };

type Props = {
  icon: LucideIcon;
  title: string;
  message: string;
  features: Feature[];
};

/** Écran « bientôt disponible » en thème Outdoor Lumineux. */
export function ComingSoon({ icon: Icon, title, message, features }: Props) {
  return (
    <ScrollView contentContainerClassName="items-center gap-6 pb-10 pt-8" showsVerticalScrollIndicator={false}>
      <View className="h-28 w-28 items-center justify-center rounded-[36px] border border-forest-100 bg-forest-50">
        <Icon size={52} color={palette.forest[700]} strokeWidth={1.6} />
      </View>
      <View className="items-center gap-3">
        <Badge label="Bientôt disponible" tone="warning" icon={Sparkles} />
        <Text accessibilityRole="header" className="text-center text-title text-content">
          {title}
        </Text>
        <Text className="text-center text-body text-content-muted">{message}</Text>
      </View>
      <View className="w-full gap-3">
        {features.map((f) => (
          <Card key={f.title} className="flex-row items-center gap-4">
            <View className="h-11 w-11 items-center justify-center rounded-xl border border-forest-100 bg-forest-50">
              <f.icon size={22} color={palette.forest[700]} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-body font-bold text-content">{f.title}</Text>
              <Text className="text-caption text-content-muted">{f.text}</Text>
            </View>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

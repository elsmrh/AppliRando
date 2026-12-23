import { TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, palette } from '@/theme';

export function LoadingState({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View accessibilityLiveRegion="polite" className="flex-1 items-center justify-center gap-3 py-12">
      <ActivityIndicator color={colors.primary} size="large" />
      <Text className="text-label text-content-muted">{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" className="flex-1 items-center justify-center gap-5 px-2 py-12">
      <View className="h-20 w-20 items-center justify-center rounded-[28px] border border-danger-200 bg-danger-100">
        <TriangleAlert size={36} color={palette.danger[500]} />
      </View>
      <View className="items-center gap-2">
        <Text className="text-center text-heading text-content">Impossible de charger</Text>
        <Text className="text-center text-body text-content-muted">{message}</Text>
      </View>
      {onRetry ? (
        <View className="w-full max-w-xs">
          <Button label="Réessayer" variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

type EmptyProps = {
  icon: LucideIcon;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ icon: Icon, title, message, actionLabel, onAction }: EmptyProps) {
  return (
    <View className="flex-1 items-center justify-center gap-5 px-2 py-12">
      <View className="h-24 w-24 items-center justify-center rounded-[32px] border border-forest-100 bg-forest-50">
        <Icon size={44} color={palette.forest[700]} strokeWidth={1.8} />
      </View>
      <View className="items-center gap-2">
        <Text className="text-center text-title text-content">{title}</Text>
        <Text className="text-center text-body text-content-muted">{message}</Text>
      </View>
      {actionLabel && onAction ? (
        <View className="w-full max-w-xs">
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

/** Pulsation douce partagée par les squelettes. */
function usePulse() {
  const [value] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0.45, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value]);
  return value;
}

/** Squelette de la liste du casier : même gabarit que les vraies cartes, pas de saut de mise en page. */
export function GearListSkeleton({ count = 4 }: { count?: number }) {
  const opacity = usePulse();
  return (
    <Animated.View accessibilityLabel="Chargement en cours" accessibilityLiveRegion="polite" style={{ opacity }}>
      <View className="gap-3">
        {Array.from({ length: count }, (_, i) => (
          <View key={i} className="min-h-[92px] flex-row items-center gap-3 rounded-2xl border border-border bg-surface p-3.5">
            <View className="h-12 w-12 rounded-2xl bg-mineral-200" />
            <View className="flex-1 gap-2">
              <View className="h-4 w-3/4 rounded-full bg-mineral-200" />
              <View className="h-3 w-1/2 rounded-full bg-mineral-150" />
            </View>
            <View className="h-5 w-14 rounded-full bg-mineral-200" />
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

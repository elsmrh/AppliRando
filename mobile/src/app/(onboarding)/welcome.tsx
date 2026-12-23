import { useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  Text,
  View,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/providers/AuthProvider';

type Slide = {
  key: 'weight' | 'weather' | 'shared';
  kicker: string;
  tone: BadgeTone;
  title: string;
  body: string;
  image: ImageSourcePropType;
};

const SLIDES: Slide[] = [
  {
    key: 'weight',
    kicker: 'POIDS',
    tone: 'success',
    title: 'Chaque gramme compte',
    body: 'Chaque pièce de votre matériel est pesée, listée et comparée. Balise calcule le poids exact de votre sac avant le départ.',
    image: require('../../../assets/onboarding/poids.png'),
  },
  {
    key: 'weather',
    kicker: 'MÉTÉO',
    tone: 'info',
    title: 'Le bon équipement, au bon moment',
    body: 'Pluie, gel, canicule : Balise croise la météo de votre randonnée avec votre sac et vous signale ce qu’il manque.',
    image: require('../../../assets/onboarding/meteo.png'),
  },
  {
    key: 'shared',
    kicker: 'SAC COMMUN',
    tone: 'warning',
    title: 'Partagez la charge entre amis',
    body: 'Tente, réchaud, rations : répartissez le matériel commun en parts égales. Chacun voit en direct ce qu’il porte.',
    image: require('../../../assets/onboarding/sac-commun.png'),
  },
];

export default function OnboardingScreen() {
  const { completeOnboarding } = useAuth();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Slide>>(null);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const syncIndex = (offsetX: number) => {
    if (pageSize.w <= 0) return;
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, Math.round(offsetX / pageSize.w)));
    setIndex((prev) => (prev === clamped ? prev : clamped));
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    syncIndex(e.nativeEvent.contentOffset.x);
  };

  const next = () => {
    if (last) {
      void completeOnboarding();
      return;
    }
    const target = Math.min(SLIDES.length - 1, index + 1);
    setIndex(target);
    listRef.current?.scrollToIndex({ index: target, animated: true });
  };

  const ready = pageSize.w > 0 && pageSize.h > 0;
  const imageWidth = Math.round(pageSize.w * 0.85);
  const imageHeight = Math.round(pageSize.h * 0.46);

  return (
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 20) }}
    >
      {/* Barre haute à hauteur fixe sur les 3 slides : aucun saut vertical au swipe */}
      <View className="h-12 flex-row items-center justify-end px-6">
        {!last ? (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => void completeOnboarding()}>
            <Text className="text-label text-content-muted">Passer</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Mesure dynamique (largeur + hauteur) pour un centrage parfait sur chaque taille d'écran */}
      <View
        className="flex-1"
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setPageSize((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
        }}
      >
        {ready ? (
          <FlatList
            ref={listRef}
            data={SLIDES}
            keyExtractor={(s) => s.key}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={onScroll}
            onMomentumScrollEnd={onScroll}
            getItemLayout={(_, i) => ({ length: pageSize.w, offset: pageSize.w * i, index: i })}
            renderItem={({ item }) => (
              <View style={{ width: pageSize.w, height: pageSize.h }} className="items-center justify-center gap-5 px-6">
                <View style={{ width: imageWidth, height: imageHeight }} className="items-center justify-center">
                  <Image source={item.image} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
                </View>

                <View className="w-full max-w-sm items-center gap-3 px-2">
                  <Badge align="center" size="md" tone={item.tone} label={item.kicker} />
                  <Text className="text-center text-[27px] font-extrabold leading-[32px] text-content">
                    {item.title}
                  </Text>
                  <Text className="px-2 text-center text-body text-content-muted">{item.body}</Text>
                </View>
              </View>
            )}
          />
        ) : null}
      </View>

      {/* Pagination + CTA plein Orange Balise */}
      <View className="gap-5 px-6 pt-2">
        <View
          className="flex-row items-center justify-center gap-2"
          accessibilityLabel={`Étape ${index + 1} sur ${SLIDES.length}`}
        >
          {SLIDES.map((s, i) => (
            <View key={s.key} className={`h-2 rounded-full ${i === index ? 'w-7 bg-primary' : 'w-2 bg-mineral-300'}`} />
          ))}
        </View>
        <Button label={last ? 'Commencer' : 'Suivant'} onPress={next} />
      </View>
    </View>
  );
}

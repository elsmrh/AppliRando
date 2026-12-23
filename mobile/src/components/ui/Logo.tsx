import { Image, Text, View } from 'react-native';

const LOGO_SOURCE = require('../../../assets/brand/logo.png');

type Size = 'sm' | 'md' | 'lg';

// Le pictogramme vert occupe ~65 % du canevas 2048×2048 (marges transparentes autour) :
// on agrandit l'image dans sa boîte pour que le carré vert fasse la vraie taille visuelle sans halo.
const DIMENSIONS: Record<Size, { box: number; scale: number; text: string; gap: string }> = {
  sm: { box: 42, scale: 1.52, text: 'text-label font-extrabold text-content', gap: 'gap-1' },
  md: { box: 58, scale: 1.52, text: 'text-heading font-extrabold text-content', gap: 'gap-1.5' },
  lg: { box: 78, scale: 1.52, text: 'text-[28px] font-extrabold leading-[34px] text-content', gap: 'gap-2.5' },
};

/** Logo officiel Balise (PNG importé statiquement pour iOS, Android et Web). */
export function Logo({ size = 'md', layout = 'vertical' }: { size?: Size; layout?: 'vertical' | 'horizontal' }) {
  const s = DIMENSIONS[size];
  const imgSize = Math.round(s.box * s.scale);
  if (layout === 'horizontal') {
    const hBox = size === 'sm' ? 32 : s.box;
    const hImg = Math.round(hBox * s.scale);
    return (
      <View className="flex-row items-center gap-2">
        <View style={{ width: hBox, height: hBox }} className="items-center justify-center">
          <Image source={LOGO_SOURCE} resizeMode="contain" style={{ width: hImg, height: hImg }} />
        </View>
        <Text className={s.text}>Balise</Text>
      </View>
    );
  }
  return (
    <View className={`items-center ${s.gap}`}>
      <View style={{ width: s.box, height: s.box }} className="items-center justify-center">
        <Image source={LOGO_SOURCE} resizeMode="contain" style={{ width: imgSize, height: imgSize }} />
      </View>
      <Text className={s.text}>Balise</Text>
    </View>
  );
}

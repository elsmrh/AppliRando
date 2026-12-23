import { Backpack, Compass, Flame, Package, ShieldPlus, Shirt, Tent, Utensils } from 'lucide-react-native';
import { View } from 'react-native';

import { palette } from '@/theme';

type Props = {
  slug?: string;
  size?: 'md' | 'lg';
};

type Tone = { bg: string; fg: string };

/** Accents pastel distincts par catégorie racine (fidèles à l'écran 2 de la maquette). */
function toneFor(slug: string | undefined): Tone {
  switch (slug) {
    case 'shelter':
      return { bg: 'bg-forest-50', fg: palette.forest[700] }; // Bivouac : vert doux
    case 'kitchen':
    case 'food':
      return { bg: 'bg-amber-100', fg: palette.amber[500] }; // Cuisine : ambre/pêche
    case 'clothing':
      return { bg: 'bg-sky-100', fg: palette.sky[500] }; // Vêtements : bleu ciel
    case 'navigation':
      return { bg: 'bg-safety-100', fg: palette.safety[500] }; // Navigation : orange doux
    case 'safety':
      return { bg: 'bg-danger-100', fg: palette.danger[500] }; // Sécurité : rouge doux
    case 'bags':
      return { bg: 'bg-forest-100', fg: palette.forest[700] };
    default:
      return { bg: 'bg-surface-raised', fg: palette.mineral[600] };
  }
}

function renderIcon(slug: string | undefined, iconSize: number, color: string) {
  switch (slug) {
    case 'shelter':
      return <Tent size={iconSize} color={color} />;
    case 'clothing':
      return <Shirt size={iconSize} color={color} />;
    case 'kitchen':
      return <Flame size={iconSize} color={color} />;
    case 'navigation':
      return <Compass size={iconSize} color={color} />;
    case 'safety':
      return <ShieldPlus size={iconSize} color={color} />;
    case 'bags':
      return <Backpack size={iconSize} color={color} />;
    case 'food':
      return <Utensils size={iconSize} color={color} />;
    default:
      return <Package size={iconSize} color={color} />;
  }
}

/** Pastille pastel d'icône de catégorie (casier, recherche, fiches). */
export function CategoryAvatar({ slug, size = 'md' }: Props) {
  const box = size === 'lg' ? 'h-14 w-14' : 'h-12 w-12';
  const iconSize = size === 'lg' ? 28 : 22;
  const tone = toneFor(slug);
  return <View className={`${box} items-center justify-center rounded-2xl ${tone.bg}`}>{renderIcon(slug, iconSize, tone.fg)}</View>;
}

/** Mini icône colorée pour les chips de filtrage (« Bivouac », « Cuisine »…). */
export function CategoryMiniIcon({ slug, selected = false }: { slug?: string; selected?: boolean }) {
  const color = selected ? palette.mineral[50] : toneFor(slug).fg;
  return renderIcon(slug, 15, color);
}

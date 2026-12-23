import { Text } from 'react-native';

import { formatWeight } from '@/lib/numbers';

type Props = { grams: number; className?: string };

/** Poids lisible (g / kg) en chiffres tabulaires : les colonnes de poids s'alignent. */
export function Weight({ grams, className = '' }: Props) {
  return <Text className={`tabular-nums ${className}`}>{formatWeight(grams)}</Text>;
}

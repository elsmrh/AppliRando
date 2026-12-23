import { Ban, Check, CircleAlert, Clock, HandHelping, Star } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { UserGearRow } from '@/hooks/useUserGear';
import { extractGearVolume, gearName, lineWeightG, unitWeightG } from '@/lib/gear';
import { formatGrams, formatWeight } from '@/lib/numbers';
import { palette } from '@/theme';

type Props = {
  item: UserGearRow;
  categoryName?: string;
  /** Slug de la catégorie racine (icône et couleur pastel). */
  categorySlug?: string;
  onPress: () => void;
};

/** Statut de modération de la fiche communautaire liée : Vérifié (approuvée), En attente ou Refusée. */
export function ModerationBadge({ status }: { status: string | undefined }) {
  if (status === 'approved') return <Badge tone="success" icon={Check} label="Vérifié" />;
  if (status === 'pending') return <Badge tone="warning" icon={Clock} label="En attente" />;
  if (status === 'rejected') return <Badge tone="danger" icon={Ban} label="Refusée" />;
  return null;
}

function formatRowWeight(grams: number): string {
  return grams < 10_000 ? formatGrams(grams) : formatWeight(grams);
}

function buildSubtitle(item: UserGearRow, categoryName?: string): string {
  const brand = item.catalog?.brand?.name?.trim();
  const volume = extractGearVolume(item);
  const rawNote = item.notes?.trim() ?? '';
  // Évite de répéter « Volume : 48 L » si le volume est déjà extrait proprement.
  const cleanNote = rawNote && !/^volume\s*:/i.test(rawNote) ? rawNote : '';
  const parts = [brand, categoryName, volume, cleanNote].filter(Boolean);
  return parts.join(' · ');
}

export function GearRow({ item, categoryName, categorySlug, onPress }: Props) {
  const unit = unitWeightG(item);
  const total = lineWeightG(item);
  const subtitle = buildSubtitle(item, categoryName);

  const accessibilityLabel = [
    gearName(item),
    subtitle,
    unit > 0 ? `${item.quantity > 1 ? `${item.quantity} fois, ` : ''}${total} grammes` : 'poids non renseigné',
    item.catalog?.status === 'approved' ? 'vérifié' : item.catalog?.status === 'pending' ? 'en attente' : null,
    item.is_favorite ? 'favori' : null,
    item.is_shareable ? 'prêtable' : null,
  ]
    .filter(Boolean)
    .join(', ');

  const statusBadge = item.catalog?.status ? (
    <ModerationBadge status={item.catalog.status} />
  ) : item.is_shareable ? (
    <Badge tone="info" icon={HandHelping} label="Prêtable" />
  ) : null;

  return (
    <Card
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className="min-h-[84px] flex-row items-center gap-3.5 rounded-3xl p-4"
    >
      <CategoryAvatar slug={categorySlug} />

      <View className="flex-1 justify-center gap-0.5">
        <View className="flex-row items-center gap-1.5">
          <Text numberOfLines={1} className="shrink text-body font-bold text-content">
            {gearName(item)}
          </Text>
          {item.is_favorite ? <Star size={15} color={palette.amber[400]} fill={palette.amber[400]} /> : null}
        </View>

        {subtitle ? (
          <Text numberOfLines={1} className="text-caption text-content-muted">
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View className="shrink-0 items-end justify-center gap-1.5">
        {unit > 0 ? (
          <Text className="text-body font-extrabold tabular-nums text-content">
            {item.quantity > 1 ? `×${item.quantity} · ` : ''}
            {formatRowWeight(total)}
          </Text>
        ) : (
          <View className="flex-row items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5">
            <CircleAlert size={12} color={palette.amber[500]} />
            <Text className="text-caption font-semibold text-amber-700">Poids ?</Text>
          </View>
        )}

        {statusBadge}
      </View>
    </Card>
  );
}

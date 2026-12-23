import type { LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { palette } from '@/theme';

export type BadgeTone = 'neutral' | 'warning' | 'danger' | 'success' | 'info';

const TONES: Record<BadgeTone, { box: string; text: string; icon: string }> = {
  neutral: { box: 'border-border bg-surface-raised', text: 'text-content-muted', icon: palette.mineral[500] },
  warning: { box: 'border-amber-200 bg-amber-100', text: 'text-amber-700', icon: palette.amber[500] },
  danger: { box: 'border-danger-200 bg-danger-100', text: 'text-danger-500', icon: palette.danger[500] },
  success: { box: 'border-forest-100 bg-forest-50', text: 'text-forest-700', icon: palette.forest[700] },
  info: { box: 'border-sky-200 bg-sky-100', text: 'text-sky-500', icon: palette.sky[500] },
};

type Props = {
  label: string;
  tone?: BadgeTone;
  icon?: LucideIcon;
  align?: 'start' | 'center';
  size?: 'sm' | 'md';
};

/** Pastille d'état pastel (modération, prêt, alertes, onboarding). Toujours un libellé : jamais la couleur seule. */
export function Badge({ label, tone = 'neutral', icon: Icon, align = 'start', size = 'sm' }: Props) {
  const t = TONES[tone];
  const placement = align === 'center' ? 'self-center' : 'self-start';
  const padding = size === 'md' ? 'min-h-[28px] px-3.5 py-1' : 'min-h-[24px] px-2.5 py-0.5';
  const textStyle = size === 'md' ? 'text-caption font-bold tracking-wider' : 'text-caption font-semibold';

  return (
    <View className={`flex-row items-center gap-1.5 rounded-full border ${placement} ${padding} ${t.box}`}>
      {Icon ? (
        <View className="shrink-0">
          <Icon size={12} color={t.icon} strokeWidth={2.4} />
        </View>
      ) : null}
      <Text numberOfLines={1} className={`${textStyle} ${t.text}`}>
        {label}
      </Text>
    </View>
  );
}

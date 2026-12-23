import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

import { haptic } from '@/lib/haptics';
import { colors, palette } from '@/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerOutline';

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: Variant;
  loading?: boolean;
  /** Icône à gauche du libellé. */
  icon?: LucideIcon;
  /** md : 56 pt (action principale) · sm : 44 pt (action secondaire compacte). */
  size?: 'md' | 'sm';
  /** pill : pilule complète (CTA) · rounded : coins 16 px (cartes d'action). */
  shape?: 'pill' | 'rounded';
};

const container: Record<Variant, string> = {
  primary: 'bg-primary active:bg-primary-pressed',
  secondary: 'bg-surface border border-border-strong active:bg-surface-raised',
  ghost: 'bg-transparent active:bg-surface-raised',
  danger: 'bg-danger-500 active:bg-danger-600',
  dangerOutline: 'border border-danger-200 bg-surface active:bg-danger-50',
};
const text: Record<Variant, string> = {
  primary: 'text-primary-on',
  secondary: 'text-content',
  ghost: 'text-safety-500',
  danger: 'text-mineral-50',
  dangerOutline: 'text-danger-500',
};
const iconColor: Record<Variant, string> = {
  primary: colors.onPrimary,
  secondary: colors.text,
  ghost: palette.safety[500],
  danger: palette.mineral[50],
  dangerOutline: palette.danger[500],
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  icon: Icon,
  size = 'md',
  shape = 'pill',
  disabled,
  onPress,
  ...rest
}: Props) {
  const inactive = disabled || loading;
  const radius = shape === 'pill' ? 'rounded-full' : 'rounded-2xl';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={(e) => {
        haptic.tap();
        onPress?.(e);
      }}
      className={`min-w-[44px] flex-row items-center justify-center gap-2 ${radius} ${
        size === 'sm' ? 'h-11 px-4' : 'h-14 px-6'
      } ${container[variant]} ${inactive ? 'opacity-50' : ''}`}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'primary' || variant === 'danger' ? palette.mineral[50] : colors.primary}
        />
      ) : (
        <>
          {Icon ? <Icon size={size === 'sm' ? 18 : 20} color={iconColor[variant]} strokeWidth={2.2} /> : null}
          <Text className={`font-bold ${size === 'sm' ? 'text-label' : 'text-base'} ${text[variant]}`}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

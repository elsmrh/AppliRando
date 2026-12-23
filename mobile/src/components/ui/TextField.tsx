import { Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import { forwardRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors } from '@/theme';

/** Type de la référence d'un champ (pour enchaîner le focus d'un champ au suivant). */
export type TextInputHandle = ComponentRef<typeof TextInput>;

type Props = TextInputProps & {
  label: string;
  icon?: LucideIcon;
  error?: string | null;
  /** Message neutre ou positif sous le champ. */
  hint?: string | null;
  hintTone?: 'muted' | 'success';
  /** Bordure d'état positif (ex. pseudo disponible). */
  tone?: 'default' | 'success';
  /** Badge ou icône à droite dans le champ (avant le bouton œil). */
  rightAccessory?: ReactNode;
  /** Affiche le bouton œil et masque la saisie. */
  secret?: boolean;
  /** Unité affichée à droite de la saisie (g, kg…). */
  suffix?: string;
  /** Chiffres de largeur fixe (poids, quantités) : la saisie ne « saute » pas. */
  tabular?: boolean;
};

export const TextField = forwardRef<TextInputHandle, Props>(function TextField(
  {
    label,
    icon: Icon,
    error,
    hint,
    hintTone = 'muted',
    tone = 'default',
    rightAccessory,
    secret = false,
    suffix,
    tabular = false,
    onFocus,
    onBlur,
    multiline = false,
    style,
    ...rest
  },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const border = error
    ? 'border-danger-500 bg-surface'
    : tone === 'success'
      ? 'border-forest-700 bg-surface'
      : focused
        ? 'border-safety-500 bg-surface'
        : 'border-mineral-200/70 bg-surface-raised';
  const box = multiline ? 'min-h-[112px] items-start py-3' : 'h-14 items-center';
  const disabled = rest.editable === false;

  return (
    <View className="gap-2">
      <Text className="text-label text-content-muted">{label}</Text>
      <View className={`flex-row gap-3 rounded-2xl border px-4 ${box} ${border} ${disabled ? 'opacity-70' : ''}`}>
        {Icon ? (
          <Icon
            size={20}
            color={focused ? colors.primary : colors.brand}
          />
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textDisabled}
          selectionColor={colors.primary}
          secureTextEntry={secret && !revealed}
          autoCapitalize="none"
          autoCorrect={false}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          className={`flex-1 text-body text-content ${multiline ? '' : 'h-full'}`}
          style={[tabular ? { fontVariant: ['tabular-nums'] } : null, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {suffix ? <Text className="text-body font-semibold text-content-muted">{suffix}</Text> : null}
        {rightAccessory ? <View className="justify-center">{rightAccessory}</View> : null}
        {secret ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            hitSlop={12}
            onPress={() => setRevealed((v) => !v)}
          >
            {revealed ? <EyeOff size={20} color={colors.textMuted} /> : <Eye size={20} color={colors.textMuted} />}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-caption font-medium text-danger-500">
          {error}
        </Text>
      ) : hint ? (
        <Text className={`text-caption ${hintTone === 'success' ? 'font-medium text-forest-600' : 'text-content-disabled'}`}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  /** Contenu défilant avec gestion du clavier (formulaires). */
  scroll?: boolean;
  className?: string;
  /** Marge de zone sûre en haut (désactiver sous un en-tête de navigation natif). */
  insetTop?: boolean;
  /** Marge de zone sûre en bas (désactiver au-dessus d'une barre d'onglets). */
  insetBottom?: boolean;
  /**
   * Marges supplémentaires en points (s'ajoutent aux zones sûres). À utiliser plutôt que des classes
   * `pt-*` / `pb-*` : le style de zone sûre, calculé en JS, aurait priorité sur ces classes.
   */
  extraTop?: number;
  extraBottom?: number;
};

/** Conteneur d'écran : fond sombre, marges de zone sûre, clavier. */
export function Screen({
  children,
  scroll = false,
  className = '',
  insetTop = true,
  insetBottom = true,
  extraTop = 0,
  extraBottom = 0,
}: Props) {
  const insets = useSafeAreaInsets();
  const padding = {
    paddingTop: (insetTop ? insets.top : 0) + extraTop,
    paddingBottom: (insetBottom ? Math.max(insets.bottom, 16) : 0) + extraBottom,
  };

  if (!scroll) {
    return (
      <View className={`flex-1 bg-background px-6 ${className}`} style={padding}>
        {children}
      </View>
    );
  }
  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName={`grow px-6 ${className}`}
        contentContainerStyle={padding}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

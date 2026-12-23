import { TriangleAlert, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/ui/Button';
import { palette } from '@/theme';

type Props = {
  visible: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  /** null pour masquer le bouton secondaire (modale d'information). */
  cancelLabel?: string | null;
  /** Action irréversible : bouton de confirmation rouge, bandeau et icône d'alerte. */
  destructive?: boolean;
  /** Icône d'en-tête (par défaut : triangle d'alerte si `destructive`). */
  icon?: LucideIcon;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Modale de confirmation lumineuse, lisible sur toutes les plateformes. */
export function Dialog({
  visible,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Annuler',
  destructive = false,
  icon,
  loading = false,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const { height } = useWindowDimensions();
  const Icon = icon ?? (destructive ? TriangleAlert : undefined);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={loading ? undefined : onCancel}>
      <View className="flex-1 items-center justify-center bg-black/50 px-5">
        <Pressable
          accessibilityLabel="Fermer la fenêtre"
          style={StyleSheet.absoluteFill}
          onPress={loading ? undefined : onCancel}
        />
        <View
          accessibilityViewIsModal
          className={`w-full max-w-md overflow-hidden rounded-3xl border bg-surface ${
            destructive ? 'border-danger-200' : 'border-border'
          }`}
          style={{
            shadowColor: palette.mineral[900],
            shadowOffset: { width: 0, height: 12 },
            shadowOpacity: 0.16,
            shadowRadius: 24,
            elevation: 8,
          }}
        >
          {destructive ? <View className="h-1.5 w-full bg-danger-500" /> : null}
          <View className="gap-4 p-6">
            <View className="flex-row items-center gap-3">
              {Icon ? (
                <View
                  className={`h-12 w-12 items-center justify-center rounded-2xl border ${
                    destructive ? 'border-danger-200 bg-danger-100' : 'border-forest-100 bg-forest-50'
                  }`}
                >
                  <Icon size={24} color={destructive ? palette.danger[500] : palette.forest[700]} />
                </View>
              ) : null}
              <Text accessibilityRole="header" className="flex-1 text-heading text-content">
                {title}
              </Text>
            </View>

            {/* Contenu défilant : reste utilisable sur petit écran / grande police. */}
            <ScrollView style={{ maxHeight: height * 0.45 }} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>

            {error ? (
              <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                <Text className="text-label text-danger-600">{error}</Text>
              </View>
            ) : null}
            <View className="gap-3 pt-1">
              <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} loading={loading} onPress={onConfirm} />
              {cancelLabel !== null ? (
                <Button label={cancelLabel} variant="secondary" disabled={loading} onPress={onCancel} />
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

import { useRouter } from 'expo-router';
import {
  BarChart3,
  BookOpen,
  Camera,
  ChevronRight,
  LogOut,
  Mountain,
  Scale,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { Stepper } from '@/components/ui/Stepper';
import { useCategoryIndex } from '@/hooks/useCategories';
import {
  useDeleteAccount,
  usePreferences,
  useProfile,
  useUpdatePreferences,
} from '@/hooks/useProfile';
import { useUserGear } from '@/hooks/useUserGear';
import { errorMessage } from '@/lib/errors';
import { isBackpackGear, lineWeightG } from '@/lib/gear';
import { haptic } from '@/lib/haptics';
import { formatWeight } from '@/lib/numbers';
import { useAuth } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';
import type { ExperienceLevel, Profile, UserPreferences } from '@/types/models';

const LEVEL_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Confirmé',
  expert: 'Expert',
};

type InfoModal = 'photo' | 'units' | 'help' | 'legal' | null;

function initialsOf(name: string): string {
  const parts = name.trim().split(/[\s_.]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'B';
}

function coldMeta(offset: number): { formatted: string; label: string } {
  const formatted = offset > 0 ? `+${offset}°C` : `${offset}°C`;
  if (offset > 0) return { formatted, label: 'Frileux' };
  if (offset < 0) return { formatted, label: 'Peu frileux' };
  return { formatted, label: 'Normal' };
}

function PreferenceLinkRow({
  icon: Icon,
  iconBg,
  iconColor,
  label,
  onPress,
  isLast = false,
}: {
  icon: ComponentType<{ size?: number; color?: string }>;
  iconBg: string;
  iconColor: string;
  label: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      className={`min-h-[56px] flex-row items-center gap-3.5 py-2.5 active:opacity-75 ${
        isLast ? '' : 'border-b border-border'
      }`}
    >
      <View className={`h-10 w-10 items-center justify-center rounded-2xl ${iconBg}`}>
        <Icon size={19} color={iconColor} />
      </View>
      <Text className="flex-1 text-body font-semibold text-content">{label}</Text>
      <ChevronRight size={20} color={colors.textDisabled} />
    </Pressable>
  );
}

export default function ProfilScreen() {
  const profile = useProfile();
  const prefs = usePreferences();

  if (profile.isPending || prefs.isPending) {
    return (
      <Screen insetBottom={false}>
        <LoadingState label="Chargement du profil…" />
      </Screen>
    );
  }
  if (profile.isError || prefs.isError) {
    return (
      <Screen insetBottom={false}>
        <ErrorState
          message={errorMessage(profile.error ?? prefs.error)}
          onRetry={() => {
            void profile.refetch();
            void prefs.refetch();
          }}
        />
      </Screen>
    );
  }
  return <ProfileContent profile={profile.data} prefs={prefs.data} />;
}

function ProfileContent({ profile, prefs }: { profile: Profile; prefs: UserPreferences }) {
  const router = useRouter();
  const { signOut } = useAuth();
  const updatePrefs = useUpdatePreferences();
  const deleteAccount = useDeleteAccount();
  const gear = useUserGear();
  const { index } = useCategoryIndex();

  const [localCarryKg, setLocalCarryKg] = useState<number | null>(null);
  const [prefError, setPrefError] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<InfoModal>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const carryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (carryTimerRef.current) clearTimeout(carryTimerRef.current);
    };
  }, []);

  const serverCarryKg =
    prefs.default_max_carry_weight_g !== null
      ? Math.max(4, Math.min(35, Math.round(prefs.default_max_carry_weight_g / 1000)))
      : 12;
  const carryKg = localCarryKg ?? serverCarryKg;

  const handleCarryChange = (nextKg: number) => {
    setPrefError(null);
    setLocalCarryKg(nextKg);
    if (carryTimerRef.current) clearTimeout(carryTimerRef.current);
    carryTimerRef.current = setTimeout(() => {
      updatePrefs.mutate(
        { default_max_carry_weight_g: nextKg * 1000 },
        {
          onSettled: () => setLocalCarryKg(null),
          onError: (e) => {
            haptic.warning();
            setPrefError(errorMessage(e));
          },
        },
      );
    }, 350);
  };

  const stats = useMemo(() => {
    const list = gear.data ?? [];
    const bagsCount = list.filter((g) => isBackpackGear(g, index.byId)).length;
    const totalG = list.reduce((sum, g) => sum + lineWeightG(g), 0);
    return {
      bagsCount,
      itemsCount: list.length,
      totalWeightLabel: formatWeight(totalG),
    };
  }, [gear.data, index.byId]);

  const logout = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  };

  const shownName = profile.display_name?.trim() || profile.username;
  const levelLabel = LEVEL_LABELS[profile.experience_level] ?? 'Confirmé';
  const cold = coldMeta(prefs.cold_sensitivity_offset_c);

  return (
    <View className="flex-1 bg-background">
      <Screen scroll insetBottom={false} extraBottom={36} extraTop={4} className="gap-4">
        {/* Header */}
        <View className="pt-2">
          <Text accessibilityRole="header" className="text-title text-content">
            Mon profil
          </Text>
        </View>

        {/* 1. Carte identité randonneur */}
        <Card className="flex-row items-center gap-4 rounded-3xl p-5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Changer la photo de profil"
            onPress={() => {
              haptic.tap();
              setInfoModal('photo');
            }}
            className="relative"
          >
            <View className="h-[68px] w-[68px] items-center justify-center rounded-full border border-forest-100 bg-forest-50">
              <Text className="text-[24px] font-extrabold text-forest-700">{initialsOf(shownName)}</Text>
            </View>
            <View className="absolute bottom-0 right-0 h-7 w-7 items-center justify-center rounded-full border-2 border-surface bg-primary">
              <Camera size={13} color={palette.mineral[50]} strokeWidth={2.3} />
            </View>
          </Pressable>

          <View className="flex-1 gap-0.5">
            <Text numberOfLines={1} className="text-heading font-extrabold text-content">
              {shownName}
            </Text>
            <Text numberOfLines={1} className="text-body text-content-muted">
              @{profile.username}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Modifier le profil"
            onPress={() => {
              haptic.tap();
              router.push('/profile/edit');
            }}
            className="h-10 items-center justify-center rounded-full border border-border-strong bg-surface px-4 active:bg-surface-raised"
          >
            <Text className="text-label font-bold text-content">Modifier</Text>
          </Pressable>
        </Card>

        {/* 2. Carte Préférences terrain */}
        <Card className="gap-4 rounded-3xl p-5">
          <SectionHeader icon={Mountain} title="Préférences terrain" />

          {/* Niveau */}
          <View className="flex-row items-center justify-between gap-3 pt-1">
            <Text className="text-body text-content-muted">Niveau</Text>
            <View className="rounded-full bg-forest-700 px-3.5 py-1">
              <Text className="text-caption font-bold text-mineral-50">{levelLabel}</Text>
            </View>
          </View>

          {/* Capacité de portage max */}
          <View className="gap-2.5 border-t border-border pt-4">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-body text-content-muted">Capacité de portage max</Text>
              <Text className="text-body font-extrabold tabular-nums text-content">{carryKg} kg</Text>
            </View>
            <Stepper
              variant="track"
              value={carryKg}
              min={4}
              max={35}
              step={1}
              onChange={handleCarryChange}
              decrementLabel="Diminuer la capacité de portage"
              incrementLabel="Augmenter la capacité de portage"
            />
          </View>

          {/* Sensibilité au froid */}
          <View className="flex-row items-center justify-between gap-3 border-t border-border pt-4">
            <Text className="text-body text-content-muted">Sensibilité au froid</Text>
            <View className="flex-row items-center gap-2">
              <Text className="text-body font-extrabold tabular-nums text-content">{cold.formatted}</Text>
              <View className="rounded-full border border-sky-200 bg-sky-100 px-3 py-1">
                <Text className="text-caption font-bold text-sky-700">{cold.label}</Text>
              </View>
            </View>
          </View>

          {prefError ? (
            <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-3.5 py-2.5">
              <Text className="text-caption font-medium text-danger-600">{prefError}</Text>
            </View>
          ) : null}
        </Card>

        {/* 3. Carte Mes statistiques */}
        <Card className="gap-4 rounded-3xl p-5">
          <SectionHeader icon={BarChart3} title="Mes statistiques" />
          <View className="flex-row items-stretch pt-1">
            <View className="flex-1 items-center justify-center gap-1 border-r border-border px-1">
              <Text className="text-[22px] font-extrabold tabular-nums text-forest-700">{stats.bagsCount}</Text>
              <Text className="text-center text-caption text-content-muted">Sacs actifs</Text>
            </View>
            <View className="flex-1 items-center justify-center gap-1 border-r border-border px-1">
              <Text className="text-[22px] font-extrabold tabular-nums text-forest-700">{stats.itemsCount}</Text>
              <Text className="text-center text-caption text-content-muted">Équipements</Text>
            </View>
            <View className="flex-1 items-center justify-center gap-1 px-1">
              <Text numberOfLines={1} className="text-[22px] font-extrabold tabular-nums text-forest-700">
                {stats.totalWeightLabel}
              </Text>
              <Text className="text-center text-caption text-content-muted">Poids total porté</Text>
            </View>
          </View>
        </Card>

        {/* 4. Carte Compte & préférences */}
        <Card className="gap-2 rounded-3xl p-5">
          <SectionHeader icon={Settings} title="Compte & préférences" />
          <View className="pt-1">
            <PreferenceLinkRow
              icon={Scale}
              iconBg="bg-forest-50"
              iconColor={palette.forest[700]}
              label="Unités (g / kg / °C)"
              onPress={() => setInfoModal('units')}
            />
            <PreferenceLinkRow
              icon={BookOpen}
              iconBg="bg-sky-100"
              iconColor={palette.sky[700]}
              label="Aide & guides"
              onPress={() => setInfoModal('help')}
            />
            <PreferenceLinkRow
              icon={ShieldCheck}
              iconBg="bg-amber-100"
              iconColor={palette.amber[700]}
              label="CGU & confidentialité"
              onPress={() => setInfoModal('legal')}
              isLast
            />
          </View>
        </Card>

        {/* 5. Actions bas de page : Déconnexion + suppression de compte (exigence stores) */}
        <View className="gap-2 pt-2">
          <Button
            label={signingOut ? 'Déconnexion…' : 'Se déconnecter'}
            variant="dangerOutline"
            shape="pill"
            icon={LogOut}
            disabled={signingOut}
            onPress={() => void logout()}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Supprimer définitivement mon compte"
            onPress={() => {
              deleteAccount.reset();
              haptic.warning();
              setConfirmDelete(true);
            }}
            className="min-h-[44px] flex-row items-center justify-center gap-1.5 self-center px-4"
          >
            <Trash2 size={14} color={colors.textMuted} />
            <Text className="text-caption font-semibold text-content-muted underline">Supprimer mon compte</Text>
          </Pressable>
        </View>
      </Screen>

      {/* Modale Photo de profil */}
      <Dialog
        visible={infoModal === 'photo'}
        title="Import de photo bientôt disponible"
        icon={Camera}
        confirmLabel="Compris"
        cancelLabel={null}
        onConfirm={() => setInfoModal(null)}
        onCancel={() => setInfoModal(null)}
      >
        <Text className="text-body text-content-muted">
          L’import de photo depuis votre galerie ou l’appareil photo arrive prochainement. Vos initiales identifient votre
          profil jusque-là.
        </Text>
      </Dialog>

      {/* Modale Unités */}
      <Dialog
        visible={infoModal === 'units'}
        title="Unités de mesure"
        icon={Scale}
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setInfoModal(null)}
        onCancel={() => setInfoModal(null)}
      >
        <View className="gap-3">
          <Badge tone="success" label="Système métrique actif" />
          <Text className="text-body text-content-muted">
            • <Text className="font-bold text-content">Poids unitaire :</Text> grammes (<Text className="font-semibold">g</Text>) pour peser chaque pièce au gramme près.
          </Text>
          <Text className="text-body text-content-muted">
            • <Text className="font-bold text-content">Charge totale :</Text> kilogrammes (<Text className="font-semibold">kg</Text>) dès 1 000 g.
          </Text>
          <Text className="text-body text-content-muted">
            • <Text className="font-bold text-content">Météo & volumes :</Text> degrés Celsius (<Text className="font-semibold">°C</Text>) et litres (<Text className="font-semibold">L</Text>).
          </Text>
        </View>
      </Dialog>

      {/* Modale Aide & guides */}
      <Dialog
        visible={infoModal === 'help'}
        title="Aide & guides Balise"
        icon={BookOpen}
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setInfoModal(null)}
        onCancel={() => setInfoModal(null)}
      >
        <View className="gap-3">
          <View className="gap-1">
            <Text className="text-label font-bold text-content">1. Constituer votre casier</Text>
            <Text className="text-body text-content-muted">
              Scannez le code-barres de vos équipements ou recherchez-les dans le catalogue communautaire pour pré-remplir leur poids réel.
            </Text>
          </View>
          <View className="gap-1">
            <Text className="text-label font-bold text-content">2. Adapter les alertes terrain</Text>
            <Text className="text-body text-content-muted">
              Votre capacité de portage et votre sensibilité au froid ajustent automatiquement les recommandations d’équipement avant chaque sortie.
            </Text>
          </View>
          <View className="gap-1">
            <Text className="text-label font-bold text-content">3. Contribuer au catalogue</Text>
            <Text className="text-body text-content-muted">
              Les fiches soumises passent du statut « En attente » à « Vérifié » après validation tout en étant immédiatement utilisables dans votre casier.
            </Text>
          </View>
        </View>
      </Dialog>

      {/* Modale CGU & Confidentialité */}
      <Dialog
        visible={infoModal === 'legal'}
        title="CGU & confidentialité"
        icon={ShieldCheck}
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setInfoModal(null)}
        onCancel={() => setInfoModal(null)}
      >
        <View className="gap-3">
          <View className="gap-1">
            <Text className="text-label font-bold text-content">Conditions générales d’utilisation</Text>
            <Text className="text-body text-content-muted">
              Balise vous accompagne dans la gestion de votre matériel et la préparation de vos sorties en groupe. Vous demeurez responsable du choix de votre itinéraire et de votre sécurité sur le terrain.
            </Text>
          </View>
          <View className="gap-1">
            <Text className="text-label font-bold text-content">Politique de confidentialité</Text>
            <Text className="text-body text-content-muted">
              Vos données restent sous votre contrôle. Les flux caméra du scanner code-barres sont traités localement sans enregistrement, et vous pouvez supprimer définitivement votre compte à tout moment depuis cet écran.
            </Text>
          </View>
        </View>
      </Dialog>

      {/* Modale destructive de suppression de compte */}
      <Dialog
        visible={confirmDelete}
        title="Supprimer définitivement votre compte ?"
        confirmLabel="Oui, supprimer mon compte"
        destructive
        loading={deleteAccount.isPending}
        error={deleteAccount.isError ? errorMessage(deleteAccount.error) : null}
        onConfirm={() => deleteAccount.mutate()}
        onCancel={() => setConfirmDelete(false)}
      >
        <View className="gap-3">
          <View className="flex-row gap-3 rounded-2xl border border-danger-200 bg-danger-100 p-3.5">
            <Trash2 size={20} color={colors.danger} />
            <View className="flex-1 gap-1">
              <Text className="text-label text-danger-600">Supprimé, sans retour possible</Text>
              <Text className="text-body text-content-muted">Votre profil, votre casier et toutes vos évaluations.</Text>
            </View>
          </View>
          <View className="flex-row gap-3 rounded-2xl border border-forest-200 bg-forest-50 p-3.5">
            <Users size={20} color={palette.forest[700]} />
            <View className="flex-1 gap-1">
              <Text className="text-label text-forest-700">Vos projets sont préservés</Text>
              <Text className="text-body text-content-muted">
                Les projets que vous organisez sont transférés au participant le plus ancien ayant accepté d’y participer, ou
                clôturés s’il n’y en a aucun.
              </Text>
            </View>
          </View>
        </View>
      </Dialog>
    </View>
  );
}

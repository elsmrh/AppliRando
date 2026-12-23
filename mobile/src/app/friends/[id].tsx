import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, ChevronLeft, Ellipsis, Plus, UserMinus, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { memberInitials } from '@/components/projects/MemberAvatarGroup';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useFriendProfile, useRemoveFriend, type FriendLendableGearRow, type FriendProfileData } from '@/hooks/useFriends';
import { useInviteProjectMember, useProjects } from '@/hooks/useProjects';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { formatGrams } from '@/lib/numbers';
import { formatDateRange } from '@/lib/projectDates';
import { useUserId } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';
import type { ExperienceLevel } from '@/types/models';

const LEVEL_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Confirmé',
  expert: 'Expert',
};

function lendableItemName(item: FriendLendableGearRow): string {
  return item.custom_name?.trim() || item.catalog?.name || 'Équipement';
}

function lendableItemWeightG(item: FriendLendableGearRow): number {
  return (item.weight_g ?? item.catalog?.weight_g ?? 0) * item.quantity;
}

export default function FriendDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const friendQuery = useFriendProfile(id);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/amis');
  };

  if (friendQuery.isPending) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <LoadingState label="Chargement du profil…" />
      </View>
    );
  }

  if (friendQuery.isError) {
    return (
      <View className="flex-1 bg-background px-6" style={{ paddingTop: insets.top }}>
        <ErrorState message={errorMessage(friendQuery.error)} onRetry={() => void friendQuery.refetch()} />
      </View>
    );
  }

  return (
    <FriendDetailContent
      data={friendQuery.data}
      isRefetching={friendQuery.isRefetching}
      onRefresh={() => void friendQuery.refetch()}
      onBack={goBack}
    />
  );
}

function FriendDetailContent({
  data,
  isRefetching,
  onRefresh,
  onBack,
}: {
  data: FriendProfileData;
  isRefetching: boolean;
  onRefresh: () => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { index: categoryIndex } = useCategoryIndex();
  const projectsQuery = useProjects();
  const inviteMember = useInviteProjectMember();
  const removeFriend = useRemoveFriend();

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitingProjectId, setInvitingProjectId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const { profile, friendshipId, maxCarryWeightG, lendableGear } = data;
  const shownName = profile.display_name?.trim() || profile.username;
  const levelLabel = LEVEL_LABELS[profile.experience_level] ?? 'Confirmé';
  const carryKg = maxCarryWeightG !== null ? Math.round((maxCarryWeightG / 1000) * 10) / 10 : null;

  // Projets à venir que j'organise (seul un organisateur peut inviter via RLS `members_insert`).
  const myUpcomingOrganizerProjects = (projectsQuery.data?.upcoming ?? []).filter((c) => {
    if (c.project.owner_id === userId) return true;
    const me = c.acceptedMembers.find((m) => m.user_id === userId);
    return me?.role === 'owner' || me?.role === 'organizer';
  });

  const handleInviteToProject = async (projectId: string) => {
    haptic.tap();
    setInviteError(null);
    setInvitingProjectId(projectId);
    try {
      await inviteMember.mutateAsync({ projectId, friendId: profile.id });
      haptic.success();
      setInvitedIds((prev) => [...prev, projectId]);
    } catch (e) {
      haptic.warning();
      setInviteError(errorMessage(e));
    } finally {
      setInvitingProjectId(null);
    }
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* Header fixe : bouton < · Nom de l'ami centré · Menu ... */}
      <View className="w-full max-w-[460px] flex-row items-center justify-between gap-3 self-center px-6 pb-3 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour aux amis"
          onPress={() => {
            haptic.tap();
            onBack();
          }}
          className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised"
        >
          <ChevronLeft size={20} color={colors.text} />
        </Pressable>

        <Text accessibilityRole="header" numberOfLines={1} className="flex-1 text-center text-heading font-extrabold text-content">
          {shownName}
        </Text>

        {friendshipId ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Options de cet ami"
            onPress={() => {
              haptic.tap();
              setMenuOpen(true);
            }}
            className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised"
          >
            <Ellipsis size={20} color={colors.text} />
          </Pressable>
        ) : (
          <View className="h-11 w-11" />
        )}
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 16) + 96,
        }}
      >
        <View className="w-full max-w-[440px] gap-5 self-center">
          {/* 1. Carte identité */}
          <Card className="flex-row items-center gap-4 rounded-3xl p-5">
            <View className="h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sky-100">
              <Text className="text-[22px] font-extrabold text-sky-700">
                {memberInitials(profile.display_name, profile.username)}
              </Text>
            </View>

            <View className="flex-1 gap-2">
              <View className="gap-0.5">
                <Text numberOfLines={1} className="text-heading font-extrabold text-content">
                  {shownName}
                </Text>
                <Text numberOfLines={1} className="text-body text-content-muted">
                  @{profile.username}
                </Text>
              </View>

              <View className="flex-row flex-wrap items-center gap-2">
                <View className="rounded-full bg-forest-700 px-3 py-1">
                  <Text className="text-caption font-bold text-mineral-50">{levelLabel}</Text>
                </View>

                {carryKg !== null ? (
                  <View className="rounded-full border border-forest-100 bg-forest-50 px-3 py-1">
                    <Text className="text-caption font-bold tabular-nums text-forest-700">
                      Portage max {String(carryKg).replace('.', ',')} kg
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </Card>

          {/* 2. Section Matériel prêtable (X) */}
          <View className="gap-2.5">
            <Text accessibilityRole="header" className="px-1 text-heading font-extrabold text-content">
              Matériel prêtable ({lendableGear.length})
            </Text>

            <Card className="rounded-3xl p-4">
              {lendableGear.length === 0 ? (
                <Text className="py-3 text-center text-body text-content-muted">
                  Aucun matériel prêtable partagé
                </Text>
              ) : (
                lendableGear.map((item, idx) => {
                  const catId = item.category_id ?? item.catalog?.category_id ?? null;
                  const rootSlug = categoryIndex.byId.get(rootCategoryId(catId, categoryIndex) ?? -1)?.slug;
                  const totalG = lendableItemWeightG(item);
                  const brand = item.catalog?.brand?.name?.trim();

                  return (
                    <View
                      key={item.id}
                      className={`flex-row items-center gap-3.5 py-3 ${
                        idx < lendableGear.length - 1 ? 'border-b border-border' : ''
                      }`}
                    >
                      <CategoryAvatar slug={rootSlug} />

                      <View className="flex-1 gap-0.5">
                        <Text numberOfLines={1} className="text-body font-bold text-content">
                          {lendableItemName(item)}
                          {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                        </Text>
                        {brand ? (
                          <Text numberOfLines={1} className="text-caption text-content-muted">
                            {brand}
                          </Text>
                        ) : null}
                      </View>

                      <View className="shrink-0 items-end gap-1">
                        {totalG > 0 ? (
                          <Text className="text-body font-extrabold tabular-nums text-content">
                            {formatGrams(totalG)}
                          </Text>
                        ) : null}
                        <Badge tone="success" label="Prêtable" />
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </View>
        </View>
      </ScrollView>

      {/* Bouton bas hors carte : Inviter à un projet */}
      <View
        className="absolute bottom-0 left-0 right-0 border-t border-border bg-background/95 px-6 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 14) }}
      >
        <View className="w-full max-w-[440px] self-center">
          <Button
            label="Inviter à un projet"
            onPress={() => {
              setInviteError(null);
              setInviteOpen(true);
            }}
          />
        </View>
      </View>

      {/* Menu ... : Retirer des amis */}
      <Dialog
        visible={menuOpen}
        title={shownName}
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setMenuOpen(false)}
        onCancel={() => setMenuOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMenuOpen(false);
            removeFriend.reset();
            setConfirmRemoveOpen(true);
          }}
          className="min-h-[50px] flex-row items-center gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-4 active:bg-danger-100"
        >
          <UserMinus size={18} color={palette.danger[500]} />
          <Text className="text-label font-bold text-danger-500">Retirer de mes amis</Text>
        </Pressable>
      </Dialog>

      {/* Confirmation destructive de retrait d'ami */}
      <Dialog
        visible={confirmRemoveOpen}
        title={`Retirer ${shownName} de vos amis ?`}
        destructive
        confirmLabel="Oui, retirer"
        loading={removeFriend.isPending}
        error={removeFriend.isError ? errorMessage(removeFriend.error) : null}
        onConfirm={() => {
          if (!friendshipId) return;
          removeFriend.mutate(friendshipId, {
            onSuccess: () => {
              setConfirmRemoveOpen(false);
              haptic.success();
              onBack();
            },
          });
        }}
        onCancel={() => setConfirmRemoveOpen(false)}
      >
        <Text className="text-body text-content-muted">
          Vous ne verrez plus le casier prêtable de {shownName}, mais vos sorties de groupe existantes sont conservées.
        </Text>
      </Dialog>

      {/* Modale Inviter à un projet */}
      <Dialog
        visible={inviteOpen}
        title={`Inviter ${shownName}`}
        icon={UserPlus}
        confirmLabel={myUpcomingOrganizerProjects.length > 0 ? 'Fermer' : 'Créer une sortie'}
        cancelLabel={myUpcomingOrganizerProjects.length > 0 ? null : 'Annuler'}
        onConfirm={() => {
          setInviteOpen(false);
          if (myUpcomingOrganizerProjects.length === 0) {
            router.push('/projects/new');
          }
        }}
        onCancel={() => setInviteOpen(false)}
      >
        {myUpcomingOrganizerProjects.length > 0 ? (
          <View className="gap-2.5">
            {inviteError ? (
              <View className="rounded-field border border-danger-200 bg-danger-100 px-3.5 py-2.5">
                <Text className="text-caption font-medium text-danger-600">{inviteError}</Text>
              </View>
            ) : null}

            {myUpcomingOrganizerProjects.map((card) => {
              const alreadyMember =
                card.acceptedMembers.some((m) => m.user_id === profile.id) || invitedIds.includes(card.project.id);
              const busy = invitingProjectId === card.project.id;

              return (
                <View
                  key={card.project.id}
                  className="flex-row items-center justify-between gap-3 rounded-2xl border border-border bg-surface-raised px-3.5 py-3"
                >
                  <View className="flex-1 gap-0.5">
                    <Text numberOfLines={1} className="text-label font-bold text-content">
                      {card.project.title}
                    </Text>
                    <Text className="text-caption tabular-nums text-content-muted">
                      {formatDateRange(card.project.start_date, card.project.end_date)}
                    </Text>
                  </View>

                  {alreadyMember ? (
                    <Badge tone="success" icon={Check} label="Invité" />
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void handleInviteToProject(card.project.id)}
                      className="h-9 flex-row items-center gap-1 rounded-full bg-forest-700 px-3.5 active:bg-forest-800"
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={palette.mineral[50]} />
                      ) : (
                        <>
                          <Plus size={13} color={palette.mineral[50]} strokeWidth={2.5} />
                          <Text className="text-caption font-bold text-mineral-50">Inviter</Text>
                        </>
                      )}
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <Text className="text-body text-content-muted">
            Vous n’avez pas encore de sortie à venir en tant qu’organisateur. Créez un projet pour inviter {shownName}.
          </Text>
        )}
      </Dialog>
    </View>
  );
}

import { useRouter } from 'expo-router';
import { Backpack, Check, ChevronRight, Clock, Plus, Search, Users, X } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { memberInitials, memberShortName } from '@/components/projects/MemberAvatarGroup';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { ErrorState, GearListSkeleton } from '@/components/ui/StateViews';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  useFriends,
  usePendingInvitations,
  useRespondFriendRequest,
  useRespondProjectInvite,
  useSearchUsersByUsername,
  useSendFriendRequest,
  type FriendSummary,
  type IncomingFriendRequest,
  type IncomingProjectInvite,
  type UserSearchHit,
} from '@/hooks/useFriends';
import { errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { colors, palette } from '@/theme';
import type { ExperienceLevel } from '@/types/models';

const LEVEL_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Confirmé',
  expert: 'Expert',
};

const AVATAR_TONES = [
  { bg: 'bg-sky-100', text: 'text-sky-700' },
  { bg: 'bg-forest-50', text: 'text-forest-700' },
  { bg: 'bg-amber-100', text: 'text-amber-700' },
  { bg: 'bg-safety-100', text: 'text-safety-600' },
] as const;

export default function AmisScreen() {
  const router = useRouter();
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const friendsQuery = useFriends();
  const pendingQuery = usePendingInvitations();

  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);
  const cleanSearch = debouncedSearch.replace(/^@+/, '').trim();
  const searchResults = useSearchUsersByUsername(debouncedSearch);

  const sendRequest = useSendFriendRequest();
  const respondFriend = useRespondFriendRequest();
  const respondProject = useRespondProjectInvite();

  const focusSearch = () => {
    haptic.tap();
    searchInputRef.current?.focus();
  };

  const handleSendFriendRequest = async (targetUserId: string) => {
    haptic.tap();
    setBannerError(null);
    setBusyKey(`send-${targetUserId}`);
    try {
      await sendRequest.mutateAsync(targetUserId);
      haptic.success();
    } catch (e) {
      haptic.warning();
      setBannerError(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  };

  const handleFriendDecision = async (friendshipId: string, decision: 'accepted' | 'declined') => {
    haptic.tap();
    setBannerError(null);
    setBusyKey(`friend-${friendshipId}`);
    try {
      await respondFriend.mutateAsync({ friendshipId, decision });
      if (decision === 'accepted') haptic.success();
    } catch (e) {
      haptic.warning();
      setBannerError(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  };

  const handleProjectDecision = async (projectId: string, decision: 'accepted' | 'declined') => {
    haptic.tap();
    setBannerError(null);
    setBusyKey(`proj-${projectId}`);
    try {
      await respondProject.mutateAsync({ projectId, decision });
      if (decision === 'accepted') haptic.success();
    } catch (e) {
      haptic.warning();
      setBannerError(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  };

  const isLoading = friendsQuery.isPending || pendingQuery.isPending;
  const hasError = friendsQuery.isError || pendingQuery.isError;
  const isRefetching = friendsQuery.isRefetching || pendingQuery.isRefetching;

  const friends = friendsQuery.data ?? [];
  const pending = pendingQuery.data ?? { friendRequests: [], projectInvites: [], totalCount: 0 };
  const isEmptyState = friends.length === 0 && pending.totalCount === 0 && cleanSearch.length < 2;

  return (
    <Screen insetBottom={false}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void friendsQuery.refetch();
              void pendingQuery.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerClassName="gap-4 pb-10 pt-2"
      >
        {/* Header fixe : titre Amis + bouton pilule Orange Balise + Ajouter */}
        <View className="flex-row items-center justify-between">
          <Text accessibilityRole="header" className="text-title text-content">
            Amis
          </Text>
          <Button
            label="Ajouter"
            icon={Plus}
            size="sm"
            shape="pill"
            accessibilityLabel="Ajouter un ami par pseudo"
            onPress={focusSearch}
          />
        </View>

        {/* Barre de recherche blanche arrondie */}
        <View
          className={`h-12 flex-row items-center gap-2.5 rounded-full border bg-surface px-4 ${
            searchFocused ? 'border-safety-500' : 'border-border'
          }`}
        >
          <Search size={18} color={searchFocused ? colors.primary : colors.textMuted} />
          <TextInput
            ref={searchInputRef}
            accessibilityLabel="Rechercher un pseudo"
            value={search}
            onChangeText={setSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Rechercher un @pseudo..."
            placeholderTextColor={colors.textDisabled}
            selectionColor={colors.primary}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            className="h-full flex-1 text-body text-content"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
              hitSlop={10}
              onPress={() => setSearch('')}
            >
              <X size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {bannerError ? (
          <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
            <Text className="text-label text-danger-600">{bannerError}</Text>
          </View>
        ) : null}

        {/* Résultats de recherche en direct */}
        {cleanSearch.length >= 2 ? (
          <SearchResultsSection
            hits={searchResults.data ?? []}
            isFetching={searchResults.isFetching}
            cleanSearch={cleanSearch}
            busyKey={busyKey}
            onSendRequest={(uid) => void handleSendFriendRequest(uid)}
            onAcceptRequest={(fid) => void handleFriendDecision(fid, 'accepted')}
            onOpenFriend={(uid) => router.push({ pathname: '/friends/[id]', params: { id: uid } })}
          />
        ) : null}

        {/* Corps principal */}
        {isLoading ? (
          <GearListSkeleton />
        ) : hasError ? (
          <ErrorState
            message={errorMessage(friendsQuery.error ?? pendingQuery.error)}
            onRetry={() => {
              void friendsQuery.refetch();
              void pendingQuery.refetch();
            }}
          />
        ) : isEmptyState ? (
          /* État vide (0 ami & 0 invitation) — fidèle à l'écran 1 Lovart */
          <Card className="mt-1 items-center gap-5 rounded-3xl px-6 py-9">
            <View className="h-32 w-32 items-center justify-center rounded-full bg-forest-50">
              <View className="relative items-center justify-center">
                <Users size={50} color={palette.forest[700]} strokeWidth={1.6} />
                <View className="absolute -right-1 -top-2 h-4 w-4 rounded-full bg-primary" />
                <View className="absolute -bottom-1 -left-1 h-7 w-7 items-center justify-center rounded-full border-2 border-forest-50 bg-surface">
                  <Backpack size={14} color={palette.forest[700]} strokeWidth={2.2} />
                </View>
              </View>
            </View>

            <View className="items-center gap-2">
              <Text accessibilityRole="header" className="text-center text-heading font-extrabold text-content">
                Partez ensemble, portez moins
              </Text>
              <Text className="max-w-xs text-center text-body text-content-muted">
                Ajoutez vos compagnons par leur @pseudo pour répartir le sac commun et vous prêter du matériel.
              </Text>
            </View>

            <View className="w-full pt-1">
              <Button label="Ajouter un ami" icon={Plus} onPress={focusSearch} />
            </View>
          </Card>
        ) : (
          <View className="gap-5">
            {/* Section En attente (X) — masquée si 0 */}
            {pending.totalCount > 0 ? (
              <View className="gap-2.5">
                <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                  En attente ({pending.totalCount})
                </Text>

                <Card className="gap-4 rounded-3xl p-4">
                  {pending.projectInvites.map((inv, idx) => (
                    <ProjectInviteItem
                      key={`proj-${inv.projectId}`}
                      invite={inv}
                      busy={busyKey === `proj-${inv.projectId}`}
                      showDivider={idx < pending.projectInvites.length - 1 || pending.friendRequests.length > 0}
                      onAccept={() => void handleProjectDecision(inv.projectId, 'accepted')}
                      onDecline={() => void handleProjectDecision(inv.projectId, 'declined')}
                    />
                  ))}

                  {pending.friendRequests.map((req, idx) => (
                    <FriendRequestItem
                      key={`req-${req.friendshipId}`}
                      request={req}
                      busy={busyKey === `friend-${req.friendshipId}`}
                      showDivider={idx < pending.friendRequests.length - 1}
                      onAccept={() => void handleFriendDecision(req.friendshipId, 'accepted')}
                      onDecline={() => void handleFriendDecision(req.friendshipId, 'declined')}
                    />
                  ))}
                </Card>
              </View>
            ) : null}

            {/* Section Mes amis (X) */}
            <View className="gap-2.5">
              <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                Mes amis ({friends.length})
              </Text>

              {friends.length === 0 ? (
                <Card className="rounded-3xl p-5">
                  <Text className="text-body text-content-muted">
                    Recherchez le @pseudo d’un compagnon ci-dessus pour l’ajouter à votre réseau.
                  </Text>
                </Card>
              ) : (
                <View className="gap-2.5">
                  {friends.map((friend, idx) => (
                    <FriendRowCard
                      key={friend.userId}
                      friend={friend}
                      avatarTone={AVATAR_TONES[idx % AVATAR_TONES.length]}
                      onPress={() => router.push({ pathname: '/friends/[id]', params: { id: friend.userId } })}
                    />
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function SearchResultsSection({
  hits,
  isFetching,
  cleanSearch,
  busyKey,
  onSendRequest,
  onAcceptRequest,
  onOpenFriend,
}: {
  hits: UserSearchHit[];
  isFetching: boolean;
  cleanSearch: string;
  busyKey: string | null;
  onSendRequest: (userId: string) => void;
  onAcceptRequest: (friendshipId: string) => void;
  onOpenFriend: (userId: string) => void;
}) {
  return (
    <Card className="gap-2.5 rounded-3xl p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-caption font-bold uppercase tracking-wider text-content-muted">
          Recherche « @{cleanSearch} »
        </Text>
        {isFetching ? <ActivityIndicator size="small" color={palette.forest[700]} /> : null}
      </View>

      {hits.length === 0 && !isFetching ? (
        <Text className="py-2 text-body text-content-muted">Aucun randonneur trouvé pour ce @pseudo.</Text>
      ) : (
        hits.map((hit, idx) => {
          const { profile, relation } = hit;
          const name = profile.display_name?.trim() || profile.username;
          const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
          const busy = busyKey === `send-${profile.id}` || (relation.kind === 'pending_received' && busyKey === `friend-${relation.friendshipId}`);

          return (
            <Pressable
              key={profile.id}
              disabled={relation.kind !== 'accepted'}
              onPress={() => onOpenFriend(profile.id)}
              className={`flex-row items-center justify-between gap-3 py-2 ${
                idx < hits.length - 1 ? 'border-b border-border' : ''
              }`}
            >
              <View className="flex-1 flex-row items-center gap-3">
                <View className={`h-10 w-10 items-center justify-center rounded-full ${tone.bg}`}>
                  <Text className={`text-caption font-extrabold ${tone.text}`}>
                    {memberInitials(profile.display_name, profile.username)}
                  </Text>
                </View>
                <View className="flex-1">
                  <Text numberOfLines={1} className="text-label font-bold text-content">
                    {name}
                  </Text>
                  <Text numberOfLines={1} className="text-caption text-content-muted">
                    @{profile.username}
                  </Text>
                </View>
              </View>

              {relation.kind === 'accepted' ? (
                <Badge tone="success" icon={Check} label="Ami" />
              ) : relation.kind === 'pending_sent' ? (
                <Badge tone="warning" icon={Clock} label="En attente" />
              ) : relation.kind === 'pending_received' ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => onAcceptRequest(relation.friendshipId)}
                  className="h-9 items-center justify-center rounded-full bg-forest-700 px-3.5 active:bg-forest-800"
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={palette.mineral[50]} />
                  ) : (
                    <Text className="text-caption font-bold text-mineral-50">Accepter</Text>
                  )}
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Envoyer une demande d'ami à ${name}`}
                  disabled={busy}
                  onPress={() => onSendRequest(profile.id)}
                  className="h-9 flex-row items-center gap-1 rounded-full bg-primary px-3.5 active:bg-primary-pressed"
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={palette.mineral[50]} />
                  ) : (
                    <>
                      <Plus size={13} color={palette.mineral[50]} strokeWidth={2.5} />
                      <Text className="text-caption font-bold text-primary-on">Ajouter</Text>
                    </>
                  )}
                </Pressable>
              )}
            </Pressable>
          );
        })
      )}
    </Card>
  );
}

function ProjectInviteItem({
  invite,
  busy,
  showDivider,
  onAccept,
  onDecline,
}: {
  invite: IncomingProjectInvite;
  busy: boolean;
  showDivider: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const inviterFirst = memberShortName(invite.inviter?.display_name, invite.inviter?.username);

  return (
    <View className={`flex-row items-start gap-3 ${showDivider ? 'border-b border-border pb-4' : ''}`}>
      <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100">
        <Text className="text-label font-extrabold text-sky-700">
          {memberInitials(invite.inviter?.display_name, invite.inviter?.username)}
        </Text>
      </View>

      <View className="flex-1 gap-2">
        <Badge tone="info" label="Sortie" />
        <Text className="text-body font-bold text-content">
          {inviterFirst} vous invite à {invite.projectTitle}
        </Text>

        <View className="flex-row items-center gap-2.5 pt-0.5">
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onAccept}
            className="h-10 flex-1 items-center justify-center rounded-full bg-forest-700 active:bg-forest-800"
          >
            {busy ? (
              <ActivityIndicator size="small" color={palette.mineral[50]} />
            ) : (
              <Text className="text-label font-bold text-mineral-50">Accepter</Text>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onDecline}
            className="h-10 flex-1 items-center justify-center rounded-full border border-border-strong bg-surface active:bg-surface-raised"
          >
            <Text className="text-label font-bold text-content">Refuser</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function FriendRequestItem({
  request,
  busy,
  showDivider,
  onAccept,
  onDecline,
}: {
  request: IncomingFriendRequest;
  busy: boolean;
  showDivider: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const { requester } = request;
  const displayName = requester.display_name?.trim();
  const titleLine = displayName ? `${displayName} · @${requester.username}` : `@${requester.username}`;

  return (
    <View className={`flex-row items-start gap-3 ${showDivider ? 'border-b border-border pb-4' : ''}`}>
      <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100">
        <Text className="text-label font-extrabold text-amber-700">
          {memberInitials(requester.display_name, requester.username)}
        </Text>
      </View>

      <View className="flex-1 gap-2">
        <Badge tone="success" label="Ami" />
        <Text className="text-body font-bold text-content">{titleLine}</Text>

        <View className="flex-row items-center gap-2.5 pt-0.5">
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onAccept}
            className="h-10 flex-1 items-center justify-center rounded-full bg-forest-700 active:bg-forest-800"
          >
            {busy ? (
              <ActivityIndicator size="small" color={palette.mineral[50]} />
            ) : (
              <Text className="text-label font-bold text-mineral-50">Accepter</Text>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onDecline}
            className="h-10 flex-1 items-center justify-center rounded-full border border-border-strong bg-surface active:bg-surface-raised"
          >
            <Text className="text-label font-bold text-content">Refuser</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function FriendRowCard({
  friend,
  avatarTone,
  onPress,
}: {
  friend: FriendSummary;
  avatarTone: { bg: string; text: string };
  onPress: () => void;
}) {
  const shownName = friend.displayName?.trim() || friend.username;
  const lendableLabel =
    friend.lendableCount > 0
      ? `${friend.lendableCount} ${friend.lendableCount > 1 ? 'objets prêtables' : 'objet prêtable'}`
      : null;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${shownName}, @${friend.username}`}
      className="flex-row items-center gap-3.5 rounded-3xl p-4"
    >
      <View className={`h-11 w-11 shrink-0 items-center justify-center rounded-full ${avatarTone.bg}`}>
        <Text className={`text-label font-extrabold ${avatarTone.text}`}>
          {memberInitials(friend.displayName, friend.username)}
        </Text>
      </View>

      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className="text-body font-bold text-content">
          {shownName}
        </Text>
        <Text numberOfLines={1} className="text-caption text-content-muted">
          @{friend.username}
        </Text>
      </View>

      {lendableLabel ? (
        <Badge tone="success" label={lendableLabel} />
      ) : (
        <Badge tone="neutral" label={LEVEL_LABELS[friend.experienceLevel]} />
      )}

      <ChevronRight size={18} color={colors.textDisabled} />
    </Card>
  );
}

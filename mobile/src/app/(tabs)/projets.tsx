import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Calendar,
  Cloud,
  CloudLightning,
  CloudRain,
  Map as MapIcon,
  MapPin,
  Mountain,
  Plus,
  Snowflake,
  Sun,
  Tent,
  User,
  Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { MemberAvatarGroup } from '@/components/projects/MemberAvatarGroup';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { SmoothProgressBar } from '@/components/ui/SmoothProgressBar';
import { ErrorState, GearListSkeleton } from '@/components/ui/StateViews';
import { useDuplicateProject, useProjects, type ProjectSummaryCard } from '@/hooks/useProjects';
import { errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { formatWeight } from '@/lib/numbers';
import { formatAltitude, formatCountdownLabel, formatDurationDays, formatShortDate } from '@/lib/projectDates';
import type { WeatherSummary } from '@/lib/weather';
import { colors, palette } from '@/theme';

type TabBucket = 'upcoming' | 'past';

function WeatherMiniIcon({ kind }: { kind: WeatherSummary['conditionKind'] }) {
  switch (kind) {
    case 'sun':
      return <Sun size={13} color={palette.sky[700]} strokeWidth={2.3} />;
    case 'rain':
      return <CloudRain size={13} color={palette.sky[700]} strokeWidth={2.3} />;
    case 'snow':
      return <Snowflake size={13} color={palette.sky[700]} strokeWidth={2.3} />;
    case 'storm':
      return <CloudLightning size={13} color={palette.sky[700]} strokeWidth={2.3} />;
    default:
      return <Cloud size={13} color={palette.sky[700]} strokeWidth={2.3} />;
  }
}

function buildSubtitle(card: ProjectSummaryCard): string {
  const { project } = card;
  return [
    project.location_name?.trim() || null,
    project.max_altitude_m !== null ? formatAltitude(project.max_altitude_m) : null,
    formatDurationDays(project.start_date, project.end_date),
  ]
    .filter(Boolean)
    .join(' · ');
}

function Header({ onNew }: { onNew: () => void }) {
  return (
    <View className="flex-row items-center justify-between pt-2">
      <Text accessibilityRole="header" className="text-title text-content">
        Mes projets
      </Text>
      <Button
        label="Nouveau"
        icon={Plus}
        size="sm"
        shape="pill"
        accessibilityLabel="Créer un nouveau projet"
        onPress={onNew}
      />
    </View>
  );
}

function EmptyProjectsCard({ tab, onCreate }: { tab: TabBucket; onCreate: () => void }) {
  const isUpcoming = tab === 'upcoming';
  return (
    <Card className="mt-1 items-center gap-5 rounded-3xl px-6 py-8">
      <View className="h-28 w-28 items-center justify-center rounded-full bg-forest-50">
        <View className="relative items-center justify-center">
          <MapIcon size={46} color={palette.forest[700]} strokeWidth={1.7} />
          <View className="absolute -bottom-1 -right-1 h-7 w-7 items-center justify-center rounded-full border-2 border-forest-50 bg-primary">
            <Mountain size={14} color={palette.mineral[50]} strokeWidth={2.3} />
          </View>
        </View>
      </View>

      <View className="items-center gap-2">
        <Text accessibilityRole="header" className="text-center text-heading font-extrabold text-content">
          {isUpcoming ? 'Aucune sortie prévue' : 'Aucune sortie archivée'}
        </Text>
        <Text className="max-w-xs text-center text-body text-content-muted">
          {isUpcoming
            ? 'Créez votre premier projet pour suivre la météo, vérifier votre matériel et répartir le sac commun avec vos amis.'
            : 'Vos randonnées terminées apparaîtront ici afin de conserver l’historique de vos sacs et de les dupliquer en un clic.'}
        </Text>
      </View>

      <View className="w-full pt-1">
        <Button
          label={isUpcoming ? 'Créer mon premier projet' : 'Planifier une sortie'}
          icon={Plus}
          onPress={onCreate}
        />
      </View>
    </Card>
  );
}

function UpcomingProjectCard({ card, onPress }: { card: ProjectSummaryCard; onPress: () => void }) {
  const { project, acceptedMembers, weather, progressLabel, progressRatio, personalEstimatedWeightG } = card;
  const isSolo = acceptedMembers.length <= 1;
  const subtitle = buildSubtitle(card);
  const avatarItems = acceptedMembers.map((m) => ({
    id: m.user_id,
    displayName: m.profile?.display_name,
    username: m.profile?.username,
  }));

  return (
    <Card onPress={onPress} accessibilityLabel={project.title} className="gap-3.5 rounded-3xl p-5">
      {/* Ligne haute : badge compte à rebours + badge météo ou Solo */}
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5 rounded-full border border-forest-100 bg-forest-50 px-3 py-1">
          <Calendar size={13} color={palette.forest[700]} strokeWidth={2.2} />
          <Text className="text-caption font-bold text-forest-700">
            {formatCountdownLabel(project.start_date, project.end_date)}
          </Text>
        </View>

        {weather?.badgeLabel ? (
          <View className="shrink flex-row items-center gap-1.5 rounded-full border border-sky-200 bg-sky-100 px-3 py-1">
            <WeatherMiniIcon kind={weather.conditionKind} />
            <Text numberOfLines={1} className="text-caption font-bold tabular-nums text-sky-700">
              {weather.badgeLabel}
            </Text>
          </View>
        ) : isSolo ? (
          <View className="flex-row items-center gap-1.5 rounded-full border border-forest-100 bg-forest-50 px-3 py-1">
            <User size={12} color={palette.forest[700]} strokeWidth={2.4} />
            <Text className="text-caption font-bold text-forest-700">Solo</Text>
          </View>
        ) : (
          <View className="flex-row items-center gap-1.5 rounded-full border border-forest-100 bg-forest-50 px-3 py-1">
            <Users size={12} color={palette.forest[700]} strokeWidth={2.4} />
            <Text className="text-caption font-bold text-forest-700">Groupe</Text>
          </View>
        )}
      </View>

      {/* Titre + lieu / altitude / durée */}
      <View className="gap-1">
        <Text numberOfLines={1} className="text-heading font-extrabold text-content">
          {project.title}
        </Text>
        {subtitle ? (
          <View className="flex-row items-center gap-1.5">
            <MapPin size={14} color={colors.textMuted} />
            <Text numberOfLines={1} className="flex-1 text-caption tabular-nums text-content-muted">
              {subtitle}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Participants (affiché si sortie en groupe) */}
      {!isSolo ? (
        <View className="flex-row items-center gap-2.5 pt-0.5">
          <MemberAvatarGroup members={avatarItems} />
          <Text className="text-caption font-medium tabular-nums text-content-muted">
            {acceptedMembers.length} participants
          </Text>
        </View>
      ) : null}

      {/* Préparation + poids personnel + barre de progression strictement lisse */}
      <View className="gap-2 border-t border-border pt-3">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-caption font-medium tabular-nums text-content-muted">{progressLabel}</Text>
          <Text className="text-body font-extrabold tabular-nums text-content">
            {formatWeight(personalEstimatedWeightG)}
          </Text>
        </View>
        <SmoothProgressBar progress={progressRatio} tone="forest" heightClass="h-2" />
      </View>
    </Card>
  );
}

function PastProjectCard({
  card,
  duplicating,
  onPress,
  onDuplicate,
}: {
  card: ProjectSummaryCard;
  duplicating: boolean;
  onPress: () => void;
  onDuplicate: () => void;
}) {
  const { project, acceptedMembers, personalEstimatedWeightG } = card;
  const isSolo = acceptedMembers.length <= 1;
  const subtitle = buildSubtitle(card);
  const statusPrefix = project.status === 'cancelled' ? 'Annulé' : 'Terminé';
  const avatarItems = acceptedMembers.map((m) => ({
    id: m.user_id,
    displayName: m.profile?.display_name,
    username: m.profile?.username,
  }));

  return (
    <Card onPress={onPress} accessibilityLabel={project.title} className="gap-3.5 rounded-3xl p-5">
      {/* Ligne haute : badge Terminé · [date] + Solo ou avatars */}
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 py-1">
          <Calendar size={13} color={colors.textMuted} strokeWidth={2.1} />
          <Text className="text-caption font-semibold text-content-muted">
            {statusPrefix} · {formatShortDate(project.end_date)}
          </Text>
        </View>

        {isSolo ? (
          <View className="flex-row items-center gap-1.5 rounded-full border border-forest-100 bg-forest-50 px-3 py-1">
            <User size={12} color={palette.forest[700]} strokeWidth={2.4} />
            <Text className="text-caption font-bold text-forest-700">Solo</Text>
          </View>
        ) : (
          <MemberAvatarGroup members={avatarItems} size="sm" />
        )}
      </View>

      {/* Titre + lieu / altitude / durée */}
      <View className="gap-1">
        <Text numberOfLines={1} className="text-heading font-extrabold text-content">
          {project.title}
        </Text>
        {subtitle ? (
          <View className="flex-row items-center gap-1.5">
            <MapPin size={14} color={colors.textMuted} />
            <Text numberOfLines={1} className="flex-1 text-caption tabular-nums text-content-muted">
              {subtitle}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Poids porté + action Dupliquer -> */}
      <View className="flex-row items-center justify-between gap-3 border-t border-border pt-3">
        <Text className="text-caption text-content-muted">
          Poids porté :{' '}
          <Text className="text-body font-extrabold tabular-nums text-content">
            {formatWeight(personalEstimatedWeightG)}
          </Text>
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dupliquer ${project.title}`}
          disabled={duplicating}
          hitSlop={10}
          onPress={(e) => {
            e.stopPropagation();
            haptic.tap();
            onDuplicate();
          }}
          className="min-h-[34px] flex-row items-center gap-1 rounded-full px-2 active:bg-forest-50"
        >
          {duplicating ? (
            <ActivityIndicator size="small" color={palette.forest[700]} />
          ) : (
            <>
              <Text className="text-label font-extrabold text-forest-700">Dupliquer</Text>
              <ArrowRight size={15} color={palette.forest[700]} strokeWidth={2.4} />
            </>
          )}
        </Pressable>
      </View>
    </Card>
  );
}

export default function ProjetsScreen() {
  const router = useRouter();
  const projects = useProjects();
  const duplicate = useDuplicateProject();

  const [tab, setTab] = useState<TabBucket>('upcoming');
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [dupError, setDupError] = useState<string | null>(null);

  const goNew = () => router.push('/projects/new');

  const handleDuplicate = async (projectId: string) => {
    setDupError(null);
    setDuplicatingId(projectId);
    try {
      const copy = await duplicate.mutateAsync(projectId);
      haptic.success();
      router.push({ pathname: '/projects/[id]', params: { id: copy.id } });
    } catch (e) {
      haptic.warning();
      setDupError(errorMessage(e));
    } finally {
      setDuplicatingId(null);
    }
  };

  if (projects.isPending) {
    return (
      <Screen insetBottom={false} extraBottom={28}>
        <View className="gap-4 pt-2">
          <Header onNew={goNew} />
          <GearListSkeleton />
        </View>
      </Screen>
    );
  }

  if (projects.isError) {
    return (
      <Screen insetBottom={false} extraBottom={28}>
        <ErrorState message={errorMessage(projects.error)} onRetry={() => void projects.refetch()} />
      </Screen>
    );
  }

  const upcomingList = projects.data.upcoming;
  const pastList = projects.data.past;
  const activeList = tab === 'upcoming' ? upcomingList : pastList;
  const showUpcomingFooter = tab === 'upcoming' && upcomingList.length > 0;

  return (
    <Screen insetBottom={false}>
      <FlatList
        data={activeList}
        keyExtractor={(c) => c.project.id}
        contentContainerClassName="gap-3.5 pb-10"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={projects.isRefetching}
            onRefresh={() => void projects.refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View className="gap-4 pb-1 pt-2">
            <Header onNew={goNew} />

            {/* Filtres À venir (X) / Passés (Y) */}
            <View className="flex-row items-center gap-2">
              <Chip
                label="À venir"
                count={upcomingList.length}
                selected={tab === 'upcoming'}
                onPress={() => {
                  setDupError(null);
                  setTab('upcoming');
                }}
              />
              <Chip
                label="Passés"
                count={pastList.length}
                selected={tab === 'past'}
                onPress={() => {
                  setDupError(null);
                  setTab('past');
                }}
              />
            </View>

            {dupError ? (
              <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                <Text className="text-label text-danger-600">{dupError}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={<EmptyProjectsCard tab={tab} onCreate={goNew} />}
        renderItem={({ item }) =>
          tab === 'upcoming' ? (
            <UpcomingProjectCard
              card={item}
              onPress={() => router.push({ pathname: '/projects/[id]', params: { id: item.project.id } })}
            />
          ) : (
            <PastProjectCard
              card={item}
              duplicating={duplicatingId === item.project.id}
              onPress={() => router.push({ pathname: '/projects/[id]', params: { id: item.project.id } })}
              onDuplicate={() => void handleDuplicate(item.project.id)}
            />
          )
        }
        ListFooterComponent={
          showUpcomingFooter ? (
            <View className="mt-2 flex-row items-center gap-3 rounded-2xl border border-forest-100 bg-forest-50 px-4 py-3.5">
              <View className="h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface">
                <Tent size={18} color={palette.forest[700]} />
              </View>
              <Text className="flex-1 text-caption font-medium text-forest-800">
                Planifiez votre prochaine sortie et partagez le poids du sac commun.
              </Text>
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Backpack,
  Check,
  CheckCircle2,
  ChevronLeft,
  Cloud,
  CloudLightning,
  CloudRain,
  Copy,
  Droplets,
  Ellipsis,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Snowflake,
  Sun,
  Thermometer,
  Trash2,
  TriangleAlert,
  UserPlus,
  Users,
  Wind,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ImageBackground,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { MemberAvatarGroup, memberInitials, memberShortName } from '@/components/projects/MemberAvatarGroup';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { SmoothProgressBar, type ProgressTone } from '@/components/ui/SmoothProgressBar';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { TextField } from '@/components/ui/TextField';
import { useCategoryIndex } from '@/hooks/useCategories';
import { usePreferences } from '@/hooks/useProfile';
import {
  useAcceptedFriends,
  useAddProjectItem,
  useAssignProjectItem,
  useDeleteProject,
  useDuplicateProject,
  useInviteProjectMember,
  useProjectDetail,
  useProjectRealtime,
  useRefreshProjectWeather,
  useRemoveProjectItem,
  useToggleProjectItem,
  useUpdateProject,
  useWeatherRules,
  type ProjectDetailData,
} from '@/hooks/useProjects';
import { useUserGear } from '@/hooks/useUserGear';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { effectiveCategoryId, gearName, unitWeightG } from '@/lib/gear';
import { haptic } from '@/lib/haptics';
import { formatGrams, formatWeight, parseOptionalInt } from '@/lib/numbers';
import {
  diffDays,
  formatAltitude,
  formatDateRange,
  formatDurationDays,
  formatWeekdayShortDate,
  isoToFrenchInput,
  parseUserDateInput,
} from '@/lib/projectDates';
import {
  buildPersonalizedWeatherAdvice,
  evaluateTriggeredRules,
  isItemWeatherRecommended,
  shouldAutoFetchWeather,
  summarizeForecasts,
} from '@/lib/weather';
import { resolveWeatherTheme, type WeatherVariant } from '@/lib/weatherTheme';
import { useUserId } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';
import type { ItemScope, ProjectItem } from '@/types/models';

const AVATAR_TONES = [
  { bg: 'bg-forest-50', text: 'text-forest-700' },
  { bg: 'bg-sky-100', text: 'text-sky-700' },
  { bg: 'bg-amber-100', text: 'text-amber-700' },
  { bg: 'bg-safety-100', text: 'text-safety-600' },
] as const;

function WeatherHeroIcon({ variant, isDarkBg }: { variant: WeatherVariant; isDarkBg: boolean }) {
  switch (variant) {
    case 'sunny':
      return <Sun size={42} color={palette.amber[400]} fill={palette.amber[200]} strokeWidth={2} />;
    case 'rain':
      return <CloudRain size={40} color={isDarkBg ? '#BAE6FD' : palette.sky[500]} strokeWidth={2} />;
    case 'snow':
      return <Snowflake size={40} color={palette.sky[500]} strokeWidth={2} />;
    case 'storm':
      return <CloudLightning size={40} color={palette.amber[200]} strokeWidth={2} />;
    default:
      return <Cloud size={40} color={isDarkBg ? '#FFFFFF' : palette.mineral[600]} strokeWidth={2} />;
  }
}

export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useProjectRealtime(id);
  const detail = useProjectDetail(id);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/projets');
  };

  if (detail.isPending) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <LoadingState label="Chargement de la sortie…" />
      </View>
    );
  }

  if (detail.isError) {
    return (
      <View className="flex-1 bg-background px-6" style={{ paddingTop: insets.top }}>
        <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
      </View>
    );
  }

  return (
    <ProjectDetailContent
      data={detail.data}
      isRefetching={detail.isRefetching}
      onRefresh={() => void detail.refetch()}
      onBack={goBack}
    />
  );
}

function ProjectDetailContent({
  data,
  isRefetching,
  onRefresh,
  onBack,
}: {
  data: ProjectDetailData;
  isRefetching: boolean;
  onRefresh: () => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const prefs = usePreferences();
  const rulesQuery = useWeatherRules();
  const friendsQuery = useAcceptedFriends();
  const inviteMember = useInviteProjectMember();
  const { index: categoryIndex } = useCategoryIndex();

  const toggleItem = useToggleProjectItem();
  const removeItem = useRemoveProjectItem();
  const assignItem = useAssignProjectItem();
  const addItem = useAddProjectItem();
  const refreshWeather = useRefreshProjectWeather();
  const updateProject = useUpdateProject();
  const duplicateProject = useDuplicateProject();
  const deleteProject = useDeleteProject();

  const [weatherFeedback, setWeatherFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [assignModalItem, setAssignModalItem] = useState<ProjectItem | null>(null);
  const [addModalScope, setAddModalScope] = useState<ItemScope | null>(null);

  const { project, members, acceptedMembers, items, assignments, forecasts, loads, isOrganizer, isOwner } = data;
  const coldOffsetC = prefs.data?.cold_sensitivity_offset_c ?? 0;
  const myDefaultCarryG = prefs.data?.default_max_carry_weight_g ?? 12_000;

  const weatherSummary = useMemo(() => summarizeForecasts(forecasts), [forecasts]);
  const weatherTheme = useMemo(
    () => resolveWeatherTheme(weatherSummary?.dominantWeatherCode),
    [weatherSummary?.dominantWeatherCode],
  );
  const triggeredRules = useMemo(
    () => evaluateTriggeredRules(weatherSummary, rulesQuery.data ?? [], coldOffsetC),
    [weatherSummary, rulesQuery.data, coldOffsetC],
  );
  const weatherAdvice = useMemo(
    () => buildPersonalizedWeatherAdvice(weatherSummary, triggeredRules, coldOffsetC, project.max_altitude_m),
    [weatherSummary, triggeredRules, coldOffsetC, project.max_altitude_m],
  );

  // Cache intelligent (TTL 3 h) : déclenche au plus une fois par ouverture de fiche si vide ou périmé.
  const autoFetchedProjectRef = useRef<string | null>(null);
  const autoWeatherEligible = shouldAutoFetchWeather(project, forecasts.length);
  const { mutate: triggerWeatherRefresh } = refreshWeather;

  useEffect(() => {
    if (!autoWeatherEligible) return;
    if (autoFetchedProjectRef.current === project.id) return;
    autoFetchedProjectRef.current = project.id;
    triggerWeatherRefresh(project.id);
  }, [autoWeatherEligible, project.id, triggerWeatherRefresh]);

  // Règles météo déclenchées dont la catégorie n'est pas encore couverte dans le projet.
  const missingRuleSuggestions = useMemo(() => {
    if (triggeredRules.length === 0) return [];
    const coveredCategories = new Set(items.map((i) => i.category_id).filter((c): c is number => c !== null));
    const coveredRules = new Set(items.map((i) => i.suggested_by_rule_id).filter((r): r is number => r !== null));
    return triggeredRules
      .filter((r) => !coveredCategories.has(r.category_id) && !coveredRules.has(r.id))
      .slice(0, 3);
  }, [triggeredRules, items]);

  const myPersonalItems = useMemo(
    () => items.filter((i) => i.scope === 'personal' && i.personal_for === userId),
    [items, userId],
  );
  const sharedItems = useMemo(() => items.filter((i) => i.scope === 'shared'), [items]);

  const sharedTotalG = useMemo(
    () => sharedItems.reduce((sum, i) => sum + i.unit_weight_g * i.quantity, 0),
    [sharedItems],
  );
  const personalPackedCount = useMemo(
    () => myPersonalItems.filter((i) => i.status === 'packed').length,
    [myPersonalItems],
  );

  const memberById = useMemo(
    () => new Map(acceptedMembers.map((m) => [m.user_id, m])),
    [acceptedMembers],
  );

  const loadRows = useMemo(() => {
    const loadByUser = new Map(
      loads.filter((l): l is typeof l & { user_id: string } => l.user_id !== null).map((l) => [l.user_id, l]),
    );
    return acceptedMembers.map((m, idx) => {
      const row = loadByUser.get(m.user_id);
      const personalG = Number(row?.personal_weight_g ?? 0);
      const sharedG = Number(row?.shared_weight_g ?? 0);
      const totalG = Number(row?.total_weight_g ?? personalG + sharedG);
      const maxG =
        row?.max_carry_weight_g ??
        m.max_carry_weight_g ??
        (m.user_id === userId ? myDefaultCarryG : 12_000);
      const ratio = maxG > 0 ? totalG / maxG : 0;
      const tone: ProgressTone = ratio > 1 ? 'danger' : ratio >= 0.85 ? 'amber' : 'forest';
      return {
        member: m,
        avatarTone: AVATAR_TONES[idx % AVATAR_TONES.length],
        personalG,
        sharedG,
        totalG,
        maxG,
        ratio,
        tone,
      };
    });
  }, [acceptedMembers, loads, userId, myDefaultCarryG]);

  const myLoadRow = useMemo(() => loadRows.find((r) => r.member.user_id === userId) ?? null, [loadRows, userId]);
  const otherLoadRows = useMemo(() => loadRows.filter((r) => r.member.user_id !== userId), [loadRows, userId]);

  const avatarGroupItems = useMemo(
    () =>
      acceptedMembers.map((m) => ({
        id: m.user_id,
        displayName: m.profile?.display_name,
        username: m.profile?.username,
      })),
    [acceptedMembers],
  );

  const invitableFriends = useMemo(() => {
    const existingIds = new Set(members.map((m) => m.user_id));
    return (friendsQuery.data ?? []).filter((f) => !existingIds.has(f.id));
  }, [friendsQuery.data, members]);

  const heroMetaLine = [
    formatDateRange(project.start_date, project.end_date),
    project.location_name?.trim() || null,
    project.max_altitude_m !== null ? formatAltitude(project.max_altitude_m) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const weatherDateLabel = formatWeekdayShortDate(weatherSummary?.forecastDate ?? project.start_date);
  const isDarkWeather = weatherTheme.isDarkBg;
  const heroTextStyle = { color: isDarkWeather ? '#FFFFFF' : '#131D17' } as const;
  const subHeroTextStyle = { color: isDarkWeather ? 'rgba(255,255,255,0.86)' : palette.mineral[600] } as const;

  const handleToggleItem = async (item: ProjectItem) => {
    haptic.select();
    setActionError(null);
    const nextStatus = item.status === 'packed' ? 'planned' : 'packed';
    try {
      await toggleItem.mutateAsync({ projectId: project.id, itemId: item.id, nextStatus });
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    haptic.tap();
    setActionError(null);
    try {
      await removeItem.mutateAsync({ projectId: project.id, itemId });
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const handleQuickAddRule = async (ruleId: number, categoryId: number, scopeHint: ItemScope) => {
    haptic.tap();
    setActionError(null);
    const catName = categoryIndex.byId.get(categoryId)?.name ?? 'Équipement météo';
    try {
      await addItem.mutateAsync({
        projectId: project.id,
        scope: scopeHint,
        name: catName,
        categoryId,
        suggestedByRuleId: ruleId,
        unitWeightG: 0,
        quantity: 1,
      });
      haptic.success();
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const handleRefreshWeather = async () => {
    haptic.tap();
    setWeatherFeedback(null);
    try {
      const res = await refreshWeather.mutateAsync(project.id);
      setWeatherFeedback(res.message);
    } catch (e) {
      setWeatherFeedback(errorMessage(e));
    }
  };

  const handleAssignCarrier = async (carriedBy: string | null) => {
    if (!assignModalItem) return;
    haptic.select();
    setActionError(null);
    const targetItem = assignModalItem;
    setAssignModalItem(null);
    try {
      await assignItem.mutateAsync({
        projectId: project.id,
        itemId: targetItem.id,
        carriedBy,
        quantity: targetItem.quantity,
      });
      haptic.success();
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const handleInviteFriend = async (friendId: string) => {
    haptic.tap();
    setActionError(null);
    try {
      await inviteMember.mutateAsync({ projectId: project.id, friendId });
      haptic.success();
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const handleToggleProjectCompleted = async () => {
    setMenuOpen(false);
    setActionError(null);
    const nextStatus = project.status === 'completed' ? 'planned' : 'completed';
    try {
      await updateProject.mutateAsync({ projectId: project.id, patch: { status: nextStatus } });
      haptic.success();
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const handleDuplicate = async () => {
    setMenuOpen(false);
    setActionError(null);
    try {
      const copy = await duplicateProject.mutateAsync(project.id);
      haptic.success();
      router.replace({ pathname: '/projects/[id]', params: { id: copy.id } });
    } catch (e) {
      haptic.warning();
      setActionError(errorMessage(e));
    }
  };

  const isCompleted = project.status === 'completed' || project.status === 'cancelled';

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* Barre haute fixe : bouton < · titre discret · bouton menu ... */}
      <View className="w-full max-w-[460px] flex-row items-center justify-between gap-3 self-center px-6 pb-2 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour aux projets"
          onPress={() => {
            haptic.tap();
            onBack();
          }}
          className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised"
        >
          <ChevronLeft size={20} color={colors.text} />
        </Pressable>

        <Text numberOfLines={1} className="flex-1 text-center text-body font-bold text-content">
          {project.title}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Options du projet"
          onPress={() => {
            haptic.tap();
            setMenuOpen(true);
          }}
          className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised"
        >
          <Ellipsis size={20} color={colors.text} />
        </Pressable>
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
          paddingTop: 4,
          paddingBottom: Math.max(insets.bottom, 16) + 96,
        }}
      >
        <View className="w-full max-w-[440px] gap-5 self-center">
          {/* En-tête éditorial Lovart : Titre — durée · Dates · Lieu · Altitude + Avatars & Inviter */}
          <View className="gap-3">
            <View className="gap-1">
              {isCompleted ? (
                <View className="pb-1">
                  <Badge tone="neutral" label={project.status === 'cancelled' ? 'Sortie annulée' : 'Sortie terminée'} />
                </View>
              ) : null}
              <Text accessibilityRole="header" className="text-[24px] font-extrabold leading-[30px] text-content">
                {project.title} — {formatDurationDays(project.start_date, project.end_date)}
              </Text>
              <Text className="text-body tabular-nums text-content-muted">{heroMetaLine}</Text>
            </View>

            <View className="flex-row items-center justify-between gap-3">
              <MemberAvatarGroup members={avatarGroupItems} />

              {isOrganizer ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Inviter des participants"
                  onPress={() => {
                    haptic.tap();
                    setInviteOpen(true);
                  }}
                  className="h-9 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 active:bg-surface-raised"
                >
                  <UserPlus size={14} color={palette.sky[700]} strokeWidth={2.3} />
                  <Text className="text-caption font-bold text-sky-700">Inviter</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {actionError ? (
            <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
              <Text className="text-label text-danger-600">{actionError}</Text>
            </View>
          ) : null}

          {/* 1. CARTE MÉTÉO IMMERSIVE (ImageBackground alpin + contraste dynamique clair/sombre) */}
          <View
            className="overflow-hidden rounded-3xl border border-border"
            style={{
              shadowColor: palette.mineral[900],
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.08,
              shadowRadius: 12,
              elevation: 3,
            }}
          >
            <ImageBackground source={weatherTheme.source} resizeMode="cover" className="w-full">
              <View className={`gap-5 p-4 ${isDarkWeather ? 'bg-black/30' : 'bg-white/25'}`}>
                {/* Ligne haute : pilule blanche translucide « Météo prévue · [Date] » + bouton Actualiser */}
                <View className="flex-row items-center justify-between gap-2">
                  <View className="rounded-full bg-white/85 px-3.5 py-1.5">
                    <Text className="text-caption font-bold text-content">
                      {weatherSummary ? (
                        <>
                          Météo prévue · <Text className="font-semibold text-content-muted">{weatherDateLabel}</Text>
                        </>
                      ) : (
                        <>
                          Météo · <Text className="font-semibold text-content-muted">{weatherDateLabel}</Text>
                        </>
                      )}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Actualiser les prévisions météo"
                    disabled={refreshWeather.isPending}
                    hitSlop={8}
                    onPress={() => void handleRefreshWeather()}
                    className="h-8 w-8 items-center justify-center rounded-full bg-white/85 active:bg-white"
                  >
                    {refreshWeather.isPending ? (
                      <ActivityIndicator size="small" color={palette.forest[700]} />
                    ) : (
                      <RefreshCw size={14} color={palette.forest[700]} strokeWidth={2.4} />
                    )}
                  </Pressable>
                </View>

                {/* Centre : icône météo + min°C / max°C en grand + vent & pluie */}
                <View className="items-center gap-3 py-1">
                  <View className="flex-row items-center justify-center gap-3.5">
                    <WeatherHeroIcon variant={weatherTheme.variant} isDarkBg={isDarkWeather} />

                    <View className="items-center">
                      {!weatherSummary && refreshWeather.isPending ? (
                        <View className="flex-row items-center gap-2 py-2">
                          <ActivityIndicator size="small" color={isDarkWeather ? '#FFFFFF' : palette.forest[700]} />
                          <Text className="text-body font-bold" style={heroTextStyle}>
                            Récupération météo...
                          </Text>
                        </View>
                      ) : (
                        <>
                          <Text
                            className="text-[36px] font-extrabold leading-[42px] tabular-nums"
                            style={heroTextStyle}
                          >
                            {weatherSummary && weatherSummary.minTempC !== null
                              ? `${Math.round(weatherSummary.minTempC)}°C`
                              : '--°C'}
                            {' / '}
                            {weatherSummary && weatherSummary.maxTempC !== null
                              ? `${Math.round(weatherSummary.maxTempC)}°C`
                              : '--°C'}
                          </Text>
                          <View className="w-full flex-row justify-around px-2">
                            <Text className="text-caption font-semibold" style={subHeroTextStyle}>
                              min
                            </Text>
                            <Text className="text-caption font-semibold" style={subHeroTextStyle}>
                              max
                            </Text>
                          </View>
                        </>
                      )}
                    </View>
                  </View>

                  {/* Pilules vent (km/h) & probabilité de pluie (%) */}
                  <View className="flex-row items-center justify-center gap-2.5">
                    <View
                      className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
                        isDarkWeather ? 'border border-white/25 bg-black/35' : 'bg-white/85'
                      }`}
                    >
                      <Wind size={14} color={isDarkWeather ? '#FFFFFF' : palette.forest[700]} strokeWidth={2.2} />
                      <Text className="text-caption font-bold tabular-nums" style={heroTextStyle}>
                        {weatherSummary?.maxWindKmh !== null && weatherSummary?.maxWindKmh !== undefined
                          ? `${Math.round(weatherSummary.maxWindKmh)} km/h`
                          : '— km/h'}
                      </Text>
                    </View>

                    <View
                      className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
                        isDarkWeather ? 'border border-white/25 bg-black/35' : 'bg-white/85'
                      }`}
                    >
                      <Droplets size={14} color={isDarkWeather ? '#BAE6FD' : palette.sky[500]} strokeWidth={2.2} />
                      <Text className="text-caption font-bold tabular-nums" style={heroTextStyle}>
                        {weatherSummary?.maxPrecipProb !== null && weatherSummary?.maxPrecipProb !== undefined
                          ? `${weatherSummary.maxPrecipProb} %`
                          : '— %'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Bas de carte : pilule blanche flottante (bg-white/95 rounded-2xl p-3) */}
                <View className="flex-row items-center gap-3 rounded-2xl bg-white/95 p-3">
                  <View className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100">
                    <Thermometer size={18} color={palette.sky[500]} strokeWidth={2.3} />
                  </View>
                  <Text className="flex-1 text-caption font-semibold leading-[18px] text-content">
                    {weatherAdvice}
                  </Text>
                </View>
              </View>
            </ImageBackground>
          </View>

          {weatherFeedback ? (
            <Text className="-mt-2 px-1 text-caption text-content-muted">{weatherFeedback}</Text>
          ) : null}

          {/* 2. SECTION CHECKLIST RECOMMANDÉE / PERSONNELLE */}
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between px-1">
              <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                Checklist recommandée
              </Text>
              <Text className="text-label font-extrabold tabular-nums text-forest-700">
                {personalPackedCount}/{myPersonalItems.length} prêts
              </Text>
            </View>

            {missingRuleSuggestions.length > 0 ? (
              <View className="flex-row flex-wrap gap-2 pb-0.5">
                {missingRuleSuggestions.map((r) => {
                  const catLabel = categoryIndex.byId.get(r.category_id)?.name ?? r.name;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="button"
                      onPress={() => void handleQuickAddRule(r.id, r.category_id, r.scope_hint)}
                      className="flex-row items-center gap-1.5 rounded-full border border-amber-200 bg-amber-100 px-3 py-1.5 active:opacity-80"
                    >
                      <Plus size={12} color={palette.amber[700]} strokeWidth={2.5} />
                      <Text className="text-caption font-bold text-amber-700">Suggéré : {catLabel}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Card className="gap-1 rounded-3xl p-4">
              {myPersonalItems.length === 0 ? (
                <Text className="py-2 text-body text-content-muted">
                  Piochez dans votre casier pour préparer votre équipement personnel et suivre les recommandations météo.
                </Text>
              ) : (
                myPersonalItems.map((item, idx) => {
                  const packed = item.status === 'packed';
                  const weatherTagged = isItemWeatherRecommended(item, triggeredRules, categoryIndex);
                  return (
                    <View
                      key={item.id}
                      className={`flex-row items-center gap-3 py-3 ${
                        idx < myPersonalItems.length - 1 ? 'border-b border-border' : ''
                      }`}
                    >
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: packed }}
                        accessibilityLabel={`Marquer ${item.name} comme ${packed ? 'non prêt' : 'prêt'}`}
                        hitSlop={8}
                        onPress={() => void handleToggleItem(item)}
                        className={`h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                          packed ? 'border-forest-700 bg-forest-700' : 'border-border-strong bg-surface'
                        }`}
                      >
                        {packed ? <Check size={14} color={palette.mineral[50]} strokeWidth={2.8} /> : null}
                      </Pressable>

                      <View className="flex-1 gap-1">
                        <Text
                          numberOfLines={1}
                          className={`text-body font-semibold ${
                            packed ? 'text-content-muted line-through' : 'text-content'
                          }`}
                        >
                          {item.name}
                          {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                        </Text>
                        {weatherTagged ? (
                          <Badge tone="warning" icon={TriangleAlert} label="Recommandé météo" />
                        ) : null}
                      </View>

                      <View className="shrink-0 flex-row items-center gap-2">
                        <Text className="text-body font-bold tabular-nums text-content">
                          {formatGrams(item.unit_weight_g * item.quantity)}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Retirer ${item.name}`}
                          hitSlop={8}
                          onPress={() => void handleRemoveItem(item.id)}
                        >
                          <X size={15} color={colors.textDisabled} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </View>

          {/* 3. CARTE CHARGE DU GROUPE (project_member_loads — barres strictement lisses) */}
          <Card className="gap-4 rounded-3xl p-5">
            <View className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-2xl border border-forest-100 bg-forest-50">
                <Scale size={20} color={palette.forest[700]} />
              </View>
              <View className="flex-1">
                <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                  Charge du groupe
                </Text>
                <Text className="text-caption text-content-muted">Poids personnel + part du sac commun</Text>
              </View>
            </View>

            {/* Bloc mis en avant : Mon sac (perso Vert Forêt + part commune Orange Balise) */}
            {myLoadRow ? (
              <View className="gap-2.5 pt-1">
                <Text className="text-body tabular-nums text-content">
                  Mon sac :{' '}
                  <Text className="text-heading font-extrabold text-content">{formatWeight(myLoadRow.totalG)}</Text>
                  <Text className="text-body text-content-muted">
                    {' '}
                    / {String(Math.round((myLoadRow.maxG / 1000) * 10) / 10).replace('.', ',')} kg max
                  </Text>
                </Text>

                {/* Jauge lisse segmentée (aucun curseur rond) */}
                <View className="h-2.5 w-full flex-row overflow-hidden rounded-full bg-mineral-200">
                  {myLoadRow.personalG > 0 ? (
                    <View
                      className="h-full bg-forest-700"
                      style={{
                        width: `${Math.min(100, Math.round((myLoadRow.personalG / Math.max(myLoadRow.maxG, myLoadRow.totalG, 1)) * 100))}%`,
                      }}
                    />
                  ) : null}
                  {myLoadRow.sharedG > 0 ? (
                    <View
                      className="h-full bg-safety-500"
                      style={{
                        width: `${Math.min(100, Math.round((myLoadRow.sharedG / Math.max(myLoadRow.maxG, myLoadRow.totalG, 1)) * 100))}%`,
                      }}
                    />
                  ) : null}
                </View>

                <View className="flex-row items-center gap-5">
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2.5 w-2.5 rounded-full bg-forest-700" />
                    <Text className="text-caption text-content-muted">Matériel perso</Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2.5 w-2.5 rounded-full bg-safety-500" />
                    <Text className="text-caption text-content-muted">Sac commun</Text>
                  </View>
                </View>
              </View>
            ) : null}

            {/* Autres participants du groupe */}
            {otherLoadRows.length > 0 ? (
              <View className="gap-3.5 border-t border-border pt-3.5">
                {otherLoadRows.map(({ member, avatarTone, totalG, maxG, ratio, tone }) => {
                  const name = memberShortName(member.profile?.display_name, member.profile?.username);
                  const maxKg = Math.round((maxG / 1000) * 10) / 10;
                  return (
                    <View key={member.user_id} className="flex-row items-center gap-3">
                      <View className={`h-10 w-10 shrink-0 items-center justify-center rounded-full ${avatarTone.bg}`}>
                        <Text className={`text-caption font-extrabold ${avatarTone.text}`}>
                          {memberInitials(member.profile?.display_name, member.profile?.username)}
                        </Text>
                      </View>

                      <View className="flex-1 gap-1.5">
                        <View className="flex-row items-center justify-between gap-2">
                          <Text className="text-label font-bold text-content">{name}</Text>
                          <Text className="text-caption tabular-nums text-content-muted">
                            <Text className="text-label font-extrabold text-content">{formatWeight(totalG)}</Text>
                            {' / '}
                            {String(maxKg).replace('.', ',')} kg
                          </Text>
                        </View>
                        <SmoothProgressBar progress={ratio} tone={tone} heightClass="h-2" />
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Card>

          {/* 4. CARTE SAC COMMUN */}
          <Card className="gap-4 rounded-3xl p-5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                  Sac commun{' '}
                  <Text className="text-caption font-medium tabular-nums text-content-muted">
                    ({sharedItems.length} {sharedItems.length > 1 ? 'objets' : 'objet'} · {formatWeight(sharedTotalG)})
                  </Text>
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ajouter un objet au sac commun"
                onPress={() => {
                  haptic.tap();
                  setAddModalScope('shared');
                }}
                className="h-9 flex-row items-center gap-1 rounded-full bg-forest-700 px-3.5 active:bg-forest-800"
              >
                <Plus size={14} color={palette.mineral[50]} strokeWidth={2.5} />
                <Text className="text-caption font-bold text-mineral-50">Ajouter</Text>
              </Pressable>
            </View>

            {sharedItems.length === 0 ? (
              <Text className="py-1 text-body text-content-muted">
                Aucun équipement partagé pour l’instant (tente, réchaud, popote, rations…).
              </Text>
            ) : (
              <View className="gap-1">
                {sharedItems.map((item, idx) => {
                  const packed = item.status === 'packed';
                  const itemAssignments = assignments.filter((a) => a.item_id === item.id);
                  const firstCarrierId = itemAssignments[0]?.carried_by ?? null;
                  const carrierMember = firstCarrierId ? memberById.get(firstCarrierId) : undefined;
                  const carrierName = firstCarrierId
                    ? firstCarrierId === userId
                      ? 'Moi'
                      : memberShortName(carrierMember?.profile?.display_name, carrierMember?.profile?.username)
                    : null;
                  const rootSlug = categoryIndex.byId.get(rootCategoryId(item.category_id, categoryIndex) ?? -1)?.slug;
                  const canDelete = isOrganizer || item.added_by === userId;

                  return (
                    <View
                      key={item.id}
                      className={`flex-row items-center gap-3 py-3 ${
                        idx < sharedItems.length - 1 ? 'border-b border-border' : ''
                      }`}
                    >
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: packed }}
                        accessibilityLabel={`Marquer ${item.name} comme ${packed ? 'non prêt' : 'prêt'}`}
                        onPress={() => void handleToggleItem(item)}
                        className="relative"
                      >
                        <CategoryAvatar slug={rootSlug} />
                        {packed ? (
                          <View className="absolute -bottom-1 -right-1 h-5 w-5 items-center justify-center rounded-full border-2 border-surface bg-forest-700">
                            <Check size={11} color={palette.mineral[50]} strokeWidth={3} />
                          </View>
                        ) : null}
                      </Pressable>

                      <View className="flex-1 gap-0.5">
                        <Text
                          numberOfLines={1}
                          className={`text-label font-bold ${packed ? 'text-content-muted line-through' : 'text-content'}`}
                        >
                          {item.name}
                          {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                        </Text>
                        <Text numberOfLines={1} className="text-caption text-content-muted">
                          {carrierName ? `porté par ${carrierName}` : 'non attribué'}
                        </Text>
                      </View>

                      <Text className="shrink-0 text-label font-extrabold tabular-nums text-content">
                        {formatGrams(item.unit_weight_g * item.quantity)}
                      </Text>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Attribuer ${item.name}`}
                        hitSlop={6}
                        onPress={() => {
                          haptic.tap();
                          setAssignModalItem(item);
                        }}
                      >
                        {carrierName ? (
                          <Badge
                            tone={firstCarrierId === userId ? 'success' : 'info'}
                            label={`Porté par ${carrierName}`}
                          />
                        ) : (
                          <Badge tone="warning" label="À attribuer" />
                        )}
                      </Pressable>

                      {canDelete ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Retirer ${item.name}`}
                          hitSlop={8}
                          onPress={() => void handleRemoveItem(item.id)}
                        >
                          <X size={14} color={colors.textDisabled} />
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </Card>
        </View>
      </ScrollView>

      {/* Barre basse fixe : bouton pilule Orange Balise */}
      <View
        className="absolute bottom-0 left-0 right-0 border-t border-border bg-background/95 px-6 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 14) }}
      >
        <View className="w-full max-w-[440px] self-center">
          <Button
            label="Ajouter un équipement au projet"
            icon={Plus}
            onPress={() => setAddModalScope('personal')}
          />
        </View>
      </View>

      {/* Modale d'invitation d'amis (+ Inviter) */}
      <Dialog
        visible={inviteOpen}
        title="Inviter sur cette sortie"
        icon={UserPlus}
        confirmLabel={invitableFriends.length > 0 ? 'Fermer' : 'Gérer mes amis'}
        cancelLabel={invitableFriends.length > 0 ? null : 'Fermer'}
        onConfirm={() => {
          setInviteOpen(false);
          if (invitableFriends.length === 0) {
            router.push('/amis');
          }
        }}
        onCancel={() => setInviteOpen(false)}
      >
        {invitableFriends.length > 0 ? (
          <View className="gap-2">
            {invitableFriends.map((f) => {
              const name = f.display_name?.trim() || f.username;
              return (
                <View
                  key={f.id}
                  className="flex-row items-center justify-between gap-3 rounded-2xl border border-border bg-surface-raised px-3.5 py-2.5"
                >
                  <View className="flex-1 flex-row items-center gap-2.5">
                    <View className="h-9 w-9 items-center justify-center rounded-full bg-forest-50">
                      <Text className="text-caption font-extrabold text-forest-700">
                        {memberInitials(f.display_name, f.username)}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text numberOfLines={1} className="text-label font-bold text-content">
                        {name}
                      </Text>
                      <Text numberOfLines={1} className="text-caption text-content-muted">
                        @{f.username}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    disabled={inviteMember.isPending}
                    onPress={() => void handleInviteFriend(f.id)}
                    className="h-9 items-center justify-center rounded-full bg-forest-700 px-3.5 active:bg-forest-800"
                  >
                    <Text className="text-caption font-bold text-mineral-50">Inviter</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : (
          <Text className="text-body text-content-muted">
            Tous vos amis actuels participent déjà à cette sortie (ou aucune relation d’amitié n’est encore active dans
            l’onglet Amis).
          </Text>
        )}
      </Dialog>

      {/* Modale d'attribution d'un objet du sac commun */}
      <Dialog
        visible={assignModalItem !== null}
        title={assignModalItem ? `Qui porte « ${assignModalItem.name} » ?` : 'Attribuer'}
        icon={Users}
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setAssignModalItem(null)}
        onCancel={() => setAssignModalItem(null)}
      >
        {assignModalItem ? (
          <View className="gap-2">
            {loadRows.map(({ member, avatarTone, totalG }) => {
              const isCurrentCarrier = assignments.some(
                (a) => a.item_id === assignModalItem.id && a.carried_by === member.user_id,
              );
              const canPick = isOrganizer || member.user_id === userId;
              const name = memberShortName(member.profile?.display_name, member.profile?.username);

              return (
                <Pressable
                  key={member.user_id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isCurrentCarrier, disabled: !canPick }}
                  disabled={!canPick}
                  onPress={() => void handleAssignCarrier(member.user_id)}
                  className={`min-h-[52px] flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 ${
                    isCurrentCarrier
                      ? 'border-forest-700 bg-forest-50'
                      : 'border-border bg-surface active:bg-surface-raised'
                  } ${!canPick ? 'opacity-50' : ''}`}
                >
                  <View className="flex-row items-center gap-2.5">
                    <View className={`h-8 w-8 items-center justify-center rounded-full ${avatarTone.bg}`}>
                      <Text className={`text-caption font-extrabold ${avatarTone.text}`}>
                        {memberInitials(member.profile?.display_name, member.profile?.username)}
                      </Text>
                    </View>
                    <View>
                      <Text className="text-label font-bold text-content">
                        {name}
                        {member.user_id === userId ? ' (Moi)' : ''}
                      </Text>
                      <Text className="text-caption tabular-nums text-content-muted">
                        Charge actuelle : {formatWeight(totalG)}
                      </Text>
                    </View>
                  </View>
                  {isCurrentCarrier ? (
                    <View className="h-6 w-6 items-center justify-center rounded-full bg-forest-700">
                      <Check size={14} color={palette.mineral[50]} strokeWidth={2.8} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}

            <Pressable
              accessibilityRole="button"
              onPress={() => void handleAssignCarrier(null)}
              className="mt-1 min-h-[46px] items-center justify-center rounded-2xl border border-amber-200 bg-amber-100 px-4"
            >
              <Text className="text-label font-bold text-amber-700">Laisser « À attribuer »</Text>
            </Pressable>
          </View>
        ) : null}
      </Dialog>

      {/* Menu d'options du projet (...) */}
      <Dialog
        visible={menuOpen}
        title="Options de la sortie"
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setMenuOpen(false)}
        onCancel={() => setMenuOpen(false)}
      >
        <View className="gap-2.5">
          {isOrganizer ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                setEditOpen(true);
              }}
              className="min-h-[50px] flex-row items-center gap-3 rounded-2xl border border-border bg-surface-raised px-4 active:bg-mineral-200"
            >
              <Pencil size={18} color={palette.forest[700]} />
              <Text className="text-label font-bold text-content">Modifier les informations</Text>
            </Pressable>
          ) : null}

          {isOrganizer ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleToggleProjectCompleted()}
              className="min-h-[50px] flex-row items-center gap-3 rounded-2xl border border-border bg-surface-raised px-4 active:bg-mineral-200"
            >
              {project.status === 'completed' ? (
                <>
                  <RotateCcw size={18} color={palette.forest[700]} />
                  <Text className="text-label font-bold text-content">Réactiver dans « À venir »</Text>
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} color={palette.forest[700]} />
                  <Text className="text-label font-bold text-content">Marquer la sortie comme terminée</Text>
                </>
              )}
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleDuplicate()}
            className="min-h-[50px] flex-row items-center gap-3 rounded-2xl border border-border bg-surface-raised px-4 active:bg-mineral-200"
          >
            <Copy size={18} color={palette.forest[700]} />
            <Text className="text-label font-bold text-content">Dupliquer ce projet</Text>
          </Pressable>

          {isOwner ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                deleteProject.reset();
                setConfirmDeleteOpen(true);
              }}
              className="min-h-[50px] flex-row items-center gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-4 active:bg-danger-100"
            >
              <Trash2 size={18} color={palette.danger[500]} />
              <Text className="text-label font-bold text-danger-500">Supprimer le projet</Text>
            </Pressable>
          ) : null}
        </View>
      </Dialog>

      {/* Modale d'édition rapide des infos du projet */}
      {editOpen ? <EditProjectModal data={data} onClose={() => setEditOpen(false)} /> : null}

      {/* Confirmation destructive de suppression */}
      <Dialog
        visible={confirmDeleteOpen}
        title="Supprimer ce projet ?"
        destructive
        confirmLabel="Oui, supprimer"
        loading={deleteProject.isPending}
        error={deleteProject.isError ? errorMessage(deleteProject.error) : null}
        onConfirm={() => {
          deleteProject.mutate(project.id, {
            onSuccess: () => {
              setConfirmDeleteOpen(false);
              haptic.success();
              router.replace('/projets');
            },
          });
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      >
        <Text className="text-body text-content-muted">
          La sortie « {project.title} » ainsi que sa liste d’équipements seront supprimées. Votre casier personnel reste
          intact.
        </Text>
      </Dialog>

      {/* Modale d'ajout d'équipement (depuis le casier ou libre, Personnel ou Sac commun) */}
      {addModalScope !== null ? (
        <AddProjectItemSheet
          projectId={project.id}
          initialScope={addModalScope}
          existingGearIds={new Set(items.map((i) => i.user_gear_id).filter((g): g is string => g !== null))}
          soloUserId={acceptedMembers.length === 1 ? userId : null}
          onClose={() => setAddModalScope(null)}
        />
      ) : null}
    </View>
  );
}

function EditProjectModal({ data, onClose }: { data: ProjectDetailData; onClose: () => void }) {
  const { project } = data;
  const updateProject = useUpdateProject();

  const [title, setTitle] = useState(project.title);
  const [locationName, setLocationName] = useState(project.location_name ?? '');
  const [altitude, setAltitude] = useState(project.max_altitude_m !== null ? String(project.max_altitude_m) : '');
  const [startDate, setStartDate] = useState(isoToFrenchInput(project.start_date));
  const [endDate, setEndDate] = useState(isoToFrenchInput(project.end_date));
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      setErr('Au moins 2 caractères pour le titre.');
      return;
    }
    const alt = parseOptionalInt(altitude, 0, 9000, 'Altitude');
    if (alt.error) {
      setErr(alt.error);
      return;
    }
    const s = parseUserDateInput(startDate, 'Date de début');
    const e = parseUserDateInput(endDate, 'Date de fin');
    if (s.error || e.error || !s.iso || !e.iso) {
      setErr(s.error ?? e.error);
      return;
    }
    if (diffDays(s.iso, e.iso) < 0) {
      setErr('La date de fin doit être postérieure ou égale au début.');
      return;
    }

    setErr(null);
    try {
      await updateProject.mutateAsync({
        projectId: project.id,
        patch: {
          title: trimmed,
          location_name: locationName.trim() || null,
          max_altitude_m: alt.value,
          start_date: s.iso,
          end_date: e.iso,
        },
      });
      haptic.success();
      onClose();
    } catch (ex) {
      setErr(errorMessage(ex));
    }
  };

  return (
    <Dialog
      visible
      title="Modifier la sortie"
      icon={Pencil}
      confirmLabel="Enregistrer"
      loading={updateProject.isPending}
      error={err}
      onConfirm={() => void save()}
      onCancel={onClose}
    >
      <View className="gap-3.5 py-1">
        <TextField label="Nom de la sortie" value={title} onChangeText={setTitle} maxLength={120} />
        <TextField label="Lieu" value={locationName} onChangeText={setLocationName} maxLength={120} />
        <TextField
          label="Altitude max"
          value={altitude}
          onChangeText={setAltitude}
          suffix="m"
          tabular
          keyboardType="number-pad"
          maxLength={6}
        />
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <TextField label="Début" value={startDate} onChangeText={setStartDate} tabular maxLength={10} />
          </View>
          <View className="flex-1">
            <TextField label="Fin" value={endDate} onChangeText={setEndDate} tabular maxLength={10} />
          </View>
        </View>
      </View>
    </Dialog>
  );
}

function AddProjectItemSheet({
  projectId,
  initialScope,
  existingGearIds,
  soloUserId,
  onClose,
}: {
  projectId: string;
  initialScope: ItemScope;
  existingGearIds: ReadonlySet<string>;
  soloUserId: string | null;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gear = useUserGear();
  const { index } = useCategoryIndex();
  const addItem = useAddProjectItem();

  const [scope, setScope] = useState<ItemScope>(initialScope);
  const [source, setSource] = useState<'locker' | 'custom'>('locker');
  const [customName, setCustomName] = useState('');
  const [customWeight, setCustomWeight] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [addingGearId, setAddingGearId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const lockerItems = gear.data ?? [];

  const handleAddFromLocker = async (gearId: string, name: string, weightG: number, categoryId: number | null) => {
    setError(null);
    setAddingGearId(gearId);
    try {
      await addItem.mutateAsync({
        projectId,
        scope,
        userGearId: gearId,
        name,
        unitWeightG: weightG,
        categoryId,
        quantity: 1,
        assignToUserId: scope === 'shared' ? soloUserId : null,
      });
      haptic.success();
      setAddedIds((prev) => [...prev, gearId]);
    } catch (e) {
      haptic.warning();
      setError(errorMessage(e));
    } finally {
      setAddingGearId(null);
    }
  };

  const handleAddCustom = async () => {
    const trimmed = customName.trim();
    const w = parseOptionalInt(customWeight, 0, 50_000, 'Poids');
    const q = parseOptionalInt(customQty, 1, 50, 'Quantité');
    if (trimmed.length < 2) {
      setError('Donnez un nom d’au moins 2 caractères.');
      return;
    }
    if (w.error || q.error) {
      setError(w.error ?? q.error);
      return;
    }

    setError(null);
    try {
      await addItem.mutateAsync({
        projectId,
        scope,
        name: trimmed,
        unitWeightG: w.value ?? 0,
        quantity: q.value ?? 1,
        assignToUserId: scope === 'shared' ? soloUserId : null,
      });
      haptic.success();
      onClose();
    } catch (e) {
      haptic.warning();
      setError(errorMessage(e));
    }
  };

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/50">
        <Pressable accessibilityLabel="Fermer" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          accessibilityViewIsModal
          className="w-full rounded-t-3xl border-t border-border bg-surface px-6 pt-5"
          style={{ maxHeight: height * 0.84, paddingBottom: Math.max(insets.bottom, 20) }}
        >
          {/* En-tête de la feuille */}
          <View className="flex-row items-center justify-between pb-4">
            <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
              Ajouter au projet
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fermer"
              onPress={onClose}
              className="h-9 w-9 items-center justify-center rounded-full bg-surface-raised"
            >
              <X size={18} color={colors.text} />
            </Pressable>
          </View>

          {/* Choix Destination : Mon sac personnel / Sac commun */}
          <View className="gap-2 pb-3">
            <Text className="text-caption font-semibold text-content-muted">Destination dans la sortie</Text>
            <View className="flex-row gap-2">
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: scope === 'personal' }}
                onPress={() => {
                  haptic.select();
                  setScope('personal');
                }}
                className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-2xl border ${
                  scope === 'personal' ? 'border-forest-700 bg-forest-700' : 'border-border bg-surface-raised'
                }`}
              >
                <Backpack size={16} color={scope === 'personal' ? palette.mineral[50] : colors.text} />
                <Text className={`text-label ${scope === 'personal' ? 'font-bold text-mineral-50' : 'text-content'}`}>
                  Sac personnel
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: scope === 'shared' }}
                onPress={() => {
                  haptic.select();
                  setScope('shared');
                }}
                className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-2xl border ${
                  scope === 'shared' ? 'border-forest-700 bg-forest-700' : 'border-border bg-surface-raised'
                }`}
              >
                <Users size={16} color={scope === 'shared' ? palette.mineral[50] : colors.text} />
                <Text className={`text-label ${scope === 'shared' ? 'font-bold text-mineral-50' : 'text-content'}`}>
                  Sac commun
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Onglets source : Depuis mon casier / Ajout libre */}
          <View className="flex-row gap-2 pb-3">
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: source === 'locker' }}
              onPress={() => {
                setError(null);
                setSource('locker');
              }}
              className={`h-9 flex-1 items-center justify-center rounded-full border ${
                source === 'locker' ? 'border-forest-200 bg-forest-50' : 'border-border bg-surface'
              }`}
            >
              <Text className={`text-caption font-bold ${source === 'locker' ? 'text-forest-700' : 'text-content-muted'}`}>
                Depuis mon casier ({lockerItems.length})
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: source === 'custom' }}
              onPress={() => {
                setError(null);
                setSource('custom');
              }}
              className={`h-9 flex-1 items-center justify-center rounded-full border ${
                source === 'custom' ? 'border-forest-200 bg-forest-50' : 'border-border bg-surface'
              }`}
            >
              <Text className={`text-caption font-bold ${source === 'custom' ? 'text-forest-700' : 'text-content-muted'}`}>
                Ajout libre
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View className="mb-3 rounded-field border border-danger-200 bg-danger-100 px-3.5 py-2.5">
              <Text className="text-caption font-medium text-danger-600">{error}</Text>
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {source === 'locker' ? (
              lockerItems.length === 0 ? (
                <View className="items-center gap-3 py-8">
                  <Text className="text-center text-body text-content-muted">
                    Votre casier est encore vide. Utilisez l’onglet « Ajout libre » pour ajouter du matériel directement.
                  </Text>
                  <Button label="Passer en ajout libre" size="sm" variant="secondary" onPress={() => setSource('custom')} />
                </View>
              ) : (
                <View className="gap-2 pb-4">
                  {lockerItems.map((g) => {
                    const alreadyIn = existingGearIds.has(g.id) || addedIds.includes(g.id);
                    const catId = effectiveCategoryId(g);
                    const rootSlug = index.byId.get(rootCategoryId(catId, index) ?? -1)?.slug;
                    const w = unitWeightG(g);
                    const name = gearName(g);
                    const busy = addingGearId === g.id;

                    return (
                      <View
                        key={g.id}
                        className="flex-row items-center gap-3 rounded-2xl border border-border bg-surface-raised/60 p-3"
                      >
                        <CategoryAvatar slug={rootSlug} />
                        <View className="flex-1 gap-0.5">
                          <Text numberOfLines={1} className="text-label font-bold text-content">
                            {name}
                          </Text>
                          <Text className="text-caption tabular-nums text-content-muted">
                            {w > 0 ? formatGrams(w) : 'Sans poids'}
                          </Text>
                        </View>

                        {alreadyIn ? (
                          <Badge tone="success" icon={Check} label="Ajouté" />
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Ajouter ${name}`}
                            disabled={busy}
                            onPress={() => void handleAddFromLocker(g.id, name, w, catId)}
                            className="h-9 flex-row items-center gap-1 rounded-full bg-primary px-3.5 active:bg-primary-pressed"
                          >
                            {busy ? (
                              <ActivityIndicator size="small" color={palette.mineral[50]} />
                            ) : (
                              <>
                                <Plus size={14} color={palette.mineral[50]} strokeWidth={2.5} />
                                <Text className="text-caption font-bold text-primary-on">Ajouter</Text>
                              </>
                            )}
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              )
            ) : (
              <View className="gap-4 pb-4 pt-1">
                <TextField
                  label="Nom de l'équipement"
                  value={customName}
                  onChangeText={setCustomName}
                  placeholder="Cartouche de gaz 230 g, Rations…"
                  maxLength={120}
                  autoCapitalize="sentences"
                />
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <TextField
                      label="Poids unitaire"
                      icon={Scale}
                      value={customWeight}
                      onChangeText={setCustomWeight}
                      suffix="g"
                      tabular
                      keyboardType="number-pad"
                      placeholder="380"
                      maxLength={6}
                    />
                  </View>
                  <View className="w-28">
                    <TextField
                      label="Quantité"
                      value={customQty}
                      onChangeText={setCustomQty}
                      tabular
                      keyboardType="number-pad"
                      placeholder="1"
                      maxLength={2}
                    />
                  </View>
                </View>
                <Button label="Ajouter cet équipement" loading={addItem.isPending} onPress={() => void handleAddCustom()} />
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

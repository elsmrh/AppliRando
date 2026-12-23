import type { QueryData } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { DataError, unwrap, unwrapList, unwrapMaybe } from '@/lib/errors';
import { qk } from '@/lib/queryKeys';
import { todayIsoDate, upcomingWeekendFrench, parseUserDateInput } from '@/lib/projectDates';
import { supabase } from '@/lib/supabase';
import { isWithinWeatherWindow, summarizeForecasts, type WeatherSummary } from '@/lib/weather';
import { useUserId } from '@/providers/AuthProvider';
import type {
  ItemScope,
  ItemStatus,
  Profile,
  Project,
  ProjectItem,
  ProjectItemAssignment,
  ProjectMemberLoad,
  ProjectStatus,
  ProjectWeatherForecast,
  TablesInsert,
  TablesUpdate,
  WeatherGearRule,
} from '@/types/models';

import { requireUserId } from './useProfile';

// --- Sélecteurs typés avec clés étrangères explicites (évite toute ambiguïté PostgREST PGRST201) ---

const MEMBER_WITH_PROFILE_SELECT =
  'project_id, user_id, role, status, invited_by, joined_at, max_carry_weight_g, created_at, profile:profiles!project_members_user_id_fkey(id, username, display_name, avatar_url)';

const PROJECT_LIST_SELECT = `
  *,
  members:project_members(${MEMBER_WITH_PROFILE_SELECT}),
  items:project_items(id, scope, status, quantity, unit_weight_g, personal_for),
  forecasts:project_weather_forecasts(*)
`;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const projectListSample = () => supabase.from('projects').select(PROJECT_LIST_SELECT);
type RawProjectListRow = QueryData<ReturnType<typeof projectListSample>>[number];

export type ProjectMemberWithProfile = RawProjectListRow['members'][number];

export type ProjectSummaryCard = {
  project: Project;
  bucket: 'upcoming' | 'past';
  acceptedMembers: ProjectMemberWithProfile[];
  totalItemsCount: number;
  packedItemsCount: number;
  sharedItemsCount: number;
  sharedPackedCount: number;
  /** Ratio 0..1 affiché sur la barre lisse de la carte. */
  progressRatio: number;
  /** Libellé contextuel (« Sac commun prêt à 75 % » ou « Préparation 20 % »). */
  progressLabel: string;
  /** Poids personnel estimé (sac perso + part attribuée du sac commun) en grammes. */
  personalEstimatedWeightG: number;
  weather: WeatherSummary | null;
};

const PAST_STATUSES: ReadonlySet<ProjectStatus> = new Set(['completed', 'cancelled']);

function isPastProject(p: Project): boolean {
  return PAST_STATUSES.has(p.status);
}

function summarizeProjectRow(
  row: RawProjectListRow,
  uid: string,
  myLoadByProject: ReadonlyMap<string, number>,
): ProjectSummaryCard | null {
  const { members, items, forecasts, ...projectFields } = row;
  const myMembership = members.find((m) => m.user_id === uid);
  const isOwner = projectFields.owner_id === uid;
  // On ne retient que les projets dont l'utilisateur est propriétaire ou participant accepté.
  if (!isOwner && myMembership?.status !== 'accepted') {
    return null;
  }

  const acceptedMembers = members.filter((m) => m.status === 'accepted');
  const isGroup = acceptedMembers.length > 1;

  // Mes objets personnels + objets du sac commun.
  const myPersonalItems = items.filter((i) => i.scope === 'personal' && i.personal_for === uid);
  const sharedItems = items.filter((i) => i.scope === 'shared');
  const relevantItems = [...myPersonalItems, ...sharedItems];

  const totalItemsCount = relevantItems.length;
  const packedItemsCount = relevantItems.filter((i) => i.status === 'packed').length;
  const sharedItemsCount = sharedItems.length;
  const sharedPackedCount = sharedItems.filter((i) => i.status === 'packed').length;

  let progressRatio = 0;
  let progressLabel = 'Préparation 0 %';
  if (isGroup && sharedItemsCount > 0) {
    progressRatio = sharedPackedCount / sharedItemsCount;
    progressLabel = `Sac commun prêt à ${Math.round(progressRatio * 100)} %`;
  } else if (totalItemsCount > 0) {
    progressRatio = packedItemsCount / totalItemsCount;
    progressLabel = `Préparation ${Math.round(progressRatio * 100)} %`;
  }

  const personalFallbackG = myPersonalItems.reduce((sum, i) => sum + i.unit_weight_g * i.quantity, 0);
  const personalEstimatedWeightG = myLoadByProject.get(projectFields.id) ?? personalFallbackG;

  return {
    project: projectFields,
    bucket: isPastProject(projectFields) ? 'past' : 'upcoming',
    acceptedMembers,
    totalItemsCount,
    packedItemsCount,
    sharedItemsCount,
    sharedPackedCount,
    progressRatio,
    progressLabel,
    personalEstimatedWeightG,
    weather: summarizeForecasts(forecasts),
  };
}

// --- 1. Liste des projets (À venir / Passés) ------------------------------------------------------

export function useProjects() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.projectList(userId),
    enabled: userId !== null,
    queryFn: async () => {
      const uid = requireUserId(userId);
      const [rows, myLoads] = await Promise.all([
        unwrapList(
          supabase.from('projects').select(PROJECT_LIST_SELECT).order('start_date', { ascending: true }),
        ),
        unwrapList(supabase.from('project_member_loads').select('*').eq('user_id', uid)),
      ]);

      const myLoadByProject = new Map<string, number>();
      for (const l of myLoads) {
        if (l.project_id) {
          myLoadByProject.set(l.project_id, Number(l.total_weight_g ?? 0));
        }
      }

      const cards = rows
        .map((r) => summarizeProjectRow(r, uid, myLoadByProject))
        .filter((c): c is ProjectSummaryCard => c !== null);

      const upcoming = cards
        .filter((c) => c.bucket === 'upcoming')
        .sort((a, b) => a.project.start_date.localeCompare(b.project.start_date));
      const past = cards
        .filter((c) => c.bucket === 'past')
        .sort((a, b) => b.project.end_date.localeCompare(a.project.end_date));

      return { all: cards, upcoming, past };
    },
  });
}

// --- 2. Détail complet d'un projet ----------------------------------------------------------------

export type ProjectDetailData = {
  project: Project;
  members: ProjectMemberWithProfile[];
  acceptedMembers: ProjectMemberWithProfile[];
  items: ProjectItem[];
  assignments: ProjectItemAssignment[];
  forecasts: ProjectWeatherForecast[];
  loads: ProjectMemberLoad[];
  isOrganizer: boolean;
  isOwner: boolean;
};

export function useProjectDetail(projectId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.projectDetail(userId, projectId ?? ''),
    enabled: userId !== null && !!projectId,
    queryFn: async (): Promise<ProjectDetailData> => {
      const uid = requireUserId(userId);
      const pid = projectId as string;

      const [project, members, items, assignments, forecasts, loads] = await Promise.all([
        unwrapMaybe(supabase.from('projects').select('*').eq('id', pid).maybeSingle()),
        unwrapList(
          supabase
            .from('project_members')
            .select(MEMBER_WITH_PROFILE_SELECT)
            .eq('project_id', pid)
            .order('created_at', { ascending: true }),
        ),
        unwrapList(
          supabase
            .from('project_items')
            .select('*')
            .eq('project_id', pid)
            .order('created_at', { ascending: true }),
        ),
        unwrapList(supabase.from('project_item_assignments').select('*').eq('project_id', pid)),
        unwrapList(
          supabase
            .from('project_weather_forecasts')
            .select('*')
            .eq('project_id', pid)
            .order('forecast_date', { ascending: true }),
        ),
        unwrapList(supabase.from('project_member_loads').select('*').eq('project_id', pid)),
      ]);

      if (!project) {
        throw new DataError('Ce projet est introuvable ou vous n’y avez plus accès.', 'not_found');
      }

      const acceptedMembers = members.filter((m) => m.status === 'accepted');
      const me = acceptedMembers.find((m) => m.user_id === uid);
      const isOwner = project.owner_id === uid;
      const isOrganizer = isOwner || me?.role === 'owner' || me?.role === 'organizer';

      return {
        project,
        members,
        acceptedMembers,
        items,
        assignments,
        forecasts,
        loads,
        isOrganizer,
        isOwner,
      };
    },
  });
}

/** Alias sémantique de lecture des objets d'un projet (partage le cache de `useProjectDetail`). */
export function useProjectItems(projectId: string | undefined) {
  const detail = useProjectDetail(projectId);
  return {
    ...detail,
    data: detail.data?.items,
    assignments: detail.data?.assignments ?? [],
  };
}

// --- 3. Référentiels : Règles météo & Amis acceptés (pour invitation Groupe) ---------------------

export function useWeatherRules() {
  return useQuery({
    queryKey: qk.weatherRules(),
    staleTime: 60 * 60_000,
    queryFn: (): Promise<WeatherGearRule[]> =>
      unwrapList(
        supabase
          .from('weather_gear_rules')
          .select('*')
          .eq('is_active', true)
          .order('id', { ascending: true }),
      ),
  });
}

const FRIENDSHIPS_SELECT =
  'id, requester_id, addressee_id, status, requester:profiles!friendships_requester_id_fkey(id, username, display_name, avatar_url), addressee:profiles!friendships_addressee_id_fkey(id, username, display_name, avatar_url)';

export type FriendContact = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>;

export function useAcceptedFriends() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.friends(userId),
    enabled: userId !== null,
    queryFn: async (): Promise<FriendContact[]> => {
      const uid = requireUserId(userId);
      const rows = await unwrapList(
        supabase
          .from('friendships')
          .select(FRIENDSHIPS_SELECT)
          .eq('status', 'accepted')
          .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`),
      );
      return rows
        .map((r) => (r.requester_id === uid ? r.addressee : r.requester))
        .filter((p): p is FriendContact => p !== null);
    },
  });
}

export function useInviteProjectMember() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, friendId }: { projectId: string; friendId: string }): Promise<void> => {
      const uid = requireUserId(userId);
      await unwrap(
        supabase
          .from('project_members')
          .insert({
            project_id: projectId,
            user_id: friendId,
            role: 'member',
            status: 'invited',
            invited_by: uid,
          })
          .select('user_id')
          .single(),
      );
    },
    onSuccess: (_void, { projectId }) => {
      void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
    },
  });
}

// --- 4. Mutations Projets (création, édition, clôture, suppression, duplication) -----------------

export type CreateProjectInput = {
  title: string;
  locationName?: string | null;
  maxAltitudeM?: number | null;
  startDate: string;
  endDate: string;
  description?: string | null;
  invitedFriendIds?: string[];
};

function triggerWeatherRefreshInBackground(
  qc: ReturnType<typeof useQueryClient>,
  userId: string | null,
  project: Pick<Project, 'id' | 'location_name' | 'start_date' | 'end_date' | 'status'>,
) {
  if (!userId) return;
  if (project.status === 'completed' || project.status === 'cancelled') return;
  if (!project.location_name?.trim()) return;
  if (!isWithinWeatherWindow(project.start_date, project.end_date)) return;

  void supabase.functions
    .invoke<RefreshWeatherPayload>('fetch-project-weather', { body: { projectId: project.id } })
    .then(({ data, error }) => {
      if (!error && data?.updated !== false) {
        void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, project.id) });
        void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
      }
    })
    .catch(() => undefined);
}

/**
 * Crée un projet. Le trigger SQL `trg_handle_new_project` inscrit automatiquement le créateur
 * comme `owner` / `accepted` dans `project_members` avec sa capacité de portage par défaut.
 * Par sécurité défensive, on vérifie sa présence si besoin, puis on invite les amis sélectionnés.
 */
export function useCreateProject() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateProjectInput): Promise<Project> => {
      const uid = requireUserId(userId);
      const row: TablesInsert<'projects'> = {
        owner_id: uid,
        title: input.title.trim(),
        location_name: input.locationName?.trim() || null,
        max_altitude_m: input.maxAltitudeM ?? null,
        start_date: input.startDate,
        end_date: input.endDate,
        description: input.description?.trim() || null,
        status: 'planned',
      };

      const created = await unwrap(supabase.from('projects').insert(row).select('*').single());

      // Vérification défensive si jamais le trigger n'avait pas tourné (normalement déjà présent).
      const ownerMember = await unwrapMaybe(
        supabase
          .from('project_members')
          .select('user_id')
          .eq('project_id', created.id)
          .eq('user_id', uid)
          .maybeSingle(),
      );
      if (!ownerMember) {
        await unwrap(
          supabase
            .from('project_members')
            .insert({
              project_id: created.id,
              user_id: uid,
              role: 'owner',
              status: 'accepted',
              invited_by: uid,
              joined_at: new Date().toISOString(),
            })
            .select('user_id')
            .single(),
        );
      }

      const friendIds = Array.from(new Set((input.invitedFriendIds ?? []).filter((id) => id !== uid)));
      if (friendIds.length > 0) {
        const invites: TablesInsert<'project_members'>[] = friendIds.map((fid) => ({
          project_id: created.id,
          user_id: fid,
          role: 'member',
          status: 'invited',
          invited_by: uid,
        }));
        await supabase.from('project_members').insert(invites);
      }

      return created;
    },
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: qk.projects(userId) });
      // Pré-charge la météo en arrière-plan sans bloquer la redirection vers /projects/[id].
      triggerWeatherRefreshInBackground(qc, userId, created);
    },
  });
}

export type ProjectPatch = Pick<
  TablesUpdate<'projects'>,
  'title' | 'description' | 'location_name' | 'max_altitude_m' | 'start_date' | 'end_date' | 'status'
>;

export function useUpdateProject() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, patch }: { projectId: string; patch: ProjectPatch }): Promise<Project> => {
      requireUserId(userId);
      const cached = qc.getQueryData<ProjectDetailData>(qk.projectDetail(userId, projectId))?.project;
      const payload: TablesUpdate<'projects'> = { ...patch };

      // Si le lieu change, on remet à zéro les anciennes coordonnées pour forcer un re-géocodage.
      if (patch.location_name !== undefined) {
        const prevLoc = cached?.location_name?.trim() || null;
        const nextLoc = patch.location_name?.trim() || null;
        if (!cached || prevLoc !== nextLoc) {
          payload.latitude = null;
          payload.longitude = null;
        }
      }

      return unwrap(supabase.from('projects').update(payload).eq('id', projectId).select('*').single());
    },
    onSuccess: (updated, { projectId, patch }) => {
      void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projectList(userId) });

      const weatherFieldsTouched =
        patch.location_name !== undefined ||
        patch.max_altitude_m !== undefined ||
        patch.start_date !== undefined ||
        patch.end_date !== undefined;
      if (weatherFieldsTouched) {
        triggerWeatherRefreshInBackground(qc, userId, updated);
      }
    },
  });
}

export function useDeleteProject() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (projectId: string): Promise<void> => {
      requireUserId(userId);
      const deleted = await unwrapList(supabase.from('projects').delete().eq('id', projectId).select('id'));
      if (deleted.length === 0) {
        throw new DataError('Suppression impossible (seul le créateur du projet peut le supprimer).', 'permission');
      }
    },
    onSuccess: (_void, projectId) => {
      qc.removeQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projects(userId) });
    },
  });
}

/**
 * Duplique un projet (titre, lieu, altitude, durée et liste d'objets perso + sac commun)
 * sur le prochain week-end avec tous les équipements remis à l'état « planned ».
 */
export function useDuplicateProject() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (sourceProjectId: string): Promise<Project> => {
      const uid = requireUserId(userId);
      const [source, sourceItems] = await Promise.all([
        unwrap(supabase.from('projects').select('*').eq('id', sourceProjectId).single()),
        unwrapList(supabase.from('project_items').select('*').eq('project_id', sourceProjectId)),
      ]);

      const weekend = upcomingWeekendFrench();
      const startDate = parseUserDateInput(weekend.startFr, 'Départ').iso ?? todayIsoDate();
      const endDate = parseUserDateInput(weekend.endFr, 'Retour').iso ?? startDate;

      const copyRow: TablesInsert<'projects'> = {
        owner_id: uid,
        title: `${source.title} (copie)`.slice(0, 120),
        description: source.description,
        location_name: source.location_name,
        max_altitude_m: source.max_altitude_m,
        distance_km: source.distance_km,
        elevation_gain_m: source.elevation_gain_m,
        difficulty: source.difficulty,
        latitude: source.latitude,
        longitude: source.longitude,
        start_date: startDate,
        end_date: endDate,
        status: 'planned',
      };

      const created = await unwrap(supabase.from('projects').insert(copyRow).select('*').single());

      // Copie mes items personnels + tous les items du sac commun (remis à 'planned').
      const itemsToCopy = sourceItems.filter(
        (i) => i.scope === 'shared' || (i.scope === 'personal' && i.personal_for === uid),
      );

      if (itemsToCopy.length > 0) {
        const clonedItems: TablesInsert<'project_items'>[] = itemsToCopy.map((i) => ({
          project_id: created.id,
          scope: i.scope,
          personal_for: i.scope === 'personal' ? uid : null,
          // Ne rattache user_gear_id que s'il s'agissait de mon propre matériel (contrainte du trigger).
          user_gear_id: i.provided_by === uid ? i.user_gear_id : null,
          catalog_item_id: i.catalog_item_id,
          category_id: i.category_id,
          name: i.name,
          unit_weight_g: i.unit_weight_g,
          quantity: i.quantity,
          status: 'planned',
          suggested_by_rule_id: i.suggested_by_rule_id,
          notes: i.notes,
        }));
        await unwrapList(supabase.from('project_items').insert(clonedItems).select('id'));
      }

      return created;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.projects(userId) });
    },
  });
}

// --- 5. Mutations Checklist & Répartition du sac commun ------------------------------------------

export type AddProjectItemInput = {
  projectId: string;
  scope: ItemScope;
  /** Si fourni, le trigger SQL copie automatiquement nom, poids, catégorie et provided_by depuis `user_gear`. */
  userGearId?: string | null;
  name: string;
  unitWeightG?: number;
  quantity?: number;
  categoryId?: number | null;
  catalogItemId?: string | null;
  suggestedByRuleId?: number | null;
  /** En mode Sac commun, permet d'attribuer d'emblée le porteur si souhaité. */
  assignToUserId?: string | null;
};

export function useAddProjectItem() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: AddProjectItemInput): Promise<ProjectItem> => {
      const uid = requireUserId(userId);
      const qty = Math.max(1, input.quantity ?? 1);
      const row: TablesInsert<'project_items'> = {
        project_id: input.projectId,
        scope: input.scope,
        personal_for: input.scope === 'personal' ? uid : null,
        user_gear_id: input.userGearId ?? null,
        catalog_item_id: input.catalogItemId ?? null,
        category_id: input.categoryId ?? null,
        name: input.name.trim(),
        unit_weight_g: Math.max(0, Math.round(input.unitWeightG ?? 0)),
        quantity: qty,
        status: 'planned',
        suggested_by_rule_id: input.suggestedByRuleId ?? null,
      };

      const created = await unwrap(supabase.from('project_items').insert(row).select('*').single());

      if (input.scope === 'shared' && input.assignToUserId) {
        await supabase.from('project_item_assignments').insert({
          project_id: input.projectId,
          item_id: created.id,
          carried_by: input.assignToUserId,
          quantity: created.quantity,
          assigned_by: uid,
        });
      }

      return created;
    },
    onSuccess: (_item, { projectId }) => {
      void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
    },
  });
}

export function useToggleProjectItem() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      projectId,
      itemId,
      nextStatus,
    }: {
      projectId: string;
      itemId: string;
      nextStatus: ItemStatus;
    }): Promise<ProjectItem> => {
      requireUserId(userId);
      return unwrap(
        supabase
          .from('project_items')
          .update({ status: nextStatus })
          .eq('id', itemId)
          .eq('project_id', projectId)
          .select('*')
          .single(),
      );
    },
    onSuccess: (_item, { projectId }) => {
      void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
    },
  });
}

export function useRemoveProjectItem() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, itemId }: { projectId: string; itemId: string }): Promise<void> => {
      requireUserId(userId);
      const rows = await unwrapList(
        supabase.from('project_items').delete().eq('id', itemId).eq('project_id', projectId).select('id'),
      );
      if (rows.length === 0) {
        throw new DataError('Suppression refusée pour cet équipement.', 'permission');
      }
    },
    onSuccess: (_void, { projectId }) => {
      void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
    },
  });
}

/**
 * Attribue (ou retire l'attribution si `carriedBy === null`) d'un objet du sac commun à un participant.
 * Remplace proprement les affectations existantes de l'item en respectant la quantité totale.
 */
export function useAssignProjectItem() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      projectId,
      itemId,
      carriedBy,
      quantity,
    }: {
      projectId: string;
      itemId: string;
      carriedBy: string | null;
      quantity: number;
    }): Promise<void> => {
      const uid = requireUserId(userId);
      const { error: delErr } = await supabase
        .from('project_item_assignments')
        .delete()
        .eq('project_id', projectId)
        .eq('item_id', itemId);
      if (delErr) {
        throw new DataError('Seul un organisateur (ou le porteur actuel) peut modifier cette attribution.', 'permission');
      }

      if (carriedBy !== null) {
        await unwrap(
          supabase
            .from('project_item_assignments')
            .insert({
              project_id: projectId,
              item_id: itemId,
              carried_by: carriedBy,
              quantity: Math.max(1, quantity),
              assigned_by: uid,
            })
            .select('id')
            .single(),
        );
      }
    },
    onSuccess: (_void, { projectId }) => {
      void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
      void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
    },
  });
}

// --- 6. Actualisation météo via Edge Function (repli gracieux si non déployée) -------------------

export type RefreshWeatherPayload = {
  updated: boolean;
  reason?: string;
  message?: string;
  error?: string;
  forecasts?: ProjectWeatherForecast[];
};

export type RefreshWeatherResult = { updated: boolean; message: string };

async function extractFunctionErrorMessage(error: unknown): Promise<string> {
  if (error && typeof error === 'object') {
    const ctx = (error as { context?: unknown }).context;
    if (ctx && typeof ctx === 'object' && 'status' in ctx) {
      const response = ctx as Response;
      if (response.status === 404) {
        return 'Service météo Open-Meteo non encore déployé sur cet environnement.';
      }
      try {
        const body = (await response.clone().json()) as { message?: string; error?: string };
        if (body.message) return body.message;
        if (body.error) return body.error;
      } catch {
        // Réponse non-JSON : on retombe sur le code HTTP.
      }
      if (response.status === 401 || response.status === 403) {
        return 'Session expirée ou accès refusé pour actualiser la météo.';
      }
    }
    const name = (error as { name?: string }).name;
    if (name === 'FunctionsFetchError' || name === 'FunctionsRelayError') {
      return 'Impossible de joindre le service météo (vérifiez la connexion ou le déploiement de la fonction).';
    }
  }
  return 'Actualisation météo impossible pour le moment. Réessayez plus tard.';
}

export function useRefreshProjectWeather() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (projectId: string): Promise<RefreshWeatherResult> => {
      requireUserId(userId);
      const { data, error } = await supabase.functions.invoke<RefreshWeatherPayload>('fetch-project-weather', {
        body: { projectId },
      });
      if (error) {
        return {
          updated: false,
          message: await extractFunctionErrorMessage(error),
        };
      }
      return {
        updated: data?.updated ?? true,
        message: data?.message ?? data?.error ?? 'Prévisions météo mises à jour ✓',
      };
    },
    onSuccess: (res, projectId) => {
      if (res.updated) {
        void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
        void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
      }
    },
  });
}

// --- 7. Abonnement Temps Réel sur une Fiche Projet -----------------------------------------------

/**
 * Écoute les changements `postgres_changes` de la fiche projet ouverte
 * (`project_items`, `project_item_assignments`, `project_members`, `project_weather_forecasts`)
 * et invalide le cache TanStack Query du projet (détail + liste) avec un anti-rebond de 150 ms.
 */
export function useProjectRealtime(projectId: string | undefined) {
  const userId = useUserId();
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId || !projectId) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void qc.invalidateQueries({ queryKey: qk.projectDetail(userId, projectId) });
        void qc.invalidateQueries({ queryKey: qk.projectList(userId) });
      }, 150);
    };

    const channelName = `project:${projectId}`;
    const filter = `project_id=eq.${projectId}`;
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_items', filter }, scheduleRefresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_item_assignments', filter },
        scheduleRefresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members', filter }, scheduleRefresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_weather_forecasts', filter },
        scheduleRefresh,
      )
      .subscribe((status, err) => {
        if (__DEV__ && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
          console.warn(`[Realtime] ${channelName} → ${status}`, err ?? '');
        }
      });

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [userId, projectId, qc]);
}

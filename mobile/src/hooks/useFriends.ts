import type { QueryData } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DataError, unwrap, unwrapList, unwrapMaybe } from '@/lib/errors';
import { escapeLike } from '@/lib/numbers';
import { qk } from '@/lib/queryKeys';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/providers/AuthProvider';
import type { ExperienceLevel, Profile } from '@/types/models';

import { requireUserId } from './useProfile';

// --- Sélecteurs explicites (évitent toute ambiguïté FK PostgREST PGRST201) -----------------------

const ACCEPTED_FRIENDSHIPS_SELECT =
  'id, requester_id, addressee_id, status, created_at, requester:profiles!friendships_requester_id_fkey(id, username, display_name, avatar_url, experience_level), addressee:profiles!friendships_addressee_id_fkey(id, username, display_name, avatar_url, experience_level)';

const INCOMING_REQUESTS_SELECT =
  'id, requester_id, addressee_id, status, created_at, requester:profiles!friendships_requester_id_fkey(id, username, display_name, avatar_url, experience_level)';

const PROJECT_INVITES_SELECT =
  'project_id, user_id, status, created_at, invited_by, project:projects!project_members_project_id_fkey(id, title, start_date, end_date, location_name), inviter:profiles!project_members_invited_by_fkey(id, username, display_name, avatar_url)';

const FRIEND_GEAR_SELECT =
  '*, category:categories(id, name, slug, parent_id), catalog:gear_catalog(id, name, weight_g, volume_l, category_id, brand:brands(id, name))';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const friendGearSample = () => supabase.from('user_gear').select(FRIEND_GEAR_SELECT);
export type FriendLendableGearRow = QueryData<ReturnType<typeof friendGearSample>>[number];

export type FriendSummary = {
  friendshipId: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  experienceLevel: ExperienceLevel;
  /** Nombre d'équipements prêtables (`user_gear.is_shareable = true`) visibles via RLS. */
  lendableCount: number;
};

export type IncomingFriendRequest = {
  friendshipId: string;
  createdAt: string;
  requester: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url' | 'experience_level'>;
};

export type IncomingProjectInvite = {
  projectId: string;
  createdAt: string;
  projectTitle: string;
  locationName: string | null;
  startDate: string;
  endDate: string;
  inviter: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
};

export type PendingInvitationsData = {
  friendRequests: IncomingFriendRequest[];
  projectInvites: IncomingProjectInvite[];
  totalCount: number;
};

export type UserSearchRelation =
  | { kind: 'none' }
  | { kind: 'accepted'; friendshipId: string }
  | { kind: 'pending_sent'; friendshipId: string }
  | { kind: 'pending_received'; friendshipId: string };

export type UserSearchHit = {
  profile: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url' | 'experience_level'>;
  relation: UserSearchRelation;
};

export type FriendProfileData = {
  profile: Profile;
  friendshipId: string | null;
  /** Capacité de portage max (en grammes) lorsqu'elle est partagée sur une sortie commune. */
  maxCarryWeightG: number | null;
  lendableGear: FriendLendableGearRow[];
};

// --- 1. Liste des amis acceptés + compteur d'objets prêtables ------------------------------------

export function useFriends() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.friendsList(userId),
    enabled: userId !== null,
    queryFn: async (): Promise<FriendSummary[]> => {
      const uid = requireUserId(userId);
      const rows = await unwrapList(
        supabase
          .from('friendships')
          .select(ACCEPTED_FRIENDSHIPS_SELECT)
          .eq('status', 'accepted')
          .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
          .order('created_at', { ascending: false }),
      );

      const mapped = rows
        .map((r) => {
          const peer = r.requester_id === uid ? r.addressee : r.requester;
          if (!peer) return null;
          return { friendshipId: r.id, peer };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const friendIds = mapped.map((m) => m.peer.id);
      const countsByOwner = new Map<string, number>();

      if (friendIds.length > 0) {
        // RLS `user_gear_select` filtre automatiquement selon `can_view_locker(owner_id)`.
        const shareableRows = await unwrapList(
          supabase
            .from('user_gear')
            .select('id, owner_id')
            .in('owner_id', friendIds)
            .eq('is_shareable', true)
            .is('archived_at', null),
        );
        for (const g of shareableRows) {
          countsByOwner.set(g.owner_id, (countsByOwner.get(g.owner_id) ?? 0) + 1);
        }
      }

      return mapped
        .map(({ friendshipId, peer }) => ({
          friendshipId,
          userId: peer.id,
          username: peer.username,
          displayName: peer.display_name,
          avatarUrl: peer.avatar_url,
          experienceLevel: peer.experience_level,
          lendableCount: countsByOwner.get(peer.id) ?? 0,
        }))
        .sort((a, b) => {
          const nameA = (a.displayName?.trim() || a.username).toLowerCase();
          const nameB = (b.displayName?.trim() || b.username).toLowerCase();
          return nameA.localeCompare(nameB);
        });
    },
  });
}

// --- 2. Invitations en attente (demandes d'amis reçues + invitations projets) --------------------

export function usePendingInvitations() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.pendingInvitations(userId),
    enabled: userId !== null,
    queryFn: async (): Promise<PendingInvitationsData> => {
      const uid = requireUserId(userId);

      const [friendRows, projectRows] = await Promise.all([
        unwrapList(
          supabase
            .from('friendships')
            .select(INCOMING_REQUESTS_SELECT)
            .eq('addressee_id', uid)
            .eq('status', 'pending')
            .order('created_at', { ascending: false }),
        ),
        unwrapList(
          supabase
            .from('project_members')
            .select(PROJECT_INVITES_SELECT)
            .eq('user_id', uid)
            .eq('status', 'invited')
            .order('created_at', { ascending: false }),
        ),
      ]);

      const friendRequests: IncomingFriendRequest[] = friendRows
        .filter((r): r is typeof r & { requester: NonNullable<typeof r.requester> } => r.requester !== null)
        .map((r) => ({
          friendshipId: r.id,
          createdAt: r.created_at,
          requester: r.requester,
        }));

      const projectInvites: IncomingProjectInvite[] = projectRows
        .filter((r): r is typeof r & { project: NonNullable<typeof r.project> } => r.project !== null)
        .map((r) => ({
          projectId: r.project.id,
          createdAt: r.created_at,
          projectTitle: r.project.title,
          locationName: r.project.location_name,
          startDate: r.project.start_date,
          endDate: r.project.end_date,
          inviter: r.inviter,
        }));

      return {
        friendRequests,
        projectInvites,
        totalCount: friendRequests.length + projectInvites.length,
      };
    },
  });
}

// --- 3. Recherche d'utilisateurs par @pseudo -----------------------------------------------------

export function useSearchUsersByUsername(rawQuery: string) {
  const userId = useUserId();
  const clean = rawQuery.replace(/^@+/, '').trim().toLowerCase();

  return useQuery({
    queryKey: qk.friendSearch(userId, clean),
    enabled: userId !== null && clean.length >= 2,
    staleTime: 15_000,
    queryFn: async (): Promise<UserSearchHit[]> => {
      const uid = requireUserId(userId);
      const pattern = `%${escapeLike(clean)}%`;

      const [profiles, myFriendships] = await Promise.all([
        unwrapList(
          supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, experience_level')
            .neq('id', uid)
            .or(`username.ilike.${pattern},display_name.ilike.${pattern}`)
            .order('username', { ascending: true })
            .limit(15),
        ),
        unwrapList(
          supabase
            .from('friendships')
            .select('id, requester_id, addressee_id, status')
            .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`),
        ),
      ]);

      const relationByPeer = new Map<string, { id: string; requester_id: string; status: string }>();
      for (const f of myFriendships) {
        const peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
        relationByPeer.set(peerId, f);
      }

      return profiles
        .filter((p) => relationByPeer.get(p.id)?.status !== 'blocked')
        .map((profile): UserSearchHit => {
          const rel = relationByPeer.get(profile.id);
          if (!rel || rel.status === 'declined') {
            return { profile, relation: { kind: 'none' } };
          }
          if (rel.status === 'accepted') {
            return { profile, relation: { kind: 'accepted', friendshipId: rel.id } };
          }
          if (rel.requester_id === uid) {
            return { profile, relation: { kind: 'pending_sent', friendshipId: rel.id } };
          }
          return { profile, relation: { kind: 'pending_received', friendshipId: rel.id } };
        });
    },
  });
}

// --- 4. Fiche détaillée d'un ami + son matériel prêtable -----------------------------------------

export function useFriendProfile(friendId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.friendProfile(userId, friendId ?? ''),
    enabled: userId !== null && !!friendId,
    queryFn: async (): Promise<FriendProfileData> => {
      const uid = requireUserId(userId);
      const fid = friendId as string;

      const [profile, friendshipRows, gearRows, carryRows] = await Promise.all([
        unwrapMaybe(supabase.from('profiles').select('*').eq('id', fid).maybeSingle()),
        unwrapList(
          supabase
            .from('friendships')
            .select('id, status')
            .eq('status', 'accepted')
            .or(
              `and(requester_id.eq.${uid},addressee_id.eq.${fid}),and(requester_id.eq.${fid},addressee_id.eq.${uid})`,
            )
            .limit(1),
        ),
        unwrapList(
          supabase
            .from('user_gear')
            .select(FRIEND_GEAR_SELECT)
            .eq('owner_id', fid)
            .eq('is_shareable', true)
            .is('archived_at', null)
            .order('created_at', { ascending: false }),
        ),
        unwrapList(
          supabase
            .from('project_members')
            .select('max_carry_weight_g')
            .eq('user_id', fid)
            .not('max_carry_weight_g', 'is', null)
            .limit(1),
        ),
      ]);

      if (!profile) {
        throw new DataError('Profil randonneur introuvable.', 'not_found');
      }

      return {
        profile,
        friendshipId: friendshipRows[0]?.id ?? null,
        maxCarryWeightG: carryRows[0]?.max_carry_weight_g ?? null,
        lendableGear: gearRows,
      };
    },
  });
}

// --- 5. Mutations Réseau d'amis & Réponses aux invitations ---------------------------------------

export function useSendFriendRequest() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (addresseeId: string): Promise<void> => {
      const uid = requireUserId(userId);
      if (addresseeId === uid) {
        throw new DataError('Vous ne pouvez pas vous ajouter vous-même.', 'validation');
      }

      // Si une ancienne demande refusée existait entre la paire, on la nettoie avant de ré-inviter.
      const existing = await unwrapList(
        supabase
          .from('friendships')
          .select('id, status')
          .or(
            `and(requester_id.eq.${uid},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${uid})`,
          )
          .limit(1),
      );
      if (existing[0]?.status === 'declined') {
        await supabase.from('friendships').delete().eq('id', existing[0].id);
      }

      await unwrap(
        supabase
          .from('friendships')
          .insert({
            requester_id: uid,
            addressee_id: addresseeId,
            status: 'pending',
          })
          .select('id')
          .single(),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.friends(userId) });
    },
  });
}

export function useRespondFriendRequest() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      friendshipId,
      decision,
    }: {
      friendshipId: string;
      decision: 'accepted' | 'declined';
    }): Promise<void> => {
      requireUserId(userId);
      await unwrap(
        supabase
          .from('friendships')
          .update({ status: decision })
          .eq('id', friendshipId)
          .select('id')
          .single(),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.friends(userId) });
    },
  });
}

export function useRemoveFriend() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (friendshipId: string): Promise<void> => {
      requireUserId(userId);
      const deleted = await unwrapList(
        supabase.from('friendships').delete().eq('id', friendshipId).select('id'),
      );
      if (deleted.length === 0) {
        throw new DataError('Impossible de retirer cet ami (déjà supprimé ?).', 'not_found');
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.friends(userId) });
    },
  });
}

export function useRespondProjectInvite() {
  const userId = useUserId();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      projectId,
      decision,
    }: {
      projectId: string;
      decision: 'accepted' | 'declined';
    }): Promise<void> => {
      const uid = requireUserId(userId);
      // Seules les colonnes (role, status, max_carry_weight_g) sont autorisées en UPDATE ;
      // le trigger `project_members_guard` renseigne `joined_at` côté serveur.
      await unwrap(
        supabase
          .from('project_members')
          .update({ status: decision })
          .eq('project_id', projectId)
          .eq('user_id', uid)
          .select('project_id')
          .single(),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.friends(userId) });
      void qc.invalidateQueries({ queryKey: qk.projects(userId) });
    },
  });
}

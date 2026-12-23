import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DataError, toDataError, unwrap } from '@/lib/errors';
import { qk } from '@/lib/queryKeys';
import { resetQueryCache } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/providers/AuthProvider';
import type { TablesUpdate } from '@/types/database';

/** Garde-fou : une mutation ne doit jamais partir sans session (jeton expiré, déconnexion concurrente). */
export function requireUserId(userId: string | null): string {
  if (userId === null) throw new DataError('Session expirée, reconnectez-vous.', 'permission');
  return userId;
}

// --- profiles -----------------------------------------------------------------------------------

export function useProfile() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.profile(userId),
    enabled: userId !== null,
    queryFn: () => unwrap(supabase.from('profiles').select('*').eq('id', requireUserId(userId)).single()),
  });
}

/** Seules ces colonnes sont modifiables par l'utilisateur (privilèges par colonne, migration 1 §12). */
export type ProfilePatch = Pick<TablesUpdate<'profiles'>, 'username' | 'display_name' | 'bio' | 'experience_level'>;

export function useUpdateProfile() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProfilePatch) =>
      unwrap(supabase.from('profiles').update(patch).eq('id', requireUserId(userId)).select('*').single()),
    onSuccess: (row) => {
      qc.setQueryData(qk.profile(userId), row);
      void qc.invalidateQueries({ queryKey: qk.profile(userId) });
    },
  });
}

// --- user_preferences ----------------------------------------------------------------------------

export function usePreferences() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.preferences(userId),
    enabled: userId !== null,
    queryFn: () => unwrap(supabase.from('user_preferences').select('*').eq('user_id', requireUserId(userId)).single()),
  });
}

export type PreferencesPatch = Pick<
  TablesUpdate<'user_preferences'>,
  | 'cold_sensitivity_offset_c'
  | 'default_max_carry_weight_g'
  | 'profile_visibility'
  | 'locker_visibility'
  | 'notify_friend_requests'
  | 'notify_project_updates'
  | 'notify_weather_alerts'
>;

export function useUpdatePreferences() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: PreferencesPatch) =>
      unwrap(supabase.from('user_preferences').update(patch).eq('user_id', requireUserId(userId)).select('*').single()),
    onSuccess: (row) => {
      qc.setQueryData(qk.preferences(userId), row);
      void qc.invalidateQueries({ queryKey: qk.preferences(userId) });
    },
  });
}

// --- suppression de compte -------------------------------------------------------------------------

/**
 * RPC delete_my_account() : supprime auth.users ; le trigger transfère les projets organisés
 * au participant accepté le plus ancien (ou les clôt). Le jeton local devient invalide :
 * on purge la session locale (sans appel serveur) puis tout le cache.
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw toDataError(error);
    },
    onSuccess: async () => {
      await supabase.auth.signOut({ scope: 'local' });
      await resetQueryCache();
    },
  });
}

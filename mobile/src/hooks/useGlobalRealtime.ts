import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { qk } from '@/lib/queryKeys';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/providers/AuthProvider';

type RealtimeDomain = 'friends' | 'projects' | 'gear';

const DEBOUNCE_MS = 150;

function logChannelStatus(channelName: string, status: string, err?: Error) {
  if (__DEV__ && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
    console.warn(`[Realtime] ${channelName} → ${status}`, err ?? '');
  }
}

/**
 * Écouteur temps réel global monté une seule fois tant que l'utilisateur est authentifié.
 * - Canal `global:${userId}` : `friendships` et `project_members` (sans filtre `user_id`, filtrés par RLS
 *   pour recevoir aussi les acceptations/départs des autres participants).
 * - Canal `global-sync:${userId}` : `projects` et `user_gear` (isolé pour qu'une table non encore publiée
 *   ne puisse jamais bloquer le canal social/membres).
 * - `AppState` (iOS/Android) : rafraîchit les caches actifs au retour au premier plan.
 */
export function useGlobalRealtime() {
  const userId = useUserId();
  const qc = useQueryClient();
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    if (!userId) return;

    const timers = new Map<RealtimeDomain, ReturnType<typeof setTimeout>>();

    const schedule = (domain: RealtimeDomain, run: () => void) => {
      const existing = timers.get(domain);
      if (existing) clearTimeout(existing);
      timers.set(
        domain,
        setTimeout(() => {
          timers.delete(domain);
          run();
        }, DEBOUNCE_MS),
      );
    };

    const invalidateFriends = () => {
      schedule('friends', () => {
        void qc.invalidateQueries({ queryKey: qk.friends(userId) });
      });
    };

    const invalidateMembership = () => {
      schedule('friends', () => {
        void qc.invalidateQueries({ queryKey: qk.pendingInvitations(userId) });
      });
      schedule('projects', () => {
        void qc.invalidateQueries({ queryKey: qk.projects(userId) });
      });
    };

    const invalidateProjects = () => {
      schedule('projects', () => {
        void qc.invalidateQueries({ queryKey: qk.projects(userId) });
      });
    };

    const invalidateGear = () => {
      schedule('gear', () => {
        void qc.invalidateQueries({ queryKey: qk.userGear(userId) });
        void qc.invalidateQueries({ queryKey: qk.friends(userId) });
      });
    };

    const socialChannelName = `global:${userId}`;
    const socialChannel = supabase
      .channel(socialChannelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, invalidateFriends)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members' }, invalidateMembership)
      .subscribe((status, err) => logChannelStatus(socialChannelName, status, err));

    const syncChannelName = `global-sync:${userId}`;
    const syncChannel = supabase
      .channel(syncChannelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, invalidateProjects)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_gear' }, invalidateGear)
      .subscribe((status, err) => logChannelStatus(syncChannelName, status, err));

    const appStateSub =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (nextState) => {
            const prev = appStateRef.current;
            appStateRef.current = nextState;
            if ((prev === 'background' || prev === 'inactive') && nextState === 'active') {
              void qc.invalidateQueries({ queryKey: qk.friends(userId) });
              void qc.invalidateQueries({ queryKey: qk.projects(userId) });
              void qc.invalidateQueries({ queryKey: qk.userGear(userId) });
            }
          });

    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      appStateSub?.remove();
      void supabase.removeChannel(socialChannel);
      void supabase.removeChannel(syncChannel);
    };
  }, [userId, qc]);
}

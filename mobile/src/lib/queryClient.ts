import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { DataError } from '@/lib/errors';

const NO_RETRY_KINDS = new Set(['permission', 'conflict', 'validation', 'not_found']);

/**
 * Singleton : partagé avec AuthProvider pour vider le cache à la déconnexion
 * (aucune donnée d'un utilisateur ne doit survivre au changement de compte).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnReconnect: true,
      // Inutile de retenter une erreur déterministe (RLS, contrainte, introuvable).
      retry: (failureCount, error) => {
        if (error instanceof DataError && NO_RETRY_KINDS.has(error.kind)) return false;
        return failureCount < 2;
      },
    },
    mutations: { retry: false },
  },
});

/** Sur mobile, « focus » = application revenue au premier plan (pas de focus de fenêtre). */
if (Platform.OS !== 'web') {
  focusManager.setEventListener((handleFocus) => {
    const sub = AppState.addEventListener('change', (state) => handleFocus(state === 'active'));
    return () => sub.remove();
  });
}

/** Vide totalement le cache (déconnexion, suppression de compte, changement d'utilisateur). */
export async function resetQueryCache(): Promise<void> {
  await queryClient.cancelQueries();
  queryClient.clear();
}

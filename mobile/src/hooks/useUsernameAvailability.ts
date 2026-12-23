import { useEffect, useState } from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { validateUsername } from '@/lib/validation';

export type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'unknown';

/**
 * Vérifie la disponibilité du pseudo (RPC `is_username_available`) avec anti-rebond de 400 ms.
 * Passe `skip: true` (ex. dans « Modifier le profil » quand le pseudo est identique à l'actuel)
 * pour ne déclencher aucun appel réseau inutile.
 */
export function useUsernameAvailability(username: string, options?: { skip?: boolean }): UsernameAvailability {
  const [result, setResult] = useState<{ username: string; value: 'available' | 'taken' | 'unknown' } | null>(null);
  const normalized = username.trim().toLowerCase();
  const skip = options?.skip ?? false;
  const eligible = !skip && validateUsername(normalized) === null && isSupabaseConfigured;

  useEffect(() => {
    if (!eligible) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc('is_username_available', { p_username: normalized });
      if (cancelled) return;
      setResult({ username: normalized, value: error ? 'unknown' : data ? 'available' : 'taken' });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalized, eligible]);

  if (!eligible) return 'idle';
  return result?.username === normalized ? result.value : 'checking';
}

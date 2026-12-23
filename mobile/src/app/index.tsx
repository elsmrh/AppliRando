import { Redirect } from 'expo-router';

import { useAuth } from '@/providers/AuthProvider';

/** Point d'entrée « / » : aiguille vers l'espace correspondant à l'état (session, setup, onboarding). */
export default function Index() {
  const { session, onboardingDone, pendingEmailVerificationPreview, needsPostSignUpSetup } = useAuth();
  const holdAuthForDevPreview = __DEV__ && pendingEmailVerificationPreview !== null;
  if (session && !holdAuthForDevPreview) {
    return <Redirect href={needsPostSignUpSetup ? '/setup' : '/casier'} />;
  }
  return <Redirect href={onboardingDone ? '/sign-in' : '/welcome'} />;
}

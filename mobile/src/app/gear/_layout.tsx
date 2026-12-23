import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Pile d'ajout / édition de matériel (au-dessus des onglets), en-têtes natifs aux couleurs du thème. */
export default function GearLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="add" options={{ title: 'Ajouter du matériel' }} />
      <Stack.Screen name="scan" options={{ title: 'Scanner un code-barres' }} />
      <Stack.Screen name="search" options={{ title: 'Rechercher' }} />
      <Stack.Screen name="new" options={{ title: 'Nouvelle fiche' }} />
      <Stack.Screen name="catalog/[id]" options={{ title: 'Fiche équipement' }} />
      <Stack.Screen name="[id]" options={{ title: 'Mon équipement' }} />
    </Stack>
  );
}

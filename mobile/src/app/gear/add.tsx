import { useRouter } from 'expo-router';
import { Lock, ScanBarcode, Search } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { OptionCard } from '@/components/gear/OptionCard';
import { Screen } from '@/components/ui/Screen';

/** Point d'entrée de l'ajout : deux chemins vers le catalogue + saisie hors catalogue. */
export default function AddGearScreen() {
  const router = useRouter();
  return (
    <Screen insetTop={false} extraTop={8} className="gap-6">
      <View className="gap-2">
        <Text accessibilityRole="header" className="text-title text-content">
          Comment l'ajouter ?
        </Text>
        <Text className="text-body text-content-muted">
          Le catalogue communautaire évite de ressaisir poids et caractéristiques.
        </Text>
      </View>
      <View className="gap-3">
        <OptionCard
          accent="primary"
          icon={ScanBarcode}
          title="Scanner un code-barres"
          description="Le plus rapide : visez l'étiquette de l'emballage."
          onPress={() => router.push('/gear/scan')}
        />
        <OptionCard
          icon={Search}
          title="Rechercher par nom"
          description="Plus d'étiquette ? Cherchez la marque ou le modèle."
          onPress={() => router.push('/gear/search')}
        />
        <OptionCard
          icon={Lock}
          title="Ajouter sans le catalogue"
          description="Privé : seulement dans votre casier, sans fiche communautaire."
          onPress={() => router.push({ pathname: '/gear/new', params: { mode: 'private' } })}
        />
      </View>
    </Screen>
  );
}

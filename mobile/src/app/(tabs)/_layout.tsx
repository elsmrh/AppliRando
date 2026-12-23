import { Tabs } from 'expo-router/js-tabs';
import { Backpack, Map, User, Users, type LucideIcon } from 'lucide-react-native';
import { Text, View, type ColorValue } from 'react-native';

import { usePendingInvitations } from '@/hooks/useFriends';
import { colors } from '@/theme';

function TabIcon({
  icon: Icon,
  color,
  focused,
  badgeCount = 0,
}: {
  icon: LucideIcon;
  color: ColorValue;
  focused: boolean;
  badgeCount?: number;
}) {
  const badgeText = badgeCount > 9 ? '9+' : String(badgeCount);

  return (
    <View className="relative items-center justify-center pt-1">
      <Icon size={22} color={color} strokeWidth={focused ? 2.4 : 1.9} />
      {badgeCount > 0 ? (
        <View
          accessibilityLabel={`${badgeText} en attente`}
          className="absolute -right-3 -top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface bg-primary px-1"
        >
          <Text className="text-[10px] font-extrabold leading-[12px] tabular-nums text-primary-on">
            {badgeText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Navigation principale (expo-router/js-tabs : le `Tabs` historique est déprécié en SDK 58).
 * Barre blanche pure (#FFFFFF), bordure supérieure fine (#E6EAE4), onglet actif Orange Balise.
 */
export default function TabsLayout() {
  const pending = usePendingInvitations();
  const pendingCount = pending.data?.totalCount ?? 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: 6,
        },
        tabBarItemStyle: { minHeight: 50 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600', marginTop: 2 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="casier"
        options={{
          title: 'Casier',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={Backpack} color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="projets"
        options={{
          title: 'Projets',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={Map} color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="amis"
        options={{
          title: 'Amis',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon icon={Users} color={color} focused={focused} badgeCount={pendingCount} />
          ),
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={User} color={color} focused={focused} />,
        }}
      />
    </Tabs>
  );
}

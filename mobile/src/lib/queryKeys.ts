/**
 * Fabrique centrale des clés de cache. Les clés propres à l'utilisateur contiennent son id :
 * même si le cache n'était pas vidé, deux comptes ne pourraient jamais partager une entrée.
 * L'invalidation se fait par préfixe (ex. ['user_gear', uid] couvre liste + éléments).
 */
export const qk = {
  profile: (uid: string | null) => ['profile', uid] as const,
  preferences: (uid: string | null) => ['preferences', uid] as const,
  categories: () => ['categories'] as const,
  brands: () => ['brands'] as const,
  brandSearch: (term: string) => ['brands', 'search', term] as const,
  catalog: () => ['gear_catalog'] as const,
  catalogItem: (id: string) => ['gear_catalog', 'item', id] as const,
  catalogSearch: (term: string) => ['gear_catalog', 'search', term] as const,
  userGear: (uid: string | null) => ['user_gear', uid] as const,
  userGearItem: (uid: string | null, id: string) => ['user_gear', uid, 'item', id] as const,
  projects: (uid: string | null) => ['projects', uid] as const,
  projectList: (uid: string | null) => ['projects', uid, 'list'] as const,
  projectDetail: (uid: string | null, projectId: string) => ['projects', uid, 'detail', projectId] as const,
  weatherRules: () => ['weather_gear_rules'] as const,
  friends: (uid: string | null) => ['friends', uid] as const,
  friendsList: (uid: string | null) => ['friends', uid, 'list'] as const,
  pendingInvitations: (uid: string | null) => ['friends', uid, 'pending'] as const,
  friendSearch: (uid: string | null, term: string) => ['friends', uid, 'search', term] as const,
  friendProfile: (uid: string | null, friendId: string) => ['friends', uid, 'profile', friendId] as const,
};

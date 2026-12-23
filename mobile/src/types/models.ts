import type { Enums, Tables, TablesInsert, TablesUpdate } from './database';

export type { TablesInsert, TablesUpdate };

// Alias métier dérivés de database.ts (jamais redéfinis à la main : la base reste la source de vérité).
export type Profile = Tables<'profiles'>;
export type UserPreferences = Tables<'user_preferences'>;
export type Category = Tables<'categories'>;
export type Brand = Tables<'brands'>;

export type ExperienceLevel = Enums<'experience_level'>;
export type Visibility = Enums<'visibility'>;
export type GearCondition = Enums<'gear_condition'>;
export type ModerationStatus = Enums<'moderation_status'>;

export type Project = Tables<'projects'>;
export type ProjectMember = Tables<'project_members'>;
export type ProjectItem = Tables<'project_items'>;
export type ProjectItemAssignment = Tables<'project_item_assignments'>;
export type ProjectWeatherForecast = Tables<'project_weather_forecasts'>;
export type WeatherGearRule = Tables<'weather_gear_rules'>;
export type ProjectMemberLoad = Tables<'project_member_loads'>;

export type ProjectStatus = Enums<'project_status'>;
export type ProjectRole = Enums<'project_role'>;
export type MemberStatus = Enums<'member_status'>;
export type ItemScope = Enums<'item_scope'>;
export type ItemStatus = Enums<'item_status'>;

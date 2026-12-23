// ⚠️ FICHIER GÉNÉRÉ — ne pas modifier à la main.
// Source : supabase/migrations/*.sql — régénérer avec `npm run gen:types` dans supabase/tests.
// Format identique à `supabase gen types typescript` (à utiliser dès que Docker est disponible).

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      brands: {
        Row: {
          created_at: string
          id: number
          name: string
          website: string | null
        }
        Insert: {
          created_at?: string
          id?: never
          name: string
          website?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          name?: string
          website?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          icon: string | null
          id: number
          is_shared_by_default: boolean
          name: string
          parent_id: number | null
          slug: string
          sort_order: number
        }
        Insert: {
          icon?: string | null
          id?: never
          is_shared_by_default?: boolean
          name: string
          parent_id?: number | null
          slug: string
          sort_order?: number
        }
        Update: {
          icon?: string | null
          id?: never
          is_shared_by_default?: boolean
          name?: string
          parent_id?: number | null
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          addressee_id: string
          blocked_by: string | null
          created_at: string
          id: string
          requester_id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["friendship_status"]
        }
        Insert: {
          addressee_id: string
          blocked_by?: string | null
          created_at?: string
          id?: string
          requester_id: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Update: {
          addressee_id?: string
          blocked_by?: string | null
          created_at?: string
          id?: string
          requester_id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gear_catalog: {
        Row: {
          barcode: string | null
          brand_id: number | null
          category_id: number
          created_at: string
          id: string
          image_url: string | null
          merged_into_id: string | null
          model_year: number | null
          moderated_at: string | null
          moderated_by: string | null
          name: string
          protects_against: Database["public"]["Enums"]["weather_condition"][]
          rating_avg: number | null
          rating_count: number
          rejection_reason: string | null
          search_vector: unknown | null
          specs: Json
          status: Database["public"]["Enums"]["moderation_status"]
          submitted_by: string | null
          temp_comfort_c: number | null
          temp_limit_c: number | null
          updated_at: string
          volume_l: number | null
          weight_g: number | null
        }
        Insert: {
          barcode?: string | null
          brand_id?: number | null
          category_id: number
          created_at?: string
          id?: string
          image_url?: string | null
          merged_into_id?: string | null
          model_year?: number | null
          moderated_at?: string | null
          moderated_by?: string | null
          name: string
          protects_against?: Database["public"]["Enums"]["weather_condition"][]
          rating_avg?: number | null
          rating_count?: number
          rejection_reason?: string | null
          search_vector?: never
          specs?: Json
          status?: Database["public"]["Enums"]["moderation_status"]
          submitted_by?: string | null
          temp_comfort_c?: number | null
          temp_limit_c?: number | null
          updated_at?: string
          volume_l?: number | null
          weight_g?: number | null
        }
        Update: {
          barcode?: string | null
          brand_id?: number | null
          category_id?: number
          created_at?: string
          id?: string
          image_url?: string | null
          merged_into_id?: string | null
          model_year?: number | null
          moderated_at?: string | null
          moderated_by?: string | null
          name?: string
          protects_against?: Database["public"]["Enums"]["weather_condition"][]
          rating_avg?: number | null
          rating_count?: number
          rejection_reason?: string | null
          search_vector?: never
          specs?: Json
          status?: Database["public"]["Enums"]["moderation_status"]
          submitted_by?: string | null
          temp_comfort_c?: number | null
          temp_limit_c?: number | null
          updated_at?: string
          volume_l?: number | null
          weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "gear_catalog_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "gear_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_moderated_by_fkey"
            columns: ["moderated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gear_catalog_reports: {
        Row: {
          catalog_item_id: string
          created_at: string
          details: string | null
          duplicate_of_id: string | null
          id: string
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          catalog_item_id: string
          created_at?: string
          details?: string | null
          duplicate_of_id?: string | null
          id?: string
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          catalog_item_id?: string
          created_at?: string
          details?: string | null
          duplicate_of_id?: string | null
          id?: string
          reason?: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "gear_catalog_reports_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "gear_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_reports_duplicate_of_id_fkey"
            columns: ["duplicate_of_id"]
            isOneToOne: false
            referencedRelation: "gear_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gear_catalog_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          experience_level: Database["public"]["Enums"]["experience_level"]
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_level?: Database["public"]["Enums"]["experience_level"]
          id: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_level?: Database["public"]["Enums"]["experience_level"]
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      project_item_assignments: {
        Row: {
          assigned_by: string | null
          carried_by: string
          created_at: string
          id: string
          item_id: string
          project_id: string
          quantity: number
        }
        Insert: {
          assigned_by?: string | null
          carried_by: string
          created_at?: string
          id?: string
          item_id: string
          project_id: string
          quantity?: number
        }
        Update: {
          assigned_by?: string | null
          carried_by?: string
          created_at?: string
          id?: string
          item_id?: string
          project_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "assignment_carrier_fk"
            columns: ["project_id", "carried_by"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["project_id", "user_id"]
          },
          {
            foreignKeyName: "assignment_item_fk"
            columns: ["item_id", "project_id"]
            isOneToOne: false
            referencedRelation: "project_items"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "project_item_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_items: {
        Row: {
          added_by: string | null
          catalog_item_id: string | null
          category_id: number | null
          created_at: string
          id: string
          name: string
          notes: string | null
          personal_for: string | null
          project_id: string
          provided_by: string | null
          quantity: number
          scope: Database["public"]["Enums"]["item_scope"]
          status: Database["public"]["Enums"]["item_status"]
          suggested_by_rule_id: number | null
          unit_weight_g: number
          updated_at: string
          user_gear_id: string | null
        }
        Insert: {
          added_by?: string | null
          catalog_item_id?: string | null
          category_id?: number | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          personal_for?: string | null
          project_id: string
          provided_by?: string | null
          quantity?: number
          scope: Database["public"]["Enums"]["item_scope"]
          status?: Database["public"]["Enums"]["item_status"]
          suggested_by_rule_id?: number | null
          unit_weight_g?: number
          updated_at?: string
          user_gear_id?: string | null
        }
        Update: {
          added_by?: string | null
          catalog_item_id?: string | null
          category_id?: number | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          personal_for?: string | null
          project_id?: string
          provided_by?: string | null
          quantity?: number
          scope?: Database["public"]["Enums"]["item_scope"]
          status?: Database["public"]["Enums"]["item_status"]
          suggested_by_rule_id?: number | null
          unit_weight_g?: number
          updated_at?: string
          user_gear_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "personal_for_is_member"
            columns: ["project_id", "personal_for"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["project_id", "user_id"]
          },
          {
            foreignKeyName: "project_items_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "gear_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_items_suggested_by_rule_id_fkey"
            columns: ["suggested_by_rule_id"]
            isOneToOne: false
            referencedRelation: "weather_gear_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_items_user_gear_id_fkey"
            columns: ["user_gear_id"]
            isOneToOne: false
            referencedRelation: "user_gear"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provided_by_is_member"
            columns: ["project_id", "provided_by"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["project_id", "user_id"]
          },
        ]
      }
      project_members: {
        Row: {
          created_at: string
          invited_by: string | null
          joined_at: string | null
          max_carry_weight_g: number | null
          project_id: string
          role: Database["public"]["Enums"]["project_role"]
          status: Database["public"]["Enums"]["member_status"]
          user_id: string
        }
        Insert: {
          created_at?: string
          invited_by?: string | null
          joined_at?: string | null
          max_carry_weight_g?: number | null
          project_id: string
          role?: Database["public"]["Enums"]["project_role"]
          status?: Database["public"]["Enums"]["member_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          joined_at?: string | null
          max_carry_weight_g?: number | null
          project_id?: string
          role?: Database["public"]["Enums"]["project_role"]
          status?: Database["public"]["Enums"]["member_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_weather_forecasts: {
        Row: {
          apparent_temp_min_c: number | null
          fetched_at: string
          forecast_date: string
          gust_kmh: number | null
          id: number
          precip_mm: number | null
          precip_probability: number | null
          project_id: string
          provider: string
          raw: Json | null
          snowfall_cm: number | null
          sunrise: string | null
          sunset: string | null
          temp_max_c: number | null
          temp_min_c: number | null
          uv_index: number | null
          weather_code: number | null
          wind_kmh: number | null
        }
        Insert: {
          apparent_temp_min_c?: number | null
          fetched_at?: string
          forecast_date: string
          gust_kmh?: number | null
          id?: never
          precip_mm?: number | null
          precip_probability?: number | null
          project_id: string
          provider?: string
          raw?: Json | null
          snowfall_cm?: number | null
          sunrise?: string | null
          sunset?: string | null
          temp_max_c?: number | null
          temp_min_c?: number | null
          uv_index?: number | null
          weather_code?: number | null
          wind_kmh?: number | null
        }
        Update: {
          apparent_temp_min_c?: number | null
          fetched_at?: string
          forecast_date?: string
          gust_kmh?: number | null
          id?: never
          precip_mm?: number | null
          precip_probability?: number | null
          project_id?: string
          provider?: string
          raw?: Json | null
          snowfall_cm?: number | null
          sunrise?: string | null
          sunset?: string | null
          temp_max_c?: number | null
          temp_min_c?: number | null
          uv_index?: number | null
          weather_code?: number | null
          wind_kmh?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_weather_forecasts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          description: string | null
          difficulty: number | null
          distance_km: number | null
          elevation_gain_m: number | null
          end_date: string
          id: string
          latitude: number | null
          location_name: string | null
          longitude: number | null
          max_altitude_m: number | null
          owner_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["project_status"]
          title: string
          updated_at: string
          weather_last_fetched_at: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          difficulty?: number | null
          distance_km?: number | null
          elevation_gain_m?: number | null
          end_date: string
          id?: string
          latitude?: number | null
          location_name?: string | null
          longitude?: number | null
          max_altitude_m?: number | null
          owner_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["project_status"]
          title: string
          updated_at?: string
          weather_last_fetched_at?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          difficulty?: number | null
          distance_km?: number | null
          elevation_gain_m?: number | null
          end_date?: string
          id?: string
          latitude?: number | null
          location_name?: string | null
          longitude?: number | null
          max_altitude_m?: number | null
          owner_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["project_status"]
          title?: string
          updated_at?: string
          weather_last_fetched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_gear: {
        Row: {
          archived_at: string | null
          catalog_item_id: string | null
          category_id: number | null
          condition: Database["public"]["Enums"]["gear_condition"]
          created_at: string
          custom_name: string | null
          id: string
          is_favorite: boolean
          is_shareable: boolean
          notes: string | null
          owner_id: string
          purchased_on: string | null
          quantity: number
          rating: number | null
          rating_comfort: number | null
          rating_durability: number | null
          rating_value: number | null
          review: string | null
          updated_at: string
          weight_g: number | null
        }
        Insert: {
          archived_at?: string | null
          catalog_item_id?: string | null
          category_id?: number | null
          condition?: Database["public"]["Enums"]["gear_condition"]
          created_at?: string
          custom_name?: string | null
          id?: string
          is_favorite?: boolean
          is_shareable?: boolean
          notes?: string | null
          owner_id: string
          purchased_on?: string | null
          quantity?: number
          rating?: number | null
          rating_comfort?: number | null
          rating_durability?: number | null
          rating_value?: number | null
          review?: string | null
          updated_at?: string
          weight_g?: number | null
        }
        Update: {
          archived_at?: string | null
          catalog_item_id?: string | null
          category_id?: number | null
          condition?: Database["public"]["Enums"]["gear_condition"]
          created_at?: string
          custom_name?: string | null
          id?: string
          is_favorite?: boolean
          is_shareable?: boolean
          notes?: string | null
          owner_id?: string
          purchased_on?: string | null
          quantity?: number
          rating?: number | null
          rating_comfort?: number | null
          rating_durability?: number | null
          rating_value?: number | null
          review?: string | null
          updated_at?: string
          weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "user_gear_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "gear_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_gear_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_gear_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          cold_sensitivity_offset_c: number
          default_max_carry_weight_g: number | null
          locale: string
          locker_visibility: Database["public"]["Enums"]["visibility"]
          notify_friend_requests: boolean
          notify_project_updates: boolean
          notify_weather_alerts: boolean
          profile_visibility: Database["public"]["Enums"]["visibility"]
          unit_system: Database["public"]["Enums"]["unit_system"]
          updated_at: string
          user_id: string
        }
        Insert: {
          cold_sensitivity_offset_c?: number
          default_max_carry_weight_g?: number | null
          locale?: string
          locker_visibility?: Database["public"]["Enums"]["visibility"]
          notify_friend_requests?: boolean
          notify_project_updates?: boolean
          notify_weather_alerts?: boolean
          profile_visibility?: Database["public"]["Enums"]["visibility"]
          unit_system?: Database["public"]["Enums"]["unit_system"]
          updated_at?: string
          user_id: string
        }
        Update: {
          cold_sensitivity_offset_c?: number
          default_max_carry_weight_g?: number | null
          locale?: string
          locker_visibility?: Database["public"]["Enums"]["visibility"]
          notify_friend_requests?: boolean
          notify_project_updates?: boolean
          notify_weather_alerts?: boolean
          profile_visibility?: Database["public"]["Enums"]["visibility"]
          unit_system?: Database["public"]["Enums"]["unit_system"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_gear_rules: {
        Row: {
          category_id: number
          created_at: string
          id: number
          is_active: boolean
          message: string
          metric: Database["public"]["Enums"]["weather_metric"]
          name: string
          operator: Database["public"]["Enums"]["comparison_operator"]
          priority: Database["public"]["Enums"]["rule_priority"]
          scope_hint: Database["public"]["Enums"]["item_scope"]
          threshold: number
        }
        Insert: {
          category_id: number
          created_at?: string
          id?: never
          is_active?: boolean
          message: string
          metric: Database["public"]["Enums"]["weather_metric"]
          name: string
          operator: Database["public"]["Enums"]["comparison_operator"]
          priority?: Database["public"]["Enums"]["rule_priority"]
          scope_hint?: Database["public"]["Enums"]["item_scope"]
          threshold: number
        }
        Update: {
          category_id?: number
          created_at?: string
          id?: never
          is_active?: boolean
          message?: string
          metric?: Database["public"]["Enums"]["weather_metric"]
          name?: string
          operator?: Database["public"]["Enums"]["comparison_operator"]
          priority?: Database["public"]["Enums"]["rule_priority"]
          scope_hint?: Database["public"]["Enums"]["item_scope"]
          threshold?: number
        }
        Relationships: [
          {
            foreignKeyName: "weather_gear_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      project_member_loads: {
        Row: {
          max_carry_weight_g: number | null
          personal_weight_g: number | null
          project_id: string | null
          shared_weight_g: number | null
          total_weight_g: number | null
          user_id: string | null
        }
        Relationships: []
      }
      project_shared_items_status: {
        Row: {
          assigned_quantity: number | null
          item_id: string | null
          name: string | null
          project_id: string | null
          quantity: number | null
          unassigned_quantity: number | null
          unit_weight_g: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      are_friends: { Args: { a: string; b: string }; Returns: boolean }
      can_view_locker: { Args: { p_owner: string }; Returns: boolean }
      delete_my_account: { Args: never; Returns: undefined }
      is_active_project_member: { Args: { pid: string }; Returns: boolean }
      is_moderator: { Args: never; Returns: boolean }
      is_project_member: { Args: { pid: string }; Returns: boolean }
      is_project_organizer: { Args: { pid: string }; Returns: boolean }
      is_username_available: { Args: { p_username: string }; Returns: boolean }
      refresh_catalog_rating: { Args: { p_item: string }; Returns: undefined }
      system_bypass_active: { Args: never; Returns: boolean }
    }
    Enums: {
      app_role: "user" | "moderator" | "admin"
      comparison_operator: "lt" | "lte" | "gt" | "gte"
      experience_level: "beginner" | "intermediate" | "advanced" | "expert"
      friendship_status: "pending" | "accepted" | "declined" | "blocked"
      gear_condition: "new" | "good" | "worn" | "needs_repair" | "retired"
      item_scope: "personal" | "shared"
      item_status: "to_find" | "planned" | "packed"
      member_status: "invited" | "accepted" | "declined" | "left"
      moderation_status: "pending" | "approved" | "rejected" | "merged"
      project_role: "owner" | "organizer" | "member"
      project_status: "draft" | "planned" | "ongoing" | "completed" | "cancelled"
      report_reason: "duplicate" | "incorrect_data" | "inappropriate" | "spam" | "other"
      report_status: "open" | "resolved" | "dismissed"
      rule_priority: "required" | "recommended"
      unit_system: "metric" | "imperial"
      visibility: "public" | "friends" | "private"
      weather_condition: "rain" | "snow" | "wind" | "cold" | "heat" | "sun"
      weather_metric: "temp_min_c" | "temp_max_c" | "apparent_temp_min_c" | "precip_probability" | "precip_mm" | "snowfall_cm" | "wind_kmh" | "gust_kmh" | "uv_index"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never

export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T] extends { Insert: infer I } ? I : never

export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T] extends { Update: infer U } ? U : never

export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]

export type CompositeTypes<T extends keyof PublicSchema["CompositeTypes"]> = PublicSchema["CompositeTypes"][T]

export const Constants = {
  public: {
    Enums: {
      app_role: ["user", "moderator", "admin"],
      comparison_operator: ["lt", "lte", "gt", "gte"],
      experience_level: ["beginner", "intermediate", "advanced", "expert"],
      friendship_status: ["pending", "accepted", "declined", "blocked"],
      gear_condition: ["new", "good", "worn", "needs_repair", "retired"],
      item_scope: ["personal", "shared"],
      item_status: ["to_find", "planned", "packed"],
      member_status: ["invited", "accepted", "declined", "left"],
      moderation_status: ["pending", "approved", "rejected", "merged"],
      project_role: ["owner", "organizer", "member"],
      project_status: ["draft", "planned", "ongoing", "completed", "cancelled"],
      report_reason: ["duplicate", "incorrect_data", "inappropriate", "spam", "other"],
      report_status: ["open", "resolved", "dismissed"],
      rule_priority: ["required", "recommended"],
      unit_system: ["metric", "imperial"],
      visibility: ["public", "friends", "private"],
      weather_condition: ["rain", "snow", "wind", "cold", "heat", "sun"],
      weather_metric: ["temp_min_c", "temp_max_c", "apparent_temp_min_c", "precip_probability", "precip_mm", "snowfall_cm", "wind_kmh", "gust_kmh", "uv_index"],
    },
  },
} as const

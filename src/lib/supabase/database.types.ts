
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "catalog_members": {
                  Row: {
                    "catalog_id": string,"created_at": string,"invited_by": string | null,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_id": string,"created_at"?: string,"invited_by"?: string | null,"role"?: string,"user_id": string
                  }
                  Update: {
                    "catalog_id"?: string,"created_at"?: string,"invited_by"?: string | null,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalog_members_catalog_id_fkey"
      columns: ["catalog_id"]
isOneToOne: false
      referencedRelation: "catalogs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "catalog_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "catalog_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"catalogs": {
                  Row: {
                    "accent": string,"cover_url": string | null,"created_at": string,"data": NonNullable<Json>,"data_version": number,"id": string,"is_template": boolean,"owner_id": string | null,"published": boolean,"published_at": string | null,"slug": string | null,"stats": Json | null,"template_category": string | null,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accent"?: string,"cover_url"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"data_version"?: number,"id"?: string,"is_template"?: boolean,"owner_id"?: string | null,"published"?: boolean,"published_at"?: string | null,"slug"?: string | null,"stats"?: never,"template_category"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "accent"?: string,"cover_url"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"data_version"?: number,"id"?: string,"is_template"?: boolean,"owner_id"?: string | null,"published"?: boolean,"published_at"?: string | null,"slug"?: string | null,"stats"?: never,"template_category"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalogs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"follows": {
                  Row: {
                    "created_at": string,"follower_id": string,"following_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"follower_id"?: string,"following_id": string
                  }
                  Update: {
                    "created_at"?: string,"follower_id"?: string,"following_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "follows_follower_id_fkey"
      columns: ["follower_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "follows_following_id_fkey"
      columns: ["following_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"bio": string,"created_at": string,"headline": string,"id": string,"is_public": boolean,"location": string,"name": string,"show_email": boolean,"updated_at": string,"username": string,"website": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"bio"?: string,"created_at"?: string,"headline"?: string,"id": string,"is_public"?: boolean,"location"?: string,"name"?: string,"show_email"?: boolean,"updated_at"?: string,"username": string,"website"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"bio"?: string,"created_at"?: string,"headline"?: string,"id"?: string,"is_public"?: boolean,"location"?: string,"name"?: string,"show_email"?: boolean,"updated_at"?: string,"username"?: string,"website"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "catalog_participants":
{ Args: { "p_catalog": string }; Returns: {
              "avatar_url": string,"is_me": boolean,"name": string,"role": string,"user_id": string,"username": string
            }[]
                           },
"catalog_role":
{ Args: { "p_catalog": string }; Returns: string
                           },
"catalog_stats":
{ Args: { "d": Json }; Returns: Json
                           },
"community_catalogs":
{ Args: { "p_username": string }; Returns: {
              "cover_url": string,"id": string,"published_at": string,"slug": string,"stats": Json,"title": string
            }[]
                           },
"community_creators":
{ Args: { "p_filter"?: string,"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_sort"?: string }; Returns: {
              "avatar_url": string,"created_at": string,"email": string,"followers": number,"headline": string,"id": string,"is_following": boolean,"location": string,"name": string,"published": number,"total": number,"username": string
            }[]
                           },
"community_profile":
{ Args: { "p_username": string }; Returns: {
              "avatar_url": string,"bio": string,"created_at": string,"email": string,"followers": number,"following": number,"headline": string,"id": string,"is_following": boolean,"is_me": boolean,"is_public": boolean,"location": string,"name": string,"published": number,"username": string,"website": string
            }[]
                           },
"community_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "creators": number,"follows": number,"new_this_week": number,"public_catalogs": number
            }[]
                           },
"find_invitees":
{ Args: { "p_query": string }; Returns: {
              "avatar_url": string,"name": string,"user_id": string,"username": string
            }[]
                           },
"get_published_catalog":
{ Args: { "p_slug": string }; Returns: {
              "accent": string,"cover_url": string,"data": Json,"id": string,"title": string,"updated_at": string
            }[]
                           },
"is_public_profile":
{ Args: { "p_id": string }; Returns: boolean
                           },
"make_username":
{ Args: { "base": string }; Returns: string
                           },
"owns_catalog_image":
{ Args: { "name": string }; Returns: boolean
                           },
"shared_catalogs":
{ Args: Record<PropertyKey, never>; Returns: {
              "accent": string,"cover_url": string,"created_at": string,"id": string,"owner_avatar_url": string,"owner_id": string,"owner_name": string,"owner_username": string,"published": boolean,"role": string,"slug": string,"stats": Json,"title": string,"updated_at": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const

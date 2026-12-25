// Automatisch erzeugt aus supabase/schema.sql – nicht von Hand ändern.
// Neu erzeugen: tools/local-supabase/gen-types.sh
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
      ai_usage: {
        Row: {
          call_count: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          call_count?: number
          day: string
          user_id?: string
        }
        Update: {
          call_count?: number
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      glass_rules: {
        Row: {
          color: Database["public"]["Enums"]["wine_color"]
          created_at: string
          glass: Database["public"]["Enums"]["glass_key"]
          id: string
          key: string
          key_type: Database["public"]["Enums"]["glass_rule_key_type"]
          label: string
          matched_entry: string | null
          reason: string | null
          source: Database["public"]["Enums"]["glass_rule_source"]
          sparkling: boolean
          sweet: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: Database["public"]["Enums"]["wine_color"]
          created_at?: string
          glass: Database["public"]["Enums"]["glass_key"]
          id?: string
          key: string
          key_type: Database["public"]["Enums"]["glass_rule_key_type"]
          label: string
          matched_entry?: string | null
          reason?: string | null
          source: Database["public"]["Enums"]["glass_rule_source"]
          sparkling?: boolean
          sweet?: boolean
          user_id?: string
        }
        Update: {
          color?: Database["public"]["Enums"]["wine_color"]
          created_at?: string
          glass?: Database["public"]["Enums"]["glass_key"]
          id?: string
          key?: string
          key_type?: Database["public"]["Enums"]["glass_rule_key_type"]
          label?: string
          matched_entry?: string | null
          reason?: string | null
          source?: Database["public"]["Enums"]["glass_rule_source"]
          sparkling?: boolean
          sweet?: boolean
          user_id?: string
        }
        Relationships: []
      }
      keepalive: {
        Row: {
          id: number
          ping_count: number
          pinged_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          ping_count?: number
          pinged_at?: string
        }
        Update: {
          id?: number
          ping_count?: number
          pinged_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      stock: {
        Row: {
          bottle_count: number
          created_at: string
          id: string
          location_detail: string | null
          location_id: string
          updated_at: string
          user_id: string
          wine_id: string
        }
        ComputedFields: never
        Insert: {
          bottle_count?: number
          created_at?: string
          id?: string
          location_detail?: string | null
          location_id: string
          updated_at?: string
          user_id?: string
          wine_id: string
        }
        Update: {
          bottle_count?: number
          created_at?: string
          id?: string
          location_detail?: string | null
          location_id?: string
          updated_at?: string
          user_id?: string
          wine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_location_fkey"
            columns: ["location_id", "user_id"]
            referencedRelation: "locations"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "stock_wine_fkey"
            columns: ["wine_id", "user_id"]
            referencedRelation: "wines"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      wines: {
        Row: {
          appellation: string | null
          color: Database["public"]["Enums"]["wine_color"]
          country: string | null
          created_at: string
          gift_from: string | null
          glass: Database["public"]["Enums"]["glass_key"]
          glass_match: string | null
          glass_reason: string | null
          glass_source: Database["public"]["Enums"]["glass_source"]
          grapes: string[]
          id: string
          info_decant: string | null
          info_description: string | null
          info_drink_from: number | null
          info_drink_until: number | null
          info_food: string[]
          info_serving_temp: string | null
          info_source: Database["public"]["Enums"]["info_source"] | null
          info_taste: number[] | null
          label_photo_path: string | null
          name: string
          notes: string | null
          oaked: boolean | null
          producer: string | null
          purchase_price: number | null
          purchased_at: string | null
          rating: number | null
          region: string | null
          source_type: Database["public"]["Enums"]["source_type"]
          sparkling: boolean
          sweet: boolean
          updated_at: string
          user_id: string
          vintage: number | null
        }
        ComputedFields: never
        Insert: {
          appellation?: string | null
          color: Database["public"]["Enums"]["wine_color"]
          country?: string | null
          created_at?: string
          gift_from?: string | null
          glass: Database["public"]["Enums"]["glass_key"]
          glass_match?: string | null
          glass_reason?: string | null
          glass_source: Database["public"]["Enums"]["glass_source"]
          grapes?: string[]
          id?: string
          info_decant?: string | null
          info_description?: string | null
          info_drink_from?: number | null
          info_drink_until?: number | null
          info_food?: string[]
          info_serving_temp?: string | null
          info_source?: Database["public"]["Enums"]["info_source"] | null
          info_taste?: number[] | null
          label_photo_path?: string | null
          name: string
          notes?: string | null
          oaked?: boolean | null
          producer?: string | null
          purchase_price?: number | null
          purchased_at?: string | null
          rating?: number | null
          region?: string | null
          source_type?: Database["public"]["Enums"]["source_type"]
          sparkling?: boolean
          sweet?: boolean
          updated_at?: string
          user_id?: string
          vintage?: number | null
        }
        Update: {
          appellation?: string | null
          color?: Database["public"]["Enums"]["wine_color"]
          country?: string | null
          created_at?: string
          gift_from?: string | null
          glass?: Database["public"]["Enums"]["glass_key"]
          glass_match?: string | null
          glass_reason?: string | null
          glass_source?: Database["public"]["Enums"]["glass_source"]
          grapes?: string[]
          id?: string
          info_decant?: string | null
          info_description?: string | null
          info_drink_from?: number | null
          info_drink_until?: number | null
          info_food?: string[]
          info_serving_temp?: string | null
          info_source?: Database["public"]["Enums"]["info_source"] | null
          info_taste?: number[] | null
          label_photo_path?: string | null
          name?: string
          notes?: string | null
          oaked?: boolean | null
          producer?: string | null
          purchase_price?: number | null
          purchased_at?: string | null
          rating?: number | null
          region?: string | null
          source_type?: Database["public"]["Enums"]["source_type"]
          sparkling?: boolean
          sweet?: boolean
          updated_at?: string
          user_id?: string
          vintage?: number | null
        }
        Relationships: []
      }
      wishlist: {
        Row: {
          appellation: string | null
          bought_at: string | null
          buy_url: string | null
          color: Database["public"]["Enums"]["wine_color"] | null
          country: string | null
          created_at: string
          glass: Database["public"]["Enums"]["glass_key"] | null
          glass_match: string | null
          glass_reason: string | null
          glass_source: Database["public"]["Enums"]["glass_source"] | null
          grapes: string[]
          id: string
          info_decant: string | null
          info_description: string | null
          info_drink_from: number | null
          info_drink_until: number | null
          info_food: string[]
          info_serving_temp: string | null
          info_source: Database["public"]["Enums"]["info_source"] | null
          info_taste: number[] | null
          label_photo_path: string | null
          name: string
          notes: string | null
          oaked: boolean | null
          price_seen: number | null
          producer: string | null
          rating: number | null
          region: string | null
          seen_at: string | null
          seen_on: string
          sparkling: boolean
          sweet: boolean
          updated_at: string
          user_id: string
          vintage: number | null
        }
        ComputedFields: never
        Insert: {
          appellation?: string | null
          bought_at?: string | null
          buy_url?: string | null
          color?: Database["public"]["Enums"]["wine_color"] | null
          country?: string | null
          created_at?: string
          glass?: Database["public"]["Enums"]["glass_key"] | null
          glass_match?: string | null
          glass_reason?: string | null
          glass_source?: Database["public"]["Enums"]["glass_source"] | null
          grapes?: string[]
          id?: string
          info_decant?: string | null
          info_description?: string | null
          info_drink_from?: number | null
          info_drink_until?: number | null
          info_food?: string[]
          info_serving_temp?: string | null
          info_source?: Database["public"]["Enums"]["info_source"] | null
          info_taste?: number[] | null
          label_photo_path?: string | null
          name: string
          notes?: string | null
          oaked?: boolean | null
          price_seen?: number | null
          producer?: string | null
          rating?: number | null
          region?: string | null
          seen_at?: string | null
          seen_on?: string
          sparkling?: boolean
          sweet?: boolean
          updated_at?: string
          user_id?: string
          vintage?: number | null
        }
        Update: {
          appellation?: string | null
          bought_at?: string | null
          buy_url?: string | null
          color?: Database["public"]["Enums"]["wine_color"] | null
          country?: string | null
          created_at?: string
          glass?: Database["public"]["Enums"]["glass_key"] | null
          glass_match?: string | null
          glass_reason?: string | null
          glass_source?: Database["public"]["Enums"]["glass_source"] | null
          grapes?: string[]
          id?: string
          info_decant?: string | null
          info_description?: string | null
          info_drink_from?: number | null
          info_drink_until?: number | null
          info_food?: string[]
          info_serving_temp?: string | null
          info_source?: Database["public"]["Enums"]["info_source"] | null
          info_taste?: number[] | null
          label_photo_path?: string | null
          name?: string
          notes?: string | null
          oaked?: boolean | null
          price_seen?: number | null
          producer?: string | null
          rating?: number | null
          region?: string | null
          seen_at?: string | null
          seen_on?: string
          sparkling?: boolean
          sweet?: boolean
          updated_at?: string
          user_id?: string
          vintage?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_bottles: {
        Args: { p_stock: Json; p_wine_id: string }
        Returns: boolean
      }
      adjust_stock: {
        Args: { p_delta: number; p_location_id: string; p_wine_id: string }
        Returns: number
      }
      create_wine: { Args: { p_stock: Json; p_wine: Json }; Returns: string }
      ensure_default_locations: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "locations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      keepalive_ping: { Args: Record<PropertyKey, never>; Returns: string }
      move_stock: {
        Args: {
          p_count: number
          p_from: string
          p_to: string
          p_wine_id: string
        }
        Returns: boolean
      }
      update_wine: {
        Args: { p_stock: Json; p_wine: Json; p_wine_id: string }
        Returns: boolean
      }
      use_ai_call: { Args: Record<PropertyKey, never>; Returns: number }
    }
    Enums: {
      glass_key:
        | "cabernet_merlot"
        | "pinot_noir"
        | "syrah_shiraz"
        | "sauvignon_blanc"
        | "riesling"
        | "chardonnay"
      glass_rule_key_type: "appellation" | "region" | "grape"
      glass_rule_source: "manuell" | "ki"
      glass_source:
        | "riedel_liste"
        | "eigene_regel"
        | "ki"
        | "standard"
        | "manuell"
      info_source: "ki" | "bearbeitet"
      source_type: "gekauft" | "geschenkt"
      wine_color: "rot" | "weiss" | "rose"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      glass_key: [
        "cabernet_merlot",
        "pinot_noir",
        "syrah_shiraz",
        "sauvignon_blanc",
        "riesling",
        "chardonnay",
      ],
      glass_rule_key_type: ["appellation", "region", "grape"],
      glass_rule_source: ["manuell", "ki"],
      glass_source: [
        "riedel_liste",
        "eigene_regel",
        "ki",
        "standard",
        "manuell",
      ],
      info_source: ["ki", "bearbeitet"],
      source_type: ["gekauft", "geschenkt"],
      wine_color: ["rot", "weiss", "rose"],
    },
  },
} as const

/**
 * Generated from the NewsJack Supabase schema on 4 September 2026.
 * Regenerate after applying migrations; do not hand-maintain table shapes.
 * The two service-role claim RPCs include the pending local migrations.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.5'
  }
  public: {
    Tables: {
      ai_health_probes: {
        Row: {
          healthy_count: number
          id: string
          models: Json
          probed_at: string
          status: string
          total_count: number
        }
        Insert: {
          healthy_count: number
          id?: string
          models?: Json
          probed_at?: string
          status: string
          total_count: number
        }
        Update: {
          healthy_count?: number
          id?: string
          models?: Json
          probed_at?: string
          status?: string
          total_count?: number
        }
        Relationships: []
      }
      briefings: {
        Row: {
          created_at: string
          date: string
          headline: string
          intro: string
          min_relevance_score: number
          stories: Json
          story_count: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          headline: string
          intro: string
          min_relevance_score: number
          stories: Json
          story_count: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          headline?: string
          intro?: string
          min_relevance_score?: number
          stories?: Json
          story_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      community_cache: {
        Row: {
          cache_key: string
          cached_at: string
          id: string
          industry_slug: string
          payload: Json
          source_kind: string
        }
        Insert: {
          cache_key: string
          cached_at?: string
          id?: string
          industry_slug: string
          payload?: Json
          source_kind: string
        }
        Update: {
          cache_key?: string
          cached_at?: string
          id?: string
          industry_slug?: string
          payload?: Json
          source_kind?: string
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string
          name: string
          type: string
        }
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          type: string
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          type?: string
        }
        Relationships: []
      }
      daily_usage: {
        Row: {
          content_generated: number | null
          created_at: string | null
          date: string
          id: string
          refines_used: number
          roasts_used: number
          stories_viewed: number | null
          user_id: string
        }
        Insert: {
          content_generated?: number | null
          created_at?: string | null
          date?: string
          id?: string
          refines_used?: number
          roasts_used?: number
          stories_viewed?: number | null
          user_id: string
        }
        Update: {
          content_generated?: number | null
          created_at?: string | null
          date?: string
          id?: string
          refines_used?: number
          roasts_used?: number
          stories_viewed?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'daily_usage_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      disabled_global_sources: {
        Row: {
          created_at: string
          id: string
          industry_slug: string
          source_name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          industry_slug: string
          source_name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          industry_slug?: string
          source_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'disabled_global_sources_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      email_subscriptions: {
        Row: {
          email: string
          source: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          email: string
          source?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          email?: string
          source?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'email_subscriptions_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      generated_content: {
        Row: {
          content: string
          controls: Json | null
          created_at: string | null
          error_message: string | null
          format: string | null
          generation_settings: Json | null
          id: string
          is_published: boolean | null
          original_content: string | null
          platform: string
          published_at: string | null
          published_url: string | null
          refine_count: number
          scheduled_for: string | null
          source: string | null
          status: string
          story_id: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          controls?: Json | null
          created_at?: string | null
          error_message?: string | null
          format?: string | null
          generation_settings?: Json | null
          id?: string
          is_published?: boolean | null
          original_content?: string | null
          platform: string
          published_at?: string | null
          published_url?: string | null
          refine_count?: number
          scheduled_for?: string | null
          source?: string | null
          status?: string
          story_id?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          controls?: Json | null
          created_at?: string | null
          error_message?: string | null
          format?: string | null
          generation_settings?: Json | null
          id?: string
          is_published?: boolean | null
          original_content?: string | null
          platform?: string
          published_at?: string | null
          published_url?: string | null
          refine_count?: number
          scheduled_for?: string | null
          source?: string | null
          status?: string
          story_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'generated_content_story_id_fkey'
            columns: ['story_id']
            isOneToOne: false
            referencedRelation: 'stories'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'generated_content_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      lead_captures: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          source: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          source: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          source?: string
        }
        Relationships: []
      }
      mcp_logs: {
        Row: {
          auth_type: string
          client_id: string | null
          created_at: string
          duration_ms: number
          error_message: string | null
          id: string
          request_id: string | null
          status: string
          tool_name: string
          user_id: string | null
        }
        Insert: {
          auth_type: string
          client_id?: string | null
          created_at?: string
          duration_ms?: number
          error_message?: string | null
          id?: string
          request_id?: string | null
          status: string
          tool_name: string
          user_id?: string | null
        }
        Update: {
          auth_type?: string
          client_id?: string | null
          created_at?: string
          duration_ms?: number
          error_message?: string | null
          id?: string
          request_id?: string | null
          status?: string
          tool_name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'mcp_logs_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      mcp_oauth_clients: {
        Row: {
          client_id: string
          client_name: string
          client_secret: string | null
          created_at: string
          id: string
          is_first_party: boolean
          redirect_uris: string[]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          client_id: string
          client_name: string
          client_secret?: string | null
          created_at?: string
          id?: string
          is_first_party?: boolean
          redirect_uris?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          client_id?: string
          client_name?: string
          client_secret?: string | null
          created_at?: string
          id?: string
          is_first_party?: boolean
          redirect_uris?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'mcp_oauth_clients_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      mcp_oauth_codes: {
        Row: {
          client_id: string
          code: string
          code_challenge: string
          code_challenge_method: string
          created_at: string
          expires_at: string
          id: string
          redirect_uri: string
          scope: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          client_id: string
          code: string
          code_challenge: string
          code_challenge_method?: string
          created_at?: string
          expires_at?: string
          id?: string
          redirect_uri: string
          scope?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          code?: string
          code_challenge?: string
          code_challenge_method?: string
          created_at?: string
          expires_at?: string
          id?: string
          redirect_uri?: string
          scope?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'mcp_oauth_codes_client_id_fkey'
            columns: ['client_id']
            isOneToOne: false
            referencedRelation: 'mcp_oauth_clients'
            referencedColumns: ['client_id']
          },
          {
            foreignKeyName: 'mcp_oauth_codes_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      mcp_oauth_tokens: {
        Row: {
          client_id: string
          created_at: string
          expires_at: string
          id: string
          last_used_at: string | null
          refresh_token_hash: string | null
          revoked_at: string | null
          scope: string
          token_hash: string
          user_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          refresh_token_hash?: string | null
          revoked_at?: string | null
          scope?: string
          token_hash: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          refresh_token_hash?: string | null
          revoked_at?: string | null
          scope?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'mcp_oauth_tokens_client_id_fkey'
            columns: ['client_id']
            isOneToOne: false
            referencedRelation: 'mcp_oauth_clients'
            referencedColumns: ['client_id']
          },
          {
            foreignKeyName: 'mcp_oauth_tokens_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      newsjack_api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'newsjack_api_keys_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      post_roasts: {
        Row: {
          created_at: string
          id: string
          ip_hash: string | null
          overall_score: number | null
          platform: string
          post: string
          roast: Json
          share_id: string | null
          source: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          ip_hash?: string | null
          overall_score?: number | null
          platform: string
          post: string
          roast: Json
          share_id?: string | null
          source?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip_hash?: string | null
          overall_score?: number | null
          platform?: string
          post?: string
          roast?: Json
          share_id?: string | null
          source?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'post_roasts_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      processed_webhook_events: {
        Row: {
          event_id: string
          event_type: string
          id: string
          processed_at: string | null
        }
        Insert: {
          event_id: string
          event_type: string
          id?: string
          processed_at?: string | null
        }
        Update: {
          event_id?: string
          event_type?: string
          id?: string
          processed_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string
          full_name: string | null
          id: string
          last_manual_scan_at: string | null
          onboarded_at: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email: string
          full_name?: string | null
          id: string
          last_manual_scan_at?: string | null
          onboarded_at?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string
          full_name?: string | null
          id?: string
          last_manual_scan_at?: string | null
          onboarded_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      public_roast_usage: {
        Row: {
          count: number
          date: string
          ip_hash: string
        }
        Insert: {
          count?: number
          date?: string
          ip_hash: string
        }
        Update: {
          count?: number
          date?: string
          ip_hash?: string
        }
        Relationships: []
      }
      scan_rejections: {
        Row: {
          focus_key: string
          industry_slug: string
          relevance: number
          scored_at: string
          url: string
        }
        Insert: {
          focus_key: string
          industry_slug: string
          relevance: number
          scored_at?: string
          url: string
        }
        Update: {
          focus_key?: string
          industry_slug?: string
          relevance?: number
          scored_at?: string
          url?: string
        }
        Relationships: []
      }
      social_accounts: {
        Row: {
          access_token_enc: string
          created_at: string
          display_name: string | null
          expires_at: string | null
          id: string
          invalid_at: string | null
          invalid_reason: string | null
          provider: string
          provider_account_id: string
          refresh_token_enc: string | null
          scopes: string[]
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token_enc: string
          created_at?: string
          display_name?: string | null
          expires_at?: string | null
          id?: string
          invalid_at?: string | null
          invalid_reason?: string | null
          provider: string
          provider_account_id: string
          refresh_token_enc?: string | null
          scopes?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token_enc?: string
          created_at?: string
          display_name?: string | null
          expires_at?: string | null
          id?: string
          invalid_at?: string | null
          invalid_reason?: string | null
          provider?: string
          provider_account_id?: string
          refresh_token_enc?: string | null
          scopes?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      social_publish_attempts: {
        Row: {
          content_id: string | null
          created_at: string
          error_message: string | null
          id: string
          provider: string
          published_url: string | null
          succeeded: boolean
          user_id: string
        }
        Insert: {
          content_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          provider: string
          published_url?: string | null
          succeeded: boolean
          user_id: string
        }
        Update: {
          content_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          provider?: string
          published_url?: string | null
          succeeded?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'social_publish_attempts_content_id_fkey'
            columns: ['content_id']
            isOneToOne: false
            referencedRelation: 'generated_content'
            referencedColumns: ['id']
          },
        ]
      }
      stories: {
        Row: {
          detected_at: string | null
          expires_at: string | null
          id: string
          jev_ambiguous: boolean | null
          jev_cost_usd: number | null
          jev_model: string | null
          jev_relevance: number | null
          jev_scored_at: string | null
          metadata: Json | null
          relevance_score: number | null
          source_name: string | null
          status: string | null
          summary: string | null
          title: string
          urgency: string | null
          url: string | null
          user_id: string
        }
        Insert: {
          detected_at?: string | null
          expires_at?: string | null
          id?: string
          jev_ambiguous?: boolean | null
          jev_cost_usd?: number | null
          jev_model?: string | null
          jev_relevance?: number | null
          jev_scored_at?: string | null
          metadata?: Json | null
          relevance_score?: number | null
          source_name?: string | null
          status?: string | null
          summary?: string | null
          title: string
          urgency?: string | null
          url?: string | null
          user_id: string
        }
        Update: {
          detected_at?: string | null
          expires_at?: string | null
          id?: string
          jev_ambiguous?: boolean | null
          jev_cost_usd?: number | null
          jev_model?: string | null
          jev_relevance?: number | null
          jev_scored_at?: string | null
          metadata?: Json | null
          relevance_score?: number | null
          source_name?: string | null
          status?: string | null
          summary?: string | null
          title?: string
          urgency?: string | null
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'stories_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      subscriptions: {
        Row: {
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          id: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tier: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'subscriptions_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      tier_limits: {
        Row: {
          has_api_access: boolean
          has_custom_voice: boolean
          has_email_alerts: boolean
          industries_limit: number
          price_monthly: number
          roasts_per_day: number
          stories_per_day: number
          tier: string
        }
        Insert: {
          has_api_access?: boolean
          has_custom_voice?: boolean
          has_email_alerts?: boolean
          industries_limit: number
          price_monthly: number
          roasts_per_day?: number
          stories_per_day: number
          tier: string
        }
        Update: {
          has_api_access?: boolean
          has_custom_voice?: boolean
          has_email_alerts?: boolean
          industries_limit?: number
          price_monthly?: number
          roasts_per_day?: number
          stories_per_day?: number
          tier?: string
        }
        Relationships: []
      }
      usage: {
        Row: {
          content_generated: number | null
          created_at: string | null
          id: string
          period_end: string
          period_start: string
          stories_detected: number | null
          user_id: string
        }
        Insert: {
          content_generated?: number | null
          created_at?: string | null
          id?: string
          period_end: string
          period_start: string
          stories_detected?: number | null
          user_id: string
        }
        Update: {
          content_generated?: number | null
          created_at?: string | null
          id?: string
          period_end?: string
          period_start?: string
          stories_detected?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'usage_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      user_industries: {
        Row: {
          created_at: string | null
          custom_keywords: string[] | null
          focus: string | null
          id: string
          industry_slug: string
          is_active: boolean | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          custom_keywords?: string[] | null
          focus?: string | null
          id?: string
          industry_slug: string
          is_active?: boolean | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          custom_keywords?: string[] | null
          focus?: string | null
          id?: string
          industry_slug?: string
          is_active?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'user_industries_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      user_keywords: {
        Row: {
          created_at: string
          id: string
          keyword: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          keyword: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          keyword?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'user_keywords_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      user_preferences: {
        Row: {
          generate_settings: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          generate_settings?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          generate_settings?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'user_preferences_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      user_sources: {
        Row: {
          created_at: string
          id: string
          industry_slug: string
          is_active: boolean
          is_custom: boolean
          name: string
          url: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          industry_slug: string
          is_active?: boolean
          is_custom?: boolean
          name: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          industry_slug?: string
          is_active?: boolean
          is_custom?: boolean
          name?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'user_sources_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      voice_profiles: {
        Row: {
          allow_em_dashes: boolean
          allow_emojis: boolean
          allow_hashtags: boolean
          avoid_words: string[]
          created_at: string
          default_formality: number
          default_heat: number
          default_humanise: number
          default_include_source: boolean
          default_length: string
          generation: Json
          id: string
          is_default: boolean
          name: string
          positions: string[]
          sample_posts: string[]
          sign_off: string | null
          tone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          allow_em_dashes?: boolean
          allow_emojis?: boolean
          allow_hashtags?: boolean
          avoid_words?: string[]
          created_at?: string
          default_formality?: number
          default_heat?: number
          default_humanise?: number
          default_include_source?: boolean
          default_length?: string
          generation?: Json
          id?: string
          is_default?: boolean
          name?: string
          positions?: string[]
          sample_posts?: string[]
          sign_off?: string | null
          tone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_em_dashes?: boolean
          allow_emojis?: boolean
          allow_hashtags?: boolean
          avoid_words?: string[]
          created_at?: string
          default_formality?: number
          default_heat?: number
          default_humanise?: number
          default_include_source?: boolean
          default_length?: string
          generation?: Json
          id?: string
          is_default?: boolean
          name?: string
          positions?: string[]
          sample_posts?: string[]
          sign_off?: string | null
          tone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'voice_profiles_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_view_stories: { Args: { p_user_id: string }; Returns: boolean }
      claim_generation: { Args: never; Returns: number }
      claim_generation_for_user: { Args: { p_user_id: string }; Returns: number }
      claim_public_roast: {
        Args: { p_global_limit: number; p_ip_hash: string; p_per_ip_limit: number }
        Returns: string
      }
      claim_refine: { Args: never; Returns: number }
      claim_roast: { Args: never; Returns: number }
      claim_roast_for_user: { Args: { p_user_id: string }; Returns: number }
      cleanup_old_webhook_events: { Args: never; Returns: undefined }
      increment_content_generated: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      increment_stories_viewed: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      nj_add_source: {
        Args: {
          p_industry_slug: string
          p_key_hash: string
          p_name: string
          p_url: string
        }
        Returns: Json
      }
      nj_cancel_scheduled: {
        Args: { p_content_id: string; p_key_hash: string }
        Returns: boolean
      }
      nj_disable_global_source: {
        Args: {
          p_industry_slug: string
          p_key_hash: string
          p_source_name: string
        }
        Returns: Json
      }
      nj_enable_global_source: {
        Args: { p_key_hash: string; p_source_name: string }
        Returns: Json
      }
      nj_get_generation_config: { Args: { p_key_hash: string }; Returns: Json }
      nj_get_story: {
        Args: { p_key_hash: string; p_story_id: string }
        Returns: {
          detected_at: string | null
          expires_at: string | null
          id: string
          metadata: Json | null
          relevance_score: number | null
          source_name: string | null
          status: string | null
          summary: string | null
          title: string
          urgency: string | null
          url: string | null
          user_id: string
        }
        SetofOptions: {
          from: '*'
          to: 'stories'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      nj_get_trend_stories: {
        Args: { p_key_hash: string; p_limit?: number }
        Returns: {
          detected_at: string | null
          expires_at: string | null
          id: string
          metadata: Json | null
          relevance_score: number | null
          source_name: string | null
          status: string | null
          summary: string | null
          title: string
          urgency: string | null
          url: string | null
          user_id: string
        }[]
        SetofOptions: {
          from: '*'
          to: 'stories'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      nj_get_voice_profile: { Args: { p_key_hash: string }; Returns: Json }
      nj_list_scheduled: {
        Args: { p_key_hash: string; p_limit?: number; p_status?: string }
        Returns: Json
      }
      nj_list_sources: { Args: { p_key_hash: string }; Returns: Json }
      nj_list_stories: {
        Args: {
          p_key_hash: string
          p_limit?: number
          p_min_relevance?: number
          p_sort_by?: string
        }
        Returns: {
          detected_at: string | null
          expires_at: string | null
          id: string
          metadata: Json | null
          relevance_score: number | null
          source_name: string | null
          status: string | null
          summary: string | null
          title: string
          urgency: string | null
          url: string | null
          user_id: string
        }[]
        SetofOptions: {
          from: '*'
          to: 'stories'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      nj_mark_posted: {
        Args: {
          p_content_id: string
          p_key_hash: string
          p_published_url?: string
        }
        Returns: Json
      }
      nj_remove_source: {
        Args: { p_key_hash: string; p_source_id: string }
        Returns: boolean
      }
      nj_save_generation_config: {
        Args: { p_config: Json; p_key_hash: string }
        Returns: Json
      }
      nj_save_voice_profile: {
        Args: {
          p_allow_em_dashes?: boolean
          p_allow_emojis?: boolean
          p_allow_hashtags?: boolean
          p_avoid_words?: string[]
          p_key_hash: string
          p_name?: string
          p_sample_posts?: string[]
          p_sign_off?: string
          p_tone?: string
        }
        Returns: Json
      }
      nj_schedule_post: {
        Args: {
          p_content?: string
          p_content_id?: string
          p_key_hash: string
          p_platform?: string
          p_scheduled_for?: string
          p_story_id?: string
          p_title?: string
        }
        Returns: Json
      }
      nj_toggle_source: {
        Args: { p_active: boolean; p_key_hash: string; p_source_id: string }
        Returns: Json
      }
      record_mcp_log: {
        Args: {
          p_auth_type: string
          p_client_id: string
          p_duration_ms: number
          p_error_message?: string
          p_request_id?: string
          p_status: string
          p_tool_name: string
          p_user_id: string
        }
        Returns: string
      }
      replace_user_keywords: { Args: { p_keywords: string[] }; Returns: undefined }
      release_generation: { Args: { p_user_id: string }; Returns: number }
      verify_api_key: {
        Args: { p_key_hash: string }
        Returns: {
          key_id: string
          key_name: string
          user_id: string
        }[]
      }
      verify_mcp_token: {
        Args: { p_token_hash: string }
        Returns: {
          client_id: string
          scope: string
          token_id: string
          user_id: string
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

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

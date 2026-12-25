export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      committees: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      event_guests: {
        Row: {
          chapter_id: string
          checked_in_at: string | null
          created_at: string
          email: string | null
          event_id: string
          id: string
          invited: boolean
          method: string | null
          name: string
          organization: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string
          checked_in_at?: string | null
          created_at?: string
          email?: string | null
          event_id?: string
          id?: string
          invited?: boolean
          method?: string | null
          name?: string
          organization?: string | null
        }
        Update: {
          chapter_id?: string
          checked_in_at?: string | null
          created_at?: string
          email?: string | null
          event_id?: string
          id?: string
          invited?: boolean
          method?: string | null
          name?: string
          organization?: string | null
        }
        Relationships: []
      }
      alumni: {
        Row: {
          is_advisor: boolean
          chapter_id: string
          avatar_url: string | null
          bio: string | null
          chapter: string | null
          created_at: string
          crossing_year: number | null
          current_company: string | null
          current_position: string | null
          degree: string | null
          email: string | null
          full_name: string
          graduation_year: number
          id: string
          industry: string | null
          is_featured: boolean | null
          line_label: string | null
          line_name: string | null
          line_order: number | null
          linkedin_url: string | null
          location: string | null
          phone: string | null
          phone_public: boolean | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          is_advisor?: boolean
          chapter_id?: string
          avatar_url?: string | null
          bio?: string | null
          chapter?: string | null
          created_at?: string
          crossing_year?: number | null
          current_company?: string | null
          current_position?: string | null
          degree?: string | null
          email?: string | null
          full_name: string
          graduation_year: number
          id?: string
          industry?: string | null
          is_featured?: boolean | null
          line_label?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          phone?: string | null
          phone_public?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          is_advisor?: boolean
          chapter_id?: string
          avatar_url?: string | null
          bio?: string | null
          chapter?: string | null
          created_at?: string
          crossing_year?: number | null
          current_company?: string | null
          current_position?: string | null
          degree?: string | null
          email?: string | null
          full_name?: string
          graduation_year?: number
          id?: string
          industry?: string | null
          is_featured?: boolean | null
          line_label?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          phone?: string | null
          phone_public?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      attendance: {
        Row: {
          method: string
          reason: string | null
          recorded_by: string | null
          status: string
          checked_in_at: string
          event_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          method?: string
          reason?: string | null
          recorded_by?: string | null
          status?: string
          checked_in_at?: string
          event_id: string
          id?: string
          user_id: string
        }
        Update: {
          method?: string
          reason?: string | null
          recorded_by?: string | null
          status?: string
          checked_in_at?: string
          event_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          chapter_id: string | null
          action_type: string
          created_at: string
          details: Json | null
          id: string
          source: string
          target_id: string | null
          target_type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string | null
          action_type: string
          created_at?: string
          details?: Json | null
          id?: string
          source?: string
          target_id?: string | null
          target_type?: string | null
          user_id?: string | null
        }
        Update: {
          chapter_id?: string | null
          action_type?: string
          created_at?: string
          details?: Json | null
          id?: string
          source?: string
          target_id?: string | null
          target_type?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      channel_members: {
        Row: {
          channel_id: string | null
          id: string
          joined_at: string
          last_read_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel_id?: string | null
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string | null
        }
        Update: {
          channel_id?: string | null
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channel_members_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      channels: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_pinned: boolean
          is_private: boolean | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_pinned?: boolean
          is_private?: boolean | null
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_pinned?: boolean
          is_private?: boolean | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      chapter_settings: {
        Row: {
          attendance_threshold_pct: number | null
          chapter_name: string | null
          charter_year: number | null
          dues_amount_cents: number | null
          id: string
          semester: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_threshold_pct?: number | null
          chapter_name?: string | null
          charter_year?: number | null
          dues_amount_cents?: number | null
          id?: string
          semester?: string | null
          updated_at?: string
        }
        Update: {
          attendance_threshold_pct?: number | null
          chapter_name?: string | null
          charter_year?: number | null
          dues_amount_cents?: number | null
          id?: string
          semester?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      direct_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          read_at: string | null
          recipient_id: string | null
          sender_id: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id?: string | null
          sender_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id?: string | null
          sender_id?: string | null
        }
        Relationships: []
      }
      chapter_memberships: {
        Row: {
          is_advisor: boolean
          chapter_id: string
          created_at: string
          id: string
          is_primary: boolean
          role: Database["public"]["Enums"]["app_role"]
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          is_advisor?: boolean
          chapter_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          user_id?: string
        }
        Update: {
          is_advisor?: boolean
          chapter_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_memberships_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          attendance_threshold: number
          guest_retention_days: number
          timezone: string
          chapter_type: string
          created_at: string
          description: string | null
          id: string
          join_requires_approval: boolean
          location: string | null
          logo_url: string | null
          name: string
          status: string
          university: string | null
        }
        ComputedFields: never
        Insert: {
          attendance_threshold?: number
          guest_retention_days?: number
          timezone?: string
          chapter_type?: string
          created_at?: string
          description?: string | null
          id?: string
          join_requires_approval?: boolean
          location?: string | null
          logo_url?: string | null
          name?: string
          status?: string
          university?: string | null
        }
        Update: {
          attendance_threshold?: number
          guest_retention_days?: number
          timezone?: string
          chapter_type?: string
          created_at?: string
          description?: string | null
          id?: string
          join_requires_approval?: boolean
          location?: string | null
          logo_url?: string | null
          name?: string
          status?: string
          university?: string | null
        }
        Relationships: []
      }
      document_folders: {
        Row: {
          chapter_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      document_signatures: {
        Row: {
          document_id: string
          id: string
          signed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          document_id: string
          id?: string
          signed_at?: string
          user_id: string
        }
        Update: {
          document_id?: string
          id?: string
          signed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_signatures_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          chapter_id: string
          created_at: string
          created_by: string | null
          file_size: string | null
          file_type: string
          file_url: string | null
          folder_id: string | null
          id: string
          name: string
          requires_signature: boolean | null
          shared_with: string[] | null
          shared_with_roles: string[] | null
          total_signers: number | null
          updated_at: string
          visibility: string | null
          can_view_document: boolean | null
        }
        ComputedFields: "can_view_document"
        Insert: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          file_size?: string | null
          file_type?: string
          file_url?: string | null
          folder_id?: string | null
          id?: string
          name: string
          requires_signature?: boolean | null
          shared_with?: string[] | null
          shared_with_roles?: string[] | null
          total_signers?: number | null
          updated_at?: string
          visibility?: string | null
        }
        Update: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          file_size?: string | null
          file_type?: string
          file_url?: string | null
          folder_id?: string | null
          id?: string
          name?: string
          requires_signature?: boolean | null
          shared_with?: string[] | null
          shared_with_roles?: string[] | null
          total_signers?: number | null
          updated_at?: string
          visibility?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "document_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          attendance_required: boolean
          audience: string
          checkin_closes_at: string | null
          checkin_lat: number | null
          checkin_lng: number | null
          checkin_opens_at: string | null
          checkin_paused: boolean
          checkin_radius_m: number | null
          committee_id: string | null
          cover_path: string | null
          flyer_path: string | null
          guest_access: string
          guest_email: string
          guest_organization: string
          media_limit: number
          meeting_type: string | null
          status: string
          timezone: string | null
          chapter_id: string
          created_at: string
          created_by: string | null
          description: string | null
          end_time: string | null
          event_type: string | null
          id: string
          location: string | null
          meeting_link: string | null
          start_time: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_required?: boolean
          audience?: string
          checkin_closes_at?: string | null
          checkin_lat?: number | null
          checkin_lng?: number | null
          checkin_opens_at?: string | null
          checkin_paused?: boolean
          checkin_radius_m?: number | null
          committee_id?: string | null
          cover_path?: string | null
          flyer_path?: string | null
          guest_access?: string
          guest_email?: string
          guest_organization?: string
          media_limit?: number
          meeting_type?: string | null
          status?: string
          timezone?: string | null
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          event_type?: string | null
          id?: string
          location?: string | null
          meeting_link?: string | null
          start_time: string
          title: string
          updated_at?: string
        }
        Update: {
          attendance_required?: boolean
          audience?: string
          checkin_closes_at?: string | null
          checkin_lat?: number | null
          checkin_lng?: number | null
          checkin_opens_at?: string | null
          checkin_paused?: boolean
          checkin_radius_m?: number | null
          committee_id?: string | null
          cover_path?: string | null
          flyer_path?: string | null
          guest_access?: string
          guest_email?: string
          guest_organization?: string
          media_limit?: number
          meeting_type?: string | null
          status?: string
          timezone?: string | null
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          event_type?: string | null
          id?: string
          location?: string | null
          meeting_link?: string | null
          start_time?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      login_attempt_audit: {
        Row: {
          created_at: string
          id: string
          identifier_hash: string
          ip_hash: string | null
          success: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          identifier_hash: string
          ip_hash?: string | null
          success?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          identifier_hash?: string
          ip_hash?: string | null
          success?: boolean
        }
        Relationships: []
      }
      messages: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          attachment_type: string | null
          channel_id: string | null
          content: string
          created_at: string
          id: string
          sender_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          channel_id?: string | null
          content: string
          created_at?: string
          id?: string
          sender_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          channel_id?: string | null
          content?: string
          created_at?: string
          id?: string
          sender_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          announcements_enabled: boolean | null
          email_enabled: boolean | null
          events_enabled: boolean | null
          id: string
          members_enabled: boolean | null
          messages_enabled: boolean | null
          push_enabled: boolean | null
          tasks_enabled: boolean | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          announcements_enabled?: boolean | null
          email_enabled?: boolean | null
          events_enabled?: boolean | null
          id?: string
          members_enabled?: boolean | null
          messages_enabled?: boolean | null
          push_enabled?: boolean | null
          tasks_enabled?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          announcements_enabled?: boolean | null
          email_enabled?: boolean | null
          events_enabled?: boolean | null
          id?: string
          members_enabled?: boolean | null
          messages_enabled?: boolean | null
          push_enabled?: boolean | null
          tasks_enabled?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          link: string | null
          message: string
          read: boolean | null
          title: string
          type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          message: string
          read?: boolean | null
          title: string
          type?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          message?: string
          read?: boolean | null
          title?: string
          type?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          payment_date: string | null
          payment_type: string
          status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          payment_date?: string | null
          payment_type: string
          status?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          payment_date?: string | null
          payment_type?: string
          status?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          chapter: string | null
          committee: string | null
          created_at: string
          crossing_year: number | null
          current_company: string | null
          current_position: string | null
          email: string
          full_name: string
          graduation_year: number | null
          id: string
          industry: string | null
          line_name: string | null
          line_order: number | null
          linkedin_url: string | null
          location: string | null
          phone: string | null
          phone_public: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          chapter?: string | null
          committee?: string | null
          created_at?: string
          crossing_year?: number | null
          current_company?: string | null
          current_position?: string | null
          email: string
          full_name: string
          graduation_year?: number | null
          id?: string
          industry?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          phone?: string | null
          phone_public?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          chapter?: string | null
          committee?: string | null
          created_at?: string
          crossing_year?: number | null
          current_company?: string | null
          current_position?: string | null
          email?: string
          full_name?: string
          graduation_year?: number | null
          id?: string
          industry?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          phone?: string | null
          phone_public?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      rsvps: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          chapter_id: string
          assigned_to: string | null
          committee: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string | null
          status: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string
          assigned_to?: string | null
          committee?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          chapter_id?: string
          assigned_to?: string | null
          committee?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      violations: {
        Row: {
          chapter_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          user_id: string
          violation_type: string
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          user_id: string
          violation_type: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          user_id?: string
          violation_type?: string
        }
        Relationships: []
      }
      vulnerability_scan_audit: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          requested_by: string | null
          scan_type: string | null
          success: boolean | null
          target: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          requested_by?: string | null
          scan_type?: string | null
          success?: boolean | null
          target?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          requested_by?: string | null
          scan_type?: string | null
          success?: boolean | null
          target?: string | null
        }
        Relationships: []
      }
      vulnerability_scan_results: {
        Row: {
          created_at: string
          id: string
          issues: NonNullable<Json>
          scan_type: string | null
          summary: Json | null
          target: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issues?: NonNullable<Json>
          scan_type?: string | null
          summary?: Json | null
          target?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          issues?: NonNullable<Json>
          scan_type?: string | null
          summary?: Json | null
          target?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_directory: { Args: { _chapter_id: string }; Returns: { alumni_id: string; avatar_url: string; bio: string; chairs: string[]; chapter: string; committees: string[]; crossing_year: number; current_company: string; current_position: string; degree: string; email: string; full_name: string; graduation_year: number; industry: string; is_advisor: boolean; is_featured: boolean; key: string; line_label: string; line_order: number; linkedin_url: string; location: string; phone: string; phone_public: boolean; role: Database["public"]["Enums"]["app_role"]; title: string; user_id: string }[] }
      my_permissions: { Args: { _chapter_id: string }; Returns: string[] }
      set_chapter_advisor: { Args: { _alumni_id: string; _chapter_id: string; _is_advisor: boolean; _user_id: string }; Returns: undefined }
      set_member_title: { Args: { _chapter_id: string; _title: string; _user_id: string }; Returns: undefined }
      add_event_guest: { Args: { _checked_in?: boolean; _email?: string; _event_id: string; _name: string; _organization?: string }; Returns: string }
      attendance_report: { Args: { _chapter_id: string; _from?: string; _to?: string }; Returns: { attended: number; eligible: number; excused: number; rate: number; user_id: string }[] }
      can_add_events: { Args: { _chapter_id: string }; Returns: boolean }
      can_manage_event: { Args: { _event_id: string }; Returns: boolean }
      check_in: { Args: { _lat?: number; _lng?: number; _ticket: string }; Returns: Json }
      event_roster: { Args: { _event_id: string }; Returns: { avatar_url: string; checked_in_at: string; expected: boolean; full_name: string; method: string; reason: string; status: string; user_id: string }[] }
      guest_check_in: { Args: { _email?: string; _lat?: number; _lng?: number; _name: string; _organization?: string; _ticket: string }; Returns: Json }
      issue_checkin_code: { Args: { _event_id: string }; Returns: Json }
      open_checkin: { Args: { _code: string }; Returns: Json }
      set_attendance: { Args: { _event_id: string; _reason: string; _status: string; _user_id: string }; Returns: undefined }
      add_chapter_alias: { Args: { _alias: string; _chapter_id: string }; Returns: undefined }
      assign_chapter_admin: { Args: { _chapter_id: string; _email: string }; Returns: undefined }
      create_chapter: {
        Args: {
          _chapter_type: string
          _confirm_distinct?: boolean
          _location?: string
          _name: string
          _university?: string
        }
        Returns: Json
      }
      get_chapter_join_code: { Args: { _chapter_id: string }; Returns: string }
      is_platform_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      join_chapter_with_code: { Args: { _join_code: string }; Returns: Json }
      list_platform_chapters: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_members: number
          admins: string[]
          aliases: string[]
          chapter_type: string
          created_at: string
          id: string
          is_default: boolean
          join_code: string
          location: string | null
          name: string
          pending_members: number
          status: string
          university: string | null
        }[]
      }
      remove_chapter_alias: { Args: { _alias: string; _chapter_id: string }; Returns: undefined }
      rotate_chapter_join_code: { Args: { _chapter_id: string }; Returns: string }
      set_chapter_member_role: {
        Args: {
          _chapter_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      set_chapter_status: { Args: { _chapter_id: string; _status: string }; Returns: undefined }
      update_chapter_identity: {
        Args: {
          _chapter_id: string
          _chapter_type: string
          _location?: string
          _name: string
          _university?: string
        }
        Returns: undefined
      }
      can_access_channel: { Args: { _channel_id: string }; Returns: boolean }
      can_access_channel_folder: { Args: { _folder: string }; Returns: boolean }
      can_manage_channel: { Args: { _channel_id: string }; Returns: boolean }
      can_read_document_object: {
        Args: { _object_name: string }
        Returns: boolean
      }
      can_view_document: {
        Args: {
          _doc: Omit<
            Database["public"]["Tables"]["documents"]["Row"],
            Database["public"]["Tables"]["documents"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      create_announcement: {
        Args: {
          _chapter_id?: string
          _created_by?: string
          _link?: string
          _message: string
          _title: string
        }
        Returns: undefined
      }
      create_demo_profile: {
        Args: {
          p_committee: string
          p_crossing_year?: number
          p_email: string
          p_full_name: string
          p_graduation_year: number
          p_phone: string
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: string
      }
      create_notification: {
        Args: {
          _created_by?: string
          _link?: string
          _message: string
          _title: string
          _type?: string
          _user_id: string
        }
        Returns: string
      }
      get_active_member_count: {
        Args: { _chapter_id?: string }
        Returns: number
      }
      get_member_directory: {
        Args: { _chapter_id?: string }
        Returns: {
          avatar_url: string
          bio: string
          chapter: string
          committee: string
          created_at: string
          crossing_year: number
          current_company: string
          current_position: string
          email: string
          full_name: string
          graduation_year: number
          id: string
          industry: string
          line_name: string
          line_order: number
          linkedin_url: string
          location: string
          phone: string
          phone_public: boolean
          updated_at: string
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_channel_member:
        | { Args: { _channel_id: string }; Returns: boolean }
        | { Args: { _channel_id: string; _user_id: string }; Returns: boolean }
      is_public_channel: { Args: { _channel_id: string }; Returns: boolean }
      prune_login_attempt_audit: {
        Args: { _older_than?: string }
        Returns: number
      }
      resolve_login_email: { Args: { _identifier: string }; Returns: string }
    }
    Enums: {
      app_role: "admin" | "e_board" | "committee_chairman" | "member" | "alumni"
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
      app_role: ["admin", "e_board", "committee_chairman", "member", "alumni"],
    },
  },
} as const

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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      alumni: {
        Row: {
          avatar_url: string | null
          bio: string | null
          chapter: string | null
          chapter_id: string
          created_at: string
          crossing_year: number | null
          current_company: string | null
          current_position: string | null
          degree: string | null
          email: string | null
          email_public: boolean
          full_name: string
          graduation_year: number
          id: string
          industry: string | null
          is_advisor: boolean
          is_featured: boolean | null
          line_label: string | null
          line_name: string | null
          line_order: number | null
          linkedin_url: string | null
          location: string | null
          mentoring: boolean
          mentoring_note: string | null
          phone: string | null
          phone_public: boolean | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          chapter?: string | null
          chapter_id?: string
          created_at?: string
          crossing_year?: number | null
          current_company?: string | null
          current_position?: string | null
          degree?: string | null
          email?: string | null
          email_public?: boolean
          full_name: string
          graduation_year: number
          id?: string
          industry?: string | null
          is_advisor?: boolean
          is_featured?: boolean | null
          line_label?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          mentoring?: boolean
          mentoring_note?: string | null
          phone?: string | null
          phone_public?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          chapter?: string | null
          chapter_id?: string
          created_at?: string
          crossing_year?: number | null
          current_company?: string | null
          current_position?: string | null
          degree?: string | null
          email?: string | null
          email_public?: boolean
          full_name?: string
          graduation_year?: number
          id?: string
          industry?: string | null
          is_advisor?: boolean
          is_featured?: boolean | null
          line_label?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          mentoring?: boolean
          mentoring_note?: string | null
          phone?: string | null
          phone_public?: boolean | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alumni_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          read_at?: string
          user_id?: string
        }
        Update: {
          announcement_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          archived_at: string | null
          chapter_id: string
          created_at: string
          created_by: string | null
          id: string
          link: string | null
          message: string
          pinned: boolean
          show_until: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          chapter_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          message: string
          pinned?: boolean
          show_until?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          message?: string
          pinned?: boolean
          show_until?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          checked_in_at: string
          event_id: string
          id: string
          method: string
          reason: string | null
          recorded_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          event_id: string
          id?: string
          method?: string
          reason?: string | null
          recorded_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          checked_in_at?: string
          event_id?: string
          id?: string
          method?: string
          reason?: string | null
          recorded_by?: string | null
          status?: string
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
          action_type: string
          chapter_id: string | null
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
          action_type: string
          chapter_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          source?: string
          target_id?: string | null
          target_type?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          chapter_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          source?: string
          target_id?: string | null
          target_type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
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
      chapter_identities: {
        Row: {
          chapter_id: string
          created_at: string
          key: string
          kind: string
          label: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          key: string
          kind: string
          label: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          key?: string
          kind?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_identities_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_join_failures: {
        Row: {
          created_at: string
          id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      chapter_memberships: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          is_advisor: boolean
          is_primary: boolean
          joined_at: string
          role: Database["public"]["Enums"]["app_role"]
          status: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          id?: string
          is_advisor?: boolean
          is_primary?: boolean
          joined_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          is_advisor?: boolean
          is_primary?: boolean
          joined_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          title?: string | null
          updated_at?: string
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
      chapter_titles: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          id?: string
          name: string
          position?: number
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "chapter_titles_chapter_id_fkey"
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
          chapter_type: string
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          crest_url: string | null
          description: string | null
          founded_year: number | null
          greek_letters: string | null
          guest_retention_days: number
          id: string
          join_code: string
          join_code_rotated_at: string
          join_requires_approval: boolean
          lead_advisor: string | null
          location: string | null
          logo_url: string | null
          name: string
          settings: NonNullable<Json>
          status: string
          timezone: string
          university: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_threshold?: number
          chapter_type?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          crest_url?: string | null
          description?: string | null
          founded_year?: number | null
          greek_letters?: string | null
          guest_retention_days?: number
          id?: string
          join_code: string
          join_code_rotated_at?: string
          join_requires_approval?: boolean
          lead_advisor?: string | null
          location?: string | null
          logo_url?: string | null
          name: string
          settings?: NonNullable<Json>
          status?: string
          timezone?: string
          university?: string | null
          updated_at?: string
        }
        Update: {
          attendance_threshold?: number
          chapter_type?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          crest_url?: string | null
          description?: string | null
          founded_year?: number | null
          greek_letters?: string | null
          guest_retention_days?: number
          id?: string
          join_code?: string
          join_code_rotated_at?: string
          join_requires_approval?: boolean
          lead_advisor?: string | null
          location?: string | null
          logo_url?: string | null
          name?: string
          settings?: NonNullable<Json>
          status?: string
          timezone?: string
          university?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      checkin_attempts: {
        Row: {
          client_key: string
          created_at: string
          id: number
          ok: boolean
        }
        ComputedFields: never
        Insert: {
          client_key: string
          created_at?: string
          id?: never
          ok: boolean
        }
        Update: {
          client_key?: string
          created_at?: string
          id?: never
          ok?: boolean
        }
        Relationships: []
      }
      checkin_tokens: {
        Row: {
          event_id: string
          expires_at: string
          issued_by: string | null
          kind: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          event_id: string
          expires_at: string
          issued_by?: string | null
          kind: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          event_id?: string
          expires_at?: string
          issued_by?: string | null
          kind?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkin_tokens_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_members: {
        Row: {
          committee_id: string
          is_chair: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          committee_id: string
          is_chair?: boolean
          user_id: string
        }
        Update: {
          committee_id?: string
          is_chair?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_members_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
        ]
      }
      committees: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "committees_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          chapter_id: string
          created_at: string
          details: string | null
          excerpt: string | null
          id: string
          kind: string
          reason: string
          reported_by: string | null
          reported_user: string | null
          resolved_at: string | null
          resolved_by: string | null
          target_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          details?: string | null
          excerpt?: string | null
          id?: string
          kind: string
          reason: string
          reported_by?: string | null
          reported_user?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          target_id: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          details?: string | null
          excerpt?: string | null
          id?: string
          kind?: string
          reason?: string
          reported_by?: string | null
          reported_user?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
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
      document_folders: {
        Row: {
          access: string
          chapter_id: string
          committee_id: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          can_open_folder: boolean | null
          can_run_folder: boolean | null
        }
        ComputedFields: "can_open_folder" | "can_run_folder"
        Insert: {
          access?: string
          chapter_id?: string
          committee_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          access?: string
          chapter_id?: string
          committee_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_folders_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_folders_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
        ]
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
            foreignKeyName: "documents_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "document_folders"
            referencedColumns: ["id"]
          },
        ]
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
          chapter_id: string
          checked_in_at?: string | null
          created_at?: string
          email?: string | null
          event_id: string
          id?: string
          invited?: boolean
          method?: string | null
          name: string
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
        Relationships: [
          {
            foreignKeyName: "event_guests_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_organizers: {
        Row: {
          event_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          user_id: string
        }
        Update: {
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_organizers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          attendance_required: boolean
          audience: string
          chapter_id: string
          checkin_closes_at: string | null
          checkin_lat: number | null
          checkin_lng: number | null
          checkin_opens_at: string | null
          checkin_paused: boolean
          checkin_radius_m: number | null
          committee_id: string | null
          cover_path: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_time: string | null
          event_type: string | null
          flyer_path: string | null
          guest_access: string
          guest_email: string
          guest_organization: string
          id: string
          location: string | null
          media_limit: number
          meeting_link: string | null
          meeting_type: string | null
          start_time: string
          status: string
          timezone: string | null
          title: string
          updated_at: string
          checkin_closes: string | null
          checkin_opens: string | null
          checkin_state: string | null
        }
        ComputedFields: "checkin_closes" | "checkin_opens" | "checkin_state"
        Insert: {
          attendance_required?: boolean
          audience?: string
          chapter_id?: string
          checkin_closes_at?: string | null
          checkin_lat?: number | null
          checkin_lng?: number | null
          checkin_opens_at?: string | null
          checkin_paused?: boolean
          checkin_radius_m?: number | null
          committee_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          event_type?: string | null
          flyer_path?: string | null
          guest_access?: string
          guest_email?: string
          guest_organization?: string
          id?: string
          location?: string | null
          media_limit?: number
          meeting_link?: string | null
          meeting_type?: string | null
          start_time: string
          status?: string
          timezone?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          attendance_required?: boolean
          audience?: string
          chapter_id?: string
          checkin_closes_at?: string | null
          checkin_lat?: number | null
          checkin_lng?: number | null
          checkin_opens_at?: string | null
          checkin_paused?: boolean
          checkin_radius_m?: number | null
          committee_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          event_type?: string | null
          flyer_path?: string | null
          guest_access?: string
          guest_email?: string
          guest_organization?: string
          id?: string
          location?: string | null
          media_limit?: number
          meeting_link?: string | null
          meeting_type?: string | null
          start_time?: string
          status?: string
          timezone?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
        ]
      }
      job_posts: {
        Row: {
          chapter_id: string
          closes_on: string
          company: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          kind: string
          link: string | null
          location: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          closes_on?: string
          company: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          kind?: string
          link?: string | null
          location?: string | null
          title: string
        }
        Update: {
          chapter_id?: string
          closes_on?: string
          company?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          kind?: string
          link?: string | null
          location?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_posts_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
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
      member_blocks: {
        Row: {
          blocked: string
          blocker: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked: string
          blocker?: string
          created_at?: string
        }
        Update: {
          blocked?: string
          blocker?: string
          created_at?: string
        }
        Relationships: []
      }
      member_permissions: {
        Row: {
          chapter_id: string
          granted: boolean
          granted_by: string | null
          permission: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          granted: boolean
          granted_by?: string | null
          permission: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          granted?: boolean
          granted_by?: string | null
          permission?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_permissions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_requests: {
        Row: {
          asked_by: string
          chapter_id: string
          created_at: string
          id: string
          mentor: string
        }
        ComputedFields: never
        Insert: {
          asked_by: string
          chapter_id: string
          created_at?: string
          id?: string
          mentor: string
        }
        Update: {
          asked_by?: string
          chapter_id?: string
          created_at?: string
          id?: string
          mentor?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_requests_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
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
      platform_owners: {
        Row: {
          granted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          user_id: string
        }
        Update: {
          granted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      post_media: {
        Row: {
          id: string
          kind: string
          path: string
          position: number
          post_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          path: string
          position: number
          post_id: string
        }
        Update: {
          id?: string
          kind?: string
          path?: string
          position?: number
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          achievement: boolean
          author_id: string | null
          caption: string | null
          chapter_id: string
          created_at: string
          event_id: string | null
          featured: boolean
          id: string
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          achievement?: boolean
          author_id?: string | null
          caption?: string | null
          chapter_id: string
          created_at?: string
          event_id?: string | null
          featured?: boolean
          id?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          achievement?: boolean
          author_id?: string | null
          caption?: string | null
          chapter_id?: string
          created_at?: string
          event_id?: string | null
          featured?: boolean
          id?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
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
          email_public: boolean
          full_name: string
          graduation_year: number | null
          id: string
          industry: string | null
          line_name: string | null
          line_order: number | null
          linkedin_url: string | null
          location: string | null
          mentoring: boolean
          mentoring_note: string | null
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
          email_public?: boolean
          full_name: string
          graduation_year?: number | null
          id?: string
          industry?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          mentoring?: boolean
          mentoring_note?: string | null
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
          email_public?: boolean
          full_name?: string
          graduation_year?: number | null
          id?: string
          industry?: string | null
          line_name?: string | null
          line_order?: number | null
          linkedin_url?: string | null
          location?: string | null
          mentoring?: boolean
          mentoring_note?: string | null
          phone?: string | null
          phone_public?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_config: {
        Row: {
          function_url: string
          hook_secret: string
          id: boolean
          vapid_private: string | null
          vapid_public: string | null
        }
        ComputedFields: never
        Insert: {
          function_url: string
          hook_secret?: string
          id?: boolean
          vapid_private?: string | null
          vapid_public?: string | null
        }
        Update: {
          function_url?: string
          hook_secret?: string
          id?: boolean
          vapid_private?: string | null
          vapid_public?: string | null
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
      reminders_sent: {
        Row: {
          due_at: string
          kind: string
          ref: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          due_at: string
          kind: string
          ref: string
          sent_at?: string
          user_id: string
        }
        Update: {
          due_at?: string
          kind?: string
          ref?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      requirement_people: {
        Row: {
          requirement_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          requirement_id: string
          user_id: string
        }
        Update: {
          requirement_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirement_people_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "requirements"
            referencedColumns: ["id"]
          },
        ]
      }
      requirement_records: {
        Row: {
          amount: number | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          new_due_at: string | null
          note: string
          requirement_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          new_due_at?: string | null
          note: string
          requirement_id: string
          user_id: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          new_due_at?: string | null
          note?: string
          requirement_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirement_records_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "requirements"
            referencedColumns: ["id"]
          },
        ]
      }
      requirements: {
        Row: {
          archived_at: string | null
          audience: string
          chapter_id: string
          committee_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          document_id: string | null
          due_at: string
          event_kind: string | null
          id: string
          kind: string
          starts_at: string
          target: number
          term: string | null
          title: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          audience?: string
          chapter_id: string
          committee_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          due_at: string
          event_kind?: string | null
          id?: string
          kind: string
          starts_at: string
          target: number
          term?: string | null
          title: string
          unit?: string | null
        }
        Update: {
          archived_at?: string | null
          audience?: string
          chapter_id?: string
          committee_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          due_at?: string
          event_kind?: string | null
          id?: string
          kind?: string
          starts_at?: string
          target?: number
          term?: string | null
          title?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "requirements_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirements_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirements_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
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
      task_activity: {
        Row: {
          actor: string | null
          created_at: string
          detail: string | null
          id: number
          kind: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          detail?: string | null
          id?: never
          kind: string
          task_id: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          detail?: string | null
          id?: never
          kind?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_activity_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_files: {
        Row: {
          created_at: string
          id: string
          name: string
          path: string
          task_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          path: string
          task_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          path?: string
          task_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_files_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          blocked_by: string | null
          chapter_id: string
          committee: string | null
          committee_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          event_id: string | null
          id: string
          parent_id: string | null
          priority: string | null
          repeats: string | null
          status: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          blocked_by?: string | null
          chapter_id?: string
          committee?: string | null
          committee_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          event_id?: string | null
          id?: string
          parent_id?: string | null
          priority?: string | null
          repeats?: string | null
          status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          blocked_by?: string | null
          chapter_id?: string
          committee?: string | null
          committee_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          event_id?: string | null
          id?: string
          parent_id?: string | null
          priority?: string | null
          repeats?: string | null
          status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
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
        Relationships: [
          {
            foreignKeyName: "violations_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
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
      add_chapter_alias: {
        Args: { _alias: string; _chapter_id: string }
        Returns: undefined
      }
      add_event_guest: {
        Args: {
          _checked_in?: boolean
          _email?: string
          _event_id: string
          _name: string
          _organization?: string
        }
        Returns: string
      }
      ask_mentor: {
        Args: { _chapter_id: string; _mentor: string; _message: string }
        Returns: undefined
      }
      assign_chapter_admin: {
        Args: { _chapter_id: string; _email: string }
        Returns: undefined
      }
      attendance_facts: {
        Args: { _chapter_id: string; _from?: string; _to?: string }
        Returns: {
          attended: boolean
          event_id: string
          excused: boolean
          user_id: string
        }[]
      }
      attendance_report: {
        Args: { _chapter_id: string; _from?: string; _to?: string }
        Returns: {
          attended: number
          eligible: number
          excused: number
          rate: number
          user_id: string
        }[]
      }
      audit: {
        Args: {
          _action: string
          _chapter_id: string
          _details?: Json
          _id: string
          _type: string
        }
        Returns: undefined
      }
      can_access_channel: { Args: { _channel_id: string }; Returns: boolean }
      can_access_channel_folder: { Args: { _folder: string }; Returns: boolean }
      can_add_events: { Args: { _chapter_id: string }; Returns: boolean }
      can_delete_feed: { Args: { _name: string }; Returns: boolean }
      can_delete_media: { Args: { _name: string }; Returns: boolean }
      can_manage_channel: { Args: { _channel_id: string }; Returns: boolean }
      can_manage_event: { Args: { _event_id: string }; Returns: boolean }
      can_open_folder: {
        Args: {
          _f: Omit<
            Database["public"]["Tables"]["document_folders"]["Row"],
            Database["public"]["Tables"]["document_folders"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      can_publish_in: {
        Args: { _chapter_id: string; _folder_id: string }
        Returns: boolean
      }
      can_read_document_object: {
        Args: { _object_name: string }
        Returns: boolean
      }
      can_run_folder: {
        Args: {
          _f: Omit<
            Database["public"]["Tables"]["document_folders"]["Row"],
            Database["public"]["Tables"]["document_folders"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      can_upload_feed: { Args: { _name: string }; Returns: boolean }
      can_upload_media: { Args: { _name: string }; Returns: boolean }
      can_upload_task_file: { Args: { _name: string }; Returns: boolean }
      can_view_document: {
        Args: {
          _doc: Omit<
            Database["public"]["Tables"]["documents"]["Row"],
            Database["public"]["Tables"]["documents"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      chapter_analytics: {
        Args: { _chapter_id: string; _from: string; _to: string }
        Returns: Json
      }
      chapter_identity_key: { Args: { _value: string }; Returns: string }
      check_in: {
        Args: { _lat?: number; _lng?: number; _ticket: string }
        Returns: Json
      }
      checkin_client_key: { Args: Record<PropertyKey, never>; Returns: string }
      checkin_closes: {
        Args: {
          _e: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >
        }
        Returns: string
      }
      checkin_opens: {
        Args: {
          _e: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >
        }
        Returns: string
      }
      checkin_state: {
        Args: {
          _e: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >
        }
        Returns: string
      }
      claim_chapter_identity: {
        Args: { _chapter_id: string; _kind: string; _label: string }
        Returns: undefined
      }
      committee_chapter: { Args: { _committee_id: string }; Returns: string }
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
      default_chapter_id: { Args: Record<PropertyKey, never>; Returns: string }
      edit_distance: { Args: { _a: string; _b: string }; Returns: number }
      erase_account_data: { Args: { _user_id: string }; Returns: Json }
      event_roster: {
        Args: { _event_id: string }
        Returns: {
          avatar_url: string
          checked_in_at: string
          expected: boolean
          full_name: string
          method: string
          reason: string
          status: string
          user_id: string
        }[]
      }
      expected_at: {
        Args: {
          _audience: string
          _committee_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      flag_violations: { Args: { _chapter_id: string }; Returns: number }
      generate_chapter_join_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_active_member_count: {
        Args: { _chapter_id?: string }
        Returns: number
      }
      get_chapter_join_code: { Args: { _chapter_id: string }; Returns: string }
      get_directory: {
        Args: { _chapter_id: string }
        Returns: {
          alumni_id: string
          avatar_url: string
          bio: string
          chairs: string[]
          chapter: string
          committees: string[]
          crossing_year: number
          current_company: string
          current_position: string
          degree: string
          email: string
          full_name: string
          graduation_year: number
          industry: string
          is_advisor: boolean
          is_featured: boolean
          key: string
          line_label: string
          line_order: number
          linkedin_url: string
          location: string
          mentoring: boolean
          mentoring_note: string
          phone: string
          phone_public: boolean
          role: Database["public"]["Enums"]["app_role"]
          title: string
          user_id: string
        }[]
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
      get_member_permissions: {
        Args: { _chapter_id: string; _user_id: string }
        Returns: {
          allowed: boolean
          overridden: boolean
          permission: string
        }[]
      }
      get_push_public_key: { Args: Record<PropertyKey, never>; Returns: string }
      guest_check_in: {
        Args: {
          _email?: string
          _lat?: number
          _lng?: number
          _name: string
          _organization?: string
          _ticket: string
        }
        Returns: Json
      }
      has_blocked: { Args: { _who: string }; Returns: boolean }
      has_chapter_role: {
        Args: {
          _chapter_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_permission: {
        Args: { _chapter_id: string; _permission: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      in_chapter: { Args: { _chapter_id: string }; Returns: boolean }
      in_event_chapter: { Args: { _event_id: string }; Returns: boolean }
      is_channel_member: { Args: { _channel_id: string }; Returns: boolean }
      is_chapter_member: {
        Args: { _chapter_id: string; _user_id: string }
        Returns: boolean
      }
      is_chapter_officer: { Args: { _chapter_id: string }; Returns: boolean }
      is_committee_chair: { Args: { _committee_id: string }; Returns: boolean }
      is_current_member: { Args: { _chapter_id: string }; Returns: boolean }
      is_event_officer: { Args: { _event_id: string }; Returns: boolean }
      is_officer_over: { Args: { _user_id: string }; Returns: boolean }
      is_officer_over_folder: {
        Args: { _admin_only?: boolean; _folder: string }
        Returns: boolean
      }
      is_platform_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_public_channel: { Args: { _channel_id: string }; Returns: boolean }
      issue_checkin_code: { Args: { _event_id: string }; Returns: Json }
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
          location: string
          name: string
          pending_members: number
          status: string
          university: string
        }[]
      }
      manages_task: { Args: { _task_id: string }; Returns: boolean }
      member_has_permission: {
        Args: { _chapter_id: string; _permission: string; _user_id: string }
        Returns: boolean
      }
      moderate_post: {
        Args: { _action: string; _post_id: string; _reason?: string }
        Returns: undefined
      }
      my_permissions: { Args: { _chapter_id: string }; Returns: string[] }
      near_event: {
        Args: {
          _e: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >
          _lat: number
          _lng: number
        }
        Returns: string
      }
      new_checkin_token: {
        Args: { _event_id: string; _kind: string; _life: string }
        Returns: string
      }
      on_committee: {
        Args: { _committee_id: string; _user_id: string }
        Returns: boolean
      }
      open_checkin: { Args: { _code: string }; Returns: Json }
      order_titles: {
        Args: { _chapter_id: string; _ids: string[] }
        Returns: undefined
      }
      prune_login_attempt_audit: {
        Args: { _older_than?: string }
        Returns: number
      }
      purge_old_guests: { Args: Record<PropertyKey, never>; Returns: undefined }
      remove_chapter_alias: {
        Args: { _alias: string; _chapter_id: string }
        Returns: undefined
      }
      report_content: {
        Args: {
          _chapter_id: string
          _details?: string
          _kind: string
          _reason: string
          _target: string
        }
        Returns: undefined
      }
      require_platform_owner: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      requirement_applies: {
        Args: {
          _r: Omit<
            Database["public"]["Tables"]["requirements"]["Row"],
            Database["public"]["Tables"]["requirements"]["ComputedFields"]
          >
          _user_id: string
        }
        Returns: boolean
      }
      requirement_chapter: { Args: { _id: string }; Returns: string }
      requirement_progress: {
        Args: { _chapter_id: string; _requirement_id?: string }
        Returns: {
          due_at: string
          requirement_id: string
          status: string
          user_id: string
          value: number
        }[]
      }
      requirement_standing: {
        Args: { _chapter_id: string; _requirement_id?: string }
        Returns: {
          due_at: string
          requirement_id: string
          status: string
          user_id: string
          value: number
        }[]
      }
      resolve_login_email: { Args: { _identifier: string }; Returns: string }
      rotate_chapter_join_code: {
        Args: { _chapter_id: string }
        Returns: string
      }
      save_push_subscription: {
        Args: { _auth: string; _endpoint: string; _p256dh: string }
        Returns: undefined
      }
      save_requirement: {
        Args: {
          _chapter_id: string
          _fields: Json
          _id: string
          _people?: string[]
        }
        Returns: string
      }
      send_reminders: { Args: Record<PropertyKey, never>; Returns: number }
      set_attendance: {
        Args: {
          _event_id: string
          _reason: string
          _status: string
          _user_id: string
        }
        Returns: undefined
      }
      set_chapter_advisor: {
        Args: {
          _alumni_id: string
          _chapter_id: string
          _is_advisor: boolean
          _user_id: string
        }
        Returns: undefined
      }
      set_chapter_member_role: {
        Args: {
          _chapter_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      set_chapter_status: {
        Args: { _chapter_id: string; _status: string }
        Returns: undefined
      }
      set_lead_advisor: {
        Args: { _chapter_id: string; _person: string }
        Returns: undefined
      }
      set_member_permission: {
        Args: {
          _chapter_id: string
          _granted: boolean
          _permission: string
          _user_id: string
        }
        Returns: undefined
      }
      set_member_title: {
        Args: { _chapter_id: string; _title: string; _user_id: string }
        Returns: undefined
      }
      shares_chapter_with: { Args: { _user_id: string }; Returns: boolean }
      submit_post: {
        Args: {
          _achievement?: boolean
          _caption: string
          _chapter_id: string
          _event_id?: string
          _paths: string[]
        }
        Returns: string
      }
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
      works_on_task: { Args: { _task_id: string }; Returns: boolean }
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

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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_phones: {
        Row: {
          account_no: string
          added_at: string
          added_by: string
          id: number
          note: string | null
          phone: string
          source: Database["public"]["Enums"]["phone_source"]
          status: Database["public"]["Enums"]["phone_status"]
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          added_at?: string
          added_by: string
          id?: never
          note?: string | null
          phone: string
          source: Database["public"]["Enums"]["phone_source"]
          status?: Database["public"]["Enums"]["phone_status"]
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          account_no?: string
          added_at?: string
          added_by?: string
          id?: never
          note?: string | null
          phone?: string
          source?: Database["public"]["Enums"]["phone_source"]
          status?: Database["public"]["Enums"]["phone_status"]
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_phones_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "account_phones_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "account_phones_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_phones_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_phones_history: {
        Row: {
          account_no: string
          actor_id: string
          created_at: string
          event: string
          id: number
          note: string | null
          phone: string
          phone_id: number
        }
        ComputedFields: never
        Insert: {
          account_no: string
          actor_id: string
          created_at?: string
          event: string
          id?: never
          note?: string | null
          phone: string
          phone_id: number
        }
        Update: {
          account_no?: string
          actor_id?: string
          created_at?: string
          event?: string
          id?: never
          note?: string | null
          phone?: string
          phone_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "account_phones_history_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "account_phones_history_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "account_phones_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_phones_history_phone_id_fkey"
            columns: ["phone_id"]
            isOneToOne: false
            referencedRelation: "account_phones"
            referencedColumns: ["id"]
          },
        ]
      }
      account_snapshots: {
        Row: {
          account_no: string
          arrears: number | null
          caller_id: string | null
          created_at: string
          is_active: boolean
          next_due_date: string | null
          remaining_balance: number | null
          snapshot_date: string
          upload_id: number | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          arrears?: number | null
          caller_id?: string | null
          created_at?: string
          is_active: boolean
          next_due_date?: string | null
          remaining_balance?: number | null
          snapshot_date: string
          upload_id?: number | null
        }
        Update: {
          account_no?: string
          arrears?: number | null
          caller_id?: string | null
          created_at?: string
          is_active?: boolean
          next_due_date?: string | null
          remaining_balance?: number | null
          snapshot_date?: string
          upload_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "account_snapshots_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_snapshots_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          account_no: string
          arrears: number
          branch: string | null
          created_at: string
          customer_name: string | null
          dealer_name: string | null
          first_installment_due: string | null
          installment_amount: number | null
          is_active: boolean
          last_upload_id: number | null
          next_due_date: string | null
          oms_comment: string | null
          oms_status: string | null
          phone: string | null
          phone2: string | null
          product_name: string | null
          remaining_balance: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_no: string
          arrears?: number
          branch?: string | null
          created_at?: string
          customer_name?: string | null
          dealer_name?: string | null
          first_installment_due?: string | null
          installment_amount?: number | null
          is_active?: boolean
          last_upload_id?: number | null
          next_due_date?: string | null
          oms_comment?: string | null
          oms_status?: string | null
          phone?: string | null
          phone2?: string | null
          product_name?: string | null
          remaining_balance?: number | null
          updated_at?: string
        }
        Update: {
          account_no?: string
          arrears?: number
          branch?: string | null
          created_at?: string
          customer_name?: string | null
          dealer_name?: string | null
          first_installment_due?: string | null
          installment_amount?: number | null
          is_active?: boolean
          last_upload_id?: number | null
          next_due_date?: string | null
          oms_comment?: string | null
          oms_status?: string | null
          phone?: string | null
          phone2?: string | null
          product_name?: string | null
          remaining_balance?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_last_upload_id_fkey"
            columns: ["last_upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      app_events: {
        Row: {
          created_at: string
          detail: string | null
          happened_at: string
          id: number
          kind: string
          ms: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          happened_at?: string
          id?: never
          kind: string
          ms?: number | null
          user_id?: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          happened_at?: string
          id?: never
          kind?: string
          ms?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          account_no: string
          assigned_at: string
          assigned_by: string | null
          caller_id: string
        }
        ComputedFields: never
        Insert: {
          account_no: string
          assigned_at?: string
          assigned_by?: string | null
          caller_id: string
        }
        Update: {
          account_no?: string
          assigned_at?: string
          assigned_by?: string | null
          caller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "assignments_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: true
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      call_checks: {
        Row: {
          account_no: string
          call_id: number
          caller_id: string
          check_date: string
          checked_at: string | null
          checked_by: string | null
          id: number
          note: string | null
          picked_at: string
          result: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          call_id: number
          caller_id: string
          check_date: string
          checked_at?: string | null
          checked_by?: string | null
          id?: never
          note?: string | null
          picked_at?: string
          result?: string | null
        }
        Update: {
          account_no?: string
          call_id?: number
          caller_id?: string
          check_date?: string
          checked_at?: string | null
          checked_by?: string | null
          id?: never
          note?: string | null
          picked_at?: string
          result?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "call_checks_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "call_checks_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "call_checks_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: true
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_checks_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_checks_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      call_corrections: {
        Row: {
          account_no: string
          call_id: number
          corrected_at: string
          corrected_by: string
          id: number
          new_callback_at: string | null
          new_note: string | null
          new_outcome: string
          new_promised_at: string | null
          old_callback_at: string | null
          old_note: string | null
          old_outcome: string
          old_promised_at: string | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          account_no: string
          call_id: number
          corrected_at?: string
          corrected_by: string
          id?: never
          new_callback_at?: string | null
          new_note?: string | null
          new_outcome: string
          new_promised_at?: string | null
          old_callback_at?: string | null
          old_note?: string | null
          old_outcome: string
          old_promised_at?: string | null
          reason: string
        }
        Update: {
          account_no?: string
          call_id?: number
          corrected_at?: string
          corrected_by?: string
          id?: never
          new_callback_at?: string | null
          new_note?: string | null
          new_outcome?: string
          new_promised_at?: string | null
          old_callback_at?: string | null
          old_note?: string | null
          old_outcome?: string
          old_promised_at?: string | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_corrections_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "call_corrections_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "call_corrections_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_corrections_corrected_by_fkey"
            columns: ["corrected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      callback_pushes: {
        Row: {
          account_no: string
          call_id: number
          created_at: string
          devices: number
          result: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_no: string
          call_id: number
          created_at?: string
          devices?: number
          result?: string
          user_id: string
        }
        Update: {
          account_no?: string
          call_id?: number
          created_at?: string
          devices?: number
          result?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "callback_pushes_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "callback_pushes_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "callback_pushes_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: true
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callback_pushes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caller_presence: {
        Row: {
          last_seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "caller_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          account_no: string
          call_started_at: string | null
          callback_at: string | null
          caller_id: string
          client_id: string | null
          contact_type: Database["public"]["Enums"]["contact_type"]
          guarantor_id: number | null
          id: number
          logged_at: string
          note: string | null
          outcome: string
          phone_dialed: string | null
          promised_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          call_started_at?: string | null
          callback_at?: string | null
          caller_id: string
          client_id?: string | null
          contact_type: Database["public"]["Enums"]["contact_type"]
          guarantor_id?: number | null
          id?: never
          logged_at?: string
          note?: string | null
          outcome: string
          phone_dialed?: string | null
          promised_at?: string | null
        }
        Update: {
          account_no?: string
          call_started_at?: string | null
          callback_at?: string | null
          caller_id?: string
          client_id?: string | null
          contact_type?: Database["public"]["Enums"]["contact_type"]
          guarantor_id?: number | null
          id?: never
          logged_at?: string
          note?: string | null
          outcome?: string
          phone_dialed?: string | null
          promised_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calls_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "calls_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "calls_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_guarantor_fkey"
            columns: ["guarantor_id", "account_no"]
            isOneToOne: false
            referencedRelation: "guarantors"
            referencedColumns: ["id", "account_no"]
          },
        ]
      }
      guarantors: {
        Row: {
          account_no: string
          active: boolean
          added_at: string
          added_by: string
          id: number
          name: string
          phone: string
          relation: string
          relation_note: string | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          active?: boolean
          added_at?: string
          added_by: string
          id?: never
          name: string
          phone: string
          relation: string
          relation_note?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          account_no?: string
          active?: boolean
          added_at?: string
          added_by?: string
          id?: never
          name?: string
          phone?: string
          relation?: string
          relation_note?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guarantors_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "guarantors_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "guarantors_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guarantors_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guarantors_history: {
        Row: {
          account_no: string
          actor_id: string
          created_at: string
          event: string
          guarantor_id: number
          id: number
          name: string
          note: string | null
          phone: string
          relation: string
          relation_note: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          actor_id: string
          created_at?: string
          event: string
          guarantor_id: number
          id?: never
          name: string
          note?: string | null
          phone: string
          relation: string
          relation_note?: string | null
        }
        Update: {
          account_no?: string
          actor_id?: string
          created_at?: string
          event?: string
          guarantor_id?: number
          id?: never
          name?: string
          note?: string | null
          phone?: string
          relation?: string
          relation_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guarantors_history_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "guarantors_history_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "guarantors_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guarantors_history_guarantor_id_fkey"
            columns: ["guarantor_id"]
            isOneToOne: false
            referencedRelation: "guarantors"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          full_name: string | null
          id: string
          role: Database["public"]["Enums"]["user_role"]
          username: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          full_name?: string | null
          id: string
          role?: Database["public"]["Enums"]["user_role"]
          username: string
        }
        Update: {
          active?: boolean
          created_at?: string
          full_name?: string | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          username?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: number
          last_seen_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: never
          last_seen_at?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: never
          last_seen_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      repo_events: {
        Row: {
          account_no: string
          actor_id: string
          created_at: string
          event: string
          id: number
          note: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          actor_id: string
          created_at?: string
          event: string
          id?: never
          note?: string | null
        }
        Update: {
          account_no?: string
          actor_id?: string
          created_at?: string
          event?: string
          id?: never
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repo_events_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "repo_events_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: false
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "repo_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      repo_status: {
        Row: {
          account_no: string
          admin_note: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          forwarded_at: string | null
          note: string | null
          rejected_at: string | null
          rejected_by: string | null
          set_at: string
          set_by: string | null
          state: Database["public"]["Enums"]["repo_state"]
          verify_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_no: string
          admin_note?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          forwarded_at?: string | null
          note?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          set_at?: string
          set_by?: string | null
          state: Database["public"]["Enums"]["repo_state"]
          verify_by?: string | null
        }
        Update: {
          account_no?: string
          admin_note?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          forwarded_at?: string | null
          note?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          set_at?: string
          set_by?: string | null
          state?: Database["public"]["Enums"]["repo_state"]
          verify_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repo_status_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "repo_status_account_no_fkey"
            columns: ["account_no"]
            isOneToOne: true
            referencedRelation: "caller_queue"
            referencedColumns: ["account_no"]
          },
          {
            foreignKeyName: "repo_status_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repo_status_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repo_status_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      uploads: {
        Row: {
          changed_count: number
          created_at: string
          file_name: string | null
          id: number
          new_count: number
          removed_count: number
          total_rows: number
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          changed_count?: number
          created_at?: string
          file_name?: string | null
          id?: never
          new_count?: number
          removed_count?: number
          total_rows?: number
          uploaded_by?: string | null
        }
        Update: {
          changed_count?: number
          created_at?: string
          file_name?: string | null
          id?: never
          new_count?: number
          removed_count?: number
          total_rows?: number
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      caller_queue: {
        Row: {
          account_no: string | null
          admin_note: string | null
          arrears: number | null
          branch: string | null
          created_at: string | null
          customer_name: string | null
          dealer_name: string | null
          first_installment_due: string | null
          installment_amount: number | null
          is_active: boolean | null
          last_call_at: string | null
          last_outcome: string | null
          last_upload_id: number | null
          next_callback_at: string | null
          next_due_date: string | null
          oms_comment: string | null
          oms_status: string | null
          phone: string | null
          phone2: string | null
          remaining_balance: number | null
          repo_state: Database["public"]["Enums"]["repo_state"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "accounts_last_upload_id_fkey"
            columns: ["last_upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_account_phone: {
        Args: { p_account_no: string; p_note?: string; p_phone: string }
        Returns: Json
      }
      add_guarantor: {
        Args: {
          p_account_no: string
          p_name: string
          p_phone: string
          p_relation: string
          p_relation_note?: string
        }
        Returns: Json
      }
      add_history_snapshot: {
        Args: { p_file_name: string; p_rows: Json; p_snapshot_date: string }
        Returns: Json
      }
      add_repo: {
        Args: { p_account_no: string; p_note: string }
        Returns: Json
      }
      app_speed_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          card_ms: number
          logins_expired: number
          name: string
          queue_ms: number
          save_ms: number
          timeouts: number
          unsent_retries: number
          user_id: string
        }[]
      }
      assign_accounts: {
        Args: { p_account_nos: string[]; p_caller_id: string }
        Returns: Json
      }
      callback_reminders_due: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_no: string
          call_id: number
          customer_name: string
          kind: string
          promised_at: string
          user_id: string
        }[]
      }
      caller_activity_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          caller_id: string
          calls_today: number
          first_call_at: string
          full_name: string
          last_call_at: string
          last_seen_at: string
          promises_today: number
          username: string
        }[]
      }
      caller_card: { Args: { p_account_no: string }; Returns: Json }
      caller_stats: {
        Args: { p_from: string; p_to: string }
        Returns: {
          accounts_paid_in: number
          active: boolean
          amount_recovered: number
          call_minutes_avg: number
          call_minutes_total: number
          caller_id: string
          calls_made: number
          calls_over_30: number
          customers_called: number
          full_name: string
          history_from: string
          history_to: string
          picked_up: number
          promises_broken: number
          promises_kept: number
          promises_made: number
          promises_pending: number
          promises_replaced: number
          repo_claimed: number
          repo_confirmed: number
          repo_rejected: number
          repo_waiting: number
          timed_calls: number
          username: string
        }[]
      }
      claim_repo: {
        Args: { p_account_no: string; p_reason: string }
        Returns: Json
      }
      confirm_repo: {
        Args: { p_account_no: string; p_note?: string }
        Returns: Json
      }
      correct_call: {
        Args: {
          p_call_id: number
          p_keep_callback: boolean
          p_note: string
          p_outcome: string
          p_promised_at: string
          p_reason: string
        }
        Returns: undefined
      }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      forward_repo: {
        Args: { p_account_no: string; p_note?: string }
        Returns: Json
      }
      guarantor_check_access: {
        Args: { p_account_no: string }
        Returns: undefined
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      merge_upload: {
        Args: { p_dry_run?: boolean; p_file_name: string; p_rows: Json }
        Returns: Json
      }
      month_progress: {
        Args: Record<PropertyKey, never>
        Returns: {
          caller_id: string
          left_amount: number
          left_count: number
          name: string
          recovered: number
          total: number
        }[]
      }
      month_start_unpaid: { Args: Record<PropertyKey, never>; Returns: Json }
      normalize_phone: { Args: { p_raw: string }; Returns: string }
      pick_spot_checks: {
        Args: { p_day: string; p_per_caller?: number }
        Returns: number
      }
      record_spot_check: {
        Args: { p_check_id: number; p_note?: string; p_result: string }
        Returns: undefined
      }
      reject_repo: {
        Args: { p_account_no: string; p_reason: string }
        Returns: Json
      }
      remove_guarantor: {
        Args: { p_guarantor_id: number; p_note?: string }
        Returns: Json
      }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      set_caller_active: {
        Args: { p_active: boolean; p_caller_id: string }
        Returns: Json
      }
      set_phone_status: {
        Args: {
          p_account_no: string
          p_note?: string
          p_phone: string
          p_status: Database["public"]["Enums"]["phone_status"]
        }
        Returns: Json
      }
      touch_presence: { Args: Record<PropertyKey, never>; Returns: undefined }
      unassign_accounts: { Args: { p_account_nos: string[] }; Returns: Json }
      update_guarantor: {
        Args: {
          p_guarantor_id: number
          p_name: string
          p_phone: string
          p_relation: string
          p_relation_note?: string
        }
        Returns: Json
      }
    }
    Enums: {
      contact_type: "customer" | "guarantor" | "whatsapp"
      phone_source: "oms" | "caller"
      phone_status: "active" | "not_in_use"
      repo_state: "potential" | "confirmed" | "forwarded" | "rejected"
      user_role: "admin" | "caller"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      contact_type: ["customer", "guarantor", "whatsapp"],
      phone_source: ["oms", "caller"],
      phone_status: ["active", "not_in_use"],
      repo_state: ["potential", "confirmed", "forwarded", "rejected"],
      user_role: ["admin", "caller"],
    },
  },
} as const

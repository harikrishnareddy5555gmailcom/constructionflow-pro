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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          detail: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
        }
        Insert: {
          action: string
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Update: {
          action?: string
          created_at?: string
          detail?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Relationships: []
      }
      bills: {
        Row: {
          amount: number
          bill_number: string
          created_at: string
          date: string
          id: string
          notes: string | null
          payable_amount: number | null
          project_id: string | null
          retention_amount: number | null
          retention_percent: number | null
          status: string | null
          updated_at: string
        }
        Insert: {
          amount?: number
          bill_number: string
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          payable_amount?: number | null
          project_id?: string | null
          retention_amount?: number | null
          retention_percent?: number | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          bill_number?: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          payable_amount?: number | null
          project_id?: string | null
          retention_amount?: number | null
          retention_percent?: number | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      borrowing_reminders: {
        Row: {
          borrowing_id: string
          created_at: string
          due_day: number
          emi_amount: number | null
          end_date: string | null
          id: string
          is_active: boolean
          notes: string | null
          reminder_type: string
          start_date: string | null
        }
        Insert: {
          borrowing_id: string
          created_at?: string
          due_day?: number
          emi_amount?: number | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          reminder_type?: string
          start_date?: string | null
        }
        Update: {
          borrowing_id?: string
          created_at?: string
          due_day?: number
          emi_amount?: number | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          reminder_type?: string
          start_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "borrowing_reminders_borrowing_id_fkey"
            columns: ["borrowing_id"]
            isOneToOne: false
            referencedRelation: "borrowings"
            referencedColumns: ["id"]
          },
        ]
      }
      borrowings: {
        Row: {
          added_by: string | null
          bank_charges: number | null
          borrow_date: string
          borrowed_amount: number
          borrowed_by: string | null
          created_at: string
          id: string
          lender: string
          monthly_rate: number | null
          notes: string | null
          penalty_charges: number | null
          processing_fee: number | null
          project_id: string | null
          status: string | null
          type: string
          updated_at: string
        }
        Insert: {
          added_by?: string | null
          bank_charges?: number | null
          borrow_date: string
          borrowed_amount?: number
          borrowed_by?: string | null
          created_at?: string
          id?: string
          lender: string
          monthly_rate?: number | null
          notes?: string | null
          penalty_charges?: number | null
          processing_fee?: number | null
          project_id?: string | null
          status?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          bank_charges?: number | null
          borrow_date?: string
          borrowed_amount?: number
          borrowed_by?: string | null
          created_at?: string
          id?: string
          lender?: string
          monthly_rate?: number | null
          notes?: string | null
          penalty_charges?: number | null
          processing_fee?: number | null
          project_id?: string | null
          status?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "borrowings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      capital_contributions: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          interest_rate: number | null
          notes: string | null
          partner_id: string
          project_id: string | null
          source: string
        }
        Insert: {
          amount?: number
          created_at?: string
          date: string
          id?: string
          interest_rate?: number | null
          notes?: string | null
          partner_id: string
          project_id?: string | null
          source?: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          interest_rate?: number | null
          notes?: string | null
          partner_id?: string
          project_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "capital_contributions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_contributions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      capital_returns: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          notes: string | null
          partner_id: string
          project_id: string | null
        }
        Insert: {
          amount?: number
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          partner_id: string
          project_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          partner_id?: string
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "capital_returns_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_returns_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      capital_withdrawals: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          notes: string | null
          partner_id: string
          project_id: string | null
        }
        Insert: {
          amount?: number
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          partner_id: string
          project_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          partner_id?: string
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "capital_withdrawals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capital_withdrawals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: string | null
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      contract_payments: {
        Row: {
          amount: number
          contract_id: string
          created_at: string
          date: string
          id: string
          notes: string | null
          paid_by_partner_id: string | null
          payment_type: string
        }
        Insert: {
          amount?: number
          contract_id: string
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          paid_by_partner_id?: string | null
          payment_type?: string
        }
        Update: {
          amount?: number
          contract_id?: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          paid_by_partner_id?: string | null
          payment_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_payments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "work_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payments_paid_by_partner_id_fkey"
            columns: ["paid_by_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_rentals: {
        Row: {
          advance_paid: number | null
          created_at: string
          end_date: string | null
          equipment_name: string
          id: string
          paid_by_partner_id: string | null
          project_id: string | null
          rate_amount: number | null
          rental_type: string | null
          start_date: string | null
          status: string | null
          updated_at: string
          vendor: string | null
        }
        Insert: {
          advance_paid?: number | null
          created_at?: string
          end_date?: string | null
          equipment_name: string
          id?: string
          paid_by_partner_id?: string | null
          project_id?: string | null
          rate_amount?: number | null
          rental_type?: string | null
          start_date?: string | null
          status?: string | null
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          advance_paid?: number | null
          created_at?: string
          end_date?: string | null
          equipment_name?: string
          id?: string
          paid_by_partner_id?: string | null
          project_id?: string | null
          rate_amount?: number | null
          rental_type?: string | null
          start_date?: string | null
          status?: string | null
          updated_at?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_rentals_paid_by_partner_id_fkey"
            columns: ["paid_by_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_rentals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          added_by: string | null
          amount: number
          category: string | null
          created_at: string
          date: string
          description: string | null
          edited_at: string | null
          edited_by: string | null
          id: string
          paid_by_partner_id: string | null
          project_id: string | null
          updated_at: string
        }
        Insert: {
          added_by?: string | null
          amount?: number
          category?: string | null
          created_at?: string
          date: string
          description?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          paid_by_partner_id?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          amount?: number
          category?: string | null
          created_at?: string
          date?: string
          description?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          paid_by_partner_id?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_paid_by_partner_id_fkey"
            columns: ["paid_by_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      fund_allocations: {
        Row: {
          amount: number
          borrowing_id: string
          created_at: string
          date: string
          id: string
          note: string | null
          project_id: string
        }
        Insert: {
          amount?: number
          borrowing_id: string
          created_at?: string
          date: string
          id?: string
          note?: string | null
          project_id: string
        }
        Update: {
          amount?: number
          borrowing_id?: string
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fund_allocations_borrowing_id_fkey"
            columns: ["borrowing_id"]
            isOneToOne: false
            referencedRelation: "borrowings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fund_allocations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      interest_entries: {
        Row: {
          amount: number
          borrowing_id: string
          created_at: string
          id: string
          note: string | null
          period_end: string
          period_start: string
          principal_used: number
          project_id: string | null
          rate_used: number
        }
        Insert: {
          amount?: number
          borrowing_id: string
          created_at?: string
          id?: string
          note?: string | null
          period_end: string
          period_start: string
          principal_used?: number
          project_id?: string | null
          rate_used?: number
        }
        Update: {
          amount?: number
          borrowing_id?: string
          created_at?: string
          id?: string
          note?: string | null
          period_end?: string
          period_start?: string
          principal_used?: number
          project_id?: string | null
          rate_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "interest_entries_borrowing_id_fkey"
            columns: ["borrowing_id"]
            isOneToOne: false
            referencedRelation: "borrowings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interest_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          amount: number
          created_at: string
          credit_account: string
          date: string
          debit_account: string
          description: string | null
          id: string
          project_id: string | null
          reference_id: string | null
          reference_module: string
          transaction_type: string
        }
        Insert: {
          amount?: number
          created_at?: string
          credit_account: string
          date: string
          debit_account: string
          description?: string | null
          id?: string
          project_id?: string | null
          reference_id?: string | null
          reference_module: string
          transaction_type: string
        }
        Update: {
          amount?: number
          created_at?: string
          credit_account?: string
          date?: string
          debit_account?: string
          description?: string | null
          id?: string
          project_id?: string | null
          reference_id?: string | null
          reference_module?: string
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      money_transfers: {
        Row: {
          added_by: string | null
          amount: number
          created_at: string
          date: string
          from_person: string
          id: string
          notes: string | null
          project_id: string | null
          purpose: string | null
          to_person: string
          transfer_type: string
        }
        Insert: {
          added_by?: string | null
          amount?: number
          created_at?: string
          date: string
          from_person: string
          id?: string
          notes?: string | null
          project_id?: string | null
          purpose?: string | null
          to_person: string
          transfer_type?: string
        }
        Update: {
          added_by?: string | null
          amount?: number
          created_at?: string
          date?: string
          from_person?: string
          id?: string
          notes?: string | null
          project_id?: string | null
          purpose?: string | null
          to_person?: string
          transfer_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "money_transfers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          added_by: string | null
          amount: number
          bill_number: string | null
          created_at: string
          date: string | null
          edited_at: string | null
          edited_by: string | null
          id: string
          project_id: string | null
          received_by: string | null
          status: string | null
          updated_at: string
        }
        Insert: {
          added_by?: string | null
          amount?: number
          bill_number?: string | null
          created_at?: string
          date?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          project_id?: string | null
          received_by?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          amount?: number
          bill_number?: string | null
          created_at?: string
          date?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          project_id?: string | null
          received_by?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profit_shares: {
        Row: {
          created_at: string
          id: string
          partner_id: string
          project_id: string
          share_percent: number
        }
        Insert: {
          created_at?: string
          id?: string
          partner_id: string
          project_id: string
          share_percent?: number
        }
        Update: {
          created_at?: string
          id?: string
          partner_id?: string
          project_id?: string
          share_percent?: number
        }
        Relationships: [
          {
            foreignKeyName: "profit_shares_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profit_shares_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_access: {
        Row: {
          access_level: string
          created_at: string
          granted_by: string | null
          id: string
          project_id: string
          user_id: string
        }
        Insert: {
          access_level?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          access_level?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_access_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          client: string | null
          contract_value: number | null
          created_at: string
          end_date: string | null
          id: string
          location: string | null
          name: string
          notes: string | null
          start_date: string | null
          status: string | null
          updated_at: string
        }
        Insert: {
          client?: string | null
          contract_value?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          start_date?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          client?: string | null
          contract_value?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          start_date?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rental_payments: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          note: string | null
          paid_by_partner_id: string | null
          rental_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          date: string
          id?: string
          note?: string | null
          paid_by_partner_id?: string | null
          rental_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          paid_by_partner_id?: string | null
          rental_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_payments_paid_by_partner_id_fkey"
            columns: ["paid_by_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "equipment_rentals"
            referencedColumns: ["id"]
          },
        ]
      }
      repayments: {
        Row: {
          amount: number
          borrowing_id: string
          created_at: string
          date: string
          id: string
          note: string | null
        }
        Insert: {
          amount: number
          borrowing_id: string
          created_at?: string
          date: string
          id?: string
          note?: string | null
        }
        Update: {
          amount?: number
          borrowing_id?: string
          created_at?: string
          date?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repayments_borrowing_id_fkey"
            columns: ["borrowing_id"]
            isOneToOne: false
            referencedRelation: "borrowings"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendors: {
        Row: {
          address: string | null
          balance: number | null
          created_at: string
          id: string
          name: string
          phone: string | null
          updated_at: string
          work_type: string | null
        }
        Insert: {
          address?: string | null
          balance?: number | null
          created_at?: string
          id?: string
          name: string
          phone?: string | null
          updated_at?: string
          work_type?: string | null
        }
        Update: {
          address?: string | null
          balance?: number | null
          created_at?: string
          id?: string
          name?: string
          phone?: string | null
          updated_at?: string
          work_type?: string | null
        }
        Relationships: []
      }
      work_contracts: {
        Row: {
          contract_name: string
          contractor_name: string
          created_at: string
          id: string
          notes: string | null
          project_id: string | null
          rate_per_unit: number
          status: string | null
          unit_type: string
          updated_at: string
          work_type: string | null
        }
        Insert: {
          contract_name: string
          contractor_name: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id?: string | null
          rate_per_unit?: number
          status?: string | null
          unit_type?: string
          updated_at?: string
          work_type?: string | null
        }
        Update: {
          contract_name?: string
          contractor_name?: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id?: string | null
          rate_per_unit?: number
          status?: string | null
          unit_type?: string
          updated_at?: string
          work_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_contracts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      work_entries: {
        Row: {
          amount: number
          contract_id: string
          created_at: string
          date: string
          id: string
          notes: string | null
          quantity: number
        }
        Insert: {
          amount?: number
          contract_id: string
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          quantity?: number
        }
        Update: {
          amount?: number
          contract_id?: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "work_entries_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "work_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      work_log_images: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          image_url: string
          work_log_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url: string
          work_log_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url?: string
          work_log_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_log_images_work_log_id_fkey"
            columns: ["work_log_id"]
            isOneToOne: false
            referencedRelation: "work_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      work_logs: {
        Row: {
          created_at: string
          date: string
          description: string | null
          id: string
          project_id: string | null
          status: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          description?: string | null
          id?: string
          project_id?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          project_id?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "manager" | "supervisor"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "manager", "supervisor"],
    },
  },
} as const

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = "admin" | "rh" | "supervisor" | "employee";
export type JobPosition = Database["public"]["Tables"]["job_positions"]["Row"];
export type AttendanceKind = "in" | "out";
export type AttendanceResult = "accepted" | "rejected";
export type EmploymentStatus = "active" | "inactive" | "terminated";
export type PayrollDayStatus =
  | "worked"
  | "rest_day"
  | "worked_on_rest_day"
  | "holiday_not_worked"
  | "holiday_worked"
  | "justified_absence"
  | "unjustified_absence"
  | "incomplete_attendance"
  | "pending_capture"
  | "manual_review";
export type PayrollDaySource = "attendance_sync" | "rh_manual" | "approved_adjustment";
export type PayrollAdjustmentDirection = "earning" | "deduction";
export type PayrollAdjustmentStatus = "pending" | "approved" | "rejected" | "voided";
export type PayrollWeekStatus = "draft" | "capturing" | "calculating" | "reconciling" | "ready_for_approval" | "closed";

export type PayrollWeek = Database["public"]["Tables"]["payroll_weeks"]["Row"];
export type PayrollDayEntry = Database["public"]["Tables"]["payroll_day_entries"]["Row"];
export type PayrollAdjustment = Database["public"]["Tables"]["payroll_adjustments"]["Row"];
export type PayrollLine = Database["public"]["Tables"]["payroll_lines"]["Row"];
export type PayrollLineItem = Database["public"]["Tables"]["payroll_line_items"]["Row"];
export type PayrollSnapshot = Database["public"]["Tables"]["payroll_snapshots"]["Row"];
export type PayrollArtifactManifest =
  Database["public"]["Tables"]["payroll_artifact_manifests"]["Row"];
export type ScheduleExceptionKind = "day_off" | "override";
export type AbsenceStatus =
  | "pending_review"
  | "confirmed_absence"
  | "justified"
  | "cancelled";
export type SupervisorReviewStatus =
  | "pending"
  | "confirmed"
  | "needs_correction";
export type AdjustmentStatus = "pending" | "approved" | "rejected";
export type AdjustmentKind =
  | "add_event"
  | "replace_event"
  | "void_event"
  | "justify_absence";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: AppRole;
          active: boolean;
          must_change_password: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: AppRole;
          active?: boolean;
          must_change_password?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: AppRole;
          active?: boolean;
          must_change_password?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payroll_weeks: {
        Row: {
          id: string;
          period_start: string;
          period_end: string;
          period_type: string;
          status: PayrollWeekStatus;
          parameter_version_id: string | null;
          calculation_engine_version: string | null;
          calculation_revision: number;
          approved_revision: number | null;
          approved_input_hash: string | null;
          approved_parameter_version_id: string | null;
          source_input_version: number;
          stale_at: string | null;
          stale_reason: string | null;
          prepared_at: string | null;
          prepared_by: string | null;
          calculated_at: string | null;
          calculated_by: string | null;
          approved_at: string | null;
          approved_by: string | null;
          closed_at: string | null;
          closed_by: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          reopen_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          period_start: string;
          period_end: string;
          period_type?: string;
          status?: PayrollWeekStatus;
          parameter_version_id?: string | null;
          calculation_engine_version?: string | null;
          calculation_revision?: number;
          approved_revision?: number | null;
          approved_input_hash?: string | null;
          approved_parameter_version_id?: string | null;
          source_input_version?: number;
          stale_at?: string | null;
          stale_reason?: string | null;
          prepared_at?: string | null;
          prepared_by?: string | null;
          calculated_at?: string | null;
          calculated_by?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          reopen_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          period_start?: string;
          period_end?: string;
          period_type?: string;
          status?: PayrollWeekStatus;
          parameter_version_id?: string | null;
          calculation_engine_version?: string | null;
          calculation_revision?: number;
          approved_revision?: number | null;
          approved_input_hash?: string | null;
          approved_parameter_version_id?: string | null;
          source_input_version?: number;
          stale_at?: string | null;
          stale_reason?: string | null;
          prepared_at?: string | null;
          prepared_by?: string | null;
          calculated_at?: string | null;
          calculated_by?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          reopen_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payroll_adjustments: {
        Row: {
          id: string;
          payroll_week_id: string;
          employee_hr_id: string;
          concept_code: string;
          description: string;
          amount: number;
          direction: PayrollAdjustmentDirection;
          status: PayrollAdjustmentStatus;
          reason: string;
          created_by: string;
          approved_by: string | null;
          approved_at: string | null;
          rejected_by: string | null;
          rejected_at: string | null;
          rejection_reason: string | null;
          voided_by: string | null;
          voided_at: string | null;
          void_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          payroll_week_id: string;
          employee_hr_id: string;
          concept_code: string;
          description: string;
          amount: number;
          direction: PayrollAdjustmentDirection;
          status?: PayrollAdjustmentStatus;
          reason: string;
          created_by: string;
          approved_by?: string | null;
          approved_at?: string | null;
          rejected_by?: string | null;
          rejected_at?: string | null;
          rejection_reason?: string | null;
          voided_by?: string | null;
          voided_at?: string | null;
          void_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          payroll_week_id?: string;
          employee_hr_id?: string;
          concept_code?: string;
          description?: string;
          amount?: number;
          direction?: PayrollAdjustmentDirection;
          status?: PayrollAdjustmentStatus;
          reason?: string;
          created_by?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          rejected_by?: string | null;
          rejected_at?: string | null;
          rejection_reason?: string | null;
          voided_by?: string | null;
          voided_at?: string | null;
          void_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payroll_lines: {
        Row: {
          id: string;
          payroll_week_id: string;
          employee_hr_id: string;
          calculation_revision: number;
          currency: string;
          weekly_salary_snapshot: number;
          earnings_total: number;
          deductions_total: number;
          gross_total: number;
          net_total: number;
          calculation_input_hash: string;
          calculation_engine_version: string;
          parameter_version_id: string | null;
          input_snapshot: Json | null;
          parameter_checksum: string | null;
          validation_status: string;
          source_input_version: number;
          calculated_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          payroll_week_id: string;
          employee_hr_id: string;
          calculation_revision: number;
          currency?: string;
          weekly_salary_snapshot: number;
          earnings_total?: number;
          deductions_total?: number;
          gross_total?: number;
          net_total?: number;
          calculation_input_hash: string;
          calculation_engine_version: string;
          parameter_version_id?: string | null;
          input_snapshot?: Json | null;
          parameter_checksum?: string | null;
          validation_status?: string;
          source_input_version?: number;
          calculated_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          payroll_week_id?: string;
          employee_hr_id?: string;
          calculation_revision?: number;
          currency?: string;
          weekly_salary_snapshot?: number;
          earnings_total?: number;
          deductions_total?: number;
          gross_total?: number;
          net_total?: number;
          calculation_input_hash?: string;
          calculation_engine_version?: string;
          parameter_version_id?: string | null;
          input_snapshot?: Json | null;
          parameter_checksum?: string | null;
          validation_status?: string;
          source_input_version?: number;
          calculated_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      payroll_line_items: {
        Row: {
          id: string;
          payroll_line_id: string;
          concept_code: string;
          description: string;
          quantity: number;
          rate: number;
          amount: number;
          source_type: string;
          source_id: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          payroll_line_id: string;
          concept_code: string;
          description: string;
          quantity?: number;
          rate?: number;
          amount?: number;
          source_type: string;
          source_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          payroll_line_id?: string;
          concept_code?: string;
          description?: string;
          quantity?: number;
          rate?: number;
          amount?: number;
          source_type?: string;
          source_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Relationships: [];
      };
      payroll_snapshots: {
        Row: {
          id: string;
          payroll_week_id: string;
          calculation_revision: number;
          snapshot_data: Json;
          snapshot_checksum: string;
          engine_version: string;
          parameter_version_id: string | null;
          parameter_checksum: string | null;
          snapshot_schema_version: number;
          revision_blockers: Json;
          revision_warnings: Json;
          reconciliation: Json | null;
          input_summary: Json | null;
          closed_by: string;
          closed_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          payroll_week_id: string;
          calculation_revision: number;
          snapshot_data: Json;
          snapshot_checksum: string;
          engine_version: string;
          parameter_version_id?: string | null;
          parameter_checksum?: string | null;
          snapshot_schema_version?: number;
          revision_blockers?: Json;
          revision_warnings?: Json;
          reconciliation?: Json | null;
          input_summary?: Json | null;
          closed_by: string;
          closed_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          payroll_week_id?: string;
          calculation_revision?: number;
          snapshot_data?: Json;
          snapshot_checksum?: string;
          engine_version?: string;
          parameter_version_id?: string | null;
          parameter_checksum?: string | null;
          snapshot_schema_version?: number;
          revision_blockers?: Json;
          revision_warnings?: Json;
          reconciliation?: Json | null;
          input_summary?: Json | null;
          closed_by?: string;
          closed_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      payroll_artifact_manifests: {
        Row: {
          id: string;
          snapshot_id: string;
          artifact_type:
            | "payroll-xlsx"
            | "payroll-summary-pdf"
            | "receipt-pdf"
            | "receipt-batch-pdf";
          scope_key: string;
          renderer_version: string;
          template_version: string;
          artifact_checksum: string;
          snapshot_checksum: string;
          employee_count: number;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          snapshot_id: string;
          artifact_type:
            | "payroll-xlsx"
            | "payroll-summary-pdf"
            | "receipt-pdf"
            | "receipt-batch-pdf";
          scope_key: string;
          renderer_version: string;
          template_version: string;
          artifact_checksum: string;
          snapshot_checksum: string;
          employee_count?: number;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          snapshot_id?: string;
          artifact_type?:
            | "payroll-xlsx"
            | "payroll-summary-pdf"
            | "receipt-pdf"
            | "receipt-batch-pdf";
          scope_key?: string;
          renderer_version?: string;
          template_version?: string;
          artifact_checksum?: string;
          snapshot_checksum?: string;
          employee_count?: number;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      payroll_week_holds: {
        Row: {
          id: string;
          payroll_week_id: string;
          employee_hr_id: string;
          reason: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          payroll_week_id: string;
          employee_hr_id: string;
          reason: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          payroll_week_id?: string;
          employee_hr_id?: string;
          reason?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      payroll_day_entries: {
        Row: {
          id: string;
          payroll_week_id: string;
          employee_hr_id: string;
          work_date: string;
          day_status: PayrollDayStatus;
          status_source: PayrollDaySource;
          source_review_id: string | null;
          source_event_ids: string[];
          source_synced_at: string | null;
          effective_clock_in: string | null;
          effective_clock_out: string | null;
          worked_minutes: number | null;
          input_fingerprint: string | null;
          source_snapshot: Json | null;
          scheduled_hours: number;
          worked_hours: number;
          ot_double_hours: number;
          ot_triple_hours: number;
          bonus_amount: number;
          notes: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          payroll_week_id: string;
          employee_hr_id: string;
          work_date: string;
          day_status?: PayrollDayStatus;
          status_source?: PayrollDaySource;
          source_review_id?: string | null;
          source_event_ids?: string[];
          source_synced_at?: string | null;
          effective_clock_in?: string | null;
          effective_clock_out?: string | null;
          worked_minutes?: number | null;
          input_fingerprint?: string | null;
          source_snapshot?: Json | null;
          scheduled_hours?: number;
          worked_hours?: number;
          ot_double_hours?: number;
          ot_triple_hours?: number;
          bonus_amount?: number;
          notes?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          payroll_week_id?: string;
          employee_hr_id?: string;
          work_date?: string;
          day_status?: PayrollDayStatus;
          status_source?: PayrollDaySource;
          source_review_id?: string | null;
          source_event_ids?: string[];
          source_synced_at?: string | null;
          effective_clock_in?: string | null;
          effective_clock_out?: string | null;
          worked_minutes?: number | null;
          input_fingerprint?: string | null;
          source_snapshot?: Json | null;
          scheduled_hours?: number;
          worked_hours?: number;
          ot_double_hours?: number;
          ot_triple_hours?: number;
          bonus_amount?: number;
          notes?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payroll_parameter_versions: {
        Row: {
          id: string;
          scope: string;
          version: number;
          schema_version: number;
          effective_start: string;
          effective_end: string | null;
          currency: string;
          rounding_mode: string;
          rounding_scale: number;
          configuration: Json;
          status: "draft" | "approved" | "retired";
          checksum: string;
          created_by: string | null;
          created_at: string;
          approved_by: string | null;
          approved_at: string | null;
          retired_at: string | null;
          retired_by: string | null;
          created_note: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          scope?: string;
          version: number;
          schema_version?: number;
          effective_start: string;
          effective_end?: string | null;
          currency?: string;
          rounding_mode?: string;
          rounding_scale?: number;
          configuration?: Json;
          status?: "draft" | "approved" | "retired";
          checksum?: string;
          created_by?: string | null;
          created_at?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          retired_at?: string | null;
          retired_by?: string | null;
          created_note?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          scope?: string;
          version?: number;
          schema_version?: number;
          effective_start?: string;
          effective_end?: string | null;
          currency?: string;
          rounding_mode?: string;
          rounding_scale?: number;
          configuration?: Json;
          status?: "draft" | "approved" | "retired";
          checksum?: string;
          created_by?: string | null;
          created_at?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          retired_at?: string | null;
          retired_by?: string | null;
          created_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      employee_hr_terms: {
        Row: {
          id: string;
          employee_hr_id: string;
          effective_from: string;
          effective_to: string | null;
          position_id: string | null;
          job_title: string | null;
          weekly_salary: number;
          salary_basis: string;
          shift_type: string | null;
          shift_hours_per_day: number;
          fixed_rest_day: number | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_hr_id: string;
          effective_from: string;
          effective_to?: string | null;
          position_id?: string | null;
          job_title?: string | null;
          weekly_salary: number;
          salary_basis?: string;
          shift_type?: string | null;
          shift_hours_per_day?: number;
          fixed_rest_day?: number | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_hr_id?: string;
          effective_from?: string;
          effective_to?: string | null;
          position_id?: string | null;
          job_title?: string | null;
          weekly_salary?: number;
          salary_basis?: string;
          shift_type?: string | null;
          shift_hours_per_day?: number;
          fixed_rest_day?: number | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payroll_week_revisions: {
        Row: {
          id: string;
          payroll_week_id: string;
          calculation_revision: number;
          parameter_version_id: string | null;
          parameter_checksum: string | null;
          calculation_engine_version: string;
          input_hash: string;
          source_input_version: number;
          status: "draft" | "approved" | "closed";
          gross_total: number;
          deductions_total: number;
          net_total: number;
          employee_count: number;
          blocker_count: number;
          blockers: Json;
          warnings: Json;
          reconciliation: Json | null;
          input_summary: Json | null;
          calculated_by: string | null;
          calculated_at: string;
          approved_by: string | null;
          approved_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          payroll_week_id: string;
          calculation_revision: number;
          parameter_version_id?: string | null;
          parameter_checksum?: string | null;
          calculation_engine_version: string;
          input_hash: string;
          source_input_version?: number;
          status?: "draft" | "approved" | "closed";
          gross_total?: number;
          deductions_total?: number;
          net_total?: number;
          employee_count?: number;
          blocker_count?: number;
          blockers?: Json;
          warnings?: Json;
          reconciliation?: Json | null;
          input_summary?: Json | null;
          calculated_by?: string | null;
          calculated_at?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          payroll_week_id?: string;
          calculation_revision?: number;
          parameter_version_id?: string | null;
          parameter_checksum?: string | null;
          calculation_engine_version?: string;
          input_hash?: string;
          source_input_version?: number;
          status?: "draft" | "approved" | "closed";
          gross_total?: number;
          deductions_total?: number;
          net_total?: number;
          employee_count?: number;
          blocker_count?: number;
          blockers?: Json;
          warnings?: Json;
          reconciliation?: Json | null;
          input_summary?: Json | null;
          calculated_by?: string | null;
          calculated_at?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      payroll_idempotency_requests: {
        Row: {
          request_key: string;
          operation: "close" | "reopen" | "calculate" | "approve";
          payroll_week_id: string | null;
          payload_hash: string;
          result_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          request_key: string;
          operation: "close" | "reopen" | "calculate" | "approve";
          payroll_week_id?: string | null;
          payload_hash: string;
          result_id?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          request_key?: string;
          operation?: "close" | "reopen" | "calculate" | "approve";
          payroll_week_id?: string | null;
          payload_hash?: string;
          result_id?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      job_positions: {
        Row: {
          id: string;
          code: string;
          title: string;
          department: string | null;
          description: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
        };
        Insert: {
          id?: string;
          code: string;
          title: string;
          department?: string | null;
          description?: string | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          code?: string;
          title?: string;
          department?: string | null;
          description?: string | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      employee_hr: {
        Row: {
          id: string;
          profile_id: string | null;
          employee_code: string;
          full_name: string;
          position_id: string | null;
          job_title: string | null;
          employment_status: EmploymentStatus;
          hire_date: string;
          termination_date: string | null;
          weekly_salary: number;
          shift_type: string | null;
          shift_hours_per_day: number;
          fixed_rest_day: number | null;
          infonavit_deduction_type: string | null;
          infonavit_deduction_value: number | null;
          sdi_reference: number | null;
          tax_identifier: string | null;
          nss: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
        };
        Insert: {
          id?: string;
          profile_id?: string | null;
          employee_code: string;
          full_name: string;
          position_id?: string | null;
          job_title?: string | null;
          employment_status?: EmploymentStatus;
          hire_date: string;
          termination_date?: string | null;
          weekly_salary?: number;
          shift_type?: string | null;
          shift_hours_per_day?: number;
          fixed_rest_day?: number | null;
          infonavit_deduction_type?: string | null;
          infonavit_deduction_value?: number | null;
          sdi_reference?: number | null;
          tax_identifier?: string | null;
          nss?: string | null;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          profile_id?: string | null;
          employee_code?: string;
          full_name?: string;
          position_id?: string | null;
          job_title?: string | null;
          employment_status?: EmploymentStatus;
          hire_date?: string;
          termination_date?: string | null;
          weekly_salary?: number;
          shift_type?: string | null;
          shift_hours_per_day?: number;
          fixed_rest_day?: number | null;
          infonavit_deduction_type?: string | null;
          infonavit_deduction_value?: number | null;
          sdi_reference?: number | null;
          tax_identifier?: string | null;
          nss?: string | null;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      work_sites: {
        Row: {
          id: string;
          name: string;
          lat: number;
          lng: number;
          radius_m: number;
          location: unknown;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          lat: number;
          lng: number;
          radius_m?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          lat?: number;
          lng?: number;
          radius_m?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      employee_sites: {
        Row: {
          employee_id: string;
          site_id: string;
          created_at: string;
        };
        Insert: {
          employee_id: string;
          site_id: string;
          created_at?: string;
        };
        Update: {
          employee_id?: string;
          site_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      supervisor_assignments: {
        Row: {
          id: string;
          supervisor_id: string;
          employee_id: string;
          active_from: string;
          active_to: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          supervisor_id: string;
          employee_id: string;
          active_from: string;
          active_to?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          supervisor_id?: string;
          employee_id?: string;
          active_from?: string;
          active_to?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      schedules: {
        Row: {
          id: string;
          employee_id: string;
          weekday: number;
          site_id: string | null;
          start_time: string;
          end_time: string;
          grace_minutes: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          weekday: number;
          site_id?: string | null;
          start_time: string;
          end_time: string;
          grace_minutes?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          weekday?: number;
          site_id?: string | null;
          start_time?: string;
          end_time?: string;
          grace_minutes?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      schedule_exceptions: {
        Row: {
          id: string;
          employee_id: string;
          work_date: string;
          kind: ScheduleExceptionKind;
          site_id: string | null;
          start_time: string | null;
          end_time: string | null;
          grace_minutes: number | null;
          reason: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          work_date: string;
          kind: ScheduleExceptionKind;
          site_id?: string | null;
          start_time?: string | null;
          end_time?: string | null;
          grace_minutes?: number | null;
          reason?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          work_date?: string;
          kind?: ScheduleExceptionKind;
          site_id?: string | null;
          start_time?: string | null;
          end_time?: string | null;
          grace_minutes?: number | null;
          reason?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      holidays: {
        Row: {
          date: string;
          name: string;
          created_at: string;
        };
        Insert: {
          date: string;
          name: string;
          created_at?: string;
        };
        Update: {
          date?: string;
          name?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      device_enrollment_codes: {
        Row: {
          id: string;
          employee_id: string;
          code_hash: string;
          expires_at: string;
          used_at: string | null;
          failed_attempt_count: number;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          code_hash: string;
          expires_at: string;
          used_at?: string | null;
          failed_attempt_count?: number;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          code_hash?: string;
          expires_at?: string;
          used_at?: string | null;
          failed_attempt_count?: number;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      devices: {
        Row: {
          id: string;
          employee_id: string;
          token_hash: string;
          label: string | null;
          user_agent: string | null;
          created_at: string;
          last_seen_at: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
        };
        Insert: {
          id?: string;
          employee_id: string;
          token_hash: string;
          label?: string | null;
          user_agent?: string | null;
          created_at?: string;
          last_seen_at?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Update: {
          id?: string;
          employee_id?: string;
          token_hash?: string;
          label?: string | null;
          user_agent?: string | null;
          created_at?: string;
          last_seen_at?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Relationships: [];
      };
      attendance_events: {
        Row: {
          id: string;
          employee_id: string;
          work_date: string;
          kind: AttendanceKind;
          result: AttendanceResult;
          server_time: string;
          site_id: string | null;
          device_id: string | null;
          lat: number | null;
          lng: number | null;
          accuracy_m: number | null;
          distance_m: number | null;
          late_minutes: number | null;
          reason: string | null;
          schedule_snapshot: Json | null;
          idempotency_key: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          work_date: string;
          kind: AttendanceKind;
          result: AttendanceResult;
          server_time?: string;
          site_id?: string | null;
          device_id?: string | null;
          lat?: number | null;
          lng?: number | null;
          accuracy_m?: number | null;
          distance_m?: number | null;
          late_minutes?: number | null;
          reason?: string | null;
          schedule_snapshot?: Json | null;
          idempotency_key: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          work_date?: string;
          kind?: AttendanceKind;
          result?: AttendanceResult;
          server_time?: string;
          site_id?: string | null;
          device_id?: string | null;
          lat?: number | null;
          lng?: number | null;
          accuracy_m?: number | null;
          distance_m?: number | null;
          late_minutes?: number | null;
          reason?: string | null;
          schedule_snapshot?: Json | null;
          idempotency_key?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      absence_cases: {
        Row: {
          id: string;
          employee_id: string;
          work_date: string;
          status: AbsenceStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          work_date: string;
          status?: AbsenceStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          work_date?: string;
          status?: AbsenceStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_supervisor_reviews: {
        Row: {
          id: string;
          employee_id: string;
          work_date: string;
          supervisor_id: string;
          status: SupervisorReviewStatus;
          notes: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          work_date: string;
          supervisor_id: string;
          status?: SupervisorReviewStatus;
          notes?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          work_date?: string;
          supervisor_id?: string;
          status?: SupervisorReviewStatus;
          notes?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance_adjustments: {
        Row: {
          id: string;
          employee_id: string;
          work_date: string;
          adjustment_kind: AdjustmentKind;
          target_event_id: string | null;
          proposed_kind: AttendanceKind | null;
          proposed_server_time: string | null;
          reason: string;
          status: AdjustmentStatus;
          created_by: string;
          created_at: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
        };
        Insert: {
          id?: string;
          employee_id: string;
          work_date: string;
          adjustment_kind: AdjustmentKind;
          target_event_id?: string | null;
          proposed_kind?: AttendanceKind | null;
          proposed_server_time?: string | null;
          reason: string;
          status?: AdjustmentStatus;
          created_by: string;
          created_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
        };
        Update: {
          id?: string;
          employee_id?: string;
          work_date?: string;
          adjustment_kind?: AdjustmentKind;
          target_event_id?: string | null;
          proposed_kind?: AttendanceKind | null;
          proposed_server_time?: string | null;
          reason?: string;
          status?: AdjustmentStatus;
          created_by?: string;
          created_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          entity_table: string;
          entity_id: string | null;
          before_data: Json | null;
          after_data: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          entity_table: string;
          entity_id?: string | null;
          before_data?: Json | null;
          after_data?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          action?: string;
          entity_table?: string;
          entity_id?: string | null;
          before_data?: Json | null;
          after_data?: Json | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_dashboard_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accounts: number;
          active_accounts: number;
          active_sites: number;
          pending_absences: number;
        };
      };
      complete_password_change: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      has_role: {
        Args: { p_roles: AppRole[] };
        Returns: boolean;
      };
      is_active_user: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_employee_account: {
        Args: { p_profile_id: string };
        Returns: boolean;
      };
      is_supervisor_of: {
        Args: { p_employee_id: string };
        Returns: boolean;
      };
      set_employee_sites: {
        Args: { p_employee_id: string; p_site_ids: string[] };
        Returns: undefined;
      };
      bind_device: {
        Args: {
          p_enrollment_code: string;
          p_device_token: string;
          p_label?: string | null;
          p_user_agent?: string | null;
        };
        Returns: { result: string; device_id: string; employee_id: string };
      };
      bind_device_safe: {
        Args: {
          p_enrollment_code: string;
          p_label?: string | null;
          p_user_agent?: string | null;
        };
        Returns: {
          result: string;
          device_id?: string;
          employee_id?: string;
          device_token?: string;
        };
      };
      revoke_device: {
        Args: { p_device_id: string };
        Returns: { result: string; revoked_at: string | null };
      };
      register_attendance: {
        Args: {
          p_kind: AttendanceKind;
          p_lat: number;
          p_lng: number;
          p_accuracy_m: number;
          p_device_token: string;
          p_idempotency_key: string;
        };
        Returns: {
          result: string;
          work_date: string;
          server_time?: string;
          late_minutes?: number;
          distance_m?: number;
          kind?: AttendanceKind;
        };
      };
      resolve_payroll_parameter_version: {
        Args: { p_period_start: string; p_period_end: string };
        Returns: {
          id: string;
          scope: string;
          version: number;
          schema_version: number;
          effective_start: string;
          effective_end: string | null;
          currency: string;
          rounding_mode: string;
          rounding_scale: number;
          configuration: Json;
          checksum: string;
        }[];
      };
      publish_payroll_calculation: {
        Args: {
          p_actor_id: string;
          p_week_id: string;
          p_expected_revision: number;
          p_expected_input_version: number;
          p_parameter_version_id: string;
          p_parameter_checksum: string;
          p_engine_version: string;
          p_input_hash: string;
          p_gross_total: number | string;
          p_deductions_total: number | string;
          p_net_total: number | string;
          p_employee_count: number;
          p_blocker_count: number;
          p_blockers: Json;
          p_warnings: Json;
          p_reconciliation: Json;
          p_input_summary: Json;
          p_lines: Json;
          p_request_key: string;
        };
        Returns: Json;
      };
      approve_payroll_calculation: {
        Args: {
          p_week_id: string;
          p_expected_revision: number;
          p_expected_input_version: number;
          p_request_key: string;
        };
        Returns: Json;
      };
      increment_payroll_source_input_version: {
        Args: { p_payroll_week_id: string; p_reason?: string | null };
        Returns: number;
      };
      set_employee_account_active: {
        Args: {
          p_profile_id: string;
          p_active: boolean;
          p_expected_active: boolean;
        };
        Returns: Json;
      };
      close_payroll_week: {
        Args: {
          p_week_id: string;
          p_expected_revision: number;
          p_expected_input_version: number;
          p_request_key: string;
        };
        Returns: Json;
      };
      reopen_payroll_week: {
        Args: {
          p_week_id: string;
          p_expected_revision: number;
          p_reason: string;
          p_request_key: string;
        };
        Returns: Json;
      };
      record_payroll_artifact_manifest: {
        Args: {
          p_snapshot_id: string;
          p_artifact_type:
            | "payroll-xlsx"
            | "payroll-summary-pdf"
            | "receipt-pdf"
            | "receipt-batch-pdf";
          p_scope_key: string;
          p_renderer_version: string;
          p_template_version: string;
          p_artifact_checksum: string;
          p_snapshot_checksum: string;
          p_employee_count: number;
        };
        Returns: Json;
      };
      get_employee_hr_sensitive: {
        Args: { p_employee_hr_id: string };
        Returns: Json;
      };
    };
    Enums: {
      app_role: AppRole;
      attendance_kind: AttendanceKind;
      attendance_result: AttendanceResult;
      schedule_exception_kind: ScheduleExceptionKind;
      absence_status: AbsenceStatus;
      supervisor_review_status: SupervisorReviewStatus;
      adjustment_status: AdjustmentStatus;
      adjustment_kind: AdjustmentKind;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type EmployeeHr = Database["public"]["Tables"]["employee_hr"]["Row"];
export type AbsenceCase = Database["public"]["Tables"]["absence_cases"]["Row"];
export type WorkSite = Database["public"]["Tables"]["work_sites"]["Row"];
export type Schedule = Database["public"]["Tables"]["schedules"]["Row"];
export type AttendanceEvent =
  Database["public"]["Tables"]["attendance_events"]["Row"];
export type EmployeeSite =
  Database["public"]["Tables"]["employee_sites"]["Row"];
export type ScheduleException =
  Database["public"]["Tables"]["schedule_exceptions"]["Row"];
export type Holiday = Database["public"]["Tables"]["holidays"]["Row"];
export type SupervisorAssignment =
  Database["public"]["Tables"]["supervisor_assignments"]["Row"];
export type PayrollParameterVersion =
  Database["public"]["Tables"]["payroll_parameter_versions"]["Row"];
export type EmployeeHrTerm =
  Database["public"]["Tables"]["employee_hr_terms"]["Row"];
export type PayrollWeekRevision =
  Database["public"]["Tables"]["payroll_week_revisions"]["Row"];
export type AuditLog = Database["public"]["Tables"]["audit_logs"]["Row"];
export type Device = Database["public"]["Tables"]["devices"]["Row"];
export type DailySupervisorReview =
  Database["public"]["Tables"]["daily_supervisor_reviews"]["Row"];
export type AttendanceAdjustment =
  Database["public"]["Tables"]["attendance_adjustments"]["Row"];

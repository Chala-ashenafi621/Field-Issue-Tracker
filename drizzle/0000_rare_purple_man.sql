CREATE TYPE "public"."account_status" AS ENUM('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."assignment_type" AS ENUM('REPORT_ASSIGNMENT', 'WORKER_COORDINATOR');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('REPORT_ASSIGNED', 'REPORT_IN_PROGRESS', 'REPORT_RESOLVED', 'REPORT_REJECTED', 'REPORT_REOPENED', 'SYNC_CONFLICT', 'ACCOUNT_APPROVED', 'ACCOUNT_REJECTED', 'ACCOUNT_SUSPENDED', 'WORKER_TRANSFERRED');--> statement-breakpoint
CREATE TYPE "public"."report_category" AS ENUM('Water Supply', 'Equipment Damage', 'Service Interruption', 'Safety Concern', 'Maintenance', 'Other');--> statement-breakpoint
CREATE TYPE "public"."report_priority" AS ENUM('Low', 'Medium', 'High', 'Critical');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('Draft', 'Submitted', 'Assigned', 'In Progress', 'Resolved', 'Rejected', 'Reopened');--> statement-breakpoint
CREATE TYPE "public"."sync_operation" AS ENUM('CREATE', 'UPDATE', 'SUBMIT', 'RESUBMIT', 'CONFLICT_CHECK');--> statement-breakpoint
CREATE TYPE "public"."sync_result" AS ENUM('SUCCESS', 'FAILED', 'CONFLICT', 'DUPLICATE_IDEMPOTENT');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('FIELD_WORKER', 'COORDINATOR', 'ADMIN');--> statement-breakpoint
CREATE TABLE "account_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"previous_status" "account_status",
	"new_status" "account_status" NOT NULL,
	"changed_by_id" uuid,
	"assigned_coordinator_id" uuid,
	"reason" varchar(500),
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid,
	"actor_id" uuid NOT NULL,
	"actor_role" "user_role" NOT NULL,
	"action" varchar(64) NOT NULL,
	"description" varchar(500) NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_type" "assignment_type" NOT NULL,
	"report_id" uuid,
	"worker_id" uuid,
	"assignee_id" uuid NOT NULL,
	"assigned_by_id" uuid,
	"reason" varchar(500),
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unassigned_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" uuid NOT NULL,
	"report_id" uuid,
	"actor_id" uuid,
	"type" "notification_type" NOT NULL,
	"title" varchar(160) NOT NULL,
	"message" varchar(500) NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"previous_status" "report_status",
	"new_status" "report_status" NOT NULL,
	"changed_by_id" uuid NOT NULL,
	"reason" varchar(500),
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"local_id" uuid NOT NULL,
	"title" varchar(160) NOT NULL,
	"category" "report_category" NOT NULL,
	"description" varchar(3000) NOT NULL,
	"location" varchar(300) NOT NULL,
	"priority" "report_priority" DEFAULT 'Medium' NOT NULL,
	"status" "report_status" DEFAULT 'Draft' NOT NULL,
	"photo_data_url" text,
	"photo_name" varchar(180),
	"reported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid NOT NULL,
	"assigned_to_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"rejection_reason" varchar(500),
	"reopen_reason" varchar(500),
	"correction_note" varchar(500),
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_version_min_check" CHECK ("reports"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "sync_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_local_id" uuid NOT NULL,
	"report_id" uuid,
	"user_id" uuid NOT NULL,
	"operation" "sync_operation" NOT NULL,
	"result" "sync_result" NOT NULL,
	"error_message" varchar(1000),
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_logs_attempt_count_min_check" CHECK ("sync_logs"."attempt_count" >= 1)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"email" varchar(254) NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" DEFAULT 'FIELD_WORKER' NOT NULL,
	"account_status" "account_status" DEFAULT 'PENDING_APPROVAL' NOT NULL,
	"assigned_coordinator_id" uuid,
	"approved_by_id" uuid,
	"approval_date" timestamp with time zone,
	"rejected_by_id" uuid,
	"rejection_date" timestamp with time zone,
	"rejection_reason" varchar(500),
	"must_change_password" boolean DEFAULT false NOT NULL,
	"token_version" integer DEFAULT 0 NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_changed_by_id_users_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_assigned_coordinator_id_users_id_fk" FOREIGN KEY ("assigned_coordinator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_worker_id_users_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_assigned_by_id_users_id_fk" FOREIGN KEY ("assigned_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_changed_by_id_users_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_assigned_to_id_users_id_fk" FOREIGN KEY ("assigned_to_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_assigned_coordinator_id_users_id_fk" FOREIGN KEY ("assigned_coordinator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_rejected_by_id_users_id_fk" FOREIGN KEY ("rejected_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_status_history_user_changed_idx" ON "account_status_history" USING btree ("user_id","changed_at");--> statement-breakpoint
CREATE INDEX "activities_report_timestamp_idx" ON "activities" USING btree ("report_id","timestamp");--> statement-breakpoint
CREATE INDEX "activities_actor_timestamp_idx" ON "activities" USING btree ("actor_id","timestamp");--> statement-breakpoint
CREATE INDEX "activities_action_idx" ON "activities" USING btree ("action");--> statement-breakpoint
CREATE INDEX "activities_timestamp_idx" ON "activities" USING btree ("timestamp");--> statement-breakpoint
CREATE UNIQUE INDEX "assignments_active_report_uidx" ON "assignments" USING btree ("report_id") WHERE "assignments"."is_active" = true AND "assignments"."assignment_type" = 'REPORT_ASSIGNMENT';--> statement-breakpoint
CREATE UNIQUE INDEX "assignments_active_worker_uidx" ON "assignments" USING btree ("worker_id") WHERE "assignments"."is_active" = true AND "assignments"."assignment_type" = 'WORKER_COORDINATOR';--> statement-breakpoint
CREATE INDEX "assignments_assignee_active_idx" ON "assignments" USING btree ("assignee_id","is_active");--> statement-breakpoint
CREATE INDEX "assignments_report_assigned_idx" ON "assignments" USING btree ("report_id","assigned_at");--> statement-breakpoint
CREATE INDEX "assignments_worker_assigned_idx" ON "assignments" USING btree ("worker_id","assigned_at");--> statement-breakpoint
CREATE INDEX "notifications_recipient_read_created_idx" ON "notifications" USING btree ("recipient_id","is_read","created_at");--> statement-breakpoint
CREATE INDEX "notifications_report_idx" ON "notifications" USING btree ("report_id");--> statement-breakpoint
CREATE UNIQUE INDEX "password_reset_tokens_hash_uidx" ON "password_reset_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "password_reset_tokens_user_idx" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "password_reset_tokens_expires_idx" ON "password_reset_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "report_status_history_report_changed_idx" ON "report_status_history" USING btree ("report_id","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "reports_local_id_uidx" ON "reports" USING btree ("local_id");--> statement-breakpoint
CREATE INDEX "reports_category_idx" ON "reports" USING btree ("category");--> statement-breakpoint
CREATE INDEX "reports_priority_idx" ON "reports" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "reports_status_idx" ON "reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "reports_created_by_idx" ON "reports" USING btree ("created_by_id");--> statement-breakpoint
CREATE INDEX "reports_assigned_to_idx" ON "reports" USING btree ("assigned_to_id");--> statement-breakpoint
CREATE INDEX "reports_created_status_created_idx" ON "reports" USING btree ("created_by_id","status","created_at");--> statement-breakpoint
CREATE INDEX "reports_status_priority_created_idx" ON "reports" USING btree ("status","priority","created_at");--> statement-breakpoint
CREATE INDEX "sync_logs_local_id_idx" ON "sync_logs" USING btree ("report_local_id");--> statement-breakpoint
CREATE INDEX "sync_logs_report_id_idx" ON "sync_logs" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "sync_logs_user_timestamp_idx" ON "sync_logs" USING btree ("user_id","timestamp");--> statement-breakpoint
CREATE INDEX "sync_logs_result_timestamp_idx" ON "sync_logs" USING btree ("result","timestamp");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uidx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "users_account_status_idx" ON "users" USING btree ("account_status");--> statement-breakpoint
CREATE INDEX "users_assigned_coordinator_idx" ON "users" USING btree ("assigned_coordinator_id");--> statement-breakpoint
CREATE INDEX "users_role_status_idx" ON "users" USING btree ("role","account_status");--> statement-breakpoint
CREATE INDEX "users_coord_status_idx" ON "users" USING btree ("assigned_coordinator_id","account_status");
ALTER TABLE "attendance_session" ADD COLUMN "code" text NOT NULL;--> statement-breakpoint
CREATE INDEX "attendance_session_code_idx" ON "attendance_session" USING btree ("code");
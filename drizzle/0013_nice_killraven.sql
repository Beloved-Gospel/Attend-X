CREATE TABLE "course_lecture" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"lecturer_name" text NOT NULL,
	"hall" text,
	"day_of_week" integer NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_lecture" ADD CONSTRAINT "course_lecture_enrollment_id_course_enrollment_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."course_enrollment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_lecture_enrollment_idx" ON "course_lecture" USING btree ("enrollment_id");--> statement-breakpoint
CREATE INDEX "course_lecture_day_idx" ON "course_lecture" USING btree ("day_of_week");
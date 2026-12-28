ALTER TABLE "course" ADD COLUMN "sabify_course_id" text;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_sabify_course_id_unique" UNIQUE("sabify_course_id");
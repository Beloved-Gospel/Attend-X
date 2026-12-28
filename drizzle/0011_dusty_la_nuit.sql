ALTER TABLE "user" ADD COLUMN "sabify_user_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "sabify_api_token" text;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_sabify_user_id_unique" UNIQUE("sabify_user_id");
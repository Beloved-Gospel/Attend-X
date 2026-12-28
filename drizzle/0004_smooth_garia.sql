ALTER TABLE "user" ADD CONSTRAINT "user_phone_unique" UNIQUE("phone");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_matric_number_unique" UNIQUE("matric_number");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_jamb_reg_no_unique" UNIQUE("jamb_reg_no");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_face_embedding_unique" UNIQUE("face_embedding");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_secondary_phone_unique" UNIQUE("secondary_phone");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_secondary_email_unique" UNIQUE("secondary_email");
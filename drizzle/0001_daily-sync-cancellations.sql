ALTER TABLE "race_weekends" ADD COLUMN "cancelled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "cancelled" boolean DEFAULT false NOT NULL;
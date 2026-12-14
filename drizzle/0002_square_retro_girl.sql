CREATE TABLE "race_recaps" (
	"season" integer NOT NULL,
	"round" integer NOT NULL,
	"data_version" text,
	"body" jsonb,
	"generated_at" timestamp with time zone,
	"lease_id" uuid,
	"lease_until" timestamp with time zone,
	CONSTRAINT "race_recaps_season_round_pk" PRIMARY KEY("season","round")
);
--> statement-breakpoint
ALTER TABLE "race_recaps" ADD CONSTRAINT "race_recaps_season_round_race_weekends_season_round_fk" FOREIGN KEY ("season","round") REFERENCES "public"."race_weekends"("season","round") ON DELETE no action ON UPDATE no action;
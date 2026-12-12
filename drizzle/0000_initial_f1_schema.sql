CREATE TYPE "public"."sync_status" AS ENUM('running', 'succeeded', 'failed', 'deferred');--> statement-breakpoint
CREATE TABLE "circuits" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"locality" text,
	"country" text,
	"latitude" double precision,
	"longitude" double precision
);
--> statement-breakpoint
CREATE TABLE "constructor_standings" (
	"season" integer NOT NULL,
	"round" integer NOT NULL,
	"position" integer,
	"classification" text NOT NULL,
	"points" double precision NOT NULL,
	"wins" integer NOT NULL,
	"constructor_id" text NOT NULL,
	CONSTRAINT "constructor_standings_season_round_constructor_id_pk" PRIMARY KEY("season","round","constructor_id")
);
--> statement-breakpoint
CREATE TABLE "constructors" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"nationality" text
);
--> statement-breakpoint
CREATE TABLE "driver_standings" (
	"season" integer NOT NULL,
	"round" integer NOT NULL,
	"position" integer,
	"classification" text NOT NULL,
	"points" double precision NOT NULL,
	"wins" integer NOT NULL,
	"driver_id" text NOT NULL,
	CONSTRAINT "driver_standings_season_round_driver_id_pk" PRIMARY KEY("season","round","driver_id")
);
--> statement-breakpoint
CREATE TABLE "drivers" (
	"id" text PRIMARY KEY NOT NULL,
	"given_name" text NOT NULL,
	"family_name" text NOT NULL,
	"code" text,
	"nationality" text,
	"birth_date" date
);
--> statement-breakpoint
CREATE TABLE "laps" (
	"session_id" text NOT NULL,
	"driver_number" integer NOT NULL,
	"lap_number" integer NOT NULL,
	"starts_at" timestamp with time zone,
	"duration_seconds" double precision,
	"sector_1_seconds" double precision,
	"sector_2_seconds" double precision,
	"sector_3_seconds" double precision,
	"intermediate_1_kph" double precision,
	"intermediate_2_kph" double precision,
	"speed_trap_kph" double precision,
	"pit_out_lap" boolean,
	CONSTRAINT "laps_session_id_driver_number_lap_number_pk" PRIMARY KEY("session_id","driver_number","lap_number")
);
--> statement-breakpoint
CREATE TABLE "pit_stops" (
	"session_id" text NOT NULL,
	"driver_number" integer NOT NULL,
	"timestamp" timestamp with time zone NOT NULL,
	"lap_number" integer NOT NULL,
	"lane_duration_seconds" double precision,
	"stop_duration_seconds" double precision,
	CONSTRAINT "pit_stops_session_id_driver_number_timestamp_lap_number_pk" PRIMARY KEY("session_id","driver_number","timestamp","lap_number")
);
--> statement-breakpoint
CREATE TABLE "race_control" (
	"session_id" text NOT NULL,
	"timestamp" timestamp with time zone NOT NULL,
	"event_key" text NOT NULL,
	"message" text NOT NULL,
	"category" text,
	"scope" text,
	"flag" text,
	"driver_number" integer,
	"lap_number" integer,
	"sector" integer,
	"qualifying_phase" integer,
	CONSTRAINT "race_control_session_id_timestamp_event_key_pk" PRIMARY KEY("session_id","timestamp","event_key")
);
--> statement-breakpoint
CREATE TABLE "race_weekends" (
	"season" integer NOT NULL,
	"round" integer NOT NULL,
	"circuit_id" text NOT NULL,
	"name" text NOT NULL,
	"race_date" date NOT NULL,
	"openf1_meeting_key" integer,
	CONSTRAINT "race_weekends_season_round_pk" PRIMARY KEY("season","round"),
	CONSTRAINT "race_weekends_openf1_meeting_key_unique" UNIQUE("openf1_meeting_key"),
	CONSTRAINT "weekend_round_positive" CHECK ("race_weekends"."round" > 0)
);
--> statement-breakpoint
CREATE TABLE "season_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"driver_id" text NOT NULL,
	"constructor_id" text,
	"car_number" integer NOT NULL,
	CONSTRAINT "entries_season_driver_team_number_unique" UNIQUE NULLS NOT DISTINCT("season","driver_id","constructor_id","car_number"),
	CONSTRAINT "entries_id_season_unique" UNIQUE("id","season")
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"year" integer PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "season_year_valid" CHECK ("seasons"."year" between 1950 and 9999),
	CONSTRAINT "season_status_valid" CHECK ("seasons"."status" in ('active', 'completed'))
);
--> statement-breakpoint
CREATE TABLE "session_results" (
	"session_id" text NOT NULL,
	"entry_id" text NOT NULL,
	"season" integer NOT NULL,
	"position" integer NOT NULL,
	"classification" text NOT NULL,
	"points" double precision NOT NULL,
	"grid_position" integer,
	"laps_completed" integer,
	"status" text,
	"time_text" text,
	"time_milliseconds" integer,
	"fastest_lap" jsonb,
	CONSTRAINT "session_results_session_id_entry_id_position_pk" PRIMARY KEY("session_id","entry_id","position")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"round" integer NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"date" date NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"openf1_session_key" integer,
	CONSTRAINT "sessions_openf1_session_key_unique" UNIQUE("openf1_session_key"),
	CONSTRAINT "sessions_weekend_kind_unique" UNIQUE("season","round","kind"),
	CONSTRAINT "sessions_id_season_unique" UNIQUE("id","season")
);
--> statement-breakpoint
CREATE TABLE "synchronization_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_key" text NOT NULL,
	"season" integer NOT NULL,
	"status" "sync_status" NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_until" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"error_code" text
);
--> statement-breakpoint
CREATE TABLE "tyre_stints" (
	"session_id" text NOT NULL,
	"driver_number" integer NOT NULL,
	"stint_number" integer NOT NULL,
	"compound" text,
	"first_lap" integer,
	"last_lap" integer,
	"tyre_age_at_start_laps" integer,
	CONSTRAINT "tyre_stints_session_id_driver_number_stint_number_pk" PRIMARY KEY("session_id","driver_number","stint_number")
);
--> statement-breakpoint
CREATE TABLE "weather" (
	"session_id" text NOT NULL,
	"timestamp" timestamp with time zone NOT NULL,
	"air_temperature_celsius" double precision,
	"track_temperature_celsius" double precision,
	"humidity_percent" double precision,
	"pressure_millibars" double precision,
	"rainfall" boolean,
	"wind_direction_degrees" double precision,
	"wind_speed_meters_per_second" double precision,
	CONSTRAINT "weather_session_id_timestamp_pk" PRIMARY KEY("session_id","timestamp")
);
--> statement-breakpoint
ALTER TABLE "constructor_standings" ADD CONSTRAINT "constructor_standings_constructor_id_constructors_id_fk" FOREIGN KEY ("constructor_id") REFERENCES "public"."constructors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "constructor_standings" ADD CONSTRAINT "constructor_standings_season_round_race_weekends_season_round_fk" FOREIGN KEY ("season","round") REFERENCES "public"."race_weekends"("season","round") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_standings" ADD CONSTRAINT "driver_standings_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_standings" ADD CONSTRAINT "driver_standings_season_round_race_weekends_season_round_fk" FOREIGN KEY ("season","round") REFERENCES "public"."race_weekends"("season","round") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laps" ADD CONSTRAINT "laps_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pit_stops" ADD CONSTRAINT "pit_stops_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_control" ADD CONSTRAINT "race_control_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_weekends" ADD CONSTRAINT "race_weekends_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_weekends" ADD CONSTRAINT "race_weekends_circuit_id_circuits_id_fk" FOREIGN KEY ("circuit_id") REFERENCES "public"."circuits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_constructor_id_constructors_id_fk" FOREIGN KEY ("constructor_id") REFERENCES "public"."constructors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_results" ADD CONSTRAINT "session_results_session_id_season_sessions_id_season_fk" FOREIGN KEY ("session_id","season") REFERENCES "public"."sessions"("id","season") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_results" ADD CONSTRAINT "session_results_entry_id_season_season_entries_id_season_fk" FOREIGN KEY ("entry_id","season") REFERENCES "public"."season_entries"("id","season") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_season_round_race_weekends_season_round_fk" FOREIGN KEY ("season","round") REFERENCES "public"."race_weekends"("season","round") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synchronization_history" ADD CONSTRAINT "synchronization_history_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tyre_stints" ADD CONSTRAINT "tyre_stints_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weather" ADD CONSTRAINT "weather_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "constructor_standings_team_idx" ON "constructor_standings" USING btree ("constructor_id","season");--> statement-breakpoint
CREATE INDEX "constructor_standings_position_idx" ON "constructor_standings" USING btree ("season","round","position");--> statement-breakpoint
CREATE INDEX "driver_standings_driver_idx" ON "driver_standings" USING btree ("driver_id","season");--> statement-breakpoint
CREATE INDEX "driver_standings_position_idx" ON "driver_standings" USING btree ("season","round","position");--> statement-breakpoint
CREATE INDEX "pit_stops_timeline_idx" ON "pit_stops" USING btree ("session_id","timestamp");--> statement-breakpoint
CREATE INDEX "weekends_date_idx" ON "race_weekends" USING btree ("race_date");--> statement-breakpoint
CREATE INDEX "weekends_circuit_idx" ON "race_weekends" USING btree ("circuit_id");--> statement-breakpoint
CREATE INDEX "entries_driver_idx" ON "season_entries" USING btree ("driver_id","season");--> statement-breakpoint
CREATE INDEX "entries_constructor_idx" ON "season_entries" USING btree ("constructor_id","season");--> statement-breakpoint
CREATE INDEX "results_entry_idx" ON "session_results" USING btree ("entry_id","season");--> statement-breakpoint
CREATE INDEX "results_classification_idx" ON "session_results" USING btree ("session_id","position");--> statement-breakpoint
CREATE INDEX "sessions_start_idx" ON "sessions" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "sync_task_history_idx" ON "synchronization_history" USING btree ("task_key","started_at");--> statement-breakpoint
CREATE INDEX "sync_season_history_idx" ON "synchronization_history" USING btree ("season","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_one_running_per_task" ON "synchronization_history" USING btree ("task_key") WHERE "synchronization_history"."status" = 'running';
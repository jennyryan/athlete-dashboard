CREATE TABLE "roster_entries" (
	"season" integer NOT NULL,
	"athlete_id" integer NOT NULL,
	"class_year" text,
	CONSTRAINT "roster_entries_season_athlete_id_pk" PRIMARY KEY("season","athlete_id")
);
--> statement-breakpoint
ALTER TABLE "roster_entries" ADD CONSTRAINT "roster_entries_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE cascade ON UPDATE no action;
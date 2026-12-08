CREATE TABLE "testing_session_athletes" (
	"session_id" integer NOT NULL,
	"athlete_id" integer NOT NULL,
	CONSTRAINT "testing_session_athletes_session_id_athlete_id_pk" PRIMARY KEY("session_id","athlete_id")
);
--> statement-breakpoint
CREATE TABLE "testing_session_tests" (
	"session_id" integer NOT NULL,
	"test_id" integer NOT NULL,
	CONSTRAINT "testing_session_tests_session_id_test_id_pk" PRIMARY KEY("session_id","test_id")
);
--> statement-breakpoint
CREATE TABLE "testing_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "testing_session_athletes" ADD CONSTRAINT "testing_session_athletes_session_id_testing_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."testing_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testing_session_athletes" ADD CONSTRAINT "testing_session_athletes_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testing_session_tests" ADD CONSTRAINT "testing_session_tests_session_id_testing_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."testing_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testing_session_tests" ADD CONSTRAINT "testing_session_tests_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE cascade ON UPDATE no action;
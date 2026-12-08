import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const athletes = pgTable("athletes", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  classYear: text("class_year"),
  sport: text("sport").notNull().default("FB"),
  position: text("position").notNull(),
  /** Height in inches, when known. */
  heightIn: integer("height_in"),
  avatarSeed: text("avatar_seed").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tests = pgTable("tests", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  unit: text("unit").notNull(),
  category: text("category").notNull(),
  lowerIsBetter: boolean("lower_is_better").notNull().default(false),
  rangeLow: doublePrecision("range_low").notNull(),
  rangeHigh: doublePrecision("range_high").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const results = pgTable(
  "results",
  {
    id: serial("id").primaryKey(),
    athleteId: integer("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    testId: integer("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    testedOn: date("tested_on").notNull(),
    /** Null when status is "dnt" (did not test). */
    value: doublePrecision("value"),
    status: text("status", { enum: ["ok", "dnt"] }).notNull().default("ok"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("results_athlete_test_day").on(t.athleteId, t.testId, t.testedOn),
    index("results_test_day_idx").on(t.testId, t.testedOn),
  ],
);

/**
 * Who was on the roster each season (the calendar year: the 2026 roster covers
 * 2026 testing). An athlete can be on several seasons' rosters; class is per season.
 */
export const rosterEntries = pgTable(
  "roster_entries",
  {
    season: integer("season").notNull(),
    athleteId: integer("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    classYear: text("class_year"),
  },
  (t) => [primaryKey({ columns: [t.season, t.athleteId] })],
);

/** A named testing session over one or more days, with the athletes taking part. */
export const testingSessions = pgTable("testing_sessions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  /** Null while the session is open; set when it's marked complete. */
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const testingSessionAthletes = pgTable(
  "testing_session_athletes",
  {
    sessionId: integer("session_id")
      .notNull()
      .references(() => testingSessions.id, { onDelete: "cascade" }),
    athleteId: integer("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.athleteId] })],
);

export const testingSessionTests = pgTable(
  "testing_session_tests",
  {
    sessionId: integer("session_id")
      .notNull()
      .references(() => testingSessions.id, { onDelete: "cascade" }),
    testId: integer("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.testId] })],
);

export type Athlete = typeof athletes.$inferSelect;
export type Test = typeof tests.$inferSelect;
export type Result = typeof results.$inferSelect;
export type TestingSession = typeof testingSessions.$inferSelect;

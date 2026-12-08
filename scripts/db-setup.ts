/**
 * Creates the tables and loads data/seed.json if the database is empty.
 *
 *   npm run db:setup          # safe to run any time
 *   npm run db:reset          # wipe everything and reload the seed
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });

import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import type { SeedFile } from "../src/lib/seed-types";

async function main() {
  const { db, usingLocalDb } = await import("../src/db");
  const { athletes, results, rosterEntries, testingSessionAthletes, testingSessionTests, testingSessions, tests } = await import(
    "../src/db/schema"
  );
  const reset = process.argv.includes("--reset");

  console.log(`Database: ${usingLocalDb ? "local PGlite (./.pglite)" : "Neon (DATABASE_URL)"}`);

  if (reset) {
    await db.execute(sql`drop table if exists roster_entries, testing_session_tests, testing_session_athletes, testing_sessions, results, athletes, tests cascade`);
    await db.execute(sql`drop schema if exists drizzle cascade`);
    console.log("Dropped existing tables");
  }

  if (usingLocalDb) {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db, { migrationsFolder: "drizzle" });
  } else {
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, { migrationsFolder: "drizzle" });
  }

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(tests);
  if (count > 0) {
    console.log("Already seeded; nothing to do (use npm run db:reset to start over)");
    return;
  }

  const seed: SeedFile = JSON.parse(readFileSync("data/seed.json", "utf8"));

  const testRows = await db
    .insert(tests)
    .values(seed.tests.map(({ order, ...t }) => ({ ...t, sortOrder: order })))
    .returning({ id: tests.id, slug: tests.slug });
  const testId = new Map(testRows.map((t) => [t.slug, t.id]));

  const athleteRows = await db
    .insert(athletes)
    .values(
      seed.athletes.map(({ name, classYear, heightIn, sport, position, avatarSeed }) => ({
        name,
        classYear,
        heightIn: heightIn ?? null,
        sport,
        position,
        avatarSeed,
      })),
    )
    .returning({ id: athletes.id });
  const athleteId = new Map(seed.athletes.map((a, i) => [a.key, athleteRows[i].id]));

  const resultRows = seed.results.map((r) => ({
    athleteId: athleteId.get(r.athlete)!,
    testId: testId.get(r.test)!,
    testedOn: r.date,
    value: r.value,
    status: r.status,
  }));
  for (let i = 0; i < resultRows.length; i += 500) {
    await db.insert(results).values(resultRows.slice(i, i + 500));
  }

  for (const r of seed.rosters ?? []) {
    await db
      .insert(rosterEntries)
      .values(r.athletes.map((a) => ({ season: r.season, athleteId: athleteId.get(a.key)!, classYear: a.classYear })));
  }

  for (const s of seed.sessions ?? []) {
    const [row] = await db
      .insert(testingSessions)
      .values({
        name: s.name,
        startDate: s.startDate,
        endDate: s.endDate,
        completedAt: s.completed ? new Date(`${s.endDate}T23:00:00Z`) : null,
      })
      .returning({ id: testingSessions.id });
    if (s.athletes.length)
      await db
        .insert(testingSessionAthletes)
        .values(s.athletes.map((k) => ({ sessionId: row.id, athleteId: athleteId.get(k)! })));
    if (s.tests.length)
      await db.insert(testingSessionTests).values(s.tests.map((t) => ({ sessionId: row.id, testId: testId.get(t)! })));
  }

  console.log(
    `Seeded ${testRows.length} tests, ${athleteRows.length} athletes, ${seed.rosters?.length ?? 0} rosters, ${seed.sessions?.length ?? 0} sessions, ${resultRows.length} results`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

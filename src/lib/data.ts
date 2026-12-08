import { asc, desc, eq, sql } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import { athletes, results, rosterEntries, testingSessionAthletes, testingSessions, testingSessionTests, tests } from "@/db/schema";

/**
 * Everything is small (a roster and a few thousand results), so pages load
 * whole tables and do the math in TypeScript.
 */

export type ResultRow = {
  id: number;
  athleteId: number;
  testId: number;
  testedOn: string;
  value: number | null;
  status: "ok" | "dnt";
};

export const getTests = cache(async () => {
  await connection();
  return db.select().from(tests).orderBy(asc(tests.sortOrder), asc(tests.id));
});

export const getAthletes = cache(async () => {
  await connection();
  return db.select().from(athletes).orderBy(asc(athletes.name));
});

export const getAllResults = cache(async (): Promise<ResultRow[]> => {
  await connection();
  return db
    .select({
      id: results.id,
      athleteId: results.athleteId,
      testId: results.testId,
      testedOn: results.testedOn,
      value: results.value,
      status: results.status,
    })
    .from(results)
    .orderBy(asc(results.testedOn));
});

export const getAthlete = cache(async (id: number) => {
  await connection();
  const [a] = await db.select().from(athletes).where(eq(athletes.id, id));
  return a ?? null;
});

export type Dataset = {
  tests: Awaited<ReturnType<typeof getTests>>;
  athletes: Awaited<ReturnType<typeof getAthletes>>;
  results: ResultRow[];
};

export async function getDataset(): Promise<Dataset> {
  const [t, a, r] = await Promise.all([getTests(), getAthletes(), getAllResults()]);
  return { tests: t, athletes: a, results: r };
}

/** Testing sessions, newest first, with how many athletes each has. */
export const getTestingSessions = cache(async () => {
  await connection();
  return db
    .select({
      id: testingSessions.id,
      name: testingSessions.name,
      startDate: testingSessions.startDate,
      endDate: testingSessions.endDate,
      completedAt: testingSessions.completedAt,
      athletes: sql<number>`count(${testingSessionAthletes.athleteId})::int`,
    })
    .from(testingSessions)
    .leftJoin(testingSessionAthletes, eq(testingSessionAthletes.sessionId, testingSessions.id))
    .groupBy(testingSessions.id)
    .orderBy(desc(testingSessions.startDate), desc(testingSessions.id));
});

export const getTestingSession = cache(async (id: number) => {
  await connection();
  const [session] = await db.select().from(testingSessions).where(eq(testingSessions.id, id));
  if (!session) return null;
  const [athleteRows, testRows] = await Promise.all([
    db
      .select({ athleteId: testingSessionAthletes.athleteId })
      .from(testingSessionAthletes)
      .where(eq(testingSessionAthletes.sessionId, id)),
    db
      .select({ testId: testingSessionTests.testId })
      .from(testingSessionTests)
      .where(eq(testingSessionTests.sessionId, id)),
  ]);
  return { ...session, athleteIds: athleteRows.map((r) => r.athleteId), testIds: testRows.map((r) => r.testId) };
});

export type TestingSessionDetail = NonNullable<Awaited<ReturnType<typeof getTestingSession>>>;
export type TestingSessionSummary = Awaited<ReturnType<typeof getTestingSessions>>[number];

/** Every roster entry: who was on which season's roster, and their class that season. */
export const getRosterEntries = cache(async () => {
  await connection();
  return db
    .select({ season: rosterEntries.season, athleteId: rosterEntries.athleteId, classYear: rosterEntries.classYear })
    .from(rosterEntries)
    .orderBy(desc(rosterEntries.season));
});

export type RosterEntry = Awaited<ReturnType<typeof getRosterEntries>>[number];

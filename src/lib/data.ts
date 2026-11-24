import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import { athletes, results, tests } from "@/db/schema";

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

"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { athletes, results, rosterEntries, testingSessionAthletes, testingSessions, testingSessionTests, tests } from "@/db/schema";

// This is a demo with no login, so these actions only validate input.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SESSION_DAYS = 31;

export type EntryInput = {
  athleteId: number;
  testId: number;
  testedOn: string;
  /** null clears the cell */
  value: number | null;
  status: "ok" | "dnt" | "clear";
};

export async function saveResults(entries: EntryInput[]) {
  const clean = entries.filter(
    (e) =>
      Number.isInteger(e.athleteId) &&
      Number.isInteger(e.testId) &&
      ISO_DATE.test(e.testedOn) &&
      (e.status !== "ok" || (typeof e.value === "number" && Number.isFinite(e.value))),
  );
  if (clean.length !== entries.length) return { ok: false as const, error: "Some entries were invalid" };

  const toClear = clean.filter((e) => e.status === "clear");
  const toUpsert = clean.filter((e) => e.status !== "clear");

  for (const e of toClear) {
    await db
      .delete(results)
      .where(
        and(eq(results.athleteId, e.athleteId), eq(results.testId, e.testId), eq(results.testedOn, e.testedOn)),
      );
  }
  for (let i = 0; i < toUpsert.length; i += 500) {
    await db
      .insert(results)
      .values(
        toUpsert.slice(i, i + 500).map((e) => ({
          athleteId: e.athleteId,
          testId: e.testId,
          testedOn: e.testedOn,
          value: e.status === "dnt" ? null : e.value,
          status: e.status as "ok" | "dnt",
        })),
      )
      .onConflictDoUpdate({
        target: [results.athleteId, results.testId, results.testedOn],
        set: { value: sql`excluded.value`, status: sql`excluded.status` },
      });
  }

  revalidatePath("/", "layout");
  return { ok: true as const, saved: toUpsert.length, cleared: toClear.length };
}

export async function createAthlete(input: {
  name: string;
  position: string;
  classYear: string | null;
  /** Also put them on this season's roster. */
  season?: number;
}) {
  const name = input.name.trim();
  const position = input.position.trim().toUpperCase();
  if (!name || name.length > 80) return { ok: false as const, error: "Enter a name" };
  if (!position || position.length > 6) return { ok: false as const, error: "Enter a position like WR" };
  const [row] = await db
    .insert(athletes)
    .values({
      name,
      position,
      classYear: input.classYear?.trim() || null,
      avatarSeed: crypto.randomUUID().slice(0, 10),
    })
    .returning();
  if (Number.isInteger(input.season))
    await joinRosters([{ season: input.season!, athleteId: row.id, classYear: row.classYear }]);
  revalidatePath("/", "layout");
  return { ok: true as const, athlete: row };
}

/**
 * Puts new athletes on season rosters. Skipped while no rosters exist: then the
 * Athletes page lists everyone, and a first roster entry would hide all the rest.
 */
async function joinRosters(entries: { season: number; athleteId: number; classYear?: string | null }[]) {
  if (!entries.length) return;
  const [anyRoster] = await db.select({ season: rosterEntries.season }).from(rosterEntries).limit(1);
  if (!anyRoster) return;
  await db.insert(rosterEntries).values(entries).onConflictDoNothing();
}

/** Creates any missing athletes by name, then upserts their results. Used by file import. */
export async function importRows(input: {
  newAthletes: { name: string; position: string }[];
  rows: { athleteName: string; testId: number; testedOn: string; value: number | null; status: "ok" | "dnt" }[];
}) {
  if (input.rows.length > 20000) return { ok: false as const, error: "File is too large" };

  const created =
    input.newAthletes.length > 0
      ? await db
          .insert(athletes)
          .values(
            input.newAthletes.map((a) => ({
              name: a.name.trim().slice(0, 80),
              position: (a.position.trim() || "—").toUpperCase().slice(0, 6),
              avatarSeed: crypto.randomUUID().slice(0, 10),
            })),
          )
          .returning()
      : [];
  // New athletes join the roster of each year they have results in.
  await joinRosters(
    created.flatMap((a) =>
      [
        ...new Set(
          input.rows
            .filter((r) => r.athleteName.trim().slice(0, 80) === a.name && ISO_DATE.test(r.testedOn))
            .map((r) => Number(r.testedOn.slice(0, 4))),
        ),
      ].map((season) => ({ season, athleteId: a.id })),
    ),
  );

  const names = [...new Set(input.rows.map((r) => r.athleteName))];
  const known = names.length
    ? await db.select({ id: athletes.id, name: athletes.name }).from(athletes).where(inArray(athletes.name, names))
    : [];
  const idByName = new Map(known.map((a) => [a.name, a.id]));

  const entries: EntryInput[] = [];
  for (const r of input.rows) {
    const athleteId = idByName.get(r.athleteName);
    if (athleteId) entries.push({ athleteId, testId: r.testId, testedOn: r.testedOn, value: r.value, status: r.status });
  }
  const res = await saveResults(entries);
  if (!res.ok) return res;
  return { ok: true as const, createdAthletes: created.length, saved: res.saved };
}

export async function updateTest(input: {
  id: number;
  name: string;
  unit: string;
  lowerIsBetter: boolean;
  rangeLow: number;
  rangeHigh: number;
}) {
  if (!input.name.trim()) return { ok: false as const, error: "Name can't be empty" };
  if (!Number.isFinite(input.rangeLow) || !Number.isFinite(input.rangeHigh) || input.rangeLow >= input.rangeHigh)
    return { ok: false as const, error: "Low must be smaller than high" };
  await db
    .update(tests)
    .set({
      name: input.name.trim(),
      unit: input.unit.trim(),
      lowerIsBetter: input.lowerIsBetter,
      rangeLow: input.rangeLow,
      rangeHigh: input.rangeHigh,
    })
    .where(eq(tests.id, input.id));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

const CATEGORIES = ["Body", "Strength", "Power", "Speed"] as const;

/**
 * Adds a test. `scoreZero` and `scoreHundred` are the results that score 0 and 100;
 * when the 100 value is smaller (a timed test), lower is better.
 */
export async function createTest(input: {
  name: string;
  unit: string;
  category: string;
  scoreZero: number;
  scoreHundred: number;
}) {
  const name = input.name.trim();
  const unit = input.unit.trim();
  if (!name || name.length > 60) return { ok: false as const, error: "Enter a test name" };
  if (!unit || unit.length > 12) return { ok: false as const, error: "Enter a unit like kg, in or s" };
  if (!CATEGORIES.includes(input.category as (typeof CATEGORIES)[number]))
    return { ok: false as const, error: "Pick a category" };
  if (!Number.isFinite(input.scoreZero) || !Number.isFinite(input.scoreHundred))
    return { ok: false as const, error: "Enter both scoring standards (the results that score 0 and 100)" };
  if (input.scoreZero === input.scoreHundred)
    return { ok: false as const, error: "The 0 and 100 values must be different" };

  const existing = await db.select({ slug: tests.slug, name: tests.name, sortOrder: tests.sortOrder }).from(tests);
  if (existing.some((t) => t.name.toLowerCase() === name.toLowerCase()))
    return { ok: false as const, error: `There's already a test called ${name}` };

  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "test";
  const slugs = new Set(existing.map((t) => t.slug));
  let slug = base;
  for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;

  const lowerIsBetter = input.scoreHundred < input.scoreZero;
  const [row] = await db
    .insert(tests)
    .values({
      slug,
      name,
      unit,
      category: input.category,
      lowerIsBetter,
      rangeLow: Math.min(input.scoreZero, input.scoreHundred),
      rangeHigh: Math.max(input.scoreZero, input.scoreHundred),
      sortOrder: Math.max(0, ...existing.map((t) => t.sortOrder)) + 1,
    })
    .returning();
  revalidatePath("/", "layout");
  return { ok: true as const, test: row };
}

/** The tests for the Start New Session dialog, loaded when it opens. */
export async function getSessionOptions() {
  const testList = await db
    .select({ id: tests.id, name: tests.name })
    .from(tests)
    .orderBy(asc(tests.sortOrder), asc(tests.id));
  return { tests: testList };
}

/** Marks a session complete, or reopens it. */
export async function setSessionCompleted(id: number, completed: boolean) {
  if (!Number.isInteger(id)) return { ok: false as const, error: "Unknown session" };
  const [row] = await db
    .update(testingSessions)
    .set({ completedAt: completed ? new Date() : null })
    .where(eq(testingSessions.id, id))
    .returning({ id: testingSessions.id });
  if (!row) return { ok: false as const, error: "Unknown session" };
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/**
 * Creates a testing session: a name, a date range and its tests. Athletes are
 * usually added afterwards on the session page; ids or new athletes can be passed too.
 */
export async function createTestingSession(input: {
  name: string;
  startDate: string;
  endDate: string;
  testIds: number[];
  athleteIds?: number[];
  newAthletes?: { name: string; position: string }[];
}) {
  const name = input.name.trim();
  if (!name || name.length > 80) return { ok: false as const, error: "Give the session a name" };
  if (!ISO_DATE.test(input.startDate) || !ISO_DATE.test(input.endDate))
    return { ok: false as const, error: "Pick a start and end date" };
  if (input.endDate < input.startDate) return { ok: false as const, error: "The end date is before the start date" };
  if ((Date.parse(input.endDate) - Date.parse(input.startDate)) / 864e5 > MAX_SESSION_DAYS - 1)
    return { ok: false as const, error: `A session can last at most ${MAX_SESSION_DAYS} days` };

  const testIds = [...new Set(input.testIds.filter(Number.isInteger))];
  if (!testIds.length) return { ok: false as const, error: "Pick at least one test" };
  const knownTests = await db.select({ id: tests.id }).from(tests).where(inArray(tests.id, testIds));
  if (knownTests.length !== testIds.length) return { ok: false as const, error: "Some tests no longer exist" };

  const ids = [...new Set((input.athleteIds ?? []).filter(Number.isInteger))];
  const adhoc = (input.newAthletes ?? [])
    .map((a) => ({ name: a.name.trim(), position: (a.position.trim() || "—").toUpperCase() }))
    .filter((a) => a.name);
  if (adhoc.some((a) => a.name.length > 80 || a.position.length > 6))
    return { ok: false as const, error: "Ad hoc names must be under 80 characters, positions under 6" };
  if (ids.length) {
    const found = await db.select({ id: athletes.id }).from(athletes).where(inArray(athletes.id, ids));
    if (found.length !== ids.length) return { ok: false as const, error: "Some athletes no longer exist" };
  }

  const created = adhoc.length
    ? await db
        .insert(athletes)
        .values(adhoc.map((a) => ({ ...a, avatarSeed: crypto.randomUUID().slice(0, 10) })))
        .returning({ id: athletes.id })
    : [];

  const [session] = await db
    .insert(testingSessions)
    .values({ name, startDate: input.startDate, endDate: input.endDate })
    .returning();
  await joinRosters(created.map((c) => ({ season: Number(input.startDate.slice(0, 4)), athleteId: c.id })));
  const athleteIds = [...ids, ...created.map((c) => c.id)];
  if (athleteIds.length)
    await db.insert(testingSessionAthletes).values(athleteIds.map((athleteId) => ({ sessionId: session.id, athleteId })));
  await db.insert(testingSessionTests).values(testIds.map((testId) => ({ sessionId: session.id, testId })));

  revalidatePath("/", "layout");
  return { ok: true as const, session, createdAthletes: created.length };
}

// --- Managing an existing session's tests and athletes -------------------------------
// Removing a test or athlete from a session never deletes results; they stay on the
// athlete's record and reappear if the test or athlete is added back.

async function sessionExists(id: number) {
  if (!Number.isInteger(id)) return false;
  const [row] = await db.select({ id: testingSessions.id }).from(testingSessions).where(eq(testingSessions.id, id));
  return !!row;
}

export async function addSessionTests(sessionId: number, testIds: number[]) {
  const ids = [...new Set(testIds.filter(Number.isInteger))];
  if (!(await sessionExists(sessionId)) || !ids.length) return { ok: false as const, error: "Nothing to add" };
  const known = await db.select({ id: tests.id }).from(tests).where(inArray(tests.id, ids));
  if (known.length !== ids.length) return { ok: false as const, error: "Some tests no longer exist" };
  await db
    .insert(testingSessionTests)
    .values(ids.map((testId) => ({ sessionId, testId })))
    .onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function removeSessionTest(sessionId: number, testId: number) {
  if (!(await sessionExists(sessionId))) return { ok: false as const, error: "Unknown session" };
  const current = await db
    .select({ testId: testingSessionTests.testId })
    .from(testingSessionTests)
    .where(eq(testingSessionTests.sessionId, sessionId));
  if (current.length <= 1) return { ok: false as const, error: "A session needs at least one test" };
  await db
    .delete(testingSessionTests)
    .where(and(eq(testingSessionTests.sessionId, sessionId), eq(testingSessionTests.testId, testId)));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/** Adds roster athletes by id, and new athletes (who join the roster too). */
export async function addSessionAthletes(
  sessionId: number,
  athleteIds: number[],
  newAthletes: { name: string; position: string }[] = [],
  /** New athletes also join this season's roster; defaults to the session's year. */
  season?: number,
) {
  if (!Number.isInteger(sessionId)) return { ok: false as const, error: "Unknown session" };
  const [session] = await db
    .select({ startDate: testingSessions.startDate })
    .from(testingSessions)
    .where(eq(testingSessions.id, sessionId));
  if (!session) return { ok: false as const, error: "Unknown session" };
  const ids = [...new Set(athleteIds.filter(Number.isInteger))];
  const adhoc = newAthletes
    .map((a) => ({ name: a.name.trim(), position: (a.position.trim() || "—").toUpperCase() }))
    .filter((a) => a.name);
  if (adhoc.some((a) => a.name.length > 80 || a.position.length > 6))
    return { ok: false as const, error: "Names must be under 80 characters, positions under 6" };
  if (!ids.length && !adhoc.length) return { ok: false as const, error: "Nothing to add" };
  if (ids.length) {
    const found = await db.select({ id: athletes.id }).from(athletes).where(inArray(athletes.id, ids));
    if (found.length !== ids.length) return { ok: false as const, error: "Some athletes no longer exist" };
  }
  const created = adhoc.length
    ? await db
        .insert(athletes)
        .values(adhoc.map((a) => ({ ...a, avatarSeed: crypto.randomUUID().slice(0, 10) })))
        .returning({ id: athletes.id })
    : [];
  const rosterSeason = Number.isInteger(season) ? season! : Number(session.startDate.slice(0, 4));
  await joinRosters(created.map((c) => ({ season: rosterSeason, athleteId: c.id })));
  await db
    .insert(testingSessionAthletes)
    .values([...ids, ...created.map((c) => c.id)].map((athleteId) => ({ sessionId, athleteId })))
    .onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true as const, added: ids.length + created.length };
}

export async function removeSessionAthlete(sessionId: number, athleteId: number) {
  if (!(await sessionExists(sessionId))) return { ok: false as const, error: "Unknown session" };
  await db
    .delete(testingSessionAthletes)
    .where(and(eq(testingSessionAthletes.sessionId, sessionId), eq(testingSessionAthletes.athleteId, athleteId)));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function updateAthlete(input: { id: number; name: string; position: string }) {
  const name = input.name.trim();
  const position = input.position.trim().toUpperCase();
  if (!Number.isInteger(input.id)) return { ok: false as const, error: "Unknown athlete" };
  if (!name || name.length > 80) return { ok: false as const, error: "Enter a name" };
  if (!position || position.length > 6) return { ok: false as const, error: "Enter a position like WR" };
  const [row] = await db.update(athletes).set({ name, position }).where(eq(athletes.id, input.id)).returning();
  if (!row) return { ok: false as const, error: "Unknown athlete" };
  revalidatePath("/", "layout");
  return { ok: true as const, athlete: row };
}

/** Replaces the seasons an athlete is on the roster for, with their class each season. */
export async function setAthleteRosters(input: {
  athleteId: number;
  entries: { season: number; classYear: string | null }[];
}) {
  if (!Number.isInteger(input.athleteId)) return { ok: false as const, error: "Unknown athlete" };
  const entries = input.entries.map((e) => ({ season: e.season, classYear: e.classYear?.trim() || null }));
  if (entries.some((e) => !Number.isInteger(e.season) || e.season < 2000 || e.season > 2100))
    return { ok: false as const, error: "Seasons must be years" };
  if (entries.some((e) => (e.classYear?.length ?? 0) > 20)) return { ok: false as const, error: "Class is too long" };
  if (new Set(entries.map((e) => e.season)).size !== entries.length)
    return { ok: false as const, error: "Each season can only be listed once" };
  const [athlete] = await db.select({ id: athletes.id }).from(athletes).where(eq(athletes.id, input.athleteId));
  if (!athlete) return { ok: false as const, error: "Unknown athlete" };

  await db.delete(rosterEntries).where(eq(rosterEntries.athleteId, input.athleteId));
  if (entries.length)
    await db.insert(rosterEntries).values(entries.map((e) => ({ ...e, athleteId: input.athleteId })));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { athletes, results, tests } from "@/db/schema";

// This is a demo with no login, so these actions only validate input.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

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

export async function createAthlete(input: { name: string; position: string; classYear: string | null }) {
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
  revalidatePath("/", "layout");
  return { ok: true as const, athlete: row };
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

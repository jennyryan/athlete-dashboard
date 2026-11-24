import type { Dataset, ResultRow } from "./data";
import { average, improvementPct, isBetter, score } from "./scoring";

export type TestInfo = Dataset["tests"][number];

/** Each athlete's most recent valid value per test. */
function latestByAthlete(results: ResultRow[], testId: number) {
  const latest = new Map<number, ResultRow>();
  for (const r of results) {
    if (r.testId !== testId || r.status !== "ok" || r.value === null) continue;
    const prev = latest.get(r.athleteId);
    if (!prev || r.testedOn >= prev.testedOn) latest.set(r.athleteId, r);
  }
  return latest;
}

export type TrendPoint = {
  date: string;
  athlete: number;
  team: number | null;
  position: number | null;
};

export type TestSummary = {
  test: TestInfo;
  count: number;
  first: { value: number; date: string };
  latest: { value: number; date: string };
  best: number;
  changePct: number;
  latestScore: number;
  teamAvgScore: number | null;
  trend: TrendPoint[];
};

export function buildAthleteProfile(data: Dataset, athleteId: number) {
  const athlete = data.athletes.find((a) => a.id === athleteId);
  if (!athlete) return null;
  const positionIds = new Set(data.athletes.filter((a) => a.position === athlete.position).map((a) => a.id));

  // Daily team and position averages per test, keyed "testId|date".
  const dayBuckets = new Map<string, { all: number[]; pos: number[] }>();
  for (const r of data.results) {
    if (r.status !== "ok" || r.value === null) continue;
    const k = `${r.testId}|${r.testedOn}`;
    const b = dayBuckets.get(k) ?? { all: [], pos: [] };
    b.all.push(r.value);
    if (positionIds.has(r.athleteId)) b.pos.push(r.value);
    dayBuckets.set(k, b);
  }

  const mine = data.results.filter((r) => r.athleteId === athleteId && r.status === "ok" && r.value !== null);
  const summaries: TestSummary[] = [];

  for (const test of data.tests) {
    const rows = mine.filter((r) => r.testId === test.id).sort((a, b) => a.testedOn.localeCompare(b.testedOn));
    if (!rows.length) continue;
    const first = rows[0];
    const latest = rows[rows.length - 1];
    const values = rows.map((r) => r.value as number);
    const best = values.reduce((a, b) => (isBetter(b, a, test) ? b : a));
    const teamLatest = [...latestByAthlete(data.results, test.id).values()].map((r) => score(r.value!, test));

    summaries.push({
      test,
      count: rows.length,
      first: { value: first.value!, date: first.testedOn },
      latest: { value: latest.value!, date: latest.testedOn },
      best,
      changePct: improvementPct(first.value!, latest.value!, test),
      latestScore: score(latest.value!, test),
      teamAvgScore: average(teamLatest),
      trend: rows.map((r) => {
        const b = dayBuckets.get(`${test.id}|${r.testedOn}`);
        return {
          date: r.testedOn,
          athlete: r.value!,
          team: b ? average(b.all) : null,
          position: b && b.pos.length ? average(b.pos) : null,
        };
      }),
    });
  }

  const lastTested = mine.reduce<string | null>((d, r) => (!d || r.testedOn > d ? r.testedOn : d), null);
  return { athlete, summaries, lastTested, totalResults: mine.length };
}

export type AthleteProfile = NonNullable<ReturnType<typeof buildAthleteProfile>>;

/** Rows for the team page: each athlete's latest and best per test. */
export function buildTeamOverview(data: Dataset) {
  const dates = [...new Set(data.results.map((r) => r.testedOn))].sort();
  const lastDay = dates.at(-1) ?? null;

  const leaderboards = data.tests.map((test) => {
    const perAthlete = new Map<number, { best: number; latest: number; latestDate: string; prev: number | null }>();
    const rows = data.results
      .filter((r) => r.testId === test.id && r.status === "ok" && r.value !== null)
      .sort((a, b) => a.testedOn.localeCompare(b.testedOn));
    for (const r of rows) {
      const v = r.value!;
      const cur = perAthlete.get(r.athleteId);
      if (!cur) perAthlete.set(r.athleteId, { best: v, latest: v, latestDate: r.testedOn, prev: null });
      else
        perAthlete.set(r.athleteId, {
          best: isBetter(v, cur.best, test) ? v : cur.best,
          latest: v,
          latestDate: r.testedOn,
          prev: cur.latest,
        });
    }
    return {
      testId: test.id,
      entries: [...perAthlete.entries()].map(([athleteId, e]) => ({
        athleteId,
        ...e,
        bestScore: score(e.best, test),
        latestScore: score(e.latest, test),
      })),
    };
  });

  // Most improved on the latest testing day: score change vs. the previous result.
  const improvements: { athleteId: number; testId: number; from: number; to: number; delta: number }[] = [];
  for (const board of leaderboards) {
    const test = data.tests.find((t) => t.id === board.testId)!;
    for (const e of board.entries) {
      if (e.latestDate === lastDay && e.prev !== null) {
        improvements.push({
          athleteId: e.athleteId,
          testId: test.id,
          from: e.prev,
          to: e.latest,
          delta: score(e.latest, test) - score(e.prev, test),
        });
      }
    }
  }
  improvements.sort((a, b) => b.delta - a.delta);

  const testingDays = dates.map((d) => ({
    date: d,
    athletes: new Set(data.results.filter((r) => r.testedOn === d).map((r) => r.athleteId)).size,
    results: data.results.filter((r) => r.testedOn === d).length,
  }));

  return {
    lastDay,
    testingDays,
    leaderboards,
    improvements: improvements.slice(0, 6),
    totals: {
      athletes: data.athletes.length,
      results: data.results.filter((r) => r.status === "ok").length,
      days: dates.length,
      lastDayAthletes: testingDays.at(-1)?.athletes ?? 0,
    },
  };
}

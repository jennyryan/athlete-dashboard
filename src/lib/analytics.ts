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

export type DateRange = { from: string; to: string } | null;

/** Rows for the team page: each athlete's latest and best per test, within an optional date range. */
export function buildTeamOverview(data: Dataset, range: DateRange = null) {
  const inRange = (d: string) => !range || (d >= range.from && d <= range.to);
  const allDates = [...new Set(data.results.map((r) => r.testedOn))].sort();
  const dates = allDates.filter(inRange);
  const lastDay = dates.at(-1) ?? null;
  const scoped = data.results.filter((r) => inRange(r.testedOn));

  const leaderboards = data.tests.map((test) => {
    const perAthlete = new Map<number, { best: number; latest: number; latestDate: string }>();
    const rows = scoped
      .filter((r) => r.testId === test.id && r.status === "ok" && r.value !== null)
      .sort((a, b) => a.testedOn.localeCompare(b.testedOn));
    for (const r of rows) {
      const v = r.value!;
      const cur = perAthlete.get(r.athleteId);
      perAthlete.set(r.athleteId, {
        best: cur && !isBetter(v, cur.best, test) ? cur.best : v,
        latest: v,
        latestDate: r.testedOn,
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

  // Most improved on the last testing day in range: score change vs. each athlete's
  // previous result, which may come from before the range.
  const improvements: { athleteId: number; testId: number; from: number; to: number; delta: number }[] = [];
  if (lastDay) {
    const valid = data.results
      .filter((r) => r.status === "ok" && r.value !== null && r.testedOn <= lastDay)
      .sort((a, b) => a.testedOn.localeCompare(b.testedOn));
    const prev = new Map<string, number>();
    const onDay = new Map<string, number>();
    for (const r of valid) {
      const k = `${r.athleteId}|${r.testId}`;
      if (r.testedOn === lastDay) onDay.set(k, r.value!);
      else prev.set(k, r.value!);
    }
    for (const [k, to] of onDay) {
      const from = prev.get(k);
      if (from === undefined) continue;
      const [athleteId, testId] = k.split("|").map(Number);
      const test = data.tests.find((t) => t.id === testId)!;
      if (test.slug === "bw") continue; // body weight isn't scored, so it isn't a "gain"
      improvements.push({ athleteId, testId, from, to, delta: score(to, test) - score(from, test) });
    }
  }
  improvements.sort((a, b) => b.delta - a.delta);

  const testingDays = allDates.map((d) => {
    const dayRows = data.results.filter((r) => r.testedOn === d);
    return {
      date: d,
      athletes: new Set(dayRows.map((r) => r.athleteId)).size,
      results: dayRows.length,
      selected: inRange(d),
    };
  });

  return {
    lastDay,
    testingDays,
    leaderboards,
    improvements: improvements.filter((i) => i.delta > 0).slice(0, 6),
  };
}

/**
 * Builds data/seed.json from data/roster-2026.json: a real roster's positions,
 * class years, heights and weights, with made-up names, illustrated avatars and
 * generated (not real) testing results.
 *
 *   npm run seed:roster
 *   npm run db:reset
 *
 * The roster file deliberately holds no names, jersey numbers, hometowns or
 * schools, and is shuffled, so no athlete here can be traced to a real player.
 * Test definitions (units, ranges) are kept from the current data/seed.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { faker } from "@faker-js/faker";
import type { SeedFile, SeedTest } from "../src/lib/seed-types";

type RosterRow = { position: string; classYear: string | null; heightIn: number; weightLb: number };

faker.seed(2026);
const rand = () => faker.number.float({ min: 0, max: 1 });
const normal = (sd: number) => {
  // Box–Muller on faker's seeded generator, so the output is repeatable.
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()) * sd;
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const roster: RosterRow[] = JSON.parse(readFileSync("data/roster-2026.json", "utf8"));
const tests: SeedTest[] = (JSON.parse(readFileSync("data/seed.json", "utf8")) as SeedFile).tests;

/** Typical 0–1 standing within each test's range, by position group: strength, power, speed. */
const PROFILE: Record<string, [number, number, number]> = {
  OL: [0.56, 0.22, 0.2],
  DL: [0.54, 0.42, 0.42],
  TE: [0.5, 0.42, 0.42],
  LB: [0.5, 0.48, 0.5],
  RB: [0.44, 0.6, 0.66],
  S: [0.4, 0.56, 0.62],
  CB: [0.36, 0.62, 0.7],
  WR: [0.3, 0.6, 0.66],
  QB: [0.32, 0.44, 0.48],
  K: [0.2, 0.3, 0.32],
};
const GROUP: Record<string, string> = { DE: "DL", DT: "DL", OT: "OL", DB: "CB", ATH: "WR", KP: "K", P: "K", LS: "TE" };
const groupOf = (pos: string) => GROUP[pos] ?? (PROFILE[pos] ? pos : "LB");

/** Testing days: winter, end of spring ball, end of summer. Each runs a different battery. */
const SESSIONS: { date: string; battery: string[] }[] = [];
const BATTERY = {
  winter: ["bw", "bench", "back-squat", "vertical", "broad-jump", "sprint10", "fly10-10"],
  spring: ["bw", "bench", "front-squat", "power-clean", "cmj-height", "cmj-power", "fly10-10", "fly10-20"],
  summer: ["bw", "bench", "back-squat", "power-clean", "vertical", "cmj-height", "cmj-power", "fly10-5", "fly10-15", "sprint10"],
};
SESSIONS.push({ date: "2022-07-18", battery: BATTERY.summer });
for (const y of [2023, 2024, 2025, 2026]) {
  const jan = { 2023: "01-23", 2024: "01-22", 2025: "01-20", 2026: "01-19" }[y];
  const apr = { 2023: "04-17", 2024: "04-15", 2025: "04-14", 2026: "04-13" }[y];
  const jul = { 2023: "07-17", 2024: "07-15", 2025: "07-14", 2026: "07-13" }[y];
  SESSIONS.push(
    { date: `${y}-${jan}`, battery: BATTERY.winter },
    { date: `${y}-${apr}`, battery: BATTERY.spring },
    { date: `${y}-${jul}`, battery: BATTERY.summer },
  );
}

/** First testing day by class: freshmen arrive summer 2026, 5th-years in summer 2022. */
function firstSession(classYear: string | null) {
  switch (classYear) {
    case "5th Year":
      return "2022-07-18";
    case "Senior":
      return "2023-07-17";
    case "Junior":
      return "2024-07-15";
    case "Sophomore":
      return "2025-07-14";
    case "Graduate":
      return rand() < 0.5 ? "2026-01-19" : "2026-07-13"; // transfers
    default:
      return rand() < 0.3 ? "2026-01-19" : "2026-07-13"; // some freshmen enroll early
  }
}

const STEP: Record<string, number> = { kg: 2.5, lb: 0.2, in: 0.5, m: 0.01, "W/kg": 0.1, s: 0.01 };
const round = (v: number, unit: string) => {
  const step = STEP[unit] ?? 0.1;
  return Math.round(Math.round(v / step) * step * 100) / 100;
};

// Unique made-up names.
const usedNames = new Set<string>();
const makeName = () => {
  for (;;) {
    const n = `${faker.person.firstName("male")} ${faker.person.lastName()}`;
    if (!usedNames.has(n)) {
      usedNames.add(n);
      return n;
    }
  }
};

const posWeights = new Map<string, number[]>();
for (const r of roster) posWeights.set(groupOf(r.position), [...(posWeights.get(groupOf(r.position)) ?? []), r.weightLb]);
const avgWeight = (g: string) => {
  const w = posWeights.get(g)!;
  return w.reduce((a, b) => a + b, 0) / w.length;
};

const seed: SeedFile = { tests, athletes: [], rosters: [], sessions: [], results: [] };

/** Who was on the roster for each session (by date), whether or not they showed up. */
const scheduled = new Map<string, string[]>();
/** Per-athlete details kept for generating the open session afterwards. */
const later: { key: string; weightLb: number; level: (cat: string) => number }[] = [];

roster.forEach((r, i) => {
  const key = `a${i + 1}`;
  const group = groupOf(r.position);
  seed.athletes.push({
    key,
    name: makeName(),
    classYear: r.classYear,
    heightIn: r.heightIn,
    sport: "FB",
    position: r.position,
    avatarSeed: faker.string.alphanumeric(10),
  });

  // Who this athlete is: position profile, plus heavier-than-peers = stronger and a bit slower.
  const heavier = (r.weightLb - avgWeight(group)) / 40;
  const talent = normal(0.08);
  const base = {
    Strength: PROFILE[group][0] + 0.07 + talent + normal(0.06) + heavier * 0.06,
    Power: PROFILE[group][1] + talent + normal(0.06) - heavier * 0.03,
    Speed: PROFILE[group][2] + 0.04 + talent + normal(0.06) - heavier * 0.04,
  };
  const gainPerYear = { Strength: 0.07, Power: 0.03, Speed: 0.025 };

  const start = firstSession(r.classYear);
  const mine = SESSIONS.filter((s) => s.date >= start);
  const last = mine.at(-1)!.date;
  const yearsBefore = (d: string) => (Date.parse(last) - Date.parse(d)) / (365.25 * 864e5);
  // Weight in earlier sessions trends up to the roster weight.
  const startWeight = r.weightLb - Math.min(25, 6 * yearsBefore(start)) - Math.max(0, normal(4));

  for (const s of mine) scheduled.set(s.date, [...(scheduled.get(s.date) ?? []), key]);
  later.push({
    key,
    weightLb: r.weightLb,
    // A little further along than at their last session.
    level: (cat) => base[cat as keyof typeof base] + gainPerYear[cat as keyof typeof gainPerYear] * 0.35,
  });

  for (const s of mine) {
    // Most athletes make most sessions; never skip the latest, so the roster weight shows.
    if (s.date !== last && rand() < 0.12) continue;
    const t = 1 - yearsBefore(s.date) / Math.max(yearsBefore(start), 0.01);
    for (const slug of s.battery) {
      const test = tests.find((x) => x.slug === slug);
      if (!test) continue;
      if (slug !== "bw" && rand() < 0.08) continue; // skipped this test
      if (slug !== "bw" && rand() < 0.01) {
        seed.results.push({ athlete: key, test: slug, date: s.date, value: null, status: "dnt" });
        continue;
      }
      let value: number;
      if (slug === "bw") {
        value = s.date === last ? r.weightLb : startWeight + (r.weightLb - startWeight) * t + normal(2);
      } else {
        const cat = test.category as keyof typeof base;
        const level = clamp(base[cat] - gainPerYear[cat] * yearsBefore(s.date) + normal(0.035), 0.02, 0.98);
        const span = test.rangeHigh - test.rangeLow;
        value = test.lowerIsBetter ? test.rangeHigh - level * span : test.rangeLow + level * span;
      }
      seed.results.push({ athlete: key, test: slug, date: s.date, value: round(value, test.unit), status: "ok" });
    }
  }
});

const SEASON: Record<string, string> = { "01": "Winter", "04": "Spring", "07": "Summer" };
for (const s of SESSIONS) {
  seed.sessions!.push({
    name: `${SEASON[s.date.slice(5, 7)]} Testing ${s.date.slice(0, 4)}`,
    startDate: s.date,
    endDate: s.date,
    completed: true,
    tests: s.battery,
    athletes: scheduled.get(s.date) ?? [],
  });
}

// One session still in progress: three days over Nov 30 – Dec 2, 2026, about half the roster tested so far.
const OPEN = { name: "Fall Testing 2026", startDate: "2026-11-30", endDate: "2026-12-02", battery: BATTERY.winter };
seed.sessions!.push({
  name: OPEN.name,
  startDate: OPEN.startDate,
  endDate: OPEN.endDate,
  completed: false,
  tests: OPEN.battery,
  athletes: later.map((a) => a.key),
});
for (const a of later) {
  if (rand() < 0.45) continue; // not tested yet
  const date = rand() < 0.6 ? "2026-11-30" : "2026-12-01";
  const partial = rand() < 0.2; // started but not finished
  OPEN.battery.forEach((slug, i) => {
    if (partial && i >= 3) return;
    const test = tests.find((x) => x.slug === slug)!;
    const value =
      slug === "bw"
        ? a.weightLb + normal(1.5)
        : (() => {
            const level = clamp(a.level(test.category) + normal(0.035), 0.02, 0.98);
            const span = test.rangeHigh - test.rangeLow;
            return test.lowerIsBetter ? test.rangeHigh - level * span : test.rangeLow + level * span;
          })();
    seed.results.push({ athlete: a.key, test: slug, date, value: round(value, test.unit), status: "ok" });
  });
}

// Rosters by season (calendar year): everyone scheduled for that year's testing.
// Class steps back a year per season from the 2026 class; transfers only appear in 2026.
const CLASSES = ["Freshman", "Sophomore", "Junior", "Senior", "5th Year"];
const classIn = (season: number, current: string | null) => {
  if (!current || season === 2026) return current;
  const i = CLASSES.indexOf(current);
  return i < 0 ? current : CLASSES[Math.max(0, i - (2026 - season))];
};
const classByKey = new Map(seed.athletes.map((a) => [a.key, a.classYear]));
const bySeason = new Map<number, Set<string>>();
for (const s of seed.sessions!) {
  const season = Number(s.startDate.slice(0, 4));
  const set = bySeason.get(season) ?? new Set<string>();
  for (const k of s.athletes) set.add(k);
  bySeason.set(season, set);
}
for (const [season, keys] of [...bySeason].sort((a, b) => a[0] - b[0])) {
  seed.rosters!.push({
    season,
    athletes: seed.athletes
      .filter((a) => keys.has(a.key))
      .map((a) => ({ key: a.key, classYear: classIn(season, classByKey.get(a.key) ?? null) })),
  });
}

writeFileSync("data/seed.json", JSON.stringify(seed, null, 1) + "\n");
console.log(
  `Wrote data/seed.json: ${seed.athletes.length} athletes, ${seed.sessions!.length} sessions, ${seed.results.length} results over ${
    new Set(seed.results.map((r) => r.date)).size
  } testing days`,
);

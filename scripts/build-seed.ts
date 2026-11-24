/**
 * Turns the original testing spreadsheet into an anonymized seed file.
 *
 *   npx tsx scripts/build-seed.ts path/to/sheet.xlsx
 *
 * Writes data/seed.json. Real athlete names and photo URLs never leave this
 * script: every athlete gets a made-up name and an illustrated avatar seed.
 * Keep the original .xlsx out of the repo.
 */
import { faker } from "@faker-js/faker";
import { writeFileSync, mkdirSync } from "node:fs";
import * as XLSX from "xlsx";
import type { SeedFile, SeedTest } from "../src/lib/seed-types";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npx tsx scripts/build-seed.ts path/to/sheet.xlsx");
  process.exit(1);
}

const wb = XLSX.readFile(file);
const rows = (sheet: string) =>
  XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, raw: true, defval: null });

// Units and groupings aren't in the sheet, so they live here.
const TEST_META: Record<string, { slug: string; unit: string; category: SeedTest["category"] }> = {
  BW: { slug: "bw", unit: "lb", category: "Body" },
  "Bench 1 RM": { slug: "bench", unit: "kg", category: "Strength" },
  "Front Squat 1 RM": { slug: "front-squat", unit: "kg", category: "Strength" },
  "Power Clean 1 RM": { slug: "power-clean", unit: "kg", category: "Strength" },
  "Back Squat 1 RM": { slug: "back-squat", unit: "kg", category: "Strength" },
  "Vertical Jump": { slug: "vertical", unit: "in", category: "Power" },
  "Broad Jump": { slug: "broad-jump", unit: "in", category: "Power" },
  "CMJ Height": { slug: "cmj-height", unit: "m", category: "Power" },
  "CMJ Peak Rel Prop. Power": { slug: "cmj-power", unit: "W/kg", category: "Power" },
  "Fly 10 (5 Yd Build)": { slug: "fly10-5", unit: "s", category: "Speed" },
  "Fly 10 (10 Yd Build)": { slug: "fly10-10", unit: "s", category: "Speed" },
  "Fly 10 (15 Yd Build)": { slug: "fly10-15", unit: "s", category: "Speed" },
  "Fly 10 (20 Yd Build)": { slug: "fly10-20", unit: "s", category: "Speed" },
  "10 yd. Sprint": { slug: "sprint10", unit: "s", category: "Speed" },
};

/** `8' 11"`, `9'`, `8' .5"` → inches */
function feetInches(v: string): number | null {
  const m = v.trim().match(/^(\d+)'\s*(?:(\d*\.?\d+)")?$/);
  return m ? Number(m[1]) * 12 + (m[2] ? Number(m[2]) : 0) : null;
}

function isoDate(v: unknown): string | null {
  if (typeof v !== "number") return null;
  const d = XLSX.SSF.parse_date_code(v);
  if (!d || d.y < 2000 || d.y > 2100) return null;
  return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
}

const warnings: string[] = [];

// --- Athletes -------------------------------------------------------------
faker.seed(2026);
const usedNames = new Set<string>();
function fakeName() {
  for (;;) {
    const n = `${faker.person.firstName("male")} ${faker.person.lastName()}`;
    if (!usedNames.has(n)) {
      usedNames.add(n);
      return n;
    }
  }
}

type AthleteRow = SeedFile["athletes"][number];
const athletesByRealName = new Map<string, AthleteRow>();
const cleanPos = (p: unknown) => {
  const s = typeof p === "string" ? p.trim() : "";
  return s && !s.startsWith("#") ? s : null;
};

for (const [name, cls, sport, pos] of rows("Athlete Info").slice(1)) {
  if (typeof name !== "string" || !name.trim()) continue;
  athletesByRealName.set(name.trim(), {
    key: `a${athletesByRealName.size + 1}`,
    name: fakeName(),
    classYear: typeof cls === "string" ? cls.trim() : null,
    sport: typeof sport === "string" ? sport.trim() : "FB",
    position: cleanPos(pos) ?? "—",
    avatarSeed: faker.string.alphanumeric(10),
  });
}

// --- Tests ----------------------------------------------------------------
const tests: SeedTest[] = [];
for (const [name, minBetter, teamMin, teamMax] of rows("Test Set-up").slice(1)) {
  if (typeof name !== "string" || !TEST_META[name]) continue;
  const meta = TEST_META[name];
  const lowerIsBetter = minBetter === true;
  // The sheet stores "worst" in Team Min and "best" in Team Max, so for timed
  // tests Team Min is the larger number. Store plain low/high bounds instead.
  const a = Number(teamMin) || 0;
  const b = Number(teamMax) || 0;
  tests.push({
    ...meta,
    name,
    lowerIsBetter,
    rangeLow: Math.min(a, b),
    rangeHigh: Math.max(a, b),
    order: tests.length,
  });
}

// --- Results --------------------------------------------------------------
const data = rows("Data");
const header = data[0] as (string | null)[];
const results = new Map<string, SeedFile["results"][number]>();
let skippedBadDate = 0;

for (const row of data.slice(1)) {
  const realName = typeof row[0] === "string" ? row[0].trim() : "";
  if (!realName) continue;
  const date = isoDate(row[1]);
  if (!date) {
    skippedBadDate++;
    continue;
  }
  let athlete = athletesByRealName.get(realName);
  if (!athlete) {
    athlete = {
      key: `a${athletesByRealName.size + 1}`,
      name: fakeName(),
      classYear: null,
      sport: "FB",
      position: cleanPos(row[2]) ?? "—",
      avatarSeed: faker.string.alphanumeric(10),
    };
    athletesByRealName.set(realName, athlete);
    warnings.push(`Athlete ${athlete.key} had results but no Athlete Info row`);
  }

  header.forEach((col, i) => {
    const test = col ? tests.find((t) => t.name === col) : undefined;
    const raw = row[i];
    if (!test || raw === null || raw === "") return;
    let value: number | null = null;
    let status: "ok" | "dnt" = "ok";
    if (typeof raw === "number") value = raw;
    else if (typeof raw === "string" && raw.trim().toUpperCase() === "DNT") status = "dnt";
    else if (typeof raw === "string" && test.slug === "broad-jump") value = feetInches(raw);
    if (status === "ok" && value === null) {
      warnings.push(`Unreadable ${test.name} value ${JSON.stringify(raw)}`);
      return;
    }
    results.set(`${athlete.key}|${test.slug}|${date}`, {
      athlete: athlete.key,
      test: test.slug,
      date,
      value,
      status,
    });
  });
}

// Broad Jump has no range in the sheet; derive it from the data.
for (const t of tests) {
  if (t.rangeLow === t.rangeHigh) {
    const vals = [...results.values()]
      .filter((r) => r.test === t.slug && r.value !== null)
      .map((r) => r.value as number);
    if (vals.length) {
      t.rangeLow = Math.min(...vals);
      t.rangeHigh = Math.max(...vals);
      warnings.push(`${t.name}: range derived from data (${t.rangeLow}–${t.rangeHigh})`);
    }
  }
}

const seed: SeedFile = {
  tests,
  athletes: [...athletesByRealName.values()],
  results: [...results.values()].sort((a, b) => a.date.localeCompare(b.date)),
};

mkdirSync("data", { recursive: true });
writeFileSync("data/seed.json", JSON.stringify(seed, null, 1) + "\n");

console.log(
  `Wrote data/seed.json: ${seed.athletes.length} athletes, ${seed.tests.length} tests, ${seed.results.length} results`,
);
if (skippedBadDate) console.log(`Skipped ${skippedBadDate} rows with an unreadable date`);
for (const w of warnings) console.log(`- ${w}`);

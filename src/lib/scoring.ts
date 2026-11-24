/** Pure helpers shared by server and client code. */

export type TestLike = {
  slug: string;
  unit: string;
  lowerIsBetter: boolean;
  rangeLow: number;
  rangeHigh: number;
};

/**
 * The spreadsheet's 0–100 score: where a value sits between the team's worst
 * and best. Flipped for timed tests, where lower is better.
 */
export function score(value: number, test: TestLike): number {
  const span = test.rangeHigh - test.rangeLow;
  if (span <= 0) return 0;
  const raw = ((value - test.rangeLow) / span) * 100;
  const s = test.lowerIsBetter ? 100 - raw : raw;
  return Math.round(Math.min(100, Math.max(0, s)) * 10) / 10;
}

/** Percent change, signed so that positive always means "got better". */
export function improvementPct(first: number, latest: number, test: TestLike): number {
  if (first === 0) return 0;
  const pct = ((latest - first) / Math.abs(first)) * 100;
  return test.lowerIsBetter ? -pct : pct;
}

export function isBetter(a: number, b: number, test: TestLike) {
  return test.lowerIsBetter ? a < b : a > b;
}

const DECIMALS: Record<string, number> = { s: 2, m: 2, "W/kg": 1, in: 1, lb: 1, kg: 0 };

export function formatValue(value: number | null | undefined, test: Pick<TestLike, "unit" | "slug">, withUnit = true) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (test.slug === "broad-jump") {
    const ft = Math.floor(value / 12);
    const inches = Math.round((value - ft * 12) * 10) / 10;
    return `${ft}′ ${inches}″`;
  }
  const d = DECIMALS[test.unit] ?? 1;
  const n = value.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
  return withUnit ? `${n} ${test.unit}` : n;
}

export type ParsedEntry =
  | { kind: "empty" }
  | { kind: "ok"; value: number }
  | { kind: "dnt" }
  | { kind: "error"; message: string };

/** Reads what a coach typed into a cell: a number, "DNT", or for broad jump `8' 11"`. */
export function parseEntry(input: string, test: Pick<TestLike, "slug">): ParsedEntry {
  const s = input.trim();
  if (!s) return { kind: "empty" };
  if (/^dnt$/i.test(s)) return { kind: "dnt" };
  if (test.slug === "broad-jump") {
    const m = s.match(/^(\d+)\s*['′]\s*(?:(\d*\.?\d+)\s*["″]?)?$/);
    if (m) return { kind: "ok", value: Number(m[1]) * 12 + (m[2] ? Number(m[2]) : 0) };
  }
  const n = Number(s.replace(/,/g, ""));
  if (Number.isFinite(n) && n > 0) return { kind: "ok", value: n };
  return { kind: "error", message: test.slug === "broad-jump" ? `Use inches or 8' 11"` : "Enter a number or DNT" };
}

export function average(nums: number[]) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

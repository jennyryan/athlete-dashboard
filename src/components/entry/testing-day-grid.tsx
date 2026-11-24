"use client";

import { format, parseISO } from "date-fns";
import { motion, AnimatePresence } from "motion/react";
import { Save, Search, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveResults, type EntryInput } from "@/app/actions";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ResultRow } from "@/lib/data";
import type { TestInfo } from "@/lib/analytics";
import { parseEntry } from "@/lib/scoring";
import { cn } from "@/lib/utils";

type AthleteLite = { id: number; name: string; position: string; avatarSeed: string };

const DEFAULT_TESTS = ["bw", "bench", "front-squat", "back-squat"];

function toInput(r: ResultRow | undefined, test: TestInfo): string {
  if (!r) return "";
  if (r.status === "dnt") return "DNT";
  if (r.value === null) return "";
  if (test.slug === "broad-jump") {
    const ft = Math.floor(r.value / 12);
    const inch = Math.round((r.value - ft * 12) * 100) / 100;
    return inch ? `${ft}' ${inch}"` : `${ft}'`;
  }
  return String(r.value);
}

export function TestingDayGrid({
  tests,
  athletes,
  results,
}: {
  tests: TestInfo[];
  athletes: AthleteLite[];
  results: ResultRow[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const recentDates = useMemo(() => [...new Set(results.map((r) => r.testedOn))].sort().reverse().slice(0, 4), [results]);
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [testIds, setTestIds] = useState<number[]>(() =>
    tests.filter((t) => DEFAULT_TESTS.includes(t.slug)).map((t) => t.id),
  );
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const gridRef = useRef<HTMLTableElement>(null);

  const selectedTests = tests.filter((t) => testIds.includes(t.id));
  const positions = useMemo(
    () => [...new Set(athletes.map((a) => a.position))].filter((p) => p !== "—").sort(),
    [athletes],
  );
  const rows = athletes.filter(
    (a) => (!pos || a.position === pos) && (!q || a.name.toLowerCase().includes(q.toLowerCase())),
  );

  const existing = useMemo(() => {
    const m = new Map<string, ResultRow>();
    for (const r of results) if (r.testedOn === date) m.set(`${r.athleteId}|${r.testId}`, r);
    return m;
  }, [results, date]);

  const testById = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests]);

  // Only edits that actually differ from what's saved count as changes.
  const changes = useMemo(() => {
    return Object.entries(edits).filter(([key, text]) => {
      const [, testId] = key.split("|").map(Number);
      return text.trim() !== toInput(existing.get(key), testById.get(testId)!).trim();
    });
  }, [edits, existing, testById]);

  const errors = changes.filter(([key, text]) => {
    const test = testById.get(Number(key.split("|")[1]))!;
    return parseEntry(text, test).kind === "error";
  }).length;

  useEffect(() => {
    if (!changes.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes.length]);

  function changeDate(d: string) {
    if (changes.length && !confirm("Discard unsaved changes for this date?")) return;
    setEdits({});
    setDate(d);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) {
    const move = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!move) return;
    e.preventDefault();
    const next = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${row + move}-${col}"]`);
    next?.focus();
    next?.select();
  }

  function save() {
    const entries: EntryInput[] = [];
    for (const [key, text] of changes) {
      const [athleteId, testId] = key.split("|").map(Number);
      const parsed = parseEntry(text, testById.get(testId)!);
      if (parsed.kind === "error") return;
      entries.push({
        athleteId,
        testId,
        testedOn: date,
        value: parsed.kind === "ok" ? parsed.value : null,
        status: parsed.kind === "ok" ? "ok" : parsed.kind === "dnt" ? "dnt" : "clear",
      });
    }
    start(async () => {
      const res = await saveResults(entries);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Saved ${res.saved} ${res.saved === 1 ? "result" : "results"}${res.cleared ? `, cleared ${res.cleared}` : ""} for ${format(parseISO(date), "MMM d, yyyy")}`,
      );
      setEdits({});
      router.refresh();
    });
  }

  const existingCount = [...existing.values()].length;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Testing day</CardTitle>
          <CardDescription>
            Pick a date and the tests you ran, then type results down each column. Press Enter to move to the next
            athlete. Type <span className="font-mono text-foreground">DNT</span> for did not test; clear a cell to
            delete a result.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="test-date">Date</Label>
              <Input
                id="test-date"
                type="date"
                value={date}
                onChange={(e) => e.target.value && changeDate(e.target.value)}
                className="w-44"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {recentDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => changeDate(d)}
                  className={cn(
                    "rounded-md border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted",
                    d === date && "border-foreground/30 bg-muted text-foreground",
                  )}
                >
                  {format(parseISO(d), "MMM d, yyyy")}
                </button>
              ))}
            </div>
            <p className="pb-1.5 text-xs text-muted-foreground sm:ml-auto">
              {existingCount ? `${existingCount} results already saved for this date` : "Nothing saved for this date yet"}
            </p>
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Tests</span>
            <div className="flex flex-wrap gap-1.5">
              {tests.map((t) => {
                const on = testIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setTestIds((cur) => (on ? cur.filter((x) => x !== t.id) : [...cur, t.id]).sort((a, b) => a - b))
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs transition-colors",
                      on ? "border-foreground/20 bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find athlete" className="pl-8" aria-label="Find athlete" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[null, ...positions].map((p) => (
                <button
                  key={p ?? "all"}
                  type="button"
                  aria-pressed={pos === p}
                  onClick={() => setPos(p)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition-colors",
                    pos === p ? "border-foreground/20 bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {p ?? "All"}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedTests.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">Pick at least one test above.</CardContent>
        </Card>
      ) : (
        <div className="max-h-[65vh] overflow-auto rounded-xl bg-card ring-1 ring-foreground/10">
          <table ref={gridRef} className="w-full border-separate border-spacing-0 text-sm">
            <thead className="sticky top-0 z-20 bg-card">
              <tr>
                <th className="sticky left-0 z-30 min-w-52 border-b bg-card px-3 py-2.5 text-left font-medium">Athlete</th>
                {selectedTests.map((t) => (
                  <th key={t.id} className="min-w-32 border-b px-2 py-2.5 text-left font-medium whitespace-nowrap">
                    {t.name}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">{t.unit}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((a, rowIdx) => (
                <tr key={a.id} className="group">
                  <td className="sticky left-0 z-10 border-b bg-card px-3 py-1.5 group-hover:bg-muted">
                    <div className="flex items-center gap-2">
                      <AthleteAvatar seed={a.avatarSeed} name={a.name} className="size-7" />
                      <span className="truncate">{a.name}</span>
                      <span className="text-xs text-muted-foreground">{a.position}</span>
                    </div>
                  </td>
                  {selectedTests.map((t, colIdx) => {
                    const key = `${a.id}|${t.id}`;
                    const saved = toInput(existing.get(key), t);
                    const text = edits[key] ?? saved;
                    const dirty = text.trim() !== saved.trim();
                    const parsed = parseEntry(text, t);
                    const bad = parsed.kind === "error";
                    return (
                      <td key={t.id} className="border-b px-1.5 py-1 group-hover:bg-muted/50">
                        <input
                          data-cell={`${rowIdx}-${colIdx}`}
                          value={text}
                          inputMode={t.slug === "broad-jump" ? "text" : "decimal"}
                          aria-label={`${t.name} for ${a.name}`}
                          aria-invalid={bad || undefined}
                          title={bad ? parsed.message : undefined}
                          onChange={(e) => setEdits((cur) => ({ ...cur, [key]: e.target.value }))}
                          onKeyDown={(e) => onKeyDown(e, rowIdx, colIdx)}
                          onFocus={(e) => e.target.select()}
                          className={cn(
                            "h-8 w-full rounded-md border border-transparent bg-transparent px-2 tabular outline-none transition-colors",
                            "hover:border-input focus:border-ring focus:ring-3 focus:ring-ring/30",
                            dirty && "border-chart-1/40 bg-chart-1/10",
                            parsed.kind === "dnt" && "text-muted-foreground",
                            bad && "border-destructive bg-destructive/10",
                          )}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {changes.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 32 }}
            className="sticky bottom-4 z-30 mx-auto flex w-full max-w-xl items-center gap-3 rounded-xl border bg-popover p-3 shadow-xl"
          >
            <div className="flex-1 text-sm">
              <span className="font-medium">
                {changes.length} unsaved {changes.length === 1 ? "change" : "changes"}
              </span>
              {errors > 0 && <span className="ml-2 text-destructive">{errors} need fixing</span>}
            </div>
            <Button variant="ghost" onClick={() => setEdits({})} disabled={pending}>
              <Undo2 /> Discard
            </Button>
            <Button onClick={save} disabled={pending || errors > 0}>
              <Save /> {pending ? "Saving…" : "Save"}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

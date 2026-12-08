"use client";

import { format, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { Save, Search, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveResults, type EntryInput } from "@/app/actions";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TestInfo } from "@/lib/analytics";
import type { ResultRow } from "@/lib/data";
import { daysBetween } from "@/lib/dates";
import { average, parseEntry, score } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { MultiSelectFilter } from "./multi-select-filter";
import { setUnsaved } from "./unsaved";

type AthleteLite = { id: number; name: string; position: string; avatarSeed: string };
type Status = "all" | "not-started" | "in-progress" | "finished";

const STATUS_ITEMS: { value: Status; label: string }[] = [
  { value: "all", label: "Any Progress" },
  { value: "not-started", label: "Not Started" },
  { value: "in-progress", label: "In Progress" },
  { value: "finished", label: "Finished" },
];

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

export function SessionGrid({
  session,
  tests,
  athletes,
  results,
}: {
  session: { id: number; startDate: string; endDate: string; completed: boolean };
  /** The session's tests, in display order. */
  tests: TestInfo[];
  /** The session's athletes. */
  athletes: AthleteLite[];
  /** Results for these athletes and tests within the session's dates. */
  results: ResultRow[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const days = useMemo(() => daysBetween(session.startDate, session.endDate), [session]);
  // New results go on the picked day: today when it falls within the session, the last
  // day once the session is over, else its first day. Corrections keep their original day.
  const [day, setDay] = useState(() => {
    const today = format(new Date(), "yyyy-MM-dd");
    return days.includes(today) ? today : today > days.at(-1)! ? days.at(-1)! : days[0];
  });
  const dayItems = days.map((d) => ({ value: d, label: format(parseISO(d), "EEE, MMM d") }));
  const [q, setQ] = useState("");
  const [pickedPositions, setPickedPositions] = useState<string[]>([]); // empty = all
  const [pickedTests, setPickedTests] = useState<string[]>([]); // test ids; empty = all
  const [status, setStatus] = useState<Status>("all");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const gridRef = useRef<HTMLTableElement>(null);

  const testById = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests]);
  const columns = tests.filter((t) => !pickedTests.length || pickedTests.includes(String(t.id)));

  // Each athlete's result per test within the session (the latest, if they tested twice).
  const existing = useMemo(() => {
    const m = new Map<string, ResultRow>();
    for (const r of results) {
      const k = `${r.athleteId}|${r.testId}`;
      const prev = m.get(k);
      if (!prev || r.testedOn >= prev.testedOn) m.set(k, r);
    }
    return m;
  }, [results]);

  const doneCount = (athleteId: number) => tests.filter((t) => existing.has(`${athleteId}|${t.id}`)).length;

  // Average 0–100 score across the session's tests, once an athlete has finished all of them.
  // Same rule as the profile's overall score: body weight and DNTs don't count.
  const sessionScore = (athleteId: number) => {
    if (doneCount(athleteId) !== tests.length) return null;
    const scores = tests
      .filter((t) => t.slug !== "bw")
      .map((t) => existing.get(`${athleteId}|${t.id}`))
      .flatMap((r) => (r && r.status === "ok" && r.value !== null ? [score(r.value, testById.get(r.testId)!)] : []));
    return average(scores);
  };
  const perTest = useMemo(
    () => new Map(tests.map((t) => [t.id, athletes.filter((a) => existing.has(`${a.id}|${t.id}`)).length])),
    [tests, athletes, existing],
  );

  const positions = useMemo(
    () => [...new Set(athletes.map((a) => a.position))].filter((p) => p !== "—").sort(),
    [athletes],
  );
  const rows = athletes.filter((a) => {
    if (pickedPositions.length && !pickedPositions.includes(a.position)) return false;
    if (q && !a.name.toLowerCase().includes(q.toLowerCase())) return false;
    if (status === "all") return true;
    const n = doneCount(a.id);
    return status === "not-started" ? n === 0 : status === "finished" ? n === tests.length : n > 0 && n < tests.length;
  });

  // Only edits that differ from what's saved count as changes.
  const changes = useMemo(
    () =>
      Object.entries(edits).filter(([key, text]) => {
        const testId = Number(key.split("|")[1]);
        return text.trim() !== toInput(existing.get(key), testById.get(testId)!).trim();
      }),
    [edits, existing, testById],
  );
  const errors = changes.filter(([key, text]) => parseEntry(text, testById.get(Number(key.split("|")[1]))!).kind === "error").length;

  useEffect(() => {
    setUnsaved(changes.length);
    if (!changes.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes.length]);
  useEffect(() => () => setUnsaved(0), []);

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
      // Corrections stay on the day they were recorded; new results go on the chosen day.
      const testedOn = existing.get(key)?.testedOn ?? day;
      entries.push({
        athleteId,
        testId,
        testedOn,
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
        `Saved ${res.saved} ${res.saved === 1 ? "result" : "results"}${res.cleared ? `, cleared ${res.cleared}` : ""}`,
      );
      setEdits({});
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <Card size="sm">
        <CardContent className="grid gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {days.length > 1 && (
              <Select items={dayItems} value={day} onValueChange={(v) => setDay(v as string)}>
                <SelectTrigger className="w-60" aria-label="Day for new results">
                  <span className="text-muted-foreground">New results on</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {dayItems.map((d) => (
                    <SelectItem key={d.value} value={d.value}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <div className="relative lg:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search athletes"
                className="pl-8"
                aria-label="Search athletes"
              />
            </div>
            <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => setStatus(v as Status)}>
              <SelectTrigger className="w-40" aria-label="Progress">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_ITEMS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <MultiSelectFilter
              label="Positions"
              allLabel="All Positions"
              options={positions.map((p) => ({ value: p, label: p }))}
              value={pickedPositions}
              onChange={setPickedPositions}
              className="w-44"
            />
            <MultiSelectFilter
              label="Tests"
              allLabel="All Tests"
              options={tests.map((t) => ({ value: String(t.id), label: t.name }))}
              value={pickedTests}
              onChange={setPickedTests}
              className="w-56"
            />
          </div>
        </CardContent>
      </Card>

      <div className="max-h-[70vh] overflow-auto rounded-xl bg-card ring-1 ring-foreground/10">
        <table ref={gridRef} className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-20 bg-card">
            <tr>
              <th className="sticky left-0 z-30 min-w-60 border-b bg-card px-3 py-2.5 text-left font-medium">
                Athlete <span className="ml-1 text-xs font-normal text-muted-foreground tabular">{rows.length}</span>
              </th>
              {columns.map((t) => (
                <th key={t.id} className="min-w-32 border-b px-2 py-2 text-left align-bottom font-medium whitespace-nowrap">
                  {t.name}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">{t.unit}</span>
                  <div className="text-[11px] font-normal text-muted-foreground tabular">
                    {perTest.get(t.id)}/{athletes.length} Done
                  </div>
                </th>
              ))}
              <th className="sticky right-0 z-30 min-w-24 border-b border-l bg-card px-3 py-2 text-center align-bottom font-medium">
                Score
                <div className="text-[11px] font-normal text-muted-foreground">0–100</div>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="py-12 text-center text-sm text-muted-foreground">
                  {athletes.length === 0
                    ? "No athletes in this session yet. Click the Athletes card above to add them."
                    : "No athletes match these filters."}
                </td>
              </tr>
            )}
            {rows.map((a, rowIdx) => {
              const n = doneCount(a.id);
              const total = sessionScore(a.id);
              return (
                <tr key={a.id} className="group">
                  <td className="sticky left-0 z-10 border-b bg-card px-3 py-1.5 group-hover:bg-muted">
                    <div className="flex items-center gap-2">
                      <AthleteAvatar seed={a.avatarSeed} name={a.name} className="size-7" />
                      <span className="truncate">{a.name}</span>
                      <span className="text-xs text-muted-foreground">{a.position}</span>
                      <span
                        className={cn(
                          "ml-auto rounded-full px-1.5 text-[11px] tabular",
                          n === tests.length ? "bg-primary/15 text-foreground" : "text-muted-foreground",
                        )}
                        title={`${n} of ${tests.length} tests done`}
                      >
                        {n}/{tests.length}
                      </span>
                    </div>
                  </td>
                  {columns.map((t, colIdx) => {
                    const key = `${a.id}|${t.id}`;
                    const savedRow = existing.get(key);
                    const saved = toInput(savedRow, t);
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
                          title={
                            bad
                              ? parsed.message
                              : savedRow && days.length > 1
                                ? `Recorded ${format(parseISO(savedRow.testedOn), "EEE, MMM d")}`
                                : undefined
                          }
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
                  <td className="sticky right-0 z-10 border-b border-l bg-card px-3 py-1.5 text-center group-hover:bg-muted">
                    {total === null ? (
                      <span
                        className="text-muted-foreground"
                        title={n === tests.length ? "No scored tests" : "Shown once every test is done"}
                      >
                        —
                      </span>
                    ) : (
                      <span className="font-semibold tabular">{Math.round(total)}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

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

"use client";

import { format, isValid, parse, parseISO } from "date-fns";
import { motion } from "motion/react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { importRows } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { TestInfo } from "@/lib/analytics";
import { formatValue, parseEntry } from "@/lib/scoring";
import { cn } from "@/lib/utils";

type AthleteLite = { id: number; name: string; position: string };

type Parsed = {
  fileName: string;
  rows: { athleteName: string; testId: number; testedOn: string; value: number | null; status: "ok" | "dnt" }[];
  newAthletes: { name: string; position: string }[];
  matchedAthletes: number;
  testColumns: string[];
  ignoredColumns: string[];
  problems: string[];
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function FileImport({ tests, athletes }: { tests: TestInfo[]; athletes: AthleteLite[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, start] = useTransition();

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const header = ["Athlete Name", "Date", "Position", ...tests.map((t) => t.name)];
    const today = format(new Date(), "yyyy-MM-dd");
    const body = athletes.map((a) => [a.name, today, a.position]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...body]);
    ws["!cols"] = header.map((h, i) => ({ wch: i === 0 ? 24 : Math.max(10, h.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data");
    XLSX.writeFile(wb, `testing-template-${today}.xlsx`);
  }

  async function readFile(file: File) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = wb.Sheets[wb.SheetNames.includes("Data") ? "Data" : wb.SheetNames[0]];
    const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });

    const headerIdx = grid.findIndex((r) => r.some((c) => typeof c === "string" && norm(c) === "athletename"));
    if (headerIdx < 0) {
      toast.error("Couldn't find an “Athlete Name” column. Use the template to see the expected layout.");
      return;
    }
    const header = grid[headerIdx].map((c) => (typeof c === "string" ? c.trim() : ""));
    const col = (name: string) => header.findIndex((h) => norm(h) === name);
    const nameCol = col("athletename");
    const dateCol = col("date");
    const posCol = col("position");
    if (dateCol < 0) {
      toast.error("Couldn't find a “Date” column.");
      return;
    }

    const testCols: { idx: number; test: TestInfo }[] = [];
    const ignored: string[] = [];
    header.forEach((h, idx) => {
      if (!h || [nameCol, dateCol, posCol].includes(idx)) return;
      const test = tests.find((t) => norm(t.name) === norm(h) || t.slug === h.toLowerCase());
      if (test) testCols.push({ idx, test });
      else ignored.push(h);
    });

    const known = new Map(athletes.map((a) => [a.name.toLowerCase(), a]));
    const newAthletes = new Map<string, { name: string; position: string }>();
    const matched = new Set<string>();
    const out: Parsed["rows"] = [];
    const problems: string[] = [];

    grid.slice(headerIdx + 1).forEach((r, i) => {
      const line = headerIdx + i + 2;
      const name = typeof r[nameCol] === "string" ? (r[nameCol] as string).trim() : "";
      if (!name) return;
      const testedOn = readDate(r[dateCol], XLSX.SSF.parse_date_code);
      if (!testedOn) {
        problems.push(`Row ${line}: unreadable date ${JSON.stringify(r[dateCol])}`);
        return;
      }
      const existing = known.get(name.toLowerCase());
      const canonical = existing?.name ?? name;
      if (existing) matched.add(existing.name);
      else if (!newAthletes.has(name.toLowerCase()))
        newAthletes.set(name.toLowerCase(), { name, position: posCol >= 0 ? String(r[posCol] ?? "").trim() : "" });

      for (const { idx, test } of testCols) {
        const raw = r[idx];
        if (raw === null || raw === "") continue;
        const p = parseEntry(String(raw), test);
        if (p.kind === "error") problems.push(`Row ${line}, ${test.name}: ${JSON.stringify(raw)}`);
        else if (p.kind !== "empty")
          out.push({
            athleteName: canonical,
            testId: test.id,
            testedOn,
            value: p.kind === "ok" ? p.value : null,
            status: p.kind === "ok" ? "ok" : "dnt",
          });
      }
    });

    setParsed({
      fileName: file.name,
      rows: out,
      newAthletes: [...newAthletes.values()],
      matchedAthletes: matched.size,
      testColumns: testCols.map((c) => c.test.name),
      ignoredColumns: ignored,
      problems,
    });
  }

  function doImport() {
    if (!parsed) return;
    start(async () => {
      const res = await importRows({ newAthletes: parsed.newAthletes, rows: parsed.rows });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Imported ${res.saved} ${res.saved === 1 ? "result" : "results"}${
          res.createdAthletes
            ? ` and added ${res.createdAthletes} ${res.createdAthletes === 1 ? "athlete" : "athletes"}`
            : ""
        }`,
      );
      setParsed(null);
      router.refresh();
    });
  }

  const testById = new Map(tests.map((t) => [t.id, t]));
  const days = parsed ? [...new Set(parsed.rows.map((r) => r.testedOn))].sort() : [];

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Import a spreadsheet</CardTitle>
          <CardDescription>
            Upload an .xlsx or .csv laid out like the original Data tab: one row per athlete per date, one column per
            test. Existing results for the same athlete, test and date are replaced.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) readFile(f);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
              dragging ? "border-chart-1 bg-chart-1/5" : "hover:bg-muted/50",
            )}
          >
            <motion.div animate={{ y: dragging ? -4 : 0 }}>
              <Upload className="size-8 text-muted-foreground" />
            </motion.div>
            <div className="font-medium">Drop a file here or click to choose</div>
            <div className="text-sm text-muted-foreground">.xlsx, .xls or .csv</div>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readFile(f);
                e.target.value = "";
              }}
            />
          </div>
          <div>
            <Button variant="outline" onClick={downloadTemplate}>
              <Download /> Download template
            </Button>
            <span className="ml-3 text-xs text-muted-foreground">Pre-filled with the roster and today&apos;s date.</span>
          </div>
        </CardContent>
      </Card>

      {parsed && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="size-4" /> {parsed.fileName}
              </CardTitle>
              <CardDescription>Check this preview, then import.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Summary label="Results" value={parsed.rows.length} />
                <Summary label="Testing days" value={days.length} />
                <Summary label="Known athletes" value={parsed.matchedAthletes} />
                <Summary label="New athletes" value={parsed.newAthletes.length} />
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {parsed.testColumns.map((t) => (
                  <Badge key={t} variant="secondary">
                    {t}
                  </Badge>
                ))}
                {parsed.ignoredColumns.map((t) => (
                  <Badge key={t} variant="outline" className="text-muted-foreground line-through" title="Not a known test; ignored">
                    {t}
                  </Badge>
                ))}
              </div>
              {parsed.newAthletes.length > 0 && (
                <p className="text-sm">
                  <span className="font-medium">Will be added: </span>
                  <span className="text-muted-foreground">
                    {parsed.newAthletes.map((a) => a.name).slice(0, 12).join(", ")}
                    {parsed.newAthletes.length > 12 && ` and ${parsed.newAthletes.length - 12} more`}
                  </span>
                </p>
              )}
              {parsed.problems.length > 0 && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <div className="font-medium text-destructive">
                    {parsed.problems.length} {parsed.problems.length === 1 ? "cell" : "cells"} skipped
                  </div>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                    {parsed.problems.slice(0, 6).map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
              {parsed.rows.length > 0 && (
                <div className="max-h-72 overflow-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Athlete</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Test</TableHead>
                        <TableHead className="text-right">Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsed.rows.slice(0, 50).map((r, i) => {
                        const t = testById.get(r.testId)!;
                        return (
                          <TableRow key={i}>
                            <TableCell>{r.athleteName}</TableCell>
                            <TableCell>{format(parseISO(r.testedOn), "MMM d, yyyy")}</TableCell>
                            <TableCell>{t.name}</TableCell>
                            <TableCell className="text-right tabular">
                              {r.status === "dnt" ? "DNT" : formatValue(r.value, t)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setParsed(null)} disabled={pending}>
                  Cancel
                </Button>
                <Button onClick={doImport} disabled={pending || parsed.rows.length === 0}>
                  {pending ? "Importing…" : `Import ${parsed.rows.length} results`}
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted/60 px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold tabular">{value.toLocaleString()}</div>
    </div>
  );
}

function readDate(
  v: unknown,
  parseCode: (n: number) => { y: number; m: number; d: number } | null,
): string | null {
  if (typeof v === "number") {
    const d = parseCode(v);
    if (!d || d.y < 2000 || d.y > 2100) return null;
    return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  if (typeof v === "string") {
    for (const f of ["yyyy-MM-dd", "M/d/yyyy", "M/d/yy", "M-d-yy", "M-d-yyyy"]) {
      const d = parse(v.trim(), f, new Date());
      if (isValid(d) && d.getFullYear() >= 2000) return format(d, "yyyy-MM-dd");
    }
  }
  return null;
}

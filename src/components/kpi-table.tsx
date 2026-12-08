"use client";

import { format, parseISO } from "date-fns";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { motion } from "motion/react";
import { Line, LineChart, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { TestSummary } from "@/lib/analytics";
import { formatValue } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { ScoreBar } from "./motion";

function Change({ pct, neutral }: { pct: number; neutral?: boolean }) {
  const flat = Math.abs(pct) < 0.5;
  const Icon = flat ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-medium tabular",
        flat || neutral ? "text-muted-foreground" : pct > 0 ? "text-good" : "text-bad",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{flat ? "No change" : neutral ? (pct > 0 ? "Up" : "Down") : pct > 0 ? "Improved" : "Declined"}</span>
      {flat ? "0%" : `${Math.abs(pct).toFixed(1)}%`}
    </span>
  );
}

function Sparkline({ s }: { s: TestSummary }) {
  if (s.trend.length < 2) return <span className="text-xs text-muted-foreground">1 test</span>;
  return (
    <LineChart width={96} height={28} data={s.trend} margin={{ top: 4, bottom: 4, left: 2, right: 2 }}>
      <YAxis hide domain={["dataMin", "dataMax"]} reversed={s.test.lowerIsBetter} />
      <Line
        dataKey="athlete"
        type="monotone"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
        isAnimationActive
        animationDuration={1000}
      />
    </LineChart>
  );
}

export function KpiTable({ summaries }: { summaries: TestSummary[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Trend Report</CardTitle>
        <CardDescription>
          First and latest result for every test. Change is shown so that green always means better, including
          sprint times going down. Sparklines put better results higher.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0 sm:px-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4 sm:pl-2">Test</TableHead>
              <TableHead className="text-right">First</TableHead>
              <TableHead className="text-right">Latest</TableHead>
              <TableHead className="text-right">Change</TableHead>
              <TableHead className="hidden md:table-cell">Trend</TableHead>
              <TableHead className="hidden w-40 lg:table-cell">Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {summaries.map((s, i) => (
              <motion.tr
                key={s.test.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.03 * i, duration: 0.35 }}
                className="border-b transition-colors hover:bg-muted/50"
              >
                <TableCell className="pl-4 font-medium sm:pl-2">
                  {s.test.name}
                  <div className="text-xs font-normal text-muted-foreground">
                    {s.count} {s.count === 1 ? "result" : "results"}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular">
                  {formatValue(s.first.value, s.test)}
                  <div className="text-xs text-muted-foreground">{format(parseISO(s.first.date), "MMM yyyy")}</div>
                </TableCell>
                <TableCell className="text-right tabular">
                  <span className="font-semibold">{formatValue(s.latest.value, s.test)}</span>
                  <div className="text-xs text-muted-foreground">{format(parseISO(s.latest.date), "MMM yyyy")}</div>
                </TableCell>
                <TableCell className="text-right">{s.count > 1 ? <Change pct={s.changePct} neutral={s.test.slug === "bw"} /> : "—"}</TableCell>
                <TableCell className="hidden md:table-cell">
                  <Sparkline s={s} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  {s.test.slug === "bw" ? (
                    <span className="text-xs text-muted-foreground">Not scored</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <ScoreBar value={s.latestScore} />
                      <span className="w-7 text-right text-xs tabular">{Math.round(s.latestScore)}</span>
                    </div>
                  )}
                </TableCell>
              </motion.tr>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

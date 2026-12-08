"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { buildTeamOverview, TestInfo } from "@/lib/analytics";
import { average, formatValue } from "@/lib/scoring";
import { TooltipCard } from "./chart-tooltip";

type Board = ReturnType<typeof buildTeamOverview>["leaderboards"][number];
type AthleteLite = { id: number; name: string; position: string };

const ALL = "__all";

export function Leaderboard({
  tests,
  athletes,
  boards,
  period = null,
}: {
  tests: TestInfo[];
  athletes: AthleteLite[];
  boards: Board[];
  /** e.g. "in 2024" or "on Apr 29, 2025"; null for all time. */
  period?: string | null;
}) {
  const router = useRouter();
  const scorable = tests.filter((t) => t.slug !== "bw" && (boards.find((b) => b.testId === t.id)?.entries.length ?? 0) > 0);
  const [testId, setTestId] = useState(String((scorable.find((t) => t.slug === "power-clean") ?? scorable[0])?.id));
  const [position, setPosition] = useState(ALL);
  const [mode, setMode] = useState<"best" | "latest">("best");

  const test = scorable.find((t) => String(t.id) === testId) ?? scorable[0];
  const byId = useMemo(() => new Map(athletes.map((a) => [a.id, a])), [athletes]);
  const positions = useMemo(() => [...new Set(athletes.map((a) => a.position))].filter((p) => p !== "—").sort(), [athletes]);

  const board = boards.find((b) => b.testId === test?.id);

  const top = (() => {
    if (!board || !test) return [];
    return board.entries
      .filter((e) => position === ALL || byId.get(e.athleteId)?.position === position)
      .map((e) => ({
        athleteId: e.athleteId,
        name: byId.get(e.athleteId)?.name ?? "?",
        position: byId.get(e.athleteId)?.position ?? "",
        value: mode === "best" ? e.best : e.latest,
        score: mode === "best" ? e.bestScore : e.latestScore,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  })();

  const byPosition = (() => {
    if (!board) return [];
    const groups = new Map<string, number[]>();
    for (const e of board.entries) {
      const p = byId.get(e.athleteId)?.position;
      if (!p || p === "—") continue;
      groups.set(p, [...(groups.get(p) ?? []), mode === "best" ? e.bestScore : e.latestScore]);
    }
    return [...groups.entries()]
      .map(([pos, scores]) => ({ pos, score: Math.round(average(scores)!), n: scores.length }))
      .sort((a, b) => b.score - a.score);
  })();

  if (!test) return null;
  const testItems = scorable.map((t) => ({ value: String(t.id), label: t.name }));
  const posItems = [{ value: ALL, label: "All Positions" }, ...positions.map((p) => ({ value: p, label: p }))];

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader className="gap-3">
          <div>
            <CardTitle>Leaderboard</CardTitle>
            <CardDescription>
              Top 10 by {mode === "best" ? "best result" : "most recent result"}
              {period ? ` ${period}` : ""}. Click a bar to open the athlete.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select items={testItems} value={String(test.id)} onValueChange={(v) => setTestId(v as string)}>
              <SelectTrigger className="w-56" aria-label="Test">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {testItems.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select items={posItems} value={position} onValueChange={(v) => setPosition(v as string)}>
              <SelectTrigger className="w-40" aria-label="Position">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {posItems.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Tabs value={mode} onValueChange={(v) => setMode(v as "best" | "latest")}>
              <TabsList>
                <TabsTrigger value="best">Best</TabsTrigger>
                <TabsTrigger value="latest">Latest</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          {top.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No results for this filter.</p>
          ) : (
            <ChartContainer config={{}} className="aspect-auto w-full" style={{ height: 40 + top.length * 34 }}>
              <BarChart
                key={`${test.id}-${position}-${mode}-${period}`}
                data={top}
                layout="vertical"
                margin={{ top: 0, right: 72, bottom: 0, left: 0 }}
                barCategoryGap={8}
              >
                <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
                <XAxis type="number" hide domain={[0, 100]} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={130}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                  content={({ active, payload }) => {
                    const d = payload?.[0]?.payload as (typeof top)[number] | undefined;
                    if (!active || !d) return null;
                    return (
                      <TooltipCard
                        title={`${d.name} · ${d.position}`}
                        rows={[
                          { key: "v", label: test.name, value: formatValue(d.value, test), color: "var(--chart-1)" },
                          { key: "s", label: "Score (0–100)", value: String(Math.round(d.score)), color: "var(--chart-1)" },
                        ]}
                      />
                    );
                  }}
                />
                <Bar
                  dataKey="score"
                  fill="var(--chart-1)"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={22}
                  animationDuration={800}
                  className="cursor-pointer"
                  onClick={(d) => {
                    const row = d as unknown as { athleteId?: number; payload?: { athleteId: number } };
                    const id = row.payload?.athleteId ?? row.athleteId;
                    if (id) router.push(`/athletes/${id}`);
                  }}
                >
                  <LabelList
                    dataKey="value"
                    position="right"
                    className="fill-foreground"
                    fontSize={12}
                    formatter={(v) => formatValue(v as number, test)}
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>By Position</CardTitle>
          <CardDescription>Average {test.name} score (0–100) for each position group.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={{}} className="aspect-auto h-80 w-full">
            <BarChart key={`${test.id}-${mode}-${period}`} data={byPosition} margin={{ top: 20, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="pos" tickLine={false} axisLine={{ stroke: "var(--chart-grid)" }} tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tickLine={false} axisLine={false} ticks={[0, 25, 50, 75, 100]} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                content={({ active, payload }) => {
                  const d = payload?.[0]?.payload as (typeof byPosition)[number] | undefined;
                  if (!active || !d) return null;
                  return (
                    <TooltipCard
                      title={`${d.pos} · ${d.n} athletes`}
                      rows={[{ key: "s", label: "Average Score", value: String(d.score), color: "var(--chart-1)" }]}
                    />
                  );
                }}
              />
              <Bar
                dataKey="score"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                animationDuration={800}
                className={position === ALL ? undefined : "opacity-90"}
              >
                <LabelList dataKey="score" position="top" className="fill-muted-foreground" fontSize={11} />
              </Bar>
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}

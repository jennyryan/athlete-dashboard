"use client";

import { format, parseISO } from "date-fns";
import { useState } from "react";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Tooltip } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer } from "@/components/ui/chart";
import type { TestSummary } from "@/lib/analytics";
import { formatValue } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { TooltipCard } from "./chart-tooltip";

/** The spreadsheet's default radar metrics. */
const DEFAULT = ["power-clean", "front-squat", "back-squat", "bench", "cmj-height", "cmj-power"];

function shortName(name: string) {
  return name
    .replace(" 1 RM", "")
    .replace("CMJ Peak Rel Prop. Power", "CMJ Power")
    .replace(/Fly 10 \((\d+) Yd Build\)/, "Fly 10 ($1)")
    .replace("10 yd. Sprint", "10 yd");
}

export function ProfileRadar({ summaries, athleteName }: { summaries: TestSummary[]; athleteName: string }) {
  const scorable = summaries.filter((s) => s.test.slug !== "bw");
  const initial = scorable.filter((s) => DEFAULT.includes(s.test.slug)).map((s) => s.test.slug);
  const [selected, setSelected] = useState<string[]>(
    initial.length >= 3 ? initial : scorable.slice(0, 6).map((s) => s.test.slug),
  );

  const data = scorable
    .filter((s) => selected.includes(s.test.slug))
    .map((s) => ({
      metric: shortName(s.test.name),
      athlete: s.latestScore,
      team: s.teamAvgScore === null ? 0 : Math.round(s.teamAvgScore),
      summary: s,
    }));

  const toggle = (slug: string) =>
    setSelected((cur) =>
      cur.includes(slug) ? (cur.length > 3 ? cur.filter((s) => s !== slug) : cur) : cur.length < 8 ? [...cur, slug] : cur,
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Athlete profile</CardTitle>
        <CardDescription>
          Latest result in each test, scored 0–100 against the team&apos;s range. Pick 3–8 tests.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap gap-1.5">
          {scorable.map((s) => {
            const on = selected.includes(s.test.slug);
            return (
              <button
                key={s.test.slug}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s.test.slug)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors",
                  on ? "border-foreground/20 bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {s.test.name}
              </button>
            );
          })}
        </div>
        <ul className="flex gap-4 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-1" /> {athleteName}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-2" /> Team average
          </li>
        </ul>
        <ChartContainer config={{}} className="mx-auto aspect-square h-80 max-w-full">
          <RadarChart data={data} outerRadius="66%">
            <PolarGrid stroke="var(--chart-grid)" />
            <PolarAngleAxis dataKey="metric" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Tooltip
              content={({ active, payload }) => {
                const s = payload?.[0]?.payload?.summary as TestSummary | undefined;
                if (!active || !s) return null;
                return (
                  <TooltipCard
                    title={`${s.test.name} · ${format(parseISO(s.latest.date), "MMM d, yyyy")}`}
                    rows={[
                      {
                        key: "a",
                        label: `${athleteName} (${formatValue(s.latest.value, s.test)})`,
                        value: `${Math.round(s.latestScore)}`,
                        color: "var(--chart-1)",
                      },
                      {
                        key: "t",
                        label: "Team average",
                        value: s.teamAvgScore === null ? "—" : `${Math.round(s.teamAvgScore)}`,
                        color: "var(--chart-2)",
                      },
                    ]}
                  />
                );
              }}
            />
            <Radar
              dataKey="team"
              stroke="var(--chart-2)"
              strokeWidth={2}
              strokeDasharray="6 4"
              fill="var(--chart-2)"
              fillOpacity={0.08}
              animationDuration={900}
            />
            <Radar
              dataKey="athlete"
              stroke="var(--chart-1)"
              strokeWidth={2}
              fill="var(--chart-1)"
              fillOpacity={0.18}
              dot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
              animationDuration={1100}
            />
          </RadarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

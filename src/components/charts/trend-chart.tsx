"use client";

import { format, parseISO, subYears } from "date-fns";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis, Tooltip } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { TestSummary } from "@/lib/analytics";
import { formatValue } from "@/lib/scoring";
import { TooltipCard } from "./chart-tooltip";

const RANGES = [
  { value: "all", label: "All time" },
  { value: "2y", label: "Last 2 years" },
  { value: "1y", label: "Last 12 months" },
];

const SERIES = {
  athlete: { color: "var(--chart-1)", dash: undefined },
  team: { color: "var(--chart-2)", dash: "6 4" },
  position: { color: "var(--chart-3)", dash: "1 4" },
} as const;

export function TrendChart({
  summaries,
  athleteName,
  position,
}: {
  summaries: TestSummary[];
  athleteName: string;
  position: string;
}) {
  const withHistory = summaries.filter((s) => s.count > 1);
  const options = withHistory.length ? withHistory : summaries;
  const [testSlug, setTestSlug] = useState(
    (options.find((s) => s.test.slug === "power-clean") ?? options[0])?.test.slug,
  );
  const [range, setRange] = useState("all");
  const [showTeam, setShowTeam] = useState(true);
  const [showPos, setShowPos] = useState(true);

  const summary = options.find((s) => s.test.slug === testSlug) ?? options[0];

  const data = useMemo(() => {
    if (!summary) return [];
    const last = parseISO(summary.trend.at(-1)!.date);
    const cutoff = range === "1y" ? subYears(last, 1) : range === "2y" ? subYears(last, 2) : null;
    return summary.trend.filter((p) => !cutoff || parseISO(p.date) >= cutoff);
  }, [summary, range]);

  if (!summary) return null;
  const test = summary.test;
  const config = {
    athlete: { label: athleteName, color: SERIES.athlete.color },
    team: { label: "Team average", color: SERIES.team.color },
    position: { label: `${position} average`, color: SERIES.position.color },
  } satisfies ChartConfig;

  const legend = [
    { key: "athlete", show: true },
    { key: "team", show: showTeam },
    { key: "position", show: showPos },
  ] as const;

  return (
    <Card>
      <CardHeader className="gap-3">
        <div>
          <CardTitle>{test.name} over time</CardTitle>
          <CardDescription>
            Each point is a testing day, compared with everyone who tested that day.
            {test.lowerIsBetter && " Lower is better."}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Select
            items={options.map((s) => ({ value: s.test.slug, label: s.test.name }))}
            value={summary.test.slug}
            onValueChange={(v) => setTestSlug(v as string)}
          >
            <SelectTrigger className="w-56" aria-label="Test">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((s) => (
                <SelectItem key={s.test.slug} value={s.test.slug}>
                  {s.test.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select items={RANGES} value={range} onValueChange={(v) => setRange(v as string)}>
            <SelectTrigger className="w-40" aria-label="Date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Label className="gap-2 text-sm font-normal">
            <Switch checked={showTeam} onCheckedChange={setShowTeam} /> Team avg
          </Label>
          <Label className="gap-2 text-sm font-normal">
            <Switch checked={showPos} onCheckedChange={setShowPos} /> {position} avg
          </Label>
        </div>
      </CardHeader>
      <CardContent>
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {legend
            .filter((l) => l.show)
            .map((l) => (
              <li key={l.key} className="flex items-center gap-1.5">
                <svg width="16" height="4" aria-hidden>
                  <line
                    x1="1" y1="2" x2="15" y2="2"
                    stroke={SERIES[l.key].color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray={SERIES[l.key].dash}
                  />
                </svg>
                {config[l.key].label}
              </li>
            ))}
        </ul>
        <ChartContainer config={config} className="aspect-auto h-72 w-full">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={{ stroke: "var(--chart-grid)" }}
              tickMargin={8}
              minTickGap={24}
              tickFormatter={(d: string) => format(parseISO(d), "MMM yy")}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={48}
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatValue(v, test, false)}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TooltipCard
                    title={format(parseISO(label as string), "MMM d, yyyy")}
                    rows={payload
                      .filter((p) => p.value !== null && p.value !== undefined)
                      .map((p) => {
                        const key = p.dataKey as keyof typeof SERIES;
                        return {
                          key,
                          label: config[key].label,
                          value: formatValue(p.value as number, test),
                          color: SERIES[key].color,
                          dash: SERIES[key].dash,
                        };
                      })}
                  />
                ) : null
              }
            />
            {showTeam && (
              <Line
                dataKey="team"
                type="monotone"
                stroke={SERIES.team.color}
                strokeWidth={2}
                strokeDasharray={SERIES.team.dash}
                dot={false}
                connectNulls
                animationDuration={900}
              />
            )}
            {showPos && (
              <Line
                dataKey="position"
                type="monotone"
                stroke={SERIES.position.color}
                strokeWidth={2}
                strokeDasharray={SERIES.position.dash}
                strokeLinecap="round"
                dot={false}
                connectNulls
                animationDuration={900}
              />
            )}
            <Line
              dataKey="athlete"
              type="monotone"
              stroke={SERIES.athlete.color}
              strokeWidth={2}
              dot={{ r: 4, fill: SERIES.athlete.color, stroke: "var(--card)", strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: "var(--card)", strokeWidth: 2 }}
              animationDuration={1100}
            />
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

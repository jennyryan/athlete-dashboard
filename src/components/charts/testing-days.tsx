"use client";

import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { TooltipCard } from "./chart-tooltip";

export function TestingDaysChart({ days }: { days: { date: string; athletes: number; results: number }[] }) {
  return (
    <ChartContainer config={{}} className="aspect-auto h-48 w-full">
      <BarChart data={days} margin={{ top: 8, right: 4, bottom: 0, left: -24 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={{ stroke: "var(--chart-grid)" }}
          minTickGap={28}
          tickFormatter={(d: string) => format(parseISO(d), "MMM yy")}
        />
        <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          content={({ active, payload }) => {
            const d = payload?.[0]?.payload as (typeof days)[number] | undefined;
            if (!active || !d) return null;
            return (
              <TooltipCard
                title={format(parseISO(d.date), "EEE, MMM d, yyyy")}
                rows={[
                  { key: "a", label: "athletes tested", value: String(d.athletes), color: "var(--chart-1)" },
                  { key: "r", label: "results", value: String(d.results), color: "var(--chart-1)" },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="athletes" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={900} />
      </BarChart>
    </ChartContainer>
  );
}

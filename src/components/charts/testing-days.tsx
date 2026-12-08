"use client";

import { format, parseISO } from "date-fns";
import { usePathname, useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from "recharts";
import { periodHref } from "@/components/period-filter";
import { ChartContainer } from "@/components/ui/chart";
import { TooltipCard } from "./chart-tooltip";

type Day = { date: string; athletes: number; results: number; selected: boolean };

export function TestingDaysChart({ days }: { days: Day[] }) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <ChartContainer config={{}} className="aspect-auto h-48 w-full">
      <BarChart
        data={days}
        margin={{ top: 8, right: 4, bottom: 0, left: -24 }}
        barCategoryGap={2}
        className="cursor-pointer"
        onClick={(state) => {
          // Clicking anywhere in a day's column opens that session.
          const date = state?.activeLabel;
          if (typeof date === "string") router.push(periodHref(pathname, date.slice(0, 4), date), { scroll: false });
        }}
      >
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
            const d = payload?.[0]?.payload as Day | undefined;
            if (!active || !d) return null;
            return (
              <TooltipCard
                title={format(parseISO(d.date), "EEE, MMM d, yyyy")}
                rows={[
                  { key: "a", label: "Athletes Tested", value: String(d.athletes), color: "var(--chart-1)" },
                  { key: "r", label: "Results", value: String(d.results), color: "var(--chart-1)" },
                ]}
              />
            );
          }}
        />
        <Bar
          dataKey="athletes"
          fill="var(--chart-1)"
          radius={[4, 4, 0, 0]}
          maxBarSize={24}
          animationDuration={900}
        >
          {days.map((d) => (
            <Cell key={d.date} fillOpacity={d.selected ? 1 : 0.25} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

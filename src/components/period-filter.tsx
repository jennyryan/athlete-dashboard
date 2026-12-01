"use client";

import { format, parseISO } from "date-fns";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const ALL = "__all";

export function periodHref(pathname: string, year: string | null, session: string | null) {
  const q = new URLSearchParams();
  if (year) q.set("year", year);
  if (session) q.set("session", session);
  const s = q.toString();
  return s ? `${pathname}?${s}` : pathname;
}

export function PeriodFilter({
  sessions,
  year,
  session,
}: {
  /** Every testing day, oldest first, as YYYY-MM-DD. */
  sessions: { date: string; athletes: number }[];
  year: string | null;
  session: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const go = (y: string | null, s: string | null) =>
    startTransition(() => router.push(periodHref(pathname, y, s), { scroll: false }));

  const years = [...new Set(sessions.map((s) => s.date.slice(0, 4)))].sort().reverse();
  const yearItems = [{ value: ALL, label: "All years" }, ...years.map((y) => ({ value: y, label: y }))];

  const visible = sessions.filter((s) => !year || s.date.startsWith(year)).reverse();
  const sessionItems = [
    { value: ALL, label: year ? `All ${year} sessions` : "All sessions" },
    ...visible.map((s) => ({
      value: s.date,
      label: `${format(parseISO(s.date), "MMM d, yyyy")} · ${s.athletes} athletes`,
    })),
  ];

  return (
    <div className={cn("flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")}>
      <Select
        items={yearItems}
        value={year ?? ALL}
        onValueChange={(v) => go(v === ALL ? null : (v as string), null)}
      >
        <SelectTrigger className="w-32" aria-label="Year">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {yearItems.map((y) => (
            <SelectItem key={y.value} value={y.value}>
              {y.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        items={sessionItems}
        value={session ?? ALL}
        onValueChange={(v) => (v === ALL ? go(year, null) : go((v as string).slice(0, 4), v as string))}
      >
        <SelectTrigger className="w-64" aria-label="Testing session">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {sessionItems.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

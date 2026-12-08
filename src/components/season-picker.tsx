"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Switches the roster season shown on a page, via ?season=. */
export function SeasonPicker({ seasons, value }: { seasons: { season: number; count: number }[]; value: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const items = seasons.map((s) => ({ value: String(s.season), label: `${s.season} Roster · ${s.count} ${s.count === 1 ? "athlete" : "athletes"}` }));

  return (
    <Select
      items={items}
      value={String(value)}
      onValueChange={(v) => start(() => router.push(`${pathname}?season=${v}`, { scroll: false }))}
    >
      <SelectTrigger className={cn("w-60 transition-opacity", pending && "opacity-60")} aria-label="Roster season">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            {s.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

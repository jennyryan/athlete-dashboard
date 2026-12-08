"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRange } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { confirmDiscard } from "./unsaved";

type SessionOption = { id: number; name: string; startDate: string; endDate: string; completed: boolean };

export function SessionPicker({ sessions, selectedId }: { sessions: SessionOption[]; selectedId: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  const open = sessions.filter((s) => !s.completed);
  const done = sessions.filter((s) => s.completed);
  const items = sessions.map((s) => ({ value: String(s.id), label: s.name }));

  function pick(id: string) {
    if (id === String(selectedId) || !confirmDiscard()) return;
    start(() => router.push(`${pathname}?session=${id}`, { scroll: false }));
  }

  const renderItem = (s: SessionOption) => (
    <SelectItem key={s.id} value={String(s.id)}>
      <span className="flex w-full items-baseline justify-between gap-4">
        <span>{s.name}</span>
        <span className="text-xs text-muted-foreground">{formatRange(s.startDate, s.endDate)}</span>
      </span>
    </SelectItem>
  );

  return (
    <Select items={items} value={String(selectedId)} onValueChange={(v) => pick(v as string)}>
      <SelectTrigger
        className={cn("h-9 min-w-56 text-base font-medium transition-opacity", pending && "opacity-60")}
        aria-label="Testing session"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="min-w-80">
        {open.length > 0 && (
          <SelectGroup>
            <SelectLabel>Open</SelectLabel>
            {open.map(renderItem)}
          </SelectGroup>
        )}
        {open.length > 0 && done.length > 0 && <SelectSeparator />}
        {done.length > 0 && (
          <SelectGroup>
            <SelectLabel>Completed</SelectLabel>
            {done.map(renderItem)}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  );
}

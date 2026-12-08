import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";

/** "Jan 5 – 7, 2026", "Jan 30 – Feb 2, 2026" or "Jan 5, 2026". */
export function formatRange(start: string, end: string) {
  const s = parseISO(start);
  const e = parseISO(end);
  if (start === end) return format(s, "MMM d, yyyy");
  if (format(s, "yyyy-MM") === format(e, "yyyy-MM")) return `${format(s, "MMM d")} – ${format(e, "d, yyyy")}`;
  if (format(s, "yyyy") === format(e, "yyyy")) return `${format(s, "MMM d")} – ${format(e, "MMM d, yyyy")}`;
  return `${format(s, "MMM d, yyyy")} – ${format(e, "MMM d, yyyy")}`;
}

/** Every day from start to end as YYYY-MM-DD, capped at 31 days. */
export function daysBetween(start: string, end: string) {
  const n = Math.min(differenceInCalendarDays(parseISO(end), parseISO(start)), 30);
  return Array.from({ length: n + 1 }, (_, i) => format(addDays(parseISO(start), i), "yyyy-MM-dd"));
}

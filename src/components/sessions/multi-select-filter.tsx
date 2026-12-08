"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "__all";

/**
 * A dropdown filter where several options can be picked. An empty selection means
 * "all", shown as a checked "All …" option at the top; picking it clears the rest.
 */
export function MultiSelectFilter({
  label,
  allLabel,
  options,
  value,
  onChange,
  className,
}: {
  /** Accessible name and the noun for counts, e.g. "Positions". */
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
  /** Selected values; empty means all. */
  value: string[];
  onChange: (next: string[]) => void;
  className?: string;
}) {
  const items = [{ value: ALL, label: allLabel }, ...options];
  const current = value.length ? value : [ALL];
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;

  function change(next: string[]) {
    const added = next.filter((v) => !current.includes(v));
    if (added.includes(ALL)) return onChange([]);
    const picked = next.filter((v) => v !== ALL);
    // Picking every option is the same as "all".
    onChange(picked.length === options.length ? [] : picked);
  }

  return (
    <Select multiple items={items} value={current} onValueChange={(v) => change(v as string[])}>
      <SelectTrigger className={className} aria-label={label}>
        <SelectValue>
          {() =>
            value.length === 0
              ? allLabel
              : value.length <= 2
                ? value.map(labelOf).join(", ")
                : `${value.length} ${label}`
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        <SelectSeparator />
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

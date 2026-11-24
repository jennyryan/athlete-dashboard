"use client";

/**
 * Tooltip body for every chart: values lead, series names follow, each row
 * keyed with a short stroke of its series color.
 */
export function TooltipCard({
  title,
  rows,
}: {
  title: React.ReactNode;
  rows: { key: string; label: string; value: string; color: string; dash?: string }[];
}) {
  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <div className="mb-1.5 font-medium text-muted-foreground">{title}</div>
      <div className="grid gap-1">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-2">
            <svg width="14" height="4" aria-hidden className="shrink-0">
              <line x1="1" y1="2" x2="13" y2="2" stroke={r.color} strokeWidth="2" strokeLinecap="round" strokeDasharray={r.dash} />
            </svg>
            <span className="tabular font-semibold text-foreground">{r.value}</span>
            <span className="text-muted-foreground">{r.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

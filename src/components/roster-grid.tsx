"use client";

import { format, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { Pencil, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { EditRostersDialog, type RosterSeasonEntry } from "@/components/edit-rosters-dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type RosterItem = {
  id: number;
  name: string;
  position: string;
  classYear: string | null;
  avatarSeed: string;
  results: number;
  lastTested: string | null;
  score: number | null;
  /** Every season this athlete is on the roster for. */
  rosters: RosterSeasonEntry[];
};

export function RosterGrid({
  athletes,
  seasons,
}: {
  athletes: RosterItem[];
  /** Seasons offered when editing rosters, newest first. */
  seasons: { season: number; isNew: boolean }[];
}) {
  const [editing, setEditing] = useState<RosterItem | null>(null);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<string | null>(null);
  const positions = useMemo(
    () => [...new Set(athletes.map((a) => a.position))].filter((p) => p !== "—").sort(),
    [athletes],
  );

  const shown = athletes.filter(
    (a) => (!pos || a.position === pos) && (!q || a.name.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search athletes"
            className="pl-8"
            aria-label="Search athletes"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[null, ...positions].map((p) => (
            <button
              key={p ?? "all"}
              type="button"
              aria-pressed={pos === p}
              onClick={() => setPos(p)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs transition-colors",
                pos === p ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {p ?? "All"}
            </button>
          ))}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        {shown.length} {shown.length === 1 ? "athlete" : "athletes"}
      </p>

      <motion.div layout className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <AnimatePresence mode="popLayout">
          {shown.map((a, i) => (
            <motion.div
              key={a.id}
              className="group/card relative"
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1, transition: { delay: Math.min(i, 20) * 0.015 } }}
              exit={{ opacity: 0, scale: 0.96 }}
            >
              <Link
                href={`/athletes/${a.id}`}
                className="group flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10 transition-shadow hover:shadow-md hover:ring-foreground/20"
              >
                <AthleteAvatar
                  seed={a.avatarSeed}
                  name={a.name}
                  className="size-12 transition-transform group-hover:scale-105"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.name}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      {a.position}
                    </Badge>
                    <span className="truncate">{a.classYear ?? "—"}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {a.lastTested ? `Last tested ${format(parseISO(a.lastTested), "MMM yyyy")}` : "No results yet"}
                  </div>
                </div>
                {a.score !== null && (
                  <div className="text-right">
                    <div className="text-lg font-semibold tabular">{Math.round(a.score)}</div>
                    <div className="text-[10px] text-muted-foreground uppercase">score</div>
                  </div>
                )}
              </Link>
              <button
                type="button"
                onClick={() => setEditing(a)}
                aria-label={`Edit rosters for ${a.name}`}
                title="Edit rosters"
                className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-md text-muted-foreground transition-opacity outline-none hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring pointer-fine:opacity-0 pointer-fine:group-hover/card:opacity-100"
              >
                <Pencil className="size-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
      <EditRostersDialog athlete={editing} seasons={seasons} onClose={() => setEditing(null)} />
    </div>
  );
}

"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setAthleteRosters } from "@/app/actions";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type RosterSeasonEntry = { season: number; classYear: string | null };

const CLASSES = ["Freshman", "Sophomore", "Junior", "Senior", "5th Year"];

/** A class guess for `season`, counted from the closest season that has a standard class. */
function suggestClass(season: number, known: RosterSeasonEntry[]) {
  const ref = known
    .filter((e) => e.classYear && CLASSES.includes(e.classYear))
    .sort((a, b) => Math.abs(a.season - season) - Math.abs(b.season - season))[0];
  if (!ref) return "";
  const i = CLASSES.indexOf(ref.classYear!) + (season - ref.season);
  return CLASSES[Math.min(Math.max(i, 0), CLASSES.length - 1)];
}

export function EditRostersDialog({
  athlete,
  seasons,
  onClose,
}: {
  /** The athlete being edited, or null when closed. */
  athlete: { id: number; name: string; position: string; avatarSeed: string; rosters: RosterSeasonEntry[] } | null;
  /** Seasons to offer, newest first (existing ones plus the next season). */
  seasons: { season: number; isNew: boolean }[];
  onClose: () => void;
}) {
  return (
    <Dialog open={athlete !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {athlete && <Editor key={athlete.id} athlete={athlete} seasons={seasons} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Editor({
  athlete,
  seasons,
  onClose,
}: {
  athlete: NonNullable<Parameters<typeof EditRostersDialog>[0]["athlete"]>;
  seasons: { season: number; isNew: boolean }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rows, setRows] = useState(() =>
    seasons.map(({ season }) => {
      const e = athlete.rosters.find((r) => r.season === season);
      return { season, on: !!e, classYear: e?.classYear ?? "" };
    }),
  );
  const onCount = rows.filter((r) => r.on).length;

  function toggle(season: number) {
    setRows((cur) => {
      const known = cur.filter((r) => r.on && r.classYear).map((r) => ({ season: r.season, classYear: r.classYear }));
      return cur.map((r) =>
        r.season !== season
          ? r
          : { ...r, on: !r.on, classYear: !r.on && !r.classYear ? suggestClass(season, known) : r.classYear },
      );
    });
  }

  function save() {
    start(async () => {
      const res = await setAthleteRosters({
        athleteId: athlete.id,
        entries: rows.filter((r) => r.on).map((r) => ({ season: r.season, classYear: r.classYear || null })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Updated rosters for ${athlete.name}`);
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Edit Rosters</DialogTitle>
        <DialogDescription>Pick the seasons this athlete is on the roster for, and their class each season.</DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-3">
        <AthleteAvatar seed={athlete.avatarSeed} name={athlete.name} className="size-10" />
        <div>
          <div className="font-medium">{athlete.name}</div>
          <div className="text-xs text-muted-foreground">
            {athlete.position} · on {onCount} {onCount === 1 ? "roster" : "rosters"}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg ring-1 ring-foreground/10" role="group" aria-label="Rosters">
        <div className="grid grid-cols-[1.75rem_1fr_9rem] items-center border-b bg-muted/40 px-2.5 py-1.5 text-xs font-medium text-muted-foreground">
          <span />
          <span>Season</span>
          <span>Class</span>
        </div>
        {rows.map((r) => {
          const isNew = seasons.find((s) => s.season === r.season)?.isNew;
          return (
            <div
              key={r.season}
              className={cn(
                "grid grid-cols-[1.75rem_1fr_9rem] items-center border-b px-2.5 py-1.5 text-sm last:border-b-0",
                r.on && "bg-primary/10",
              )}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={r.on}
                aria-label={`${r.season} Roster`}
                onClick={() => toggle(r.season)}
                className={cn(
                  "grid size-4 place-items-center rounded-sm border outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  r.on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                )}
              >
                {r.on && <Check className="size-3" />}
              </button>
              <button type="button" onClick={() => toggle(r.season)} className="text-left">
                {r.season} Roster
                {isNew && <span className="ml-1.5 text-xs text-muted-foreground">New Season</span>}
              </button>
              <Input
                value={r.classYear}
                onChange={(e) =>
                  setRows((cur) => cur.map((x) => (x.season === r.season ? { ...x, classYear: e.target.value } : x)))
                }
                disabled={!r.on}
                list="class-options"
                maxLength={20}
                placeholder={r.on ? "Class" : ""}
                className="h-7"
                aria-label={`Class in ${r.season}`}
              />
            </div>
          );
        })}
      </div>
      <datalist id="class-options">
        {[...CLASSES, "Graduate"].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </div>
  );
}

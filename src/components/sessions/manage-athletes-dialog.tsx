"use client";

import { Plus, Search, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addSessionAthletes, removeSessionAthlete, updateAthlete } from "@/app/actions";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type AthleteLite = { id: number; name: string; position: string; avatarSeed: string };
export type SeasonRoster = { season: number; entries: { athleteId: number; classYear: string | null }[] };

export function ManageAthletesDialog({
  sessionId,
  sessionAthletes,
  allAthletes,
  rosters,
  defaultSeason,
  doneByAthlete,
  testCount,
  trigger,
  defaultOpen = false,
}: {
  sessionId: number;
  sessionAthletes: AthleteLite[];
  allAthletes: AthleteLite[];
  /** Season rosters, newest first. */
  rosters: SeasonRoster[];
  /** The roster to start from, usually the session's year. */
  defaultSeason: number;
  /** Tests done in this session, per athlete id. */
  doneByAthlete: Record<number, number>;
  testCount: number;
  trigger: React.ReactElement;
  /** Open straight away, e.g. for a session that has no athletes yet. */
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"in" | "add">(sessionAthletes.length ? "in" : "add");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [newPos, setNewPos] = useState("");

  // With no rosters yet, everyone counts as one roster for the default season.
  const seasons: SeasonRoster[] = rosters.length
    ? rosters
    : [{ season: defaultSeason, entries: allAthletes.map((a) => ({ athleteId: a.id, classYear: null })) }];
  const [season, setSeason] = useState(() =>
    seasons.some((r) => r.season === defaultSeason) ? defaultSeason : seasons[0].season,
  );
  const byId = new Map(allAthletes.map((a) => [a.id, a]));
  const roster = (seasons.find((r) => r.season === season)?.entries ?? []).flatMap((e) => {
    const a = byId.get(e.athleteId);
    return a ? [{ ...a, classYear: e.classYear }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name));
  const seasonItems = seasons.map((r) => ({
    value: String(r.season),
    label: `${r.season} Roster · ${r.entries.length} ${r.entries.length === 1 ? "athlete" : "athletes"}`,
  }));

  const inSession = new Set(sessionAthletes.map((a) => a.id));
  const match = (a: AthleteLite) =>
    !q || a.name.toLowerCase().includes(q.toLowerCase()) || a.position.toLowerCase() === q.toLowerCase();
  const shownIn = sessionAthletes.filter(match);
  const notInSession = roster.filter((a) => !inSession.has(a.id));
  const shownAdd = notInSession.filter(match);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error ?? "Something went wrong");
        return;
      }
      toast.success(success);
      after?.();
      router.refresh();
    });
  }

  function addNew() {
    const name = newName.trim();
    if (!name) return;
    // With no real rosters, `season` is the stand-in "everyone" roster, so don't start one.
    const rosterSeason = rosters.length ? season : undefined;
    run(() => addSessionAthletes(sessionId, [], [{ name, position: newPos }], rosterSeason), `Added ${name}`, () => {
      setNewName("");
      setNewPos("");
    });
  }

  const tabClass = (on: boolean) =>
    cn(
      "rounded-md px-2.5 py-1 text-sm transition-colors",
      on ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <Dialog
      defaultOpen={defaultOpen}
      onOpenChange={(o) => {
        if (!o) {
          setEditing(null);
          setQ("");
          setTab("in");
        }
      }}
    >
      <DialogTrigger render={trigger} nativeButton={false} />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Session Athletes</DialogTitle>
          <DialogDescription>
            Removing an athlete from the session keeps their results; add them back and they reappear.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="inline-flex w-fit rounded-lg bg-muted p-0.5" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "in"} onClick={() => setTab("in")} className={tabClass(tab === "in")}>
              In Session <span className="text-xs text-muted-foreground tabular">{sessionAthletes.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "add"} onClick={() => setTab("add")} className={tabClass(tab === "add")}>
              Add From Roster <span className="text-xs text-muted-foreground tabular">{notInSession.length}</span>
            </button>
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or position" className="pl-8" aria-label="Search athletes" />
          </div>
        </div>

        {tab === "add" && (
          <div className="flex flex-wrap items-center gap-2">
            <Select items={seasonItems} value={String(season)} onValueChange={(v) => setSeason(Number(v))}>
              <SelectTrigger className="w-60" aria-label="Roster season">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {seasonItems.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              className="ml-auto"
              disabled={pending || shownAdd.length === 0}
              onClick={() =>
                run(
                  () => addSessionAthletes(sessionId, shownAdd.map((a) => a.id)),
                  `Added ${shownAdd.length} ${shownAdd.length === 1 ? "athlete" : "athletes"}`,
                )
              }
            >
              <Plus /> {q ? `Add ${shownAdd.length} Shown` : `Add All ${shownAdd.length}`}
            </Button>
          </div>
        )}

        <div className="h-72 overflow-y-auto rounded-lg ring-1 ring-foreground/10">
          {tab === "in" &&
            (shownIn.length === 0 ? (
              <Empty>No athletes match.</Empty>
            ) : (
              shownIn.map((a) =>
                editing === a.id ? (
                  <AthleteEditor
                    key={a.id}
                    athlete={a}
                    pending={pending}
                    onCancel={() => setEditing(null)}
                    onSave={(v) =>
                      run(() => updateAthlete({ id: a.id, ...v }), `Updated ${v.name}`, () => setEditing(null))
                    }
                  />
                ) : (
                  <Row key={a.id} athlete={a}>
                    <span className="text-xs text-muted-foreground tabular">
                      {doneByAthlete[a.id] ?? 0}/{testCount}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(a.id)} disabled={pending}>
                      Edit
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Remove ${a.name} from this session`}
                      disabled={pending}
                      onClick={() => run(() => removeSessionAthlete(sessionId, a.id), `Removed ${a.name}`)}
                    >
                      <X />
                    </Button>
                  </Row>
                ),
              )
            ))}
          {tab === "add" && (
            <>
              {shownAdd.length === 0 ? (
                <Empty>{q ? "No athletes match." : `Everyone on the ${season} roster is in this session.`}</Empty>
              ) : (
                shownAdd.map((a) => (
                  <Row key={a.id} athlete={a}>
                    <span className="w-20 text-xs text-muted-foreground">{a.classYear}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => run(() => addSessionAthletes(sessionId, [a.id]), `Added ${a.name}`)}
                    >
                      <Plus /> Add
                    </Button>
                  </Row>
                ))
              )}
            </>
          )}
        </div>

        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addNew();
          }}
        >
          <span className="text-sm font-medium">Add Someone New</span>
          <div className="flex gap-2">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" maxLength={80} className="flex-1" aria-label="New athlete name" />
            <Input value={newPos} onChange={(e) => setNewPos(e.target.value)} placeholder="Pos." maxLength={6} className="w-20" aria-label="New athlete position" />
            <Button type="submit" variant="outline" disabled={pending || !newName.trim()}>
              <UserPlus /> Add
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {rosters.length ? `They join the ${season} roster and this session.` : "They join this session."}
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ athlete, children }: { athlete: AthleteLite; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 border-b px-3 py-1.5 last:border-b-0">
      <AthleteAvatar seed={athlete.avatarSeed} name={athlete.name} className="size-7" />
      <span className="min-w-0 flex-1 truncate">{athlete.name}</span>
      <span className="w-10 text-xs text-muted-foreground">{athlete.position}</span>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-12 text-center text-xs text-muted-foreground">{children}</p>;
}

function AthleteEditor({
  athlete,
  pending,
  onSave,
  onCancel,
}: {
  athlete: AthleteLite;
  pending: boolean;
  onSave: (v: { name: string; position: string }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(athlete.name);
  const [position, setPosition] = useState(athlete.position);
  return (
    <form
      className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2 last:border-b-0"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && position.trim()) onSave({ name, position });
      }}
    >
      <AthleteAvatar seed={athlete.avatarSeed} name={athlete.name} className="size-7" />
      <Input value={name} onChange={(e) => setName(e.target.value)} className="h-7 flex-1" maxLength={80} aria-label="Name" autoFocus />
      <Input value={position} onChange={(e) => setPosition(e.target.value)} className="h-7 w-16" maxLength={6} aria-label="Position" />
      <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" size="sm" disabled={pending || !name.trim() || !position.trim()}>
        Save
      </Button>
    </form>
  );
}

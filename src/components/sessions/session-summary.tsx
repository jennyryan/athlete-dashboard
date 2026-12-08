"use client";

import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { setSessionCompleted } from "@/app/actions";
import { ManageAthletesDialog, type SeasonRoster } from "./manage-athletes-dialog";
import { ManageTestsDialog } from "./manage-tests-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { TestInfo } from "@/lib/analytics";
import { daysBetween, formatRange } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type SessionStats = {
  expected: number;
  entered: number;
  athletes: number;
  athletesStarted: number;
  athletesFinished: number;
};

type AthleteLite = { id: number; name: string; position: string; avatarSeed: string };

export function SessionSummary({
  session,
  tests,
  allTests,
  athletes,
  roster,
  rosters,
  doneByTest,
  doneByAthlete,
  stats,
}: {
  session: { id: number; name: string; startDate: string; endDate: string; completed: boolean };
  /** The session's tests. */
  tests: TestInfo[];
  allTests: TestInfo[];
  /** The session's athletes. */
  athletes: AthleteLite[];
  roster: AthleteLite[];
  rosters: SeasonRoster[];
  doneByTest: Record<number, number>;
  doneByAthlete: Record<number, number>;
  stats: SessionStats;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const days = daysBetween(session.startDate, session.endDate);
  const today = format(new Date(), "yyyy-MM-dd");
  const dayIndex = days.indexOf(today);
  const pct = stats.expected ? Math.round((stats.entered / stats.expected) * 100) : 0;

  function toggleComplete() {
    start(async () => {
      const res = await setSessionCompleted(session.id, !session.completed);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(session.completed ? `Reopened ${session.name}` : `Marked ${session.name} complete`);
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Tile label="Session" className="sm:col-span-2 lg:col-span-1">
        <div className="text-lg leading-tight font-semibold">{session.name}</div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {session.completed ? (
            <Badge variant="outline">Completed</Badge>
          ) : (
            <Badge>Open</Badge>
          )}
        </div>
      </Tile>

      <Tile label="Dates">
        <div className="text-lg leading-tight font-semibold">{formatRange(session.startDate, session.endDate)}</div>
        <div
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
          role="img"
          aria-label={
            dayIndex >= 0
              ? `Day ${dayIndex + 1} of ${days.length}`
              : `${days.length} ${days.length === 1 ? "day" : "days"}`
          }
        >
          {days.map((d, i) => (
            <span
              key={d}
              title={format(parseISO(d), "EEE, MMM d")}
              className={cn(
                "size-2 rounded-full",
                i === dayIndex
                  ? "bg-primary ring-2 ring-primary/30"
                  : d < today
                    ? "bg-primary/45"
                    : "bg-muted-foreground/25",
              )}
            />
          ))}
        </div>
      </Tile>

      <ManageTestsDialog
        sessionId={session.id}
        sessionTests={tests}
        allTests={allTests}
        doneByTest={doneByTest}
        athleteCount={athletes.length}
        trigger={
          <Tile label="Tests" interactive aria-label={`Manage tests (${tests.length})`}>
            <div className="text-2xl font-semibold tabular">{tests.length}</div>
          </Tile>
        }
      />

      <ManageAthletesDialog
        sessionId={session.id}
        sessionAthletes={athletes}
        allAthletes={roster}
        rosters={rosters}
        defaultSeason={Number(session.startDate.slice(0, 4))}
        doneByAthlete={doneByAthlete}
        testCount={tests.length}
        defaultOpen={athletes.length === 0 && !session.completed}
        trigger={
          <Tile label="Athletes" interactive aria-label={`Manage athletes (${stats.athletes})`}>
            <div className="text-2xl font-semibold tabular">{stats.athletes}</div>
          </Tile>
        }
      />

      <Tile label="Completed">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tabular">{pct}%</span>
          <span className="text-xs text-muted-foreground tabular">
            {stats.athletesFinished}/{stats.athletes} Athletes
          </span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Results entered"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <Button
          size="xs"
          variant={session.completed ? "ghost" : "outline"}
          onClick={toggleComplete}
          disabled={pending}
          className="mt-2.5"
        >
          {session.completed ? "Reopen" : "Mark Complete"}
        </Button>
      </Tile>
    </div>
  );
}

function Tile({
  label,
  className,
  children,
  interactive,
  ...rest
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
  /** Opens something when clicked (the props come from the dialog trigger). */
  interactive?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <Card
      size="sm"
      {...rest}
      className={cn(
        className,
        interactive &&
          "group/tile cursor-pointer transition-shadow outline-none hover:ring-primary/50 focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <CardContent>
        <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
          {label}
          {interactive && <span className="transition-colors group-hover/tile:text-primary">Manage</span>}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

import { ArrowLeft, FileUp } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FileImport } from "@/components/entry/file-import";
import { SessionGrid } from "@/components/sessions/session-grid";
import { SessionPicker } from "@/components/sessions/session-picker";
import { SessionSummary, type SessionStats } from "@/components/sessions/session-summary";
import { StartSessionDialog } from "@/components/start-session-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDataset, getRosterEntries, getTestingSession, getTestingSessions } from "@/lib/data";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

export default function TestingSessionsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <>
          <Header />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="mt-4 h-[480px] rounded-xl" />
        </>
      }
    >
      <Sessions searchParams={searchParams} />
    </Suspense>
  );
}

function Header({ picker, importHref }: { picker?: React.ReactNode; importHref?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Testing Sessions</h1>
        {picker}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {importHref && (
          <Link href={importHref} className={buttonVariants({ variant: "outline" })}>
            <FileUp /> Import Spreadsheet
          </Link>
        )}
        <StartSessionDialog label="Start New Session" />
      </div>
    </div>
  );
}

async function Sessions({ searchParams }: { searchParams: SearchParams }) {
  const [params, sessions, data, rosterRows] = await Promise.all([
    searchParams,
    getTestingSessions(),
    getDataset(),
    getRosterEntries(),
  ]);
  const options = sessions.map((s) => ({
    id: s.id,
    name: s.name,
    startDate: s.startDate,
    endDate: s.endDate,
    completed: s.completedAt !== null,
  }));

  // The chosen session, else the most recent open one, else the most recent.
  const wanted = Number(one(params.session));
  const selected = options.find((s) => s.id === wanted) ?? options.find((s) => !s.completed) ?? options[0];

  if (one(params.view) === "import") {
    return (
      <>
        <Header />
        <Card>
          <CardHeader>
            <Link
              href={selected ? `?session=${selected.id}` : "?"}
              className="mb-1 inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" /> Back to {selected ? selected.name : "Testing Sessions"}
            </Link>
            <CardTitle>Import a Spreadsheet</CardTitle>
            <CardDescription>Upload an Excel or CSV export of testing results. You&apos;ll see a preview first.</CardDescription>
          </CardHeader>
          <CardContent>
            <FileImport
              tests={data.tests}
              athletes={data.athletes.map(({ id, name, position, avatarSeed }) => ({ id, name, position, avatarSeed }))}
            />
          </CardContent>
        </Card>
      </>
    );
  }

  if (!selected) {
    return (
      <>
        <Header importHref="?view=import" />
        <Card>
          <CardContent className="grid justify-items-center gap-3 py-16 text-center">
            <p className="font-medium">No Testing Sessions Yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Start one to pick the tests and athletes, then record results as they come in.
            </p>
            <StartSessionDialog label="Start New Session" />
          </CardContent>
        </Card>
      </>
    );
  }

  const detail = (await getTestingSession(selected.id))!;
  const testIds = new Set(detail.testIds);
  const athleteIds = new Set(detail.athleteIds);
  const tests = data.tests.filter((t) => testIds.has(t.id));
  const athletes = data.athletes
    .filter((a) => athleteIds.has(a.id))
    .map(({ id, name, position, avatarSeed }) => ({ id, name, position, avatarSeed }));
  const results = data.results.filter(
    (r) =>
      athleteIds.has(r.athleteId) &&
      testIds.has(r.testId) &&
      r.testedOn >= detail.startDate &&
      r.testedOn <= detail.endDate,
  );

  const done = new Set(results.map((r) => `${r.athleteId}|${r.testId}`));
  const perAthlete = athletes.map((a) => tests.filter((t) => done.has(`${a.id}|${t.id}`)).length);
  const stats: SessionStats = {
    expected: athletes.length * tests.length,
    entered: done.size,
    athletes: athletes.length,
    athletesStarted: perAthlete.filter((n) => n > 0).length,
    athletesFinished: perAthlete.filter((n) => n === tests.length && n > 0).length,
  };

  return (
    <>
      <Header
        picker={<SessionPicker sessions={options} selectedId={selected.id} />}
        importHref={`?session=${selected.id}&view=import`}
      />
      <div className="grid gap-4">
        <SessionSummary
          key={`summary-${detail.id}`}
          session={{
            id: detail.id,
            name: detail.name,
            startDate: detail.startDate,
            endDate: detail.endDate,
            completed: detail.completedAt !== null,
          }}
          tests={tests}
          allTests={data.tests}
          athletes={athletes}
          roster={data.athletes.map(({ id, name, position, avatarSeed }) => ({ id, name, position, avatarSeed }))}
          rosters={groupRosters(rosterRows)}
          doneByTest={Object.fromEntries(tests.map((t) => [t.id, athletes.filter((a) => done.has(`${a.id}|${t.id}`)).length]))}
          doneByAthlete={Object.fromEntries(athletes.map((a, i) => [a.id, perAthlete[i]]))}
          stats={stats}
        />
        <SessionGrid
          key={`grid-${detail.id}`}
          session={{
            id: detail.id,
            startDate: detail.startDate,
            endDate: detail.endDate,
            completed: detail.completedAt !== null,
          }}
          tests={tests}
          athletes={athletes}
          results={results}
        />
      </div>
    </>
  );
}

/** Roster entries grouped by season, newest first. */
function groupRosters(rows: { season: number; athleteId: number; classYear: string | null }[]) {
  const map = new Map<number, { athleteId: number; classYear: string | null }[]>();
  for (const r of rows) map.set(r.season, [...(map.get(r.season) ?? []), { athleteId: r.athleteId, classYear: r.classYear }]);
  return [...map].sort((a, b) => b[0] - a[0]).map(([season, entries]) => ({ season, entries }));
}

import { format, parseISO } from "date-fns";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { Leaderboard } from "@/components/charts/leaderboard";
import { TestingDaysChart } from "@/components/charts/testing-days";
import { Stagger, StaggerItem } from "@/components/motion";
import { PageHeader } from "@/components/page-header";
import { PeriodFilter } from "@/components/period-filter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { buildTeamOverview, type DateRange } from "@/lib/analytics";
import { getDataset } from "@/lib/data";
import { formatValue } from "@/lib/scoring";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function TeamPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamContent searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

async function TeamContent({ searchParams }: { searchParams: SearchParams }) {
  const [params, data] = await Promise.all([searchParams, getDataset()]);
  const allDates = [...new Set(data.results.map((r) => r.testedOn))].sort();

  // Only accept a year or session that exists in the data; otherwise show everything.
  const sessionParam = one(params.session);
  const session = sessionParam && allDates.includes(sessionParam) ? sessionParam : null;
  const yearParam = session ? session.slice(0, 4) : one(params.year);
  const year = yearParam && allDates.some((d) => d.startsWith(yearParam)) ? yearParam : null;
  const range: DateRange = session
    ? { from: session, to: session }
    : year
      ? { from: `${year}-01-01`, to: `${year}-12-31` }
      : null;
  const period = session ? `on ${format(parseISO(session), "MMM d, yyyy")}` : year ? `in ${year}` : null;

  const team = buildTeamOverview(data, range);
  const athleteById = new Map(data.athletes.map((a) => [a.id, a]));
  const testById = new Map(data.tests.map((t) => [t.id, t]));

  const gainsFrom = !team.lastDay
    ? null
    : session
      ? "this testing day"
      : year
        ? `the last testing day of ${year}, ${format(parseISO(team.lastDay), "MMM d")}`
        : `the latest testing day, ${format(parseISO(team.lastDay), "MMM d, yyyy")}`;

  return (
    <>
      <PageHeader title="Team Overview" description="Strength, power and speed testing across the roster.">
        <PeriodFilter
          sessions={team.testingDays.map(({ date, athletes }) => ({ date, athletes }))}
          year={year}
          session={session}
        />
      </PageHeader>
    <div className="grid gap-6">
      <Leaderboard
        tests={data.tests}
        athletes={data.athletes.map(({ id, name, position }) => ({ id, name, position }))}
        boards={team.leaderboards}
        period={period}
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Biggest Gains</CardTitle>
            <CardDescription>
              {gainsFrom
                ? `From ${gainsFrom}, compared with each athlete's previous result.`
                : "No testing days in this period."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {team.improvements.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nobody improved on a retest that day.</p>
            ) : (
              <Stagger className="grid gap-1">
                {team.improvements.map((imp) => {
                  const a = athleteById.get(imp.athleteId)!;
                  const t = testById.get(imp.testId)!;
                  return (
                    <StaggerItem key={`${imp.athleteId}-${imp.testId}`}>
                      <Link
                        href={`/athletes/${a.id}`}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted"
                      >
                        <AthleteAvatar seed={a.avatarSeed} name={a.name} className="size-9" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{a.name}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {t.name}: {formatValue(imp.from, t)} → {formatValue(imp.to, t)}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-sm font-semibold tabular text-good">
                          <ArrowUpRight className="size-4" aria-hidden />+{Math.round(imp.delta)}
                          <span className="sr-only">score points</span>
                        </span>
                      </Link>
                    </StaggerItem>
                  );
                })}
              </Stagger>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Testing Days</CardTitle>
            <CardDescription>
              How many athletes tested on each day. Click a bar to view that session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TestingDaysChart days={team.testingDays} />
          </CardContent>
        </Card>
      </div>
    </div>
    </>
  );
}

function TeamSkeleton() {
  return (
    <>
      <PageHeader title="Team Overview" description="Strength, power and speed testing across the roster." />
      <Skeleton className="h-[440px] rounded-xl" />
    </>
  );
}

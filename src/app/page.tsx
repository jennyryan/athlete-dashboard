import { format, parseISO } from "date-fns";
import { ArrowUpRight, CalendarDays, ClipboardList, Dumbbell, Users } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { Leaderboard } from "@/components/charts/leaderboard";
import { TestingDaysChart } from "@/components/charts/testing-days";
import { AnimatedNumber, Stagger, StaggerItem } from "@/components/motion";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { buildTeamOverview } from "@/lib/analytics";
import { getDataset } from "@/lib/data";
import { formatValue } from "@/lib/scoring";

export default function TeamPage() {
  return (
    <>
      <PageHeader title="Team overview" description="Strength, power and speed testing across the roster." />
      <Suspense fallback={<TeamSkeleton />}>
        <TeamContent />
      </Suspense>
    </>
  );
}

async function TeamContent() {
  const data = await getDataset();
  const team = buildTeamOverview(data);
  const athleteById = new Map(data.athletes.map((a) => [a.id, a]));
  const testById = new Map(data.tests.map((t) => [t.id, t]));

  const stats = [
    { label: "Athletes", value: team.totals.athletes, icon: Users },
    { label: "Results logged", value: team.totals.results, icon: ClipboardList },
    { label: "Testing days", value: team.totals.days, icon: CalendarDays },
    { label: "Tested last session", value: team.totals.lastDayAthletes, icon: Dumbbell },
  ];

  return (
    <div className="grid gap-6">
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.label}>
            <Card size="sm">
              <CardContent className="flex items-start justify-between">
                <div>
                  <div className="text-sm text-muted-foreground">{s.label}</div>
                  <AnimatedNumber value={s.value} className="mt-1 block text-3xl font-semibold tracking-tight" />
                </div>
                <s.icon className="size-5 text-muted-foreground" aria-hidden />
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </Stagger>

      <Leaderboard
        tests={data.tests}
        athletes={data.athletes.map(({ id, name, position }) => ({ id, name, position }))}
        boards={team.leaderboards}
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Biggest gains</CardTitle>
            <CardDescription>
              {team.lastDay
                ? `From the latest testing day, ${format(parseISO(team.lastDay), "MMM d, yyyy")}, compared with each athlete's previous result.`
                : "No testing days yet."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {team.improvements.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nobody retested on the latest day.</p>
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
            <CardTitle>Testing days</CardTitle>
            <CardDescription>How many athletes tested on each day.</CardDescription>
          </CardHeader>
          <CardContent>
            <TestingDaysChart days={team.testingDays} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function TeamSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-[440px] rounded-xl" />
    </div>
  );
}

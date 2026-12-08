import { format, parseISO } from "date-fns";
import { ArrowLeft, ClipboardPen } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AthleteAvatar } from "@/components/athlete-avatar";
import { ProfileRadar } from "@/components/charts/profile-radar";
import { TrendChart } from "@/components/charts/trend-chart";
import { KpiTable } from "@/components/kpi-table";
import { AnimatedNumber, Stagger, StaggerItem } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { buildAthleteProfile } from "@/lib/analytics";
import { getDataset } from "@/lib/data";
import { average } from "@/lib/scoring";

export default function AthletePage({ params }: PageProps<"/athletes/[id]">) {
  return (
    <>
      <Link href="/athletes" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All Athletes
      </Link>
      <Suspense fallback={<ProfileSkeleton />}>
        <Profile params={params} />
      </Suspense>
    </>
  );
}

async function Profile({ params }: { params: PageProps<"/athletes/[id]">["params"] }) {
  const { id } = await params;
  const profile = buildAthleteProfile(await getDataset(), Number(id));
  if (!profile) notFound();
  const { athlete, summaries, lastTested, totalResults } = profile;
  const scored = summaries.filter((s) => s.test.slug !== "bw");
  const overall = average(scored.map((s) => s.latestScore));
  const improved = summaries.filter((s) => s.count > 1 && s.test.slug !== "bw" && s.changePct > 0.5).length;
  const withHistory = summaries.filter((s) => s.count > 1 && s.test.slug !== "bw").length;

  return (
    <div className="grid gap-6">
      <Card>
        <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <AthleteAvatar seed={athlete.avatarSeed} name={athlete.name} className="size-20" />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{athlete.name}</h1>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="secondary">{athlete.position}</Badge>
                {athlete.classYear && <Badge variant="outline">{athlete.classYear}</Badge>}
                {athlete.heightIn && (
                  <Badge variant="outline">
                    {Math.floor(athlete.heightIn / 12)}′ {athlete.heightIn % 12}″
                  </Badge>
                )}
                <Badge variant="outline">{athlete.sport === "FB" ? "Football" : athlete.sport}</Badge>
              </div>
            </div>
          </div>
          <Stagger className="grid flex-1 grid-cols-2 gap-3 sm:ml-auto sm:max-w-xl sm:grid-cols-4">
            <Stat label="Overall Score" hint="Average 0–100 across tests">
              {overall === null ? "—" : <AnimatedNumber value={Math.round(overall)} />}
            </Stat>
            <Stat label="Improved" hint="Tests better than first result">
              {withHistory ? (
                <>
                  <AnimatedNumber value={improved} />
                  <span className="text-base text-muted-foreground">/{withHistory}</span>
                </>
              ) : (
                "—"
              )}
            </Stat>
            <Stat label="Results Logged">
              <AnimatedNumber value={totalResults} />
            </Stat>
            <Stat label="Last Tested">
              <span className="text-lg">{lastTested ? format(parseISO(lastTested), "MMM d, yyyy") : "—"}</span>
            </Stat>
          </Stagger>
        </CardContent>
      </Card>

      {summaries.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-muted-foreground">No results for {athlete.name} yet.</p>
            <Link href="/entry" className={buttonVariants()}>
              <ClipboardPen /> Enter Results
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <TrendChart summaries={summaries} athleteName={athlete.name} position={athlete.position} />
            </div>
            <div className="lg:col-span-2">
              <ProfileRadar summaries={summaries} athleteName={athlete.name} />
            </div>
          </div>
          <KpiTable summaries={summaries} />
        </>
      )}
    </div>
  );
}

function Stat({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <StaggerItem className="rounded-lg bg-muted/60 px-3 py-2.5" >
      <div className="text-xs text-muted-foreground" title={hint}>
        {label}
      </div>
      <div className="mt-0.5 text-2xl font-semibold tracking-tight">{children}</div>
    </StaggerItem>
  );
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-5">
        <Skeleton className="h-96 rounded-xl lg:col-span-3" />
        <Skeleton className="h-96 rounded-xl lg:col-span-2" />
      </div>
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}

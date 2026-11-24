import { Suspense } from "react";
import { AddAthleteDialog } from "@/components/add-athlete-dialog";
import { PageHeader } from "@/components/page-header";
import { RosterGrid, type RosterItem } from "@/components/roster-grid";
import { Skeleton } from "@/components/ui/skeleton";
import { buildAthleteProfile } from "@/lib/analytics";
import { getDataset } from "@/lib/data";
import { average } from "@/lib/scoring";

export default function AthletesPage() {
  return (
    <>
      <PageHeader title="Athletes" description="Names and avatars are made up for this demo.">
        <AddAthleteDialog />
      </PageHeader>
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        }
      >
        <Roster />
      </Suspense>
    </>
  );
}

async function Roster() {
  const data = await getDataset();
  const items: RosterItem[] = data.athletes.map((a) => {
    const p = buildAthleteProfile(data, a.id)!;
    return {
      id: a.id,
      name: a.name,
      position: a.position,
      classYear: a.classYear,
      avatarSeed: a.avatarSeed,
      results: p.totalResults,
      lastTested: p.lastTested,
      score: average(p.summaries.filter((s) => s.test.slug !== "bw").map((s) => s.latestScore)),
    };
  });
  return <RosterGrid athletes={items} />;
}

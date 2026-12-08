import { Suspense } from "react";
import { AddAthleteDialog } from "@/components/add-athlete-dialog";
import { PageHeader } from "@/components/page-header";
import { RosterGrid, type RosterItem } from "@/components/roster-grid";
import { SeasonPicker } from "@/components/season-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { buildAthleteProfile } from "@/lib/analytics";
import { getDataset, getRosterEntries } from "@/lib/data";
import { average } from "@/lib/scoring";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const DESCRIPTION = "Names, photos and results are made up for this demo.";

export default function AthletesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Athletes" description={DESCRIPTION} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        </>
      }
    >
      <Roster searchParams={searchParams} />
    </Suspense>
  );
}

async function Roster({ searchParams }: { searchParams: SearchParams }) {
  const [params, data, entries] = await Promise.all([searchParams, getDataset(), getRosterEntries()]);

  const counts = new Map<number, number>();
  for (const e of entries) counts.set(e.season, (counts.get(e.season) ?? 0) + 1);
  const seasons = [...counts].sort((a, b) => b[0] - a[0]).map(([season, count]) => ({ season, count }));

  // The chosen season, else this year's roster, else the latest. With no rosters at all, show everyone.
  const raw = Number(Array.isArray(params.season) ? params.season[0] : params.season);
  const thisYear = new Date().getFullYear();
  const season =
    seasons.find((s) => s.season === raw)?.season ??
    seasons.find((s) => s.season === thisYear)?.season ??
    seasons[0]?.season ??
    null;
  const classFor = new Map(entries.filter((e) => e.season === season).map((e) => [e.athleteId, e.classYear]));
  const onRoster = season === null ? data.athletes : data.athletes.filter((a) => classFor.has(a.id));

  const rostersByAthlete = new Map<number, { season: number; classYear: string | null }[]>();
  for (const e of entries)
    rostersByAthlete.set(e.athleteId, [...(rostersByAthlete.get(e.athleteId) ?? []), { season: e.season, classYear: e.classYear }]);
  // Seasons to offer when editing: every existing season plus the next one.
  const latest = seasons[0]?.season ?? new Date().getFullYear() - 1;
  const editSeasons = [{ season: latest + 1, isNew: true }, ...seasons.map((s) => ({ season: s.season, isNew: false }))];

  const items: RosterItem[] = onRoster.map((a) => {
    const p = buildAthleteProfile(data, a.id)!;
    return {
      id: a.id,
      name: a.name,
      position: a.position,
      classYear: season === null ? a.classYear : (classFor.get(a.id) ?? null),
      avatarSeed: a.avatarSeed,
      results: p.totalResults,
      lastTested: p.lastTested,
      score: average(p.summaries.filter((s) => s.test.slug !== "bw").map((s) => s.latestScore)),
      rosters: rostersByAthlete.get(a.id) ?? [],
    };
  });

  return (
    <>
      <PageHeader title="Athletes" description={DESCRIPTION}>
        {season !== null && <SeasonPicker seasons={seasons} value={season} />}
        <AddAthleteDialog season={season ?? undefined} />
      </PageHeader>
      <RosterGrid key={season ?? "all"} athletes={items} seasons={editSeasons} />
    </>
  );
}

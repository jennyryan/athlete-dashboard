import { Suspense } from "react";
import { AddAthleteDialog } from "@/components/add-athlete-dialog";
import { EntryTabs } from "@/components/entry/entry-tabs";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getDataset } from "@/lib/data";

export default function EntryPage() {
  return (
    <>
      <PageHeader title="Enter data" description="Log a testing day by hand, or import a spreadsheet.">
        <AddAthleteDialog variant="outline" />
      </PageHeader>
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Entry />
      </Suspense>
    </>
  );
}

async function Entry() {
  const data = await getDataset();
  return (
    <EntryTabs
      tests={data.tests}
      athletes={data.athletes.map(({ id, name, position, avatarSeed }) => ({ id, name, position, avatarSeed }))}
      results={data.results}
    />
  );
}

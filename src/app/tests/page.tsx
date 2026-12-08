import { Suspense } from "react";
import { AddTestDialog } from "@/components/add-test-dialog";
import { PageHeader } from "@/components/page-header";
import { TestsEditor } from "@/components/tests-editor";
import { Skeleton } from "@/components/ui/skeleton";
import { getDataset } from "@/lib/data";

export default function TestsPage() {
  return (
    <>
      <PageHeader
        title="Tests"
        description="Every score is where a result sits between the value that scores 0 and the value that scores 100. Results outside the range are capped."
      >
        <AddTestDialog />
      </PageHeader>
      <Suspense fallback={<Skeleton className="h-[600px] rounded-xl" />}>
        <Tests />
      </Suspense>
    </>
  );
}

async function Tests() {
  const data = await getDataset();
  const rows = data.tests.map((t) => {
    const vals = data.results.filter((r) => r.testId === t.id && r.value !== null).map((r) => r.value as number);
    return {
      ...t,
      count: vals.length,
      observedLow: vals.length ? Math.min(...vals) : null,
      observedHigh: vals.length ? Math.max(...vals) : null,
    };
  });
  return <TestsEditor tests={rows} />;
}

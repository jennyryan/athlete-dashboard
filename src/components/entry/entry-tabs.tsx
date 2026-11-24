"use client";

import { ClipboardPen, FileUp } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TestInfo } from "@/lib/analytics";
import type { ResultRow } from "@/lib/data";
import { FileImport } from "./file-import";
import { TestingDayGrid } from "./testing-day-grid";

export function EntryTabs({
  tests,
  athletes,
  results,
}: {
  tests: TestInfo[];
  athletes: { id: number; name: string; position: string; avatarSeed: string }[];
  results: ResultRow[];
}) {
  return (
    <Tabs defaultValue="grid" className="gap-4">
      <TabsList>
        <TabsTrigger value="grid">
          <ClipboardPen /> Testing day
        </TabsTrigger>
        <TabsTrigger value="import">
          <FileUp /> Import file
        </TabsTrigger>
      </TabsList>
      <TabsContent value="grid">
        <TestingDayGrid tests={tests} athletes={athletes} results={results} />
      </TabsContent>
      <TabsContent value="import">
        <FileImport tests={tests} athletes={athletes} />
      </TabsContent>
    </Tabs>
  );
}

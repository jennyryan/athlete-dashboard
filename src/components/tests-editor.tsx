"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateTest } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { TestInfo } from "@/lib/analytics";
import { formatValue } from "@/lib/scoring";

type Row = TestInfo & { observedLow: number | null; observedHigh: number | null; count: number };

export function TestsEditor({ tests }: { tests: Row[] }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Test</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Lower is better</TableHead>
            <TableHead>Score range (0 → 100)</TableHead>
            <TableHead>Data seen</TableHead>
            <TableHead className="pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {tests.map((t) => (
            <TestRow key={t.id} test={t} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function TestRow({ test }: { test: Row }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(test.name);
  const [unit, setUnit] = useState(test.unit);
  const [lower, setLower] = useState(test.lowerIsBetter);
  const [low, setLow] = useState(String(test.rangeLow));
  const [high, setHigh] = useState(String(test.rangeHigh));

  const dirty =
    name !== test.name ||
    unit !== test.unit ||
    lower !== test.lowerIsBetter ||
    Number(low) !== test.rangeLow ||
    Number(high) !== test.rangeHigh;

  function save() {
    start(async () => {
      const res = await updateTest({
        id: test.id,
        name,
        unit,
        lowerIsBetter: lower,
        rangeLow: Number(low),
        rangeHigh: Number(high),
      });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(`Updated ${name}`);
        router.refresh();
      }
    });
  }

  return (
    <TableRow>
      <TableCell className="pl-4">
        <div className="flex min-w-52 flex-col items-start gap-1">
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8" aria-label="Test name" />
          <Badge variant="outline" className="text-[10px]">
            {test.category}
          </Badge>
        </div>
      </TableCell>
      <TableCell>
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} className="h-8 w-20" aria-label="Unit" />
      </TableCell>
      <TableCell>
        <Switch checked={lower} onCheckedChange={setLower} aria-label="Lower is better" />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Input
            value={lower ? high : low}
            onChange={(e) => (lower ? setHigh : setLow)(e.target.value)}
            inputMode="decimal"
            className="h-8 w-20 tabular"
            aria-label="Value that scores 0"
          />
          →
          <Input
            value={lower ? low : high}
            onChange={(e) => (lower ? setLow : setHigh)(e.target.value)}
            inputMode="decimal"
            className="h-8 w-20 tabular"
            aria-label="Value that scores 100"
          />
        </div>
      </TableCell>
      <TableCell className="text-xs text-muted-foreground tabular">
        {test.count ? (
          <>
            {formatValue(test.observedLow, test)} – {formatValue(test.observedHigh, test)}
            <div>{test.count} results</div>
          </>
        ) : (
          "No results"
        )}
      </TableCell>
      <TableCell className="pr-4 text-right">
        <Button size="sm" variant={dirty ? "default" : "ghost"} disabled={!dirty || pending} onClick={save}>
          <Check /> {pending ? "Saving" : "Save"}
        </Button>
      </TableCell>
    </TableRow>
  );
}

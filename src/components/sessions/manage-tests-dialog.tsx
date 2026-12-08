"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addSessionTests, createTest, removeSessionTest, updateTest } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TestInfo } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const CATEGORIES = ["Strength", "Power", "Speed", "Body"];

/** The 0- and 100-point results from a test's stored range. */
const ends = (t: TestInfo) =>
  t.lowerIsBetter ? { zero: t.rangeHigh, hundred: t.rangeLow } : { zero: t.rangeLow, hundred: t.rangeHigh };

export function ManageTestsDialog({
  sessionId,
  sessionTests,
  allTests,
  doneByTest,
  athleteCount,
  trigger,
}: {
  sessionId: number;
  sessionTests: TestInfo[];
  allTests: TestInfo[];
  /** Results entered in this session, per test id. */
  doneByTest: Record<number, number>;
  athleteCount: number;
  /** The element that opens the dialog (the summary card). */
  trigger: React.ReactElement;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const inSession = new Set(sessionTests.map((t) => t.id));
  const available = allTests.filter((t) => !inSession.has(t.id));

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error ?? "Something went wrong");
        return;
      }
      toast.success(success);
      after?.();
      router.refresh();
    });
  }

  return (
    <Dialog
      onOpenChange={(o) => {
        if (!o) {
          setEditing(null);
          setCreating(false);
        }
      }}
    >
      <DialogTrigger render={trigger} nativeButton={false} />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Session Tests</DialogTitle>
          <DialogDescription>
            Removing a test from the session keeps its results; add it back and they reappear.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label>In This Session</Label>
          <div className="max-h-72 overflow-y-auto rounded-lg ring-1 ring-foreground/10">
            {sessionTests.map((t) =>
              editing === t.id ? (
                <TestEditor
                  key={t.id}
                  test={t}
                  pending={pending}
                  onCancel={() => setEditing(null)}
                  onSave={(v) =>
                    run(
                      () =>
                        updateTest({
                          id: t.id,
                          name: v.name,
                          unit: v.unit,
                          lowerIsBetter: v.hundred < v.zero,
                          rangeLow: Math.min(v.zero, v.hundred),
                          rangeHigh: Math.max(v.zero, v.hundred),
                        }),
                      `Updated ${v.name}`,
                      () => setEditing(null),
                    )
                  }
                />
              ) : (
                <div key={t.id} className="flex items-center gap-2 border-b px-3 py-2 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {t.name} <span className="text-xs font-normal text-muted-foreground">{t.unit}</span>
                    </div>
                    <div className="text-xs text-muted-foreground tabular">
                      {doneByTest[t.id] ?? 0}/{athleteCount} done · scores {ends(t).zero} → {ends(t).hundred}
                    </div>
                  </div>
                  <Badge variant="outline" className="hidden sm:inline-flex">
                    {t.category}
                  </Badge>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(t.id)} disabled={pending}>
                    Edit
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove ${t.name} from this session`}
                    disabled={pending || sessionTests.length <= 1}
                    title={sessionTests.length <= 1 ? "A session needs at least one test" : undefined}
                    onClick={() => run(() => removeSessionTest(sessionId, t.id), `Removed ${t.name}`)}
                  >
                    <X />
                  </Button>
                </div>
              ),
            )}
          </div>
        </div>

        <div className="grid gap-2">
          <Label>Add a Test</Label>
          {available.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {available.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => addSessionTests(sessionId, [t.id]), `Added ${t.name}`)}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground disabled:opacity-50"
                >
                  <Plus className="size-3" /> {t.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Every test is already in this session.</p>
          )}
          {creating ? (
            <NewTestForm
              pending={pending}
              onCancel={() => setCreating(false)}
              onCreate={(v) =>
                run(
                  async () => {
                    const res = await createTest(v);
                    if (!res.ok) return res;
                    return addSessionTests(sessionId, [res.test.id]);
                  },
                  `Created ${v.name}`,
                  () => setCreating(false),
                )
              }
            />
          ) : (
            <Button variant="outline" size="sm" className="w-fit" onClick={() => setCreating(true)} disabled={pending}>
              <Plus /> New Test
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TestEditor({
  test,
  pending,
  onSave,
  onCancel,
}: {
  test: TestInfo;
  pending: boolean;
  onSave: (v: { name: string; unit: string; zero: number; hundred: number }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(test.name);
  const [unit, setUnit] = useState(test.unit);
  const [zero, setZero] = useState(String(ends(test).zero));
  const [hundred, setHundred] = useState(String(ends(test).hundred));
  const valid = name.trim() && unit.trim() && zero.trim() && hundred.trim() && Number(zero) !== Number(hundred);

  return (
    <form
      className="grid gap-2 border-b bg-muted/40 px-3 py-3 last:border-b-0"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ name, unit, zero: Number(zero), hundred: Number(hundred) });
      }}
    >
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Test name" autoFocus />
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unit" />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Scores 0 at
        <Input value={zero} onChange={(e) => setZero(e.target.value)} inputMode="decimal" className="h-7 w-20 tabular" aria-label="Result that scores 0" />
        and 100 at
        <Input value={hundred} onChange={(e) => setHundred(e.target.value)} inputMode="decimal" className="h-7 w-20 tabular" aria-label="Result that scores 100" />
        <div className="ml-auto flex gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={pending || !valid}>
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}

function NewTestForm({
  pending,
  onCreate,
  onCancel,
}: {
  pending: boolean;
  onCreate: (v: { name: string; unit: string; category: string; scoreZero: number; scoreHundred: number }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [category, setCategory] = useState("Strength");
  const [zero, setZero] = useState("");
  const [hundred, setHundred] = useState("");
  const valid = name.trim() && unit.trim() && zero.trim() && hundred.trim() && Number(zero) !== Number(hundred);

  return (
    <form
      className="grid gap-2 rounded-lg bg-muted/40 p-3 ring-1 ring-foreground/10"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onCreate({ name, unit, category, scoreZero: Number(zero), scoreHundred: Number(hundred) });
      }}
    >
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Test name" aria-label="Test name" autoFocus />
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit" aria-label="Unit" />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Category">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
              category === c ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Scores 0 at
        <Input value={zero} onChange={(e) => setZero(e.target.value)} inputMode="decimal" className="h-7 w-20 tabular" aria-label="Result that scores 0" />
        and 100 at
        <Input value={hundred} onChange={(e) => setHundred(e.target.value)} inputMode="decimal" className="h-7 w-20 tabular" aria-label="Result that scores 100" />
        <div className="ml-auto flex gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={pending || !valid}>
            Create and Add
          </Button>
        </div>
      </div>
    </form>
  );
}

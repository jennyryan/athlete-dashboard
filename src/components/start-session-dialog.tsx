"use client";

import { format } from "date-fns";
import { Check, Minus, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createTestingSession, getSessionOptions } from "@/app/actions";
import { confirmDiscard } from "@/components/sessions/unsaved";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type TestOption = Awaited<ReturnType<typeof getSessionOptions>>["tests"][number];

const today = () => format(new Date(), "yyyy-MM-dd");

/** Starts a session with a name, dates and tests. Athletes are added on the session page. */
export function StartSessionDialog({
  className,
  label = "Start New Session",
}: {
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [testOptions, setTestOptions] = useState<TestOption[]>([]);
  const [name, setName] = useState("");
  // Filled in when the dialog opens, so prerendering never bakes in a date.
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [testIds, setTestIds] = useState<Set<number>>(new Set());

  function onOpenChange(next: boolean) {
    // Starting a session leaves this page, which would drop unsaved results in the grid.
    if (next && !confirmDiscard()) return;
    setOpen(next);
    setError(null);
    if (!next) return;
    setName("");
    setStartDate(today());
    setEndDate(today());
    // Load fresh each time, so tests added elsewhere show up.
    getSessionOptions().then((o) => {
      setTestOptions(o.tests);
      setTestIds(new Set()); // nothing ticked to start
    });
  }

  const allOn = testOptions.length > 0 && testIds.size === testOptions.length;
  const someOn = testIds.size > 0 && !allOn;

  function toggleTest(id: number) {
    setTestIds((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function changeStart(d: string) {
    setStartDate(d);
    if (d && d > endDate) setEndDate(d);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    start(async () => {
      const res = await createTestingSession({
        name,
        startDate,
        endDate,
        testIds: [...testIds],
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`Started ${res.session.name}`);
      setOpen(false);
      router.push(`/entry?session=${res.session.id}`);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button className={className} />}>
        <Play />
        {label}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <form onSubmit={submit} onChange={() => error && setError(null)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>You&apos;ll add athletes on the session page next.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="session-name">Session Name</Label>
            <Input
              id="session-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Winter Testing"
              maxLength={80}
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="session-start">Start Date</Label>
              <Input id="session-start" type="date" value={startDate} onChange={(e) => changeStart(e.target.value)} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="session-end">End Date</Label>
              <Input
                id="session-end"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-2">
            <div className="flex items-baseline justify-between">
              <Label>Tests</Label>
              <span className="text-xs text-muted-foreground tabular">
                {testIds.size} of {testOptions.length} selected
              </span>
            </div>
            <div className="overflow-hidden rounded-lg ring-1 ring-foreground/10" role="group" aria-label="Tests">
              <div className="grid grid-cols-[1.75rem_1fr] items-center border-b bg-muted/40 px-2.5 py-1.5 text-xs font-medium text-muted-foreground">
                <CheckBox
                  checked={allOn}
                  mixed={someOn}
                  label="Select all tests"
                  onClick={() => setTestIds(allOn ? new Set() : new Set(testOptions.map((t) => t.id)))}
                />
                <span>Test</span>
              </div>
              {testOptions.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">Loading tests…</p>
              ) : (
                testOptions.map((t) => {
                  const on = testIds.has(t.id);
                  return (
                    <div
                      key={t.id}
                      onClick={() => toggleTest(t.id)}
                      className={cn(
                        "grid cursor-pointer grid-cols-[1.75rem_1fr] items-center border-b px-2.5 py-1 text-sm last:border-b-0 hover:bg-muted/60",
                        on && "bg-primary/10",
                      )}
                    >
                      <CheckBox checked={on} label={t.name} onClick={() => toggleTest(t.id)} />
                      <span className="truncate">{t.name}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending || testIds.size === 0}>
              <Play /> {pending ? "Starting…" : "Start Session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CheckBox({
  checked,
  mixed = false,
  label,
  onClick,
}: {
  checked: boolean;
  mixed?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation(); // the row handles clicks too
        onClick();
      }}
      className={cn(
        "grid size-4 place-items-center rounded-sm border outline-none focus-visible:ring-2 focus-visible:ring-ring",
        checked || mixed ? "border-primary bg-primary text-primary-foreground" : "border-input",
      )}
    >
      {checked ? <Check className="size-3" /> : mixed ? <Minus className="size-3" /> : null}
    </button>
  );
}

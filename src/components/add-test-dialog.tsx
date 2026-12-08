"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createTest } from "@/app/actions";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CATEGORIES = ["Strength", "Power", "Speed", "Body"].map((c) => ({ value: c, label: c }));

export function AddTestDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState("Strength");
  const [zero, setZero] = useState("");
  const [hundred, setHundred] = useState("");

  const z = Number(zero);
  const h = Number(hundred);
  const bothSet = zero.trim() !== "" && hundred.trim() !== "" && Number.isFinite(z) && Number.isFinite(h);
  const direction = !bothSet || z === h ? null : h < z ? "Lower is better, like a timed sprint." : "Higher is better.";

  function reset() {
    setError(null);
    setCategory("Strength");
    setZero("");
    setHundred("");
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => {
      const res = await createTest({
        name: String(f.get("testName") ?? ""),
        unit: String(f.get("unit") ?? ""),
        category,
        scoreZero: zero.trim() === "" ? NaN : z,
        scoreHundred: hundred.trim() === "" ? NaN : h,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`Added ${res.test.name}`);
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger render={<Button />}>
        <Plus /> Add Test
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit} onChange={() => error && setError(null)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add Test</DialogTitle>
            <DialogDescription>
              It shows up in data entry, imports, leaderboards and athlete profiles once it has results.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="testName">Name</Label>
            <Input id="testName" name="testName" required autoFocus maxLength={60} placeholder="Pro Agility" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="unit">Unit</Label>
              <Input id="unit" name="unit" required maxLength={12} placeholder="s" />
            </div>
            <div className="grid gap-2">
              <Label>Category</Label>
              <Select items={CATEGORIES} value={category} onValueChange={(v) => setCategory(v as string)}>
                <SelectTrigger className="w-full" aria-label="Category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="scoreZero">Result That Scores 0</Label>
                <Input
                  id="scoreZero"
                  value={zero}
                  onChange={(e) => setZero(e.target.value)}
                  inputMode="decimal"
                  required
                  placeholder="5.2"
                  className="tabular"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="scoreHundred">Result That Scores 100</Label>
                <Input
                  id="scoreHundred"
                  value={hundred}
                  onChange={(e) => setHundred(e.target.value)}
                  inputMode="decimal"
                  required
                  placeholder="4.1"
                  className="tabular"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {direction ?? "Results in between score proportionally; anything outside is capped."}
            </p>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add Test"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createAthlete } from "@/app/actions";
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

export function AddAthleteDialog({
  variant = "default",
  season,
}: {
  variant?: "default" | "outline";
  /** Add them to this season's roster too. */
  season?: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => {
      const res = await createAthlete({
        name: String(f.get("name") ?? ""),
        position: String(f.get("position") ?? ""),
        classYear: String(f.get("classYear") ?? "") || null,
        season,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`Added ${res.athlete.name}`);
      setOpen(false);
      setError(null);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={variant} />}>
        <UserPlus /> Add Athlete
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add Athlete</DialogTitle>
            <DialogDescription>
              {season ? `They join the ${season} roster` : "They join the roster"} and get an illustrated avatar
              automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required autoFocus maxLength={80} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="position">Position</Label>
              <Input id="position" name="position" required placeholder="WR" maxLength={6} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="classYear">Class</Label>
              <Input id="classYear" name="classYear" placeholder="R-Sophomore" />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add Athlete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

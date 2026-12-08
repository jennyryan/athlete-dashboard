import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";
import headshots from "@/lib/headshots.json";
import { cn } from "@/lib/utils";

const BACKGROUNDS = ["dbe8fb", "fde3d6", "d4f2e6", "fbeccc", "f9dfe9", "e3defa"];
const cacheByseed = new Map<string, string>();

/** AI-generated headshots from Generated Photos, by avatar seed (see scripts/assign-headshots.ts). */
const HEADSHOTS: Record<string, { url: string } | undefined> = headshots;

/** Made-up illustrated portraits, generated from a per-athlete seed. */
export function avatarUri(seed: string) {
  let uri = cacheByseed.get(seed);
  if (!uri) {
    uri = createAvatar(notionists, { seed, backgroundColor: BACKGROUNDS }).toDataUri();
    cacheByseed.set(seed, uri);
  }
  return uri;
}

/** Whether this athlete is shown with an AI-generated headshot. */
export function hasHeadshot(seed: string) {
  return !!HEADSHOTS[seed];
}

/** An AI-generated headshot when there is one for this seed, otherwise an illustrated avatar. */
export function AthleteAvatar({
  seed,
  name,
  className,
}: {
  seed: string;
  name: string;
  className?: string;
}) {
  const photo = HEADSHOTS[seed];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo ? photo.url : avatarUri(seed)}
      alt={photo ? `AI-generated face shown for ${name}` : `Illustrated avatar for ${name}`}
      loading="lazy"
      className={cn("size-10 shrink-0 rounded-full bg-muted object-cover", className)}
    />
  );
}

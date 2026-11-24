import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";
import { cn } from "@/lib/utils";

const BACKGROUNDS = ["dbe8fb", "fde3d6", "d4f2e6", "fbeccc", "f9dfe9", "e3defa"];
const cacheByseed = new Map<string, string>();

/** Made-up illustrated portraits, generated from a per-athlete seed. */
export function avatarUri(seed: string) {
  let uri = cacheByseed.get(seed);
  if (!uri) {
    uri = createAvatar(notionists, { seed, backgroundColor: BACKGROUNDS }).toDataUri();
    cacheByseed.set(seed, uri);
  }
  return uri;
}

export function AthleteAvatar({
  seed,
  name,
  className,
}: {
  seed: string;
  name: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarUri(seed)}
      alt={`Illustrated avatar for ${name}`}
      className={cn("size-10 shrink-0 rounded-full bg-muted object-cover", className)}
    />
  );
}

/**
 * Gives the seeded athletes AI-generated headshots from Generated Photos
 * (https://generated.photos/faces), faces of people who don't exist. macOS only:
 * it resizes with the built-in `sips`.
 *
 *   1. On generated.photos/faces, filter for young-adult men, then download faces
 *      (JPG, PNG or WebP) into .headshot-candidates/
 *   2. Optionally list the ones to use, one filename per line, in
 *      .headshot-candidates/picks.txt; otherwise every image there is used, by name
 *   3. npm run seed:headshots
 *
 * Use square faces (Generated Photos downloads are). Each is saved as
 * public/headshots/<avatarSeed>.jpg, at most 320 px and never enlarged, and listed in
 * src/lib/headshots.json, in seed order. Athletes without a face, including anyone
 * added in the app, keep the illustrated avatar. Rerun after `npm run seed:roster`,
 * since new seed data has new avatar seeds.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { SeedFile } from "../src/lib/seed-types";

const FOLDER = ".headshot-candidates";
const SIZE = 320;
const IMAGE = /\.(jpe?g|png|webp)$/i;

/** The image's longest side, in pixels. */
function longestSide(path: string) {
  const out = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", path], { encoding: "utf8" });
  return Math.max(...[...out.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1])));
}

/** Checks the file's first bytes, since these come from the internet. */
function isImage(path: string) {
  const b = readFileSync(path).subarray(0, 12);
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.subarray(0, 4).toString("latin1") === "\x89PNG";
  const webp = b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP";
  return jpeg || png || webp;
}

function main() {
  if (!existsSync(FOLDER)) throw new Error(`Download faces into ${FOLDER}/ first.`);
  const picksFile = `${FOLDER}/picks.txt`;
  const picks = existsSync(picksFile)
    ? readFileSync(picksFile, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    : readdirSync(FOLDER).filter((f) => IMAGE.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!picks.length) throw new Error(`No images found in ${FOLDER}/.`);
  if (new Set(picks).size !== picks.length) throw new Error("picks.txt lists a face more than once");
  const bad = picks.filter((f) => !existsSync(`${FOLDER}/${f}`) || !IMAGE.test(f) || !isImage(`${FOLDER}/${f}`));
  if (bad.length) throw new Error(`Missing or not a JPG/PNG/WebP image: ${bad.join(", ")}`);

  const seed: SeedFile = JSON.parse(readFileSync("data/seed.json", "utf8"));
  if (picks.length < seed.athletes.length)
    console.warn(`${picks.length} faces for ${seed.athletes.length} athletes; the rest keep illustrated avatars.`);

  rmSync("public/headshots", { recursive: true, force: true });
  mkdirSync("public/headshots", { recursive: true });
  const headshots: Record<string, { url: string }> = {};
  seed.athletes.slice(0, picks.length).forEach((a, i) => {
    const src = `${FOLDER}/${picks[i]}`;
    const size = Math.min(SIZE, longestSide(src));
    execFileSync(
      "sips",
      ["-s", "format", "jpeg", "-s", "formatOptions", "80", "-Z", String(size), src, "--out", `public/headshots/${a.avatarSeed}.jpg`],
      { stdio: "ignore" },
    );
    headshots[a.avatarSeed] = { url: `/headshots/${a.avatarSeed}.jpg` };
  });
  writeFileSync("src/lib/headshots.json", JSON.stringify(headshots, null, 1) + "\n");
  console.log(`Assigned ${Object.keys(headshots).length} headshots (public/headshots, src/lib/headshots.json).`);
}

main();

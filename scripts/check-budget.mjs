// Size budgets for the built site (gzip), so growth is caught in review instead of on a phone.
// Run after `pnpm build`:  node scripts/check-budget.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const dist = new URL("../dist/", import.meta.url);
if (!existsSync(dist)) throw new Error("Run pnpm build first.");
const KB = 1024;
const gz = (url) => gzipSync(readFileSync(url), { level: 9 }).length;
const list = (dir, ext) => (existsSync(new URL(dir, dist)) ? readdirSync(new URL(dir, dist)).filter((f) => f.endsWith(ext)) : []);

const limits = []; // [label, bytes, max]
let totalJs = 0;
for (const f of list("assets/", ".js")) {
  const size = gz(new URL(`assets/${f}`, dist));
  totalJs += size;
  // The 3D ice scene (Three.js) is one lazy chunk that loads only when a rink is on screen (intermission or ice preparation): it gets its own, larger limit.
  limits.push([`assets/${f}`, size, (f.startsWith("ice3d-") ? 165 : 135) * KB]);
}
// Total JS counts every lazy chunk (a visitor downloads only the views they open). Raised 300 -> 350 KB for Phase 5 (Game Center play-by-play, stats, momentum, intelligence, live-data engine); the per-file 135 KB limit is unchanged.
limits.push(["all JavaScript", totalJs, 532 * KB]); // raised 350 -> 520 KB for the lazy 3D ice scene (about 155 KB gzip), 524 for its nets and net crew (lazy, intermissions only), 528 for the arena boards, 532 for the Week grid and its JPG export
for (const f of list("assets/", ".css")) limits.push([`assets/${f}`, gz(new URL(`assets/${f}`, dist)), 38 * KB]); // 32 -> 36 KB: the scoreboard card face (home-colour card, metrics, pills) ships in the main stylesheet; 38 for the arena scoreboard on Home cards
// Fetched data: the season files grow all season, so they get the most room.
const dataFiles = (dir) => list(dir, ".json");
for (const f of dataFiles("data/seasons/")) limits.push([`data/seasons/${f}`, gz(new URL(`data/seasons/${f}`, dist)), 150 * KB]);
for (const f of dataFiles("data/imperialism/")) limits.push([`data/imperialism/${f}`, gz(new URL(`data/imperialism/${f}`, dist)), 200 * KB]);

let bad = 0;
for (const [label, size, max] of limits.sort((a, b) => b[1] - a[1])) {
  const over = size > max;
  if (over) bad++;
  console.log(`${over ? "OVER " : "ok   "} ${label.padEnd(44)} ${(size / KB).toFixed(1).padStart(7)} KB / ${(max / KB).toFixed(0)} KB`);
}
if (bad) {
  console.log(`::error title=Size budget::${bad} file(s) over budget. Raise the limit in scripts/check-budget.mjs only if the growth is intended.`);
  process.exit(1);
}

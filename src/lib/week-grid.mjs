// The league week grid: every team down the side, today and the six days after it across the top, and in each cell the game that team plays that day.
// Pure, so the grid and the tests share it. Dates are the NHL's own (Eastern) calendar days, "YYYY-MM-DD".
import { sideOf } from "./team-schedule.mjs";

export const WEEK_DAYS = 7;

/** `n` days after a "YYYY-MM-DD" day (calendar arithmetic at noon UTC, so a clock change never moves it). */
export function addDays(date, n) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Today and the six days after it. */
export const weekDays = (today) => Array.from({ length: WEEK_DAYS }, (_, i) => addDays(today, i));

/**
 * One row per team (in `teams` order): the team, and for each of the seven days the games it plays (usually none or one), each from the team's side
 * (opponent, home or away, status, result). Preseason is left out; a postponed or canceled game says so (`note`) instead of showing a time.
 */
export function weekGrid(games, teams, today) {
  const days = weekDays(today), first = days[0], last = days.at(-1);
  const byTeam = new Map(teams.map((t) => [t.id, days.map(() => [])]));
  for (const g of games) {
    if ((g.type !== 2 && g.type !== 3) || !g.date || g.date < first || g.date > last) continue;
    const k = days.indexOf(g.date);
    for (const id of [g.home, g.away]) {
      const row = byTeam.get(id);
      if (!row) continue;
      const side = sideOf(g, id);
      row[k].push({ ...side, note: g.scheduleState && g.scheduleState !== "OK" ? (g.scheduleState === "PPD" ? "PPD" : "OFF") : null });
    }
  }
  for (const row of byTeam.values()) for (const cell of row) cell.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id);
  return { days, rows: teams.map((team) => ({ team, cells: byTeam.get(team.id) })) };
}

/** Teams pinned to the top of the grid, in this order. */
export const PINNED_TEAMS = ["EDM", "CHI", "MIN"];

/** The pinned teams first (in `pins` order), then everyone else by code. */
export function orderTeams(teams, pins = PINNED_TEAMS) {
  const rank = (id) => { const k = pins.indexOf(id); return k < 0 ? pins.length : k; };
  return [...teams].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
}

const ORD = ["", "1st", "2nd", "3rd"];
/** Where a live game is: "2nd", "OT", "2OT", "SO", and "2nd INT" between periods. */
export function periodTag(g) {
  const n = g.period;
  if (typeof n !== "number" || n < 1) return "";
  const t = g.periodType;
  const base = t === "SO" ? "SO" : t === "OT" || n > 3 ? (n <= 4 ? "OT" : `${n - 3}OT`) : ORD[n];
  return g.intermission ? `${base} INT` : base;
}

/**
 * What a cell says about a game, as two short lines: the matchup ("vs BOS" / "@ NYR") and the status (the time, "LIVE" with period and score, or the result).
 * `time` formats a start time, so the caller picks the viewer's time zone.
 */
export function chipText(i, time) {
  const matchup = `${i.home ? "vs" : "@"} ${i.opp}`;
  if (i.note) return { matchup, status: i.note, live: false };
  if (i.status === "live") return { matchup, status: [`${i.us ?? 0}–${i.them ?? 0}`, periodTag(i.game)].filter(Boolean).join(" · "), clock: !i.game.intermission && i.game.clock ? i.game.clock : "", live: true };
  if (i.status === "final") return { matchup, status: `${i.result ?? ""} ${i.us}–${i.them}${i.ot ? ` ${i.ot}` : ""}`.trim(), live: false };
  return { matchup, status: time(i.start), live: false };
}

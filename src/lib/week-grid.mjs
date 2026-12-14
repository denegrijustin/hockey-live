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

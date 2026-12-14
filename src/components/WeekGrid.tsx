import { useMemo, useState } from "react";
import type { Game, Team } from "../types";
import { PINNED_TEAMS, chipText, orderTeams, weekGrid } from "../lib/week-grid.mjs";
import { fmtTime } from "../lib/dates.mjs";
import { kitFor } from "../lib/kits";
import { useEtToday } from "../hooks/useEtToday";
import { TeamLogo } from "./TeamLogo";
import { FavoriteMark } from "./FavoriteStar";
import "../week-grid.css";

type Cell = { id: number; game: Game; opp: string; home: boolean; status: "final" | "live" | "upcoming"; result: "W" | "L" | "OTL" | null; us: number | null; them: number | null; ot: string | null; start: string; note: string | null };
type Grid = { days: string[]; rows: { team: Team; cells: Cell[][] }[] };
const dayHead = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  return { wd: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }), md: d.toLocaleDateString("en-US", { month: "numeric", day: "numeric", timeZone: "UTC" }), long: d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }) };
};
const status = (i: Cell) => chipText(i as never, fmtTime).status;
const periodSay = (i: Cell) => { const t = chipText(i as never, fmtTime); const p = t.status.split(" · ")[1]; return p ? `, ${p}${t.clock ? ` ${t.clock} left` : ""}` : ""; };
const aria = (i: Cell, team: Team, opp: Team) => `${team.name}, ${i.home ? "home against" : "at"} ${opp.name}, ${i.note ? (i.note === "PPD" ? "postponed" : "off") : i.status === "upcoming" ? fmtTime(i.start) : i.status === "live" ? `live, ${i.us} to ${i.them}${periodSay(i)}` : `${i.result === "W" ? "won" : i.result === "OTL" ? "lost in overtime" : "lost"} ${i.us} to ${i.them}`}. Open Game Center`;

/**
 * The whole league for a week: every team down the side, today and the next six days across, the game each team plays in each cell (opponent, home or away, the time
 * or the result). A cell opens that game's Game Center. The team column and the day heads stay put while the grid scrolls on a narrow screen.
 */
export function WeekGrid({ games, teams, table, onOpen }: { games: Game[]; teams: Team[]; table?: Record<string, any>; onOpen: (g: Game) => void }) {
  const today = useEtToday();
  const sorted = useMemo(() => orderTeams(teams), [teams]);
  const [saving, setSaving] = useState<"" | "busy" | "done" | "error">("");
  const { days, rows } = useMemo(() => weekGrid(games, sorted, today) as Grid, [games, sorted, today]);
  const teamOf = (id: string) => teams.find((t) => t.id === id) ?? ({ id, name: id } as Team);
  const total = useMemo(() => new Set(rows.flatMap((r) => r.cells.flat().map((i) => i.id))).size, [rows]);
  const first = dayHead(days[0]), last = dayHead(days[6]);
  const save = async () => {
    setSaving("busy");
    try {
      const { weekGridImage, saveJpeg } = await import("../lib/week-grid-image");
      const blob = await weekGridImage({ days, rows, pinned: PINNED_TEAMS, time: fmtTime, title: `NHL schedule · ${first.wd} ${first.md} – ${last.wd} ${last.md}`, record: (id) => { const s = table?.[id]; return s ? `${s.w}-${s.l}-${s.ot}` : ""; } });
      const r = await saveJpeg(blob, `nhl-week-${days[0]}.jpg`);
      setSaving(r === "cancelled" ? "" : "done");
    } catch { setSaving("error"); }
  };
  return (
    <div className="wk" data-testid="week-grid">
      <div className="wk-bar">
        <p className="wk-sub">Today and the next six days ({first.wd} {first.md} to {last.wd} {last.md}) · {total} {total === 1 ? "game" : "games"} · tap a game for its Game Center · Edmonton, Chicago and Minnesota are pinned to the top</p>
        <button type="button" className="wk-save" onClick={save} disabled={saving === "busy"} data-testid="week-save">{saving === "busy" ? "Making image…" : "Save as JPG"}</button>
      </div>
      <p className="sr-only" role="status">{saving === "done" ? "Image saved" : saving === "error" ? "Could not make the image" : ""}</p>
      {saving === "error" && <p className="wk-err">Couldn't make the image. Try again.</p>}
      <div className="wk-scroll" tabIndex={0} role="region" aria-label="Week schedule, scrolls sideways on a narrow screen">
        <table className="wk-table">
          <caption className="sr-only">Every team's games for today and the next six days</caption>
          <thead>
            <tr>
              <th scope="col" className="wk-team-h">Team</th>
              <th scope="col" className="wk-rec-h">Record</th>
              {days.map((d, k) => { const h = dayHead(d); return <th key={d} scope="col" className={`wk-day${k === 0 ? " today" : ""}`} data-date={d}><span className="sr-only">{h.long}</span><span aria-hidden="true"><b>{k === 0 ? "Today" : h.wd}</b><small>{h.md}</small></span></th>; })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ team, cells }) => {
              const s = table?.[team.id];
              return (
                <tr key={team.id} data-team={team.id} className={PINNED_TEAMS.includes(team.id) ? "pinned" : undefined}>
                  <th scope="row" className="wk-team"><TeamLogo id={team.id} size={24} /><b title={team.name}>{team.id}</b><FavoriteMark id={team.id} sr /></th>
                  <td className="wk-rec">{s ? `${s.w}-${s.l}-${s.ot}` : "–"}</td>
                  {cells.map((cell, k) => (
                    <td key={days[k]} className={`wk-cell${k === 0 ? " today" : ""}`}>
                      {cell.length ? cell.map((i) => {
                        const opp = teamOf(i.opp), kit = kitFor(i.opp);
                        return (
                          <button key={i.id} type="button" className={`wk-chip ${i.status}${i.result ? ` r-${i.result}` : ""}${i.note ? " off" : ""}`} style={{ ["--wk-c" as never]: kit.jersey }} onClick={() => onOpen(i.game)} aria-label={aria(i, team, opp)}>
                            <TeamLogo id={i.opp} size={20} />
                            <span className="wk-t"><b><em>{i.home ? "vs" : "@"}</em> {i.opp}</b><small>{status(i)}</small></span>
                          </button>
                        );
                      }) : <span className="wk-none" aria-hidden="true">—</span>}
                      {!cell.length && <span className="sr-only">No game</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="wk-legend"><i className="W" /> Win <i className="OTL" /> Overtime loss <i className="L" /> Loss <i className="up" /> Upcoming <i className="live" /> Live · <b>vs</b> home · <b>@</b> away · times in your time zone</p>
    </div>
  );
}

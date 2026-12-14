import test from "node:test";
import assert from "node:assert/strict";
import { orderTeams, periodTag, chipText, addDays, weekDays, weekGrid } from "../src/lib/week-grid.mjs";

let id = 0;
const g = (date, home, away, state = "FUT", hs = null, as = null, o = {}) => ({ id: ++id, type: 2, date, start: `${date}T23:00:00Z`, state, home, away, homeScore: hs, awayScore: as, end: "REG", scheduleState: "OK", ...o });
const teams = [{ id: "BOS" }, { id: "EDM" }, { id: "TOR" }];

test("the week is today and the six days after it, across month and year ends and the clock change", () => {
  assert.deepEqual(weekDays("2026-12-14"), ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
  assert.deepEqual(weekDays("2026-12-29"), ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]);
  assert.equal(addDays("2027-03-13", 1), "2027-03-14");
  assert.equal(addDays("2026-10-31", 7), "2026-11-07");
});

test("each team's row has a cell per day, with the game from that team's side", () => {
  const games = [
    g("2026-12-14", "BOS", "EDM", "FINAL", 3, 2),
    g("2026-12-16", "TOR", "BOS"),
    g("2026-12-20", "EDM", "TOR", "LIVE", 1, 0),
    g("2026-12-21", "EDM", "BOS"),   // after the week
    g("2026-12-13", "EDM", "BOS"),   // before it
    g("2026-12-15", "EDM", "BOS", "FUT", null, null, { type: 1 }), // preseason
  ];
  const { days, rows } = weekGrid(games, teams, "2026-12-14");
  assert.equal(days.length, 7);
  const bos = rows.find((r) => r.team.id === "BOS").cells, edm = rows.find((r) => r.team.id === "EDM").cells, tor = rows.find((r) => r.team.id === "TOR").cells;
  assert.equal(bos.length, 7);
  assert.deepEqual(bos.map((c) => c.length), [1, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual([bos[0][0].opp, bos[0][0].home, bos[0][0].status, bos[0][0].result, bos[0][0].us, bos[0][0].them], ["EDM", true, "final", "W", 3, 2]);
  assert.deepEqual([bos[2][0].opp, bos[2][0].home, bos[2][0].status], ["TOR", false, "upcoming"]);
  assert.deepEqual([edm[0][0].opp, edm[0][0].home, edm[0][0].result], ["BOS", false, "L"]);
  assert.deepEqual([edm[6][0].opp, edm[6][0].status, tor[6][0].opp, tor[6][0].home], ["TOR", "live", "EDM", false]);
  assert.deepEqual(rows.map((r) => r.team.id), ["BOS", "EDM", "TOR"], "in the order given");
});

test("a postponed game is flagged, and two games on one day come out in play order", () => {
  const games = [g("2026-12-15", "BOS", "EDM", "FUT", null, null, { scheduleState: "PPD" }), g("2026-12-16", "BOS", "TOR", "FUT", null, null, { start: "2026-12-17T01:00:00Z" }), g("2026-12-16", "EDM", "BOS", "FUT", null, null, { start: "2026-12-16T18:00:00Z" })];
  const { rows } = weekGrid(games, teams, "2026-12-14");
  const bos = rows[0].cells;
  assert.equal(bos[1][0].note, "PPD");
  assert.deepEqual(bos[2].map((i) => i.opp), ["EDM", "TOR"]);
});

test("the grid is ordered with Edmonton, Chicago and Minnesota first, then everyone by code", () => {
  const t = ["ANA", "CHI", "EDM", "TOR", "MIN", "BOS"].map((id) => ({ id }));
  assert.deepEqual(orderTeams(t).map((x) => x.id), ["EDM", "CHI", "MIN", "ANA", "BOS", "TOR"]);
  assert.deepEqual(orderTeams(t, []).map((x) => x.id), ["ANA", "BOS", "CHI", "EDM", "MIN", "TOR"]);
});

test("a live game says the period with the score, and the clock once the period is on", () => {
  const live = (g) => ({ opp: "NYR", home: false, status: "live", us: 2, them: 1, note: null, start: "x", game: g });
  assert.equal(periodTag({ period: 2 }), "2nd");
  assert.equal(periodTag({ period: 4, periodType: "OT" }), "OT");
  assert.equal(periodTag({ period: 5, periodType: "OT" }), "2OT");
  assert.equal(periodTag({ period: 5, periodType: "SO" }), "SO");
  assert.equal(periodTag({ period: 1, intermission: true }), "1st INT");
  assert.equal(periodTag({}), "");
  assert.deepEqual(chipText(live({ period: 2, clock: "12:34" }), () => "7:00 PM"), { matchup: "@ NYR", status: "2–1 · 2nd", clock: "12:34", live: true });
  assert.equal(chipText(live({ period: 1, intermission: true, clock: "00:00" }), () => "").clock, "");
  assert.equal(chipText(live({}), () => "").status, "2–1");
});

test("upcoming and final games keep their time and result, a postponed one says so", () => {
  const base = { opp: "BOS", home: true, us: 4, them: 2, start: "s", game: {} };
  assert.equal(chipText({ ...base, status: "upcoming", note: null }, () => "7:00 PM").status, "7:00 PM");
  assert.equal(chipText({ ...base, status: "final", result: "W", ot: null, note: null }, () => "").status, "W 4–2");
  assert.equal(chipText({ ...base, status: "final", result: "OTL", us: 2, them: 3, ot: "OT", note: null }, () => "").status, "OTL 2–3 OT");
  assert.equal(chipText({ ...base, status: "upcoming", note: "PPD" }, () => "x").status, "PPD");
});

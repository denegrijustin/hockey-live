import { expect, test, type Page } from "@playwright/test";
import manifest from "../../public/data/manifest.json" with { type: "json" };
import { goTo } from "./nav";

const season = manifest.current;
const etDay = (o: number) => new Date(Date.now() + o * 86400000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const g = (id: number, o: number, home: string, away: string, over?: Partial<Record<string, unknown>>) => ({ id, season, type: 2, date: etDay(o), start: `${etDay(o)}T23:00:00Z`, state: "FUT", scheduleState: "OK", venue: "Test Arena", home, away, homeScore: null, awayScore: null, end: "", broadcasts: [], round: null, ...over });
// today: TOR host BOS; tomorrow: TOR at NYR; day 6: TOR host OTT; day 7 (outside the week): TOR host DET; yesterday: TOR beat MTL.
const games = [
  g(9801, 0, "TOR", "BOS"), g(9802, 1, "NYR", "TOR"), g(9803, 6, "TOR", "OTT"), g(9804, 7, "TOR", "DET"),
  g(9806, 0, "EDM", "CGY", { state: "LIVE", homeScore: 2, awayScore: 1, period: 2, periodType: "REG", clock: "12:34" }),
  g(9805, -1, "TOR", "MTL", { state: "FINAL", homeScore: 4, awayScore: 2, end: "REG" }),
];

async function open(page: Page) {
  const snapshot = { season, updatedAt: new Date().toISOString(), source: "fixture", games };
  await page.route("**/api/live", (route) => route.fulfill({ status: 503, body: "{}" }));
  await page.route(`**/api/season/${season}`, (route) => route.fulfill({ json: snapshot }));
  await page.route(`**/data/seasons/${season}.json`, (route) => route.fulfill({ json: snapshot }));
  await page.goto("/");
  await goTo(page, "Schedule");
  await page.getByRole("button", { name: "Week", exact: true }).click();
}

test("Week view: every team down the side, today and the next six days across, games in their day", async ({ page }) => {
  await open(page);
  const grid = page.getByTestId("week-grid");
  await expect(grid).toBeVisible();
  await expect(grid.locator("thead .wk-day")).toHaveCount(7);
  await expect(grid.locator("thead .wk-day").first()).toContainText("Today");
  await expect(grid.locator("thead .wk-day").first()).toHaveAttribute("data-date", etDay(0));
  await expect(grid.locator("thead .wk-day").last()).toHaveAttribute("data-date", etDay(6));
  expect(await grid.locator("tbody tr").count()).toBe(32);
  const tor = grid.locator('tr[data-team="TOR"] td.wk-cell');
  await expect(tor).toHaveCount(7);
  await expect(tor.nth(0)).toContainText("vs BOS");
  await expect(tor.nth(1)).toContainText("@ NYR");
  await expect(tor.nth(2)).toContainText("—");
  await expect(tor.nth(6)).toContainText("vs OTT");
  // yesterday's final and day 7 are outside the week
  await expect(grid.locator('tr[data-team="TOR"]')).not.toContainText("MTL");
  await expect(grid.locator('tr[data-team="TOR"]')).not.toContainText("DET");
  // the same game shows from both sides
  await expect(grid.locator('tr[data-team="BOS"] td.wk-cell').nth(0)).toContainText("@ TOR");
});

test("Week view: a game opens its Game Center, and the other views still work", async ({ page }) => {
  await open(page);
  await page.getByTestId("week-grid").locator('tr[data-team="TOR"] td.wk-cell').nth(0).getByRole("button").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.getByTestId("week-grid")).toHaveCount(0);
  await expect(page.getByLabel("Team", { exact: true })).toBeVisible();
});

test("Week view: the page does not scroll sideways, the grid does", async ({ page }) => {
  await open(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await expect(page.locator(".wk-scroll")).toBeVisible();
});

test("Week view: Edmonton, Chicago and Minnesota are pinned at the top, the rest follow by code", async ({ page }) => {
  await open(page);
  const teams = await page.getByTestId("week-grid").locator("tbody tr").evaluateAll((rs) => rs.map((r) => (r as HTMLElement).dataset.team));
  expect(teams.slice(0, 5)).toEqual(["EDM", "CHI", "MIN", "ANA", "BOS"]);
  expect(teams).toHaveLength(32);
});

test("Week view: a live game shows its period with the score, from both sides", async ({ page }) => {
  await open(page);
  const grid = page.getByTestId("week-grid");
  await expect(grid.locator('tr[data-team="EDM"] td.wk-cell').nth(0)).toContainText("2–1 · 2nd");
  await expect(grid.locator('tr[data-team="CGY"] td.wk-cell').nth(0)).toContainText("1–2 · 2nd");
  await expect(grid.locator('tr[data-team="EDM"] td.wk-cell').nth(0).getByRole("button")).toHaveAttribute("aria-label", /live, 2 to 1, 2nd 12:34 left/);
});

test("Week view: Save as JPG makes a picture of the whole week and downloads it on a computer", async ({ page }) => {
  await page.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = (q: string) => (q.includes("pointer: coarse") ? ({ ...mm("all"), matches: false, media: q } as MediaQueryList) : mm(q)); });
  await open(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("week-save").click()]);
  expect(dl.suggestedFilename()).toBe(`nhl-week-${etDay(0)}.jpg`);
  const path = await dl.path();
  const fs = await import("node:fs");
  const buf = fs.readFileSync(path!);
  expect(buf.subarray(0, 3).toString("hex")).toBe("ffd8ff"); // a JPEG
  expect(buf.length).toBeGreaterThan(40000);
});

test("Week view: on a phone Save as JPG hands the picture to the share sheet (Save Image)", async ({ page }) => {
  await page.addInitScript(() => {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q.includes("pointer: coarse") ? ({ ...mm("all"), matches: true, media: q } as MediaQueryList) : mm(q));
    (navigator as any).canShare = () => true;
    (navigator as any).share = async (d: { files: File[] }) => { (window as any).__shared = { name: d.files[0].name, type: d.files[0].type, size: d.files[0].size }; };
  });
  await open(page);
  await page.getByTestId("week-save").click();
  await expect.poll(() => page.evaluate(() => (window as any).__shared)).toMatchObject({ name: `nhl-week-${etDay(0)}.jpg`, type: "image/jpeg" });
});

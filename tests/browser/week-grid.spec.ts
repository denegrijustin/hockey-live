import { expect, test, type Page } from "@playwright/test";
import manifest from "../../public/data/manifest.json" with { type: "json" };
import { goTo } from "./nav";

const season = manifest.current;
const etDay = (o: number) => new Date(Date.now() + o * 86400000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const g = (id: number, o: number, home: string, away: string, over?: Partial<Record<string, unknown>>) => ({ id, season, type: 2, date: etDay(o), start: `${etDay(o)}T23:00:00Z`, state: "FUT", scheduleState: "OK", venue: "Test Arena", home, away, homeScore: null, awayScore: null, end: "", broadcasts: [], round: null, ...over });
// today: TOR host BOS; tomorrow: TOR at NYR; day 6: TOR host OTT; day 7 (outside the week): TOR host DET; yesterday: TOR beat MTL.
const games = [
  g(9801, 0, "TOR", "BOS"), g(9802, 1, "NYR", "TOR"), g(9803, 6, "TOR", "OTT"), g(9804, 7, "TOR", "DET"),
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

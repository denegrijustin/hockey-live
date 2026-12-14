import { chipText } from "./week-grid.mjs";
import { kitFor } from "./kits";
import { logoUrl } from "./logos";

type Item = { id: number; game: unknown; opp: string; home: boolean; status: string; result: string | null; us: number | null; them: number | null; ot: string | null; start: string; note: string | null };
export type ExportGrid = { days: string[]; rows: { team: { id: string }; cells: Item[][] }[]; pinned: string[]; record: (id: string) => string; time: (iso: string) => string; title: string };

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const loadLogo = (id: string) => new Promise<HTMLImageElement | null>((res) => {
  const img = new Image();
  const done = (v: HTMLImageElement | null) => { clearTimeout(t); res(v); };
  const t = setTimeout(() => done(null), 4000);
  img.onload = () => done(img); img.onerror = () => done(null);
  img.src = logoUrl(id);
});
const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const dayLabel = (d: string) => { const x = new Date(`${d}T12:00:00Z`); return { wd: x.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }).toUpperCase(), md: x.toLocaleDateString("en-US", { month: "numeric", day: "numeric", timeZone: "UTC" }) }; };

/** Draws the week grid as a picture (a JPEG blob): the whole league at once, not just what fits on the screen. */
export async function weekGridImage(g: ExportGrid, scale = 2): Promise<Blob> {
  const ids = [...new Set(g.rows.flatMap((r) => [r.team.id, ...r.cells.flat().map((i) => i.opp)]))];
  const logos = new Map<string, HTMLImageElement | null>(await Promise.all(ids.map(async (id) => [id, await loadLogo(id)] as const)));
  const PAD = 24, TEAM_W = 150, DAY_W = 150, HEAD_H = 92, TITLE_H = 96, CH = 46, GAP = 4;
  const W = PAD * 2 + TEAM_W + DAY_W * g.days.length;
  const heights = g.rows.map((r) => Math.max(1, ...r.cells.map((c) => c.length)) * (CH + GAP) + GAP + 6);
  const H = TITLE_H + HEAD_H + heights.reduce((a, b) => a + b, 0) + PAD + 28;
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const c = cv.getContext("2d");
  if (!c) throw new Error("no canvas");
  c.scale(scale, scale);
  c.fillStyle = "#0b1220"; c.fillRect(0, 0, W, H);
  c.textBaseline = "middle";
  c.fillStyle = "#ffffff"; c.font = `800 26px ${FONT}`; c.textAlign = "left"; c.fillText(g.title, PAD, PAD + 18);
  c.fillStyle = "#8fa0b8"; c.font = `600 14px ${FONT}`; c.fillText("Iceboard NHL · nhl.elskatemm.com", PAD, PAD + 46);
  const top = TITLE_H;
  c.fillStyle = "#121b2e"; c.fillRect(PAD, top, W - PAD * 2, HEAD_H);
  c.fillStyle = "#8fa0b8"; c.font = `800 14px ${FONT}`; c.textAlign = "left"; c.fillText("TEAM", PAD + 14, top + HEAD_H / 2);
  g.days.forEach((d, k) => {
    const x = PAD + TEAM_W + k * DAY_W, { wd, md } = dayLabel(d);
    c.textAlign = "center";
    c.fillStyle = k === 0 ? "#7fdec1" : "#dbe4f2"; c.font = `800 17px ${FONT}`; c.fillText(k === 0 ? "TODAY" : wd, x + DAY_W / 2, top + HEAD_H / 2 - 10);
    c.fillStyle = "#8fa0b8"; c.font = `600 14px ${FONT}`; c.fillText(md, x + DAY_W / 2, top + HEAD_H / 2 + 14);
    if (k === 0) { c.fillStyle = "#7fdec1"; c.fillRect(x + 8, top + HEAD_H - 4, DAY_W - 16, 4); }
  });
  let y = top + HEAD_H;
  g.rows.forEach((r, ri) => {
    const h = heights[ri], pinned = g.pinned.includes(r.team.id);
    c.fillStyle = ri % 2 ? "#0e1626" : "#101a2d"; c.fillRect(PAD, y, W - PAD * 2, h);
    if (pinned) { c.fillStyle = "#7fdec1"; c.fillRect(PAD, y, 5, h); }
    c.fillStyle = "#1c2940"; c.fillRect(PAD, y + h - 1, W - PAD * 2, 1);
    const mid = y + h / 2, lg = logos.get(r.team.id);
    if (lg) c.drawImage(lg, PAD + 16, mid - 17, 34, 34);
    c.textAlign = "left"; c.fillStyle = "#ffffff"; c.font = `800 20px ${FONT}`; c.fillText(r.team.id, PAD + 60, mid - 8);
    c.fillStyle = "#8fa0b8"; c.font = `600 13px ${FONT}`; c.fillText(g.record(r.team.id), PAD + 60, mid + 12);
    r.cells.forEach((cell, k) => {
      const x = PAD + TEAM_W + k * DAY_W;
      if (k === 0) { c.fillStyle = "#7fdec114"; c.fillRect(x, y, DAY_W, h); }
      if (!cell.length) { c.fillStyle = "#3a4a63"; c.font = `600 18px ${FONT}`; c.textAlign = "center"; c.fillText("—", x + DAY_W / 2, mid); return; }
      cell.forEach((i, n) => {
        const cy = y + GAP + 3 + n * (CH + GAP), cx = x + 6, cw = DAY_W - 12, t = chipText(i as never, g.time);
        const kit = kitFor(i.opp);
        rr(c, cx, cy, cw, CH, 9); c.fillStyle = kit.jersey; c.fill();
        rr(c, cx, cy, cw, CH, 9); c.fillStyle = "#050a14a6"; c.fill();
        c.fillStyle = kit.jersey; c.fillRect(cx, cy + 5, 4, CH - 10);
        if (i.status === "final" && i.result) { c.fillStyle = i.result === "W" ? "#2fbf6a" : i.result === "OTL" ? "#e0a030" : "#e0566e"; c.fillRect(cx + 6, cy + CH - 3, cw - 12, 3); }
        if (t.live) { rr(c, cx, cy, cw, CH, 9); c.strokeStyle = "#ff5a6a"; c.lineWidth = 2; c.stroke(); }
        const lo = logos.get(i.opp);
        rr(c, cx + 8, cy + 11, 24, 24, 6); c.fillStyle = "#ffffff"; c.fill();
        if (lo) c.drawImage(lo, cx + 9, cy + 12, 22, 22);
        c.textAlign = "left"; c.fillStyle = "#ffffff"; c.font = `800 15px ${FONT}`; c.fillText(t.matchup, cx + 40, cy + 15);
        c.fillStyle = t.live ? "#ffb3bb" : "#e6edf7"; c.font = `700 12px ${FONT}`;
        c.fillText(t.live && t.clock ? `${t.status} ${t.clock}` : t.status, cx + 40, cy + 33);
      });
    });
    y += h;
  });
  c.textAlign = "left"; c.fillStyle = "#8fa0b8"; c.font = `600 12px ${FONT}`;
  c.fillText("vs home · @ away · times shown in your time zone · green win, gold overtime loss, red loss, red outline live", PAD, y + 20);
  return await new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("no image"))), "image/jpeg", 0.92));
}

/** Gets the picture onto the device: the share sheet on a phone (it has "Save Image"), a download elsewhere. Resolves to what happened. */
export async function saveJpeg(blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], name, { type: "image/jpeg" });
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (coarse && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}

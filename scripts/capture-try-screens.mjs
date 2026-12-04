// Screenshots of the hosted demo for the landing page -> docs/images/*.jpg
// Serve docs/ under the Pages path first, e.g.
//   mkdir -p /tmp/pages && ln -sfn "$PWD/docs" /tmp/pages/sdp-teal && (cd /tmp/pages && python3 -m http.server 8040)
//   TRY_URL=http://127.0.0.1:8040/sdp-teal/try node scripts/capture-try-screens.mjs
// Uses Playwright; set PLAYWRIGHT_MODULE to its path if it is not installed in this project.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const TRY = (process.env.TRY_URL || "http://127.0.0.1:8040/sdp-teal/try").replace(/\/$/, "");
const OUT = path.join("docs", "images");
fs.mkdirSync(OUT, { recursive: true });

const ACTIVE = { hazeSetting: 7, hazeSentAt: "08:12", floodApprovedAt: "08:15" };
const SHOTS = [
  { file: "01-dashboard.jpg", path: "/dashboard/" },
  { file: "02-haze-plan.jpg", path: "/scenario/" },
  { file: "03-agent-review.jpg", path: "/review/" },
  { file: "04-hub-active.jpg", path: "/hub/?new=flood", campaigns: { insurance: ACTIVE } },
  { file: "05-architecture.jpg", path: "/under-the-hood/" },
  { file: "06-data-flow.jpg", path: "/under-the-hood/", scrollTo: "Watch the data flow", click: '[aria-label^="Step 6:"]' },
  { file: "07-pick-business.jpg", path: "/" },
  { file: "08-energy-dark.jpg", path: "/dashboard/", biz: "energy", dark: true },
];

const browser = await chromium.launch();
for (const s of SHOTS) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25, colorScheme: s.dark ? "dark" : "light" });
  await ctx.addInitScript(([biz, campaigns]) => {
    localStorage.setItem("teal-demo-v2", biz);
    localStorage.setItem("teal-try-campaigns-v1", JSON.stringify(campaigns));
  }, [s.biz || "insurance", s.campaigns || {}]);
  const page = await ctx.newPage();
  await page.goto(TRY + s.path, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "#hosted-demo-banner{display:none!important}" });
  if (s.dark) {
    const toggle = page.getByRole("button", { name: "Dark Mode" });
    if (await toggle.count()) await toggle.click();
  }
  if (s.scrollTo) {
    await page.getByText(s.scrollTo, { exact: false }).first().evaluate((el) => {
      const main = el.closest("main");
      const top = el.getBoundingClientRect().top + (main ? main.scrollTop : window.scrollY) - 24;
      (main || document.scrollingElement).scrollTo({ top, behavior: "instant" });
    });
  }
  if (s.click) await page.locator(s.click).first().click();
  await page.waitForTimeout(1200);   // charts and count-ups settle
  await page.screenshot({ path: path.join(OUT, s.file), type: "jpeg", quality: 82 });
  console.log("saved", s.file);
  await ctx.close();
}
await browser.close();

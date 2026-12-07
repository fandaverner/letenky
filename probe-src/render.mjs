// Dočasný průzkum: otevře stránky v prohlížeči a uloží, co si načítají.
import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
await mkdir("probe", { recursive: true });
const urls = [["fischer_search", "https://www.fischer.cz/vysledky-vyhledavani?dd=2026-12-08&rd=2027-01-11&nn=7|8|9|10|11|12|13|14&to=4312|4305|2682|4308|4392|4309&tt=1"]];
const browser = await chromium.launch();
const report = [];
for (const [name, url] of urls) {
  const ctx = await browser.newContext({ locale: "cs-CZ", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const xhr = [];
  let n = 0;
  page.on("response", async (r) => {
    const ct = r.headers()["content-type"] || "";
    const t = r.request().resourceType();
    if ((t === "xhr" || t === "fetch") && /fischer\.cz\/api/.test(r.url()) && !/locales|menu|global\/settings|cookies|pricesbanner|navigation/.test(r.url())) {
      try {
        const body = await r.text();
        const i = n++;
        xhr.push({ i, url: r.url(), method: r.request().method(), post: (r.request().postData() || "").slice(0, 4000), reqHeaders: r.request().headers(), status: r.status(), len: body.length, hasKc: /\d{4,6}/.test(body) });
        if (body.length > 300) await writeFile(`probe/${name}_xhr${i}.json`, body.slice(0, 400000));
      } catch {}
    }
  });
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(4000);
    // odmítnout/přijmout cookies, pokud překáží
    for (const sel of ["#onetrust-accept-btn-handler", "button:has-text('Přijmout')", "button:has-text('Souhlasím')"]) {
      try { await page.click(sel, { timeout: 1500 }); break; } catch {}
    }
    await page.waitForLoadState("networkidle", { timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(6000);
    await page.mouse.wheel(0, 3000); await page.waitForTimeout(4000);
    const html = await page.content();
    await writeFile(`probe/${name}.html`, html);
    const text = await page.evaluate(() => document.body.innerText);
    await writeFile(`probe/${name}.txt`, text.slice(0, 60000));
    await page.screenshot({ path: `probe/${name}.png`, fullPage: false });
    report.push({ name, url, finalUrl: page.url(), htmlLen: html.length, kc: (text.match(/Kč/g) || []).length, xhr });
  } catch (e) {
    report.push({ name, url, error: String(e) });
  }
  await ctx.close();
}
await browser.close();
await writeFile("probe/_render.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.map((r) => ({ name: r.name, kc: r.kc, err: r.error, xhr: (r.xhr || []).map((x) => `${x.method} ${x.status} ${x.len} ${x.url.slice(0, 140)}`) })), null, 2));

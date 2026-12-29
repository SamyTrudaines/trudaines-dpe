/* Mesure ponctuelle : ce que pèsent les outils extérieurs dans l'affichage d'une page. Ordinateur ralenti quatre fois. */
import { chromium } from 'playwright-core';
const pages = (process.env.PAGES || 'https://www.trudaines.com/references,https://www.trudaines.com/').split(',');
const cas = { 'telle quelle': null, 'sans contrôle anti-robot': /challenges\.cloudflare\.com/, 'sans Google': /googletagmanager|google-analytics/, 'sans les deux': /challenges\.cloudflare\.com|googletagmanager|google-analytics/ };
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const milieu = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
for (const url of pages) for (const [nom, bloque] of Object.entries(cas)) {
  const m = { affichage: [], image: [], finie: [], blocage: [], tiers: [], cadres: [] };
  for (let i = 0; i < 3; i++) {
    const ctx = await nav.newContext({ viewport: { width: 1890, height: 937 } });
    const page = await ctx.newPage(); const c = await ctx.newCDPSession(page);
    await c.send('Network.enable'); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await c.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2.5e6, uploadThroughput: 1e6 });
    let tiers = 0; const hotes = {};
    c.on('Network.responseReceived', (e) => { hotes[e.requestId] = e.response.url; });
    c.on('Network.loadingFinished', (e) => { if (/challenges\.cloudflare|google/.test(hotes[e.requestId] || '')) tiers += e.encodedDataLength; });
    if (bloque) await page.route(bloque, (r) => r.abort());
    await page.addInitScript(() => { window.__l = 0; window.__b = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__l = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__b += e.duration - 50; }).observe({ type: 'longtask', buffered: true }); });
    await page.goto(url, { waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(5000);
    const r = await page.evaluate(() => ({ a: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0, l: window.__l, f: performance.getEntriesByType('navigation')[0].loadEventEnd, b: window.__b }));
    m.affichage.push(r.a); m.image.push(r.l); m.finie.push(r.f); m.blocage.push(r.b); m.tiers.push(tiers / 1024); m.cadres.push(page.frames().length - 1);
    await ctx.close();
  }
  console.log(`MESURE ${new URL(url).pathname} | ${nom} | ${Object.entries(m).map(([k, v]) => `${k} ${Math.round(milieu(v))}`).join(' | ')}`);
}
await nav.close();

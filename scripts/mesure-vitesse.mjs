/* Mesure ponctuelle : le site en ligne et la version préparée, sur le même ordinateur, ralenti quatre fois. */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const EN_LIGNE = 'https://www.trudaines.com'; const APERCU = process.env.APERCU; const COMMIT = process.env.GITHUB_SHA.slice(0, 7);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let pret = false;
for (let i = 0; i < 25 && !pret; i++) { pret = (await fetch(`${APERCU}/`, { redirect: 'manual' }).then((r) => r.text()).catch(() => '')).includes(`@${COMMIT}`); if (!pret) await pause(8000); }
console.log(`MESURE version préparée en ligne : ${pret ? 'oui' : 'non'}`);
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const milieu = (l) => Math.round(l.sort((a, b) => a - b)[Math.floor(l.length / 2)]);
async function ouvrir(freine = true) {
  const ctx = await nav.newContext({ viewport: { width: 1512, height: 750 } }); const page = await ctx.newPage(); const c = await ctx.newCDPSession(page);
  if (freine) { await c.send('Network.enable'); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2.5e6, uploadThroughput: 1e6 }); }
  await page.addInitScript(() => { window.__l = 0; window.__b = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__l = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__b += e.duration - 50; }).observe({ type: 'longtask', buffered: true }); });
  return { ctx, page };
}
const lire = (page) => page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { serveur: n.responseStart, affichage: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0, photo: window.__l, finie: n.loadEventEnd, blocage: window.__b }; });
for (const chemin of ['/references', '/']) for (const [nom, base] of [['en ligne', EN_LIGNE], ['préparée', APERCU]]) {
  const m = {};
  for (let i = 0; i < 5; i++) { const { ctx, page } = await ouvrir(); await page.goto(base + chemin, { waitUntil: 'load', timeout: 30000 }); await pause(1200); for (const [k, v] of Object.entries(await lire(page))) (m[k] ||= []).push(v); await ctx.close(); }
  console.log(`MESURE ${chemin} | ${nom} | ${Object.entries(m).map(([k, v]) => `${k} ${milieu(v)}`).join(' | ')}`);
}
for (const [nom, base] of [['en ligne', EN_LIGNE], ['préparée', APERCU]]) {
  const t = [];
  for (let i = 0; i < 5; i++) { const { ctx, page } = await ouvrir(); await page.goto(`${base}/`, { waitUntil: 'load' }); await pause(1000); const l = page.locator('header a[href="/references"]').first(); await l.hover(); await pause(400); await l.click(); await page.waitForURL('**/references'); await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0); t.push((await lire(page)).affichage); await ctx.close(); }
  console.log(`MESURE clic sur Références depuis l'accueil | ${nom} | affichage ${milieu(t)} | essais ${t.map(Math.round).join(' ')}`);
}
/* Nouveaux scripts posés sur le vrai site : le vrai contrôle anti-robot se charge-t-il à l'approche du formulaire ? */
{
  const { ctx, page } = await ouvrir(false); const messages = []; const appels = [];
  for (const f of ['turnstile', 'formulaires']) await ctx.route(`${EN_LIGNE}/js/${f}.js`, (r) => r.fulfill({ contentType: 'application/javascript', body: readFileSync(`public/js/${f}.js`, 'utf8') }));
  page.on('request', (r) => { if (/challenges\.cloudflare\.com\/turnstile\/v0\/api/.test(r.url())) appels.push(1); });
  page.on('console', (m) => { if (/turnstile|content security/i.test(m.text())) messages.push(m.text().slice(0, 160)); });
  await page.goto(`${EN_LIGNE}/references`, { waitUntil: 'load' }); await pause(2500);
  console.log(`MESURE contrôle anti-robot en haut de Références : ${appels.length ? 'chargé' : 'pas encore chargé'}`);
  await page.goto(`${EN_LIGNE}/contact`, { waitUntil: 'load' }); await page.evaluate(() => document.querySelector('form[action="/api/contact"]').scrollIntoView({ block: 'center' }));
  const pose = await page.waitForFunction(() => Boolean(window.turnstile && document.querySelector('form[action="/api/contact"] .zone-turnstile')?.childNodes.length), null, { timeout: 15000 }).then(() => true, () => false);
  await pause(5000); const jeton = await page.evaluate(() => Boolean(document.querySelector('form[action="/api/contact"] [name="cf-turnstile-response"]')?.value));
  console.log(`MESURE contrôle anti-robot devant Contact : ${pose ? 'posé' : 'absent'}, ${jeton ? 'preuve obtenue' : 'case affichée'}, messages : ${messages.join(' / ') || 'aucun'}`);
  await ctx.close();
}
await nav.close();
const r = await fetch(`${APERCU}/references`); const j = await fetch(`${APERCU}/anticipation.json`);
console.log(`MESURE en-tête d'anticipation : ${r.headers.get('speculation-rules')} | fichier : ${j.status} ${j.headers.get('content-type')}`);

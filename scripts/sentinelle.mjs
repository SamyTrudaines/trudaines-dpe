/**
 * Sentinelle du site, chaque matin (.github/workflows/sentinelle.yml). Deux questions :
 *
 *   1. Les portes sont-elles fermées aux robots ? Elle frappe sans preuve d'humain, le champ piège rempli :
 *      même devant une porte ouverte, rien ne partirait.
 *   2. Les vrais visiteurs passent-ils ? Elle ouvre le site dans un navigateur et vérifie que le contrôle
 *      anti-robot se charge. Du 17 au 21 novembre 2026 il était bloqué, et toutes les demandes refusées.
 *
 * Un défaut fait échouer le lancement, et GitHub prévient Samy par email.
 *
 * RELECTURE=oui (branche de travail) : la version en ligne n'a pas encore les changements. Seule compte alors
 * la question 2, et le contrôle est posé par la sentinelle elle-même sur l'adresse de WinWin.
 * Lancer : CHROMIUM_PATH=... node scripts/sentinelle.mjs
 */
import { chromium } from 'playwright-core';
import { sonder } from './mise-en-ligne/http.mjs';
import { CIBLE_PAGES, URL_SITE } from './mise-en-ligne/config.mjs';

const RELECTURE = process.env.RELECTURE === 'oui';
const WINWIN = 'https://winwin.trudaines.com';
/** Trois portes par jour, à tour de rôle : la garde refuse un septième envoi du même appelant en un quart d'heure. */
const PORTES = ['lettre', 'guide', 'alerte', 'suivi-rue', 'fiche-bien', 'candidature', 'recommandation', 'temoignage', 'acquereur-prioritaire'];
/** Erreurs de réglage du contrôle : clé inconnue ou éteinte, adresse non autorisée, cadre bloqué. */
const REGLAGE = /\b(?:1101\d\d|110200|200500|4000[27]\d)\b/;

let defauts = 0;
const dire = (nom, ok, detail = '') => {
  if (!ok) defauts++;
  console.log(`${ok ? 'OK    ' : 'DÉFAUT'} ${nom}${detail ? ` · ${detail}` : ''}`);
};

/* ---------------------------------------------------------------- 1. Portes */

const frapper = (origine, porte) => {
  const corps = new FormData();
  corps.append('societe', 'sentinelle');
  return sonder(`${origine}/api/${porte}`, { method: 'POST', headers: { Origin: origine, Accept: 'application/json' }, body: corps });
};
if (!RELECTURE) {
  const jour = Math.floor(Date.now() / 86400000);
  for (const porte of [0, 3, 6].map((i) => PORTES[(jour + i) % PORTES.length])) {
    const r = await frapper(URL_SITE, porte);
    dire(`${porte} : un robot est refusé`, r.statut === 403, `statut ${r.statut}`);
  }
  dire('une adresse technique ne reçoit aucun envoi', (await frapper(`https://${CIBLE_PAGES}`, 'contact')).statut === 403);
  dire('un lien de confirmation inventé est refusé', (await sonder(`${URL_SITE}/api/inscription?j=invente`)).statut === 400);
}

/* ---------------------------------------------------------------- 2. Visiteurs */

const navigateur = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let cle = '';
for (const [nom, adresse, zone] of [
  ['site', `${URL_SITE}/contact`, 'form[action="/api/contact"] .zone-turnstile'],
  ['WinWin', `${WINWIN}/#/inscription`, '.controle'],
]) {
  const page = await navigateur.newPage({ bypassCSP: RELECTURE });
  const messages = [];
  page.on('console', (m) => { if (/turnstile|challenges\.cloudflare|content security/i.test(m.text())) messages.push(m.text().slice(0, 200)); });
  page.on('requestfailed', (r) => { if (/challenges\.cloudflare\.com\/turnstile/.test(r.url())) messages.push(`chargement impossible : ${r.failure()?.errorText}`); });
  await page.route(/googletagmanager|google-analytics|cloudflareinsights/, (r) => r.abort());
  await page.goto(adresse, { waitUntil: 'load', timeout: 30000 });
  /* Le contrôle du site se charge à l'approche du formulaire : la sentinelle y descend, comme un visiteur. */
  await page.evaluate(() => document.querySelector('form[action="/api/contact"]')?.scrollIntoView({ block: 'center' }));
  cle = (await page.evaluate(() => document.querySelector('script[data-cle]')?.getAttribute('data-cle'))) || cle;
  if (RELECTURE && nom === 'WinWin') {
    await page.addScriptTag({ url: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' }).catch(() => null);
    await page.evaluate((sitekey) => { const z = document.createElement('div'); z.className = 'controle'; document.body.append(z); window.turnstile?.render(z, { sitekey }); }, cle);
  }
  const pose = await page.waitForFunction((s) => Boolean(window.turnstile && document.querySelector(s)?.childNodes.length), zone, { timeout: 15000 }).then(() => true, () => false);
  await page.waitForTimeout(6000);
  const jeton = await page.evaluate(() => [...document.querySelectorAll('[name="cf-turnstile-response"]')].some((c) => c.value));
  const erreurs = messages.filter((m) => REGLAGE.test(m) || /content security|chargement impossible/i.test(m));
  dire(`${nom} : le contrôle anti-robot fonctionne chez un visiteur`, pose && erreurs.length === 0, erreurs[0] || (pose ? (jeton ? 'preuve obtenue' : 'contrôle affiché') : 'contrôle absent de la page'));
  await page.close();
}
await navigateur.close();

console.log(defauts ? `${defauts} défaut(s) : voir functions/_middleware.js et le réglage Turnstile dans Cloudflare.` : 'Portes fermées aux robots, ouvertes aux visiteurs.');
process.exit(defauts ? 1 : 0);

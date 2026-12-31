/**
 * Envoi postal des courriers de la veille des légataires (scripts/legataires.mjs) par Merci
 * Facteur : chaque lettre, un PDF signé d'une page, est transmise au lien d'automatisation de
 * Samy (type « Fichier PDF transmis », base64), imprimée, mise sous pli et postée, 1,48 € HT
 * (offre de décembre 2026, abonnement offert douze mois).
 *
 * Lit l'onglet « legataires » de la feuille privée : chaque avis prioritaire (9e, 10e, 17e,
 * 18e) donne un courrier au notaire (un seul par notaire quand il règle plusieurs successions)
 * et un courrier aux ayants droit, à l'adresse du défunt. La signature dessinée de Samy est lue
 * dans l'onglet « reglages » (B1), jamais dans le dépôt.
 *
 * Colonne statut, segments séparés par « ; » :
 *   vide                              les deux lettres sont à envoyer ;
 *   « ... préparé(e) le ... »         lettre composée mais jamais postée : elle part dès que le
 *                                     lien Merci Facteur est en place ;
 *   « lettre X en cours le ... »      écrit juste avant l'envoi : si le passage s'arrête là, la
 *                                     lettre ne repart pas, Samy la contrôle dans « Vos envois » ;
 *   « lettre X à vérifier le ... »    réponse perdue ou illisible, même règle ;
 *   « lettre X envoyée le ... », « email notaire envoyé le ... »  fait, ne repart pas ;
 *   tout autre texte                  avis écarté par Samy (remise en main propre, « à écarter »).
 * Chaque lettre est donc marquée AVANT de partir, et la feuille relue à ce moment-là : mieux vaut
 * une lettre à contrôler qu'une lettre payée deux fois.
 *
 * Modes :
 *   essai (par défaut)  rien n'est transmis à Merci Facteur, la feuille n'est pas touchée ;
 *   reel                les lettres sont transmises. En validation manuelle, elles attendent
 *                       l'accord de Samy dans son espace Merci Facteur.
 * Dans tous les cas, Samy reçoit par email un PDF de toutes les lettres, une par page.
 *
 * Le PDF est imprimé par Chrome (présent sur les machines GitHub). Le journal de GitHub
 * Actions, public, ne montre que des nombres.
 *
 * Variables : GSC_JETON, GSC_FEUILLE (feuille), BREVO_API_KEY (email), MERCIFACTEUR_URL et
 * MERCIFACTEUR_CLE (lien d'automatisation et sa clé), MODE, CHROME (facultatif).
 * Lancer : node scripts/legataires-envoi.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adresseEtude, auxProches, lettreAyantsDroit, lettreNotaireGroupee, ligneDeVoieValide, villeValide } from './legataires.mjs';

const MODE = process.env.MODE === 'reel' ? 'reel' : 'essai';
const jeton = process.env.GSC_JETON;
const feuille = process.env.GSC_FEUILLE;
const CLE = (process.env.MERCIFACTEUR_CLE ?? '').trim();
const LIEN = (process.env.MERCIFACTEUR_URL ?? '').trim();
/** La clé ne part que vers Merci Facteur, jamais vers une adresse mal recopiée. */
const lienValide = (lien) => {
  try {
    const { protocol, hostname } = new URL(lien);
    return protocol === 'https:' && /(^|\.)(?:app-)?merci-facteur\.com$/.test(hostname);
  } catch {
    return false;
  }
};
/** Une clé sur deux lignes ou avec une espace serait refusée, et recopiée dans le message d'erreur. */
const BRANCHE = /^[\x21-\x7e]{8,}$/.test(CLE) && lienValide(LIEN);
const sansSecret = (texte) => [CLE, LIEN].filter(Boolean).reduce((t, s) => t.replaceAll(s, '***'), String(texte));
const PRIX_HT = 1.48;
/** Au-delà d'un an, l'avis est trop ancien pour écrire. */
const ANCIENNETE_MAX = 365;
/**
 * Première salve (Samy, 30 décembre 2026) : toutes les annonces de Paris parues dans les dix jours,
 * quel que soit l'arrondissement. Les plus anciennes ne partent pas ; les suivantes, seulement
 * dans les arrondissements prioritaires.
 */
const SALVE = { debut: '2026-12-20', fin: '2026-12-30' };
/** Aucune lettre aux proches avant deux mois : elle attend dans la feuille et part ensuite. */
const DELAI_DEUIL = 60;
/** Ni après deux ans : des condoléances si tardives seraient déplacées. */
const DEUIL_ANCIEN = 730;
/** Une chambre en établissement n'est pas un logement à vendre : aucune lettre. */
const ETABLISSEMENT = /\b(?:institution|ehpad|maison de retraite|h[ôo]pital|clinique|foyer|r[ée]sidence (?:services|m[ée]dicalis[ée]e|autonomie))\b/i;
/** Garde-fou de dépense : au-delà, les avis attendent la semaine suivante. */
const MAX_LETTRES = 40;
/** Successions par lettre à un même notaire : au-delà, la page déborde. */
const MAX_PAR_LETTRE = 3;
/** Le jeton Google vit une heure et le travail GitHub quarante minutes : la boucle s'arrête bien avant. */
const DUREE_MAX = 20 * 60000;
const PAUSE = Number(process.env.PAUSE ?? 3000);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMY = { email: 'samy.santamarina@trudaines.com', nom: 'Samy Santamarina' };
const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${feuille}`;
/** Une étape du statut écrite par ce script ; tout autre texte vient de Samy et écarte l'avis. */
const ETAPE =
  /^(?:(?:publipostage|lettre) (?:notaire|ayants droit) (?:préparée?|en cours|à vérifier|envoyée)(?: le [\d/-]{8,10})?(?:, non postée)?|email notaire envoyé(?: le [\d/-]{8,10}| en \p{L}+ \d{4})?|non repris : (?:adresse du (?:notaire|défunt) incomplète|lettre ayants droit à envoyer))$/u;
const etapes = (statut) => (statut ?? '').split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
const bloque = (s, type) => new RegExp(`^lettre ${type} (?:envoyée|en cours|à vérifier)(?=\\s|$)`).test(s) || (type === 'notaire' && /^email notaire envoyé(?=\s|$)/.test(s));

/** Faut-il écrire cette lettre (« notaire » ou « ayants droit ») pour cet avis ? */
export function aEnvoyer(statut, type, branche = BRANCHE) {
  const liste = etapes(statut);
  if (!liste.length) return true;
  if (!branche || liste.some((s) => !ETAPE.test(s))) return false;
  return !liste.some((s) => bloque(s, type));
}

/** Statut avec l'étape de cette lettre remplacée ; le reste, texte de Samy compris, est gardé. */
export function nouveauStatut(statut, type, etape) {
  const autres = etapes(statut).filter((s) => !ETAPE.test(s) || !new RegExp(`^(?:publipostage|lettre) ${type} (?:préparée?|en cours|à vérifier|envoyée)(?=\\s|$)`).test(s) && !/^non repris(?=\s|$)/.test(s));
  return [...autres, ...(etape ? [etape] : [])].join(' ; ');
}

async function google(url, options = {}) {
  for (let essai = 1; ; essai += 1) {
    let reponse;
    try {
      reponse = await fetch(url, {
        ...options,
        headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(30000),
      });
    } catch (e) {
      if (essai >= 4) throw new Error(`Google ${options.method ?? 'GET'} : ${e.name}`);
    }
    if (reponse?.ok) return reponse.json();
    // Écrire deux fois le même statut ne change rien : tous ces appels peuvent être rejoués.
    if (reponse && (essai >= 4 || (reponse.status !== 429 && reponse.status < 500))) throw new Error(`Google ${options.method ?? 'GET'} : HTTP ${reponse.status}`);
    await attendre(PAUSE * 2 ** essai);
  }
}

const COLONNES = ['publication', 'journal', 'code_postal', 'priorite', 'defunt', 'adresse', 'deces', 'notaire', 'ville_notaire', 'adresse_notaire', 'statut', 'lien', 'texte'];

/** L'onglet entier, avec le numéro de ligne du moment. Une colonne renommée arrête tout avant le moindre envoi. */
async function lireFeuille() {
  const { values = [] } = await google(`${SHEETS}/values/legataires!A1:Z?valueRenderOption=FORMATTED_VALUE`);
  const [entete = [], ...lignes] = values;
  const absentes = COLONNES.filter((c) => !entete.includes(c));
  if (absentes.length) throw new Error(`Colonnes introuvables dans l'onglet legataires : ${absentes.join(', ')}. Rien n'est envoyé.`);
  return {
    colStatut: String.fromCharCode(65 + entete.indexOf('statut')),
    avis: lignes.map((l, i) => ({ ...Object.fromEntries(entete.map((c, j) => [c, l[j] ?? ''])), ligne: i + 2 })),
  };
}

/** Ce qui désigne un avis même si la feuille est triée ou une ligne insérée. */
const empreinte = (a) => a.lien || `${a.defunt}|${a.adresse}`;

/**
 * Relit la feuille, puis écrit l'étape de chaque lettre à la ligne du moment. Avec « si », rien
 * n'est écrit et la réponse est false dès qu'un des avis ne le vérifie plus.
 */
async function marquer(changements, si = () => true) {
  const { colStatut, avis } = await lireFeuille();
  const valeurs = new Map();
  for (const { a, type, etape } of changements) {
    const trouves = avis.filter((x) => empreinte(x) === empreinte(a));
    if (!trouves.length || !trouves.every((x) => si(x.statut, type))) return false;
    for (const { ligne, statut } of trouves) valeurs.set(ligne, nouveauStatut(valeurs.get(ligne) ?? statut, type, etape));
  }
  if (valeurs.size) {
    const data = [...valeurs].map(([ligne, v]) => ({ range: `legataires!${colStatut}${ligne}`, values: [[v]] }));
    await google(`${SHEETS}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
  }
  return true;
}

/** « 02/10/2026 » ou « 2026-10-02 » vers 2026-10-02. */
const iso = (v) => (/^\d{2}\/\d{2}\/\d{4}$/.test(v) ? v.split('/').reverse().join('-') : v);

/** Code postal et ville d'une adresse imprimée ; Paris avec son arrondissement quand le code manque. */
export function codeEtVille(...morceaux) {
  const texte = morceaux.filter(Boolean).join(' ');
  const cp = texte.match(/\b(\d{5})\b/)?.[1];
  const arrondissement = texte.match(/paris\D{0,3}(\d{1,2})\s*(?:er|e|è|ème|eme)/i)?.[1];
  const ville = (morceaux.find((m) => /[a-z]/i.test(m ?? '')) ?? '')
    .replace(/\b\d{5}\b/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\b\d{1,2}\s*(?:er|e|è|ème|eme)\b.*$/i, '')
    .replace(/cedex/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cp) return { cp, ville: cp.startsWith('75') ? 'Paris' : ville };
  if (/paris/i.test(texte) && arrondissement) return { cp: `750${arrondissement.padStart(2, '0')}`, ville: 'Paris' };
  return { cp: '', ville };
}

/** Les paragraphes de la lettre entre l'adresse et la signature. */
const corps = (texte) => texte.split('\n\n').slice(1, -1);

/** L'adresse de l'enveloppe, puis les paragraphes de la lettre. */
function ligneCsv(texte, nom, adresse, cp, ville) {
  const paragraphes = [...corps(texte), ...Array(7).fill('')].slice(0, 7);
  return [nom, adresse, cp, ville, 'France', ...paragraphes];
}

/** Espaces insécables : ni le téléphone, ni un prix, ni une durée ne se coupent en fin de ligne. */
const insecable = (texte) => texte.replace(/\b\d{2}(?: \d{2}){4}\b|300 € TTC|24 heures|\b\d{5} (?=\p{Lu})/gu, (m) => m.replace(/ /g, '\u00a0'));
const echapper = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Polices de la marque, embarquées dans la lettre : le PDF ne dépend d'aucun réseau. */
const police = (fichier) => readFileSync(new URL(`../public/fonts/${fichier}`, import.meta.url)).toString('base64');
let polices;
function stylePolices() {
  polices ??= [
    ['Baskerville', 400, 'normal', 'libre-baskerville-latin-400-normal.woff2'],
    ['Baskerville', 400, 'italic', 'libre-baskerville-latin-400-italic.woff2'],
    ['Montserrat', 500, 'normal', 'montserrat-latin-500-normal.woff2'],
  ]
    .map(([famille, graisse, style, fichier]) => `@font-face{font-family:${famille};font-weight:${graisse};font-style:${style};src:url(data:font/woff2;base64,${police(fichier)}) format('woff2')}`)
    .join('');
  return polices;
}

const STYLE_LETTRE = `
@page { size: A4; margin: 0 }
* { box-sizing: border-box }
body { margin: 0; color: #1d1d1b; font-family: Baskerville, Georgia, serif; font-size: 10.5pt; line-height: 1.62 }
.page { position: relative; width: 210mm; height: 297mm; padding: 16mm 24mm 0; page-break-after: always; overflow: hidden }
.page:last-child { page-break-after: auto }
.marque { text-align: center; font-family: Montserrat, Helvetica, sans-serif; font-weight: 500; font-size: 12.5pt; letter-spacing: .42em; padding-left: .42em }
.filet { width: 14mm; height: .6pt; background: #e2933a; margin: 3.2mm auto 0 }
.lieu { text-align: center; font-family: Montserrat, Helvetica, sans-serif; font-weight: 500; font-size: 6.4pt; letter-spacing: .3em; color: #5f6268; margin-top: 2.6mm }
.destinataire { position: absolute; left: 112mm; top: 50mm; width: 80mm; font-size: 10pt; line-height: 1.45; white-space: pre-line }
.date { position: absolute; left: 112mm; top: 84mm; font-style: italic; font-size: 10pt }
.texte { position: absolute; left: 24mm; right: 24mm; top: 100mm }
.objet { font-style: italic; margin: 0 0 6mm; text-align: left }
p { margin: 0 0 3.4mm; text-align: justify; hyphens: manual }
.salutation { margin-bottom: 4.5mm }
.signe { margin-top: 5mm; margin-left: 88mm }
.signe img { height: 17mm; display: block; margin: 0 0 1mm -2mm }
.nom { font-family: Montserrat, Helvetica, sans-serif; font-weight: 500; font-size: 8pt; letter-spacing: .16em }
.qualite { font-style: italic; font-size: 9pt; color: #5f6268 }
.pied { position: absolute; left: 24mm; right: 24mm; bottom: 11mm; border-top: .4pt solid #c9c9c4; padding-top: 2.6mm; text-align: center; font-family: Montserrat, Helvetica, sans-serif; font-weight: 500; font-size: 5.9pt; letter-spacing: .12em; line-height: 1.9; color: #5f6268 }`;

/** Réduit le texte d'une page tant que la signature touche les mentions de pied. */
const AJUSTER = `document.fonts.ready.then(() => { for (const page of document.querySelectorAll('.page')) {
  const texte = page.querySelector('.texte'), pied = page.querySelector('.pied');
  for (let taille = 10.5; taille > 8.5 && texte.getBoundingClientRect().bottom > pied.getBoundingClientRect().top - 12; taille -= 0.25) texte.style.fontSize = taille + 'pt';
} });`;

/** Une page de lettre : l'adresse sous la fenêtre de l'enveloppe, le texte, la signature, les mentions. */
function pageLettre(texte, signature, date) {
  const [destinataire, ...reste] = texte.split('\n\n');
  const paragraphes = reste.slice(0, -1);
  const html = paragraphes
    .map((p, i) =>
      p.startsWith('Objet')
        ? `<p class="objet">${echapper(insecable(p))}</p>`
        : `<p${/^(Maître|Madame, Monsieur),$/.test(p) ? ' class="salutation"' : ''}>${echapper(insecable(p))}</p>`
    )
    .join('');
  return `<section class="page">
<div class="marque">TRUDAINES</div><div class="filet"></div><div class="lieu">AGENCE IMMOBILIÈRE · PARIS</div>
<div class="destinataire">${echapper(destinataire)}</div>
<div class="date">Paris, le ${date}</div>
<div class="texte">${html}
<div class="signe">${signature ? `<img src="data:image/png;base64,${signature}" alt="">` : ''}<div class="nom">SAMY SANTAMARINA</div><div class="qualite">Fondateur, 06 20 46 59 12</div></div></div>
<div class="pied">TRUDAINES · 2 RUE LIVINGSTONE, 75018 PARIS · SAMY.SANTAMARINA@TRUDAINES.COM · TRUDAINES.COM<br>MIGA SAS · SIREN 930 663 646 · CARTE PROFESSIONNELLE CPI 9201 2024 000 000 114<br>VOTRE ADRESSE VIENT DE L'AVIS LÉGAL PUBLIÉ. POUR NE PLUS RECEVOIR DE COURRIER, UN EMAIL SUFFIT.</div>
</section>`;
}

/**
 * Les lettres en HTML, une page A4 chacune, prêtes pour une enveloppe à fenêtre.
 */
export function lettresHtml(textes, signature, jour) {
  const date = new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${stylePolices()}${STYLE_LETTRE}</style></head><body>
${textes.map((t) => pageLettre(t, signature, date)).join('\n')}
<script>${AJUSTER}</script>
</body></html>`;
}

export const lettreHtml = (texte, signature, jour) => lettresHtml([texte], signature, jour);

/** Le PDF de la lettre, imprimé par Chrome sans en-tête ni pied de page. */
export function pdf(html) {
  const chrome =
    process.env.CHROME ||
    ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].find((c) => {
      try {
        execFileSync('which', [c], { stdio: 'ignore' });
        return true;
      } catch {
        return false;
      }
    });
  if (!chrome) throw new Error('Chrome introuvable : variable CHROME à renseigner.');
  const dossier = mkdtempSync(join(tmpdir(), 'lettre-'));
  writeFileSync(join(dossier, 'lettre.html'), html);
  const sortie = join(dossier, 'lettre.pdf');
  execFileSync(
    chrome,
    ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=3000', `--print-to-pdf=${sortie}`, `file://${join(dossier, 'lettre.html')}`],
    { stdio: 'ignore', timeout: 60000 }
  );
  if (!existsSync(sortie)) throw new Error('PDF non produit.');
  return readFileSync(sortie).toString('base64');
}

/**
 * Transmet une lettre au lien d'automatisation Merci Facteur. Champs et en-tête : guides
 * « lettres via Zapier, n8n ou Make » et « HubSpot » de merci-facteur.com/pro/guides, qui
 * annoncent un HTTP 200 en cas de succès et un message sinon, sans décrire la réponse.
 * Trois issues : « envoyee », « refusee » (certain : rien n'est parti, la lettre pourra repartir),
 * « inconnue » (délai, coupure, panne chez eux, réponse illisible : à contrôler par Samy).
 */
export async function poster(courrier, pdfBase64) {
  const [nom, adresse1, cp, ville] = courrier.ligne;
  let reponse;
  let texte;
  try {
    reponse = await fetch(LIEN, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mf-secret-key': CLE },
      body: JSON.stringify({ nom, adresse1, cp, ville, pays: 'France', reference: `Trudaines ${courrier.type}`, pdf_base64: pdfBase64 }),
      signal: AbortSignal.timeout(60000),
      redirect: 'error',
    });
    texte = await reponse.text();
  } catch (e) {
    const jamaisPartie = ['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN'].includes(e.cause?.code);
    return { issue: jamaisPartie ? 'refusee' : 'inconnue', detail: sansSecret(e.cause?.code ?? e.name) };
  }
  const detail = sansSecret(`HTTP ${reponse.status} ${texte.slice(0, 200)}`);
  if (reponse.status >= 400 && reponse.status < 500 && reponse.status !== 408) return { issue: 'refusee', detail };
  if (!reponse.ok) return { issue: 'inconnue', detail };
  let json;
  try {
    json = JSON.parse(texte);
  } catch {
    return { issue: 'inconnue', detail };
  }
  const plein = (v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : Boolean(v) && !/^(?:false|0|null|none)$/i.test(v));
  const echec = /^(?:false|0|ko|error|erreur|fail(?:ed|ure)?)$/i;
  if (!json || typeof json !== 'object') return { issue: 'inconnue', detail };
  if ([json.success, json.status, json.statut].some((v) => v !== undefined && echec.test(String(v))) || plein(json.error) || plein(json.errors) || /invalid|erreur|error|insuffisant|refus/i.test(String(json.message ?? '')))
    return { issue: 'inconnue', detail };
  return { issue: 'envoyee', detail };
}

async function prevenir(sujet, html, pdfJoint) {
  if (!process.env.BREVO_API_KEY) return console.log('BREVO_API_KEY absente : pas d’email.');
  const reponse = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Veille Trudaines', email: SAMY.email },
      to: [SAMY],
      subject: sujet,
      htmlContent: html,
      tags: ['veille-legataires'],
      ...(pdfJoint ? { attachment: [{ name: `Courriers-legataires-${new Date().toISOString().slice(0, 10)}.pdf`, content: pdfJoint }] } : {}),
    }),
  });
  if (!reponse.ok) throw new Error(`Brevo : HTTP ${reponse.status}`);
}

const STYLE = 'font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1d1b;max-width:640px';

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!jeton || !feuille) {
    console.log('Accès à la feuille absent : rien à préparer.');
    process.exit(0);
  }
  const { avis: tous } = await lireFeuille();
  const ilYA = (jours) => new Date(Date.now() - jours * 86400000).toISOString().slice(0, 10);
  const limite = [ilYA(ANCIENNETE_MAX), SALVE.debut].sort().at(-1);
  const transmettre = BRANCHE && MODE === 'reel';
  if ((CLE || LIEN) && !BRANCHE) console.log('MERCIFACTEUR_URL ou MERCIFACTEUR_CLE absente ou mal recopiée : rien ne sera transmis.');

  // Un même décès paraît parfois dans deux journaux : une seule fois chaque lettre.
  const simple = (v) => (v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(?:m\.|mme|mlle|madame|monsieur|mademoiselle)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const prioritaires = tous.map((a) => ({ ...a, publication: iso(a.publication), deces: iso(a.deces) })).filter((a) => a.priorite === 'oui' || (a.publication >= SALVE.debut && a.publication <= SALVE.fin));
  const parDeces = Map.groupBy(prioritaires, (a) => (a.defunt ? `${simple(a.defunt)}|${a.code_postal}` : empreinte(a)));
  const jumeaux = (a) => parDeces.get(a.defunt ? `${simple(a.defunt)}|${a.code_postal}` : empreinte(a));
  const ancien = (a) => Boolean(a.deces) && a.deces < ilYA(DEUIL_ANCIEN);
  const aEcrire = (type) => [...parDeces.values()].filter((g) => g.every((a) => aEnvoyer(a.statut, type))).map((g) => g[0]).filter((a) => a.publication >= limite && !ETABLISSEMENT.test(a.adresse) && !(type === 'ayants droit' && ancien(a)));
  const deuil = (a) => a.deces > ilYA(DELAI_DEUIL);
  const enAttente = aEcrire('ayants droit').filter(deuil);
  const suspens = prioritaires.filter((a) => etapes(a.statut).some((s) => /^lettre .+ (?:en cours|à vérifier)(?=\s|$)/.test(s)));

  const incomplets = [];
  const notaires = new Map();
  for (const brut of aEcrire('notaire')) {
    const lu = codeEtVille(brut.ville_notaire, brut.adresse_notaire);
    const a = lu.cp && ligneDeVoieValide(brut.adresse_notaire.replace(/,?\s*\d{5}.*$/, '').trim()) ? brut : { ...brut, ...adresseEtude(brut.texte, brut.notaire) };
    const { cp, ville } = codeEtVille(a.ville_notaire, a.adresse_notaire);
    const voie = a.adresse_notaire.replace(/,?\s*\d{5}.*$/, '').trim();
    // L'adresse du défunt prise pour celle de l'étude serait la pire des erreurs.
    const chezLeDefunt = simple(a.adresse).startsWith(simple(voie));
    if (!a.notaire || !a.defunt || !cp || !villeValide(ville) || !ligneDeVoieValide(voie) || chezLeDefunt) incomplets.push({ a, motif: a.defunt ? 'adresse du notaire à compléter' : 'nom du défunt à compléter' });
    else {
      // « Me X » et « Maître X » sont la même étude.
      const cle = `${simple(a.notaire.replace(/^(?:ma[îi]tre|me)\.?\s+/i, ''))}|${cp}`;
      notaires.set(cle, [...(notaires.get(cle) ?? []), { ...a, adresse_notaire: voie, ville_notaire: `${cp} ${ville}`, cp, ville }]);
    }
  }
  const courriers = [];
  for (const liste of notaires.values()) {
    for (let i = 0; i < liste.length; i += MAX_PAR_LETTRE) {
      const lot = liste.slice(i, i + MAX_PAR_LETTRE);
      const [a] = lot;
      const texte = lettreNotaireGroupee(lot);
      courriers.push({ type: 'notaire', avis: lot.flatMap(jumeaux), texte, ligne: ligneCsv(texte, a.notaire, a.adresse_notaire, a.cp, a.ville) });
    }
  }
  for (const a of aEcrire('ayants droit').filter((x) => !deuil(x))) {
    const [, voie, cp, ville] = a.adresse.match(/^(.+),\s*(\d{5})\s+(.+)$/) ?? [];
    if (!a.defunt || !cp || !villeValide(ville) || !ligneDeVoieValide(voie)) {
      incomplets.push({ a, motif: a.defunt ? 'adresse du défunt à compléter' : 'nom du défunt à compléter' });
      continue;
    }
    const texte = lettreAyantsDroit(a);
    courriers.push({ type: 'ayants droit', avis: jumeaux(a), texte, ligne: ligneCsv(texte, auxProches(a), voie, cp, ville) });
  }
  console.log(`${courriers.length} courrier(s), ${incomplets.length} adresse(s) à compléter, ${suspens.length} avis à contrôler. Mode ${MODE}, ${BRANCHE ? 'Merci Facteur' : 'PDF seul'}.`);

  const jour = new Date().toISOString().slice(0, 10);
  const { values: [[, signature = ''] = []] = [] } = await google(`${SHEETS}/values/reglages!A1:B1`);
  if (!signature) console.log('Signature absente de reglages!B1 : lettres sans signature dessinée.');

  const lot = transmettre ? courriers.slice(0, MAX_LETTRES) : courriers;
  const resultats = [];
  const debut = Date.now();
  let arret = '';
  if (transmettre) {
    for (const c of lot) {
      if (Date.now() - debut > DUREE_MAX) {
        arret = 'le temps prévu est écoulé';
        break;
      }
      try {
        const pdfBase64 = pdf(lettreHtml(c.texte, signature, jour));
        const etape = (mot) => c.avis.map((a) => ({ a, type: c.type, etape: mot && `lettre ${c.type} ${mot} le ${jour}` }));
        // Écrit avant de poster ; un « à écarter » saisi entre-temps, ou un autre passage, arrête la lettre ici.
        if (!(await marquer(etape('en cours'), aEnvoyer))) {
          resultats.push({ c, issue: 'ecartee', detail: 'écartée ou déjà traitée entre-temps' });
          continue;
        }
        const r = await poster(c, pdfBase64);
        resultats.push({ c, ...r });
        if (!(await marquer(etape({ envoyee: 'envoyée', inconnue: 'à vérifier', refusee: 'préparée' }[r.issue])))) arret = 'une ligne de la feuille est introuvable';
        // Une réponse douteuse vaut pour les suivantes : une seule lettre est en jeu, pas quarante.
        if (r.issue === 'inconnue') arret = 'la réponse de Merci Facteur est à contrôler';
      } catch (e) {
        arret = sansSecret(e.message).slice(0, 200);
      }
      if (arret) break;
      await attendre(PAUSE);
    }
  } else {
    for (const c of courriers) resultats.push({ c });
  }
  const compte = (issue) => resultats.filter((r) => r.issue === issue).length;
  const envoyees = compte('envoyee');
  const reste = courriers.length - resultats.length;
  // Le motif d'arrêt peut citer une réponse : il va dans l'email, jamais dans ce journal public.
  if (transmettre) console.log(`${envoyees} lettre(s) transmise(s), ${compte('refusee')} refusée(s), ${compte('inconnue')} à contrôler, ${compte('ecartee')} écartée(s), ${reste} reportée(s).`);
  // Une adresse à compléter se signale pendant deux semaines, puis seulement avec le reste.
  const recent = ilYA(14);
  if (!courriers.length && !suspens.length && !incomplets.some(({ a }) => a.publication >= recent)) process.exit(0);

  /** Toutes les lettres dans un seul PDF, joint à l'email de Samy. */
  let pdfJoint = null;
  try {
    pdfJoint = resultats.length ? pdf(lettresHtml(resultats.map((r) => r.c.texte), signature, jour)) : null;
  } catch {
    console.log('PDF joint non produit.');
  }
  const liste = (titre, lignes) => (lignes.length ? `<p>${titre}</p><ul>${lignes.map((l) => `<li>${l}</li>`).join('')}</ul>` : '');
  const mention = { refusee: 'refusée, nouvel essai mardi prochain', inconnue: 'à contrôler dans « Vos envois »', ecartee: 'pas envoyée' };
  const element = (r) =>
    `<li>${echapper(r.c.type)} : ${echapper(r.c.ligne[0])}, ${echapper(r.c.ligne[2])} ${echapper(r.c.ligne[3])}${mention[r.issue] ? ` · ${mention[r.issue]} (${echapper(r.detail)})` : ''}</li>`;
  const cout = (envoyees * PRIX_HT).toFixed(2).replace('.', ',');
  const intro = transmettre
    ? `<p>${envoyees} lettre(s) chez Merci Facteur, ${cout} € HT environ.</p><p>Si ton lien est en validation manuelle, ouvre « Vos envois » sur <a href="https://www.merci-facteur.com/pro/">merci-facteur.com</a> pour donner ton accord.</p>${arret ? `<p><b>Envoi arrêté : ${echapper(arret)}.</b> ${reste} lettre(s) attendent.</p>` : ''}`
    : `<p>${courriers.length} lettre(s) dans le PDF joint. Rien n'est posté.</p>${BRANCHE ? '' : '<p>Pour qu\'elles partent seules, il manque le lien Merci Facteur dans GitHub (secrets <b>MERCIFACTEUR_URL</b> et <b>MERCIFACTEUR_CLE</b>).</p>'}`;
  await prevenir(
    transmettre ? `${arret ? 'À contrôler · ' : ''}${envoyees} lettre(s) légataires chez Merci Facteur` : `${MODE === 'essai' ? 'Essai · ' : ''}${courriers.length} lettre(s) légataires prêtes`,
    `<div style="${STYLE}">${intro}<ol>${resultats.map(element).join('')}</ol>${reste && !arret ? `<p>${reste} lettre(s) attendent mardi prochain (plafond de ${MAX_LETTRES} par semaine).</p>` : ''}${liste(
      'Envoi interrompu lors d\'un passage précédent. Regarde dans « Vos envois » si la lettre y est, puis remplace « en cours » ou « à vérifier » par « envoyée » dans la colonne statut, ou efface la mention pour qu\'elle reparte :',
      suspens.map((a) => echapper(a.defunt))
    )}${liste('Décès de moins de deux mois. La lettre aux proches attend et partira seule :', enAttente.map((a) => echapper(a.defunt)))}${liste('Pas de lettre, à compléter dans la feuille :', incomplets.map(({ a, motif }) => `${echapper(a.defunt || a.adresse)} : ${motif}`))}</div>`,
    pdfJoint
  );
  console.log('Email envoyé à Samy.');
  // Sans Merci Facteur, le PDF est le seul résultat : les avis ne sont marqués qu'une fois le PDF parti.
  if (!transmettre && MODE === 'reel' && pdfJoint)
    for (const c of courriers) await marquer(c.avis.map((a) => ({ a, type: c.type, etape: `lettre ${c.type} préparée le ${jour}, non postée` })));
  if (arret) process.exitCode = 1;
}

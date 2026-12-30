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
 *   « lettre notaire envoyée le ... », « lettre ayants droit envoyée le ... », « email notaire
 *   envoyé le ... »                   fait, ne repart pas ;
 *   tout autre texte                  avis écarté par Samy (remise en main propre, bien vendu).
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
import { adresseEtude, lettreAyantsDroit, lettreNotaireGroupee } from './legataires.mjs';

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
const BRANCHE = Boolean(CLE) && lienValide(LIEN);
const PRIX_HT = 1.48;
/** Au-delà d'un an, l'avis est trop ancien pour écrire. */
const ANCIENNETE_MAX = 365;
/** Garde-fou de dépense : au-delà, les avis attendent la semaine suivante. */
const MAX_LETTRES = 40;
const SAMY = { email: 'samy.santamarina@trudaines.com', nom: 'Samy Santamarina' };
const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${feuille}`;
/** Une étape du statut écrite par ce script ; tout autre texte vient de Samy et écarte l'avis. */
const ETAPE = /^(?:(?:publipostage|lettre) (?:notaire|ayants droit) (?:préparée?|envoyée)|email notaire envoyé|non repris)(?=\s|$)/;
const FAIT = /^(?:lettre (?:notaire|ayants droit) envoyée|email notaire envoyé)(?=\s|$)/;
const etapes = (statut) => statut.split(';').map((s) => s.trim()).filter(Boolean);

/** Faut-il écrire cette lettre (« notaire » ou « ayants droit ») pour cet avis ? */
export function aEnvoyer(statut, type, branche = BRANCHE) {
  const liste = etapes(statut ?? '');
  if (!liste.length) return true;
  if (!branche || liste.some((s) => !ETAPE.test(s))) return false;
  return !liste.some((s) => s.startsWith(`lettre ${type} envoyée`) || (type === 'notaire' && s.startsWith('email notaire envoyé')));
}

async function google(url, options = {}) {
  const reponse = await fetch(url, {
    ...options,
    headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
  });
  if (!reponse.ok) throw new Error(`Google ${options.method ?? 'GET'} : HTTP ${reponse.status}`);
  return reponse.json();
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
  if (cp) return { cp, ville: ville || (cp.startsWith('75') ? 'Paris' : '') };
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

/** Une page de lettre : l'adresse sous la fenêtre de l'enveloppe, le texte, la signature, les mentions. */
function pageLettre(texte, signature, date) {
  const [destinataire, ...reste] = texte.split('\n\n');
  const paragraphes = reste.slice(0, -1);
  const html = paragraphes
    .map((p, i) =>
      p.startsWith('Objet')
        ? `<p class="objet">${echapper(p)}</p>`
        : `<p${/^(Maître|Madame, Monsieur),$/.test(p) ? ' class="salutation"' : ''}>${echapper(p)}</p>`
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
    ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${sortie}`, `file://${join(dossier, 'lettre.html')}`],
    { stdio: 'ignore', timeout: 60000 }
  );
  if (!existsSync(sortie)) throw new Error('PDF non produit.');
  return readFileSync(sortie).toString('base64');
}

/**
 * Transmet une lettre au lien d'automatisation Merci Facteur. Champs et en-tête : guides
 * « lettres via Zapier, n8n ou Make » et « HubSpot » de merci-facteur.com/pro/guides.
 */
export async function poster(courrier, html) {
  const [nom, adresse1, cp, ville] = courrier.ligne;
  try {
    const reponse = await fetch(LIEN, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mf-secret-key': CLE },
      body: JSON.stringify({ nom, adresse1, cp, ville, pays: 'France', reference: `legataires ${courrier.type}`, pdf_base64: pdf(html) }),
      signal: AbortSignal.timeout(60000),
      redirect: 'error',
    });
    const texte = await reponse.text();
    let json = {};
    try {
      json = JSON.parse(texte);
    } catch {
      /* réponse non JSON : le code HTTP décide */
    }
    if (reponse.ok && json?.success !== false && !json?.error && !json?.errors?.length) return { envoyee: true };
    return { erreur: `HTTP ${reponse.status} ${texte.slice(0, 200)}` };
  } catch (e) {
    return { erreur: e.message };
  }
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
  const { values = [] } = await google(`${SHEETS}/values/legataires!A1:Z?valueRenderOption=FORMATTED_VALUE`);
  const [entete, ...lignes] = values;
  const colStatut = String.fromCharCode(65 + entete.indexOf('statut'));
  const limite = new Date(Date.now() - ANCIENNETE_MAX * 86400000).toISOString().slice(0, 10);
  const avis = lignes
    .map((l, i) => ({ ...Object.fromEntries(entete.map((c, j) => [c, l[j] ?? ''])), ligne: i + 2 }))
    .map((a) => ({ ...a, publication: iso(a.publication) }))
    .filter((a) => a.priorite === 'oui' && a.publication >= limite && (aEnvoyer(a.statut, 'notaire') || aEnvoyer(a.statut, 'ayants droit')))
    .map((a) => (a.adresse_notaire && codeEtVille(a.ville_notaire, a.adresse_notaire).cp ? a : { ...a, ...adresseEtude(a.texte, a.notaire) }));
  console.log(`${avis.length} avis prioritaire(s) à traiter. Mode ${MODE}, ${BRANCHE ? 'Merci Facteur' : 'PDF seul'}.`);
  if ((CLE || LIEN) && !BRANCHE) console.log('MERCIFACTEUR_URL ou MERCIFACTEUR_CLE absente ou mal recopiée : rien ne sera transmis.');
  if (!avis.length) process.exit(0);

  const notaires = new Map();
  const incomplets = [];
  for (const a of avis.filter((x) => aEnvoyer(x.statut, 'notaire'))) {
    const lieu = codeEtVille(a.ville_notaire, a.adresse_notaire);
    // « Me X » et « Maître X » sont la même étude.
    const cle = `${a.notaire.replace(/^(?:ma[îi]tre|me)\.?\s+/i, '')}|${lieu.cp}`.toLowerCase();
    if (!a.notaire || !a.adresse_notaire || !lieu.cp) incomplets.push({ a, motif: 'adresse du notaire incomplète' });
    else notaires.set(cle, [...(notaires.get(cle) ?? []), a]);
  }
  const courriers = [];
  for (const liste of notaires.values()) {
    const [a] = liste;
    const lieu = codeEtVille(a.ville_notaire, a.adresse_notaire);
    const rueNotaire = a.adresse_notaire.replace(/,?\s*\d{5}.*$/, '').trim();
    const texte = lettreNotaireGroupee(liste.map((x) => ({ ...x, adresse_notaire: rueNotaire, ville_notaire: `${lieu.cp} ${lieu.ville}` })));
    courriers.push({ type: 'notaire', avis: liste, texte, ligne: ligneCsv(texte, a.notaire, rueNotaire, lieu.cp, lieu.ville) });
  }
  for (const a of avis.filter((x) => aEnvoyer(x.statut, 'ayants droit'))) {
    const [, rue, cp, ville] = a.adresse.match(/^(.+?),\s*(\d{5})\s+(.+)$/) ?? [];
    if (!cp) {
      incomplets.push({ a, motif: 'adresse du défunt incomplète' });
      continue;
    }
    const texte = lettreAyantsDroit(a);
    courriers.push({ type: 'ayants droit', avis: [a], texte, ligne: ligneCsv(texte, `Aux ayants droit de ${a.defunt}`, rue, cp, ville) });
  }
  console.log(`${courriers.length} courrier(s), ${incomplets.length} avis incomplet(s).`);

  const jour = new Date().toISOString().slice(0, 10);
  const manquants = incomplets.length
    ? `<p>Pas de lettre, adresse à compléter dans la feuille :</p><ul>${incomplets.map(({ a, motif }) => `<li>${echapper(a.defunt)} : ${motif}</li>`).join('')}</ul>`
    : '';
  const statuts = new Map();
  const noter = (c, texte) => {
    for (const a of c.avis) statuts.set(a.ligne, [...(statuts.get(a.ligne) ?? []), texte]);
  };

  const { values: [[, signature = ''] = []] = [] } = await google(`${SHEETS}/values/reglages!A1:B1`);
  if (!signature) console.log('Signature absente de reglages!B1 : lettres sans signature dessinée.');
  /** Toutes les lettres de la semaine dans un seul PDF, joint à l'email de Samy. */
  let pdfJoint = null;
  try {
    pdfJoint = courriers.length ? pdf(lettresHtml(courriers.map((c) => c.texte), signature, jour)) : null;
  } catch (e) {
    console.log(`PDF non produit : ${e.message}`);
  }

  const transmettre = BRANCHE && MODE === 'reel';
  const lot = transmettre ? courriers.slice(0, MAX_LETTRES) : courriers;
  const resultats = [];
  for (const c of lot) resultats.push({ c, ...(transmettre ? await poster(c, lettreHtml(c.texte, signature, jour)) : {}) });
  const envoyees = resultats.filter((r) => r.envoyee);
  const refusees = resultats.filter((r) => r.erreur);
  if (transmettre) console.log(`${envoyees.length} lettre(s) transmise(s), ${refusees.length} refusée(s), ${courriers.length - lot.length} reportée(s).`);

  // La feuille d'abord : si l'email échoue ensuite, aucune lettre ne repart en double.
  if (MODE === 'reel') {
    for (const r of envoyees) noter(r.c, `lettre ${r.c.type} envoyée le ${jour}`);
    if (!BRANCHE) for (const c of courriers) noter(c, `lettre ${c.type} préparée le ${jour}, non postée`);
    for (const { a, motif } of incomplets) statuts.set(a.ligne, [...(statuts.get(a.ligne) ?? []), `non repris : ${motif}`]);
    const parLigne = new Map(avis.map((a) => [a.ligne, a.statut]));
    const donnees = [...statuts].map(([ligne, textes]) => ({
      range: `legataires!${colStatut}${ligne}`,
      values: [[[...etapes(parLigne.get(ligne) ?? '').filter((s) => FAIT.test(s)), ...textes].join(' ; ')]],
    }));
    if (donnees.length) await google(`${SHEETS}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: donnees }) });
    console.log(`${donnees.length} statut(s) mis à jour.`);
  }

  const element = (r) =>
    `<li>${echapper(r.c.type)} : ${echapper(r.c.ligne[0])}, ${echapper(r.c.ligne[2])} ${echapper(r.c.ligne[3])}${r.erreur ? ` · refusée, nouvel essai lundi : ${echapper(r.erreur)}` : ''}</li>`;
  const cout = (envoyees.length * PRIX_HT).toFixed(2).replace('.', ',');
  const intro = transmettre
    ? `<p>${envoyees.length} lettres sont chez Merci Facteur, pour ${cout} € HT environ.</p><p>Si ton lien est en validation manuelle, ouvre « Vos envois » sur <a href="https://www.merci-facteur.com/pro/">merci-facteur.com</a> pour donner ton accord. En validation automatique, tu n'as rien à faire.</p>`
    : `<p>${courriers.length} lettres sont dans le PDF joint. Rien n'est posté.</p>${BRANCHE ? '' : '<p>Pour qu\'elles partent seules, il manque le lien Merci Facteur dans GitHub (secrets <b>MERCIFACTEUR_URL</b> et <b>MERCIFACTEUR_CLE</b>).</p>'}`;
  await prevenir(
    transmettre ? `${envoyees.length} lettres légataires chez Merci Facteur` : `${MODE === 'essai' ? 'Essai · ' : ''}${courriers.length} lettres légataires prêtes`,
    `<div style="${STYLE}">${intro}<ol>${resultats.map(element).join('')}</ol>${
      courriers.length > lot.length ? `<p>${courriers.length - lot.length} lettres attendent lundi prochain (plafond de ${MAX_LETTRES} par semaine).</p>` : ''
    }${manquants}</div>`,
    pdfJoint
  );
  console.log('Email envoyé à Samy.');
}

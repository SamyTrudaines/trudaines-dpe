/**
 * Envoi postal des courriers de la veille des légataires (scripts/legataires.mjs), sans
 * abonnement : Service Postal (offre API Volume, gratuite) imprime, met sous pli et poste
 * chaque lettre en écopli, payée à l'unité (1,23 € HT en 2026, api.servicepostal.com/tarifs).
 *
 * Lit l'onglet « legataires » de la feuille privée : chaque avis prioritaire (9e, 10e, 17e,
 * 18e) dont la colonne statut est vide donne un courrier au notaire (un seul par notaire quand
 * il règle plusieurs successions) et un courrier aux ayants droit, à l'adresse du défunt. La
 * signature dessinée de Samy est lue dans l'onglet « reglages » (B1), jamais dans le dépôt.
 * Pour écarter un avis (remise en main propre, bien déjà vendu), écrire n'importe quoi dans
 * son statut.
 *
 * Modes :
 *   essai (par défaut)  chaque lettre est prévisualisée chez Service Postal sans être validée :
 *                       rien n'est posté ni facturé, les liens vers les PDF partent à Samy ;
 *   reel                les lettres partent le jour même ; la colonne statut note « lettre
 *                       envoyée le ... », ou l'adresse qui manque.
 * Une clé de la sandbox (refusée en production) ne poste jamais rien, quel que soit le mode.
 * Dans tous les cas, Samy reçoit par email un PDF de toutes les lettres, signées, une par page.
 *
 * Le PDF de chaque lettre est imprimé par Chrome (présent sur les machines GitHub).
 * Le journal de GitHub Actions, public, ne montre que des nombres.
 *
 * Variables : GSC_JETON, GSC_FEUILLE (feuille), BREVO_API_KEY (email),
 * SERVICEPOSTAL_API_KEY (envoi), MODE, CHROME (chemin du navigateur, facultatif).
 * Lancer : node scripts/legataires-envoi.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lettreAyantsDroit, lettreNotaireGroupee } from './legataires.mjs';

const MODE = process.env.MODE === 'reel' ? 'reel' : 'essai';
const jeton = process.env.GSC_JETON;
const feuille = process.env.GSC_FEUILLE;
const CLE = process.env.SERVICEPOSTAL_API_KEY ?? '';
const PRODUCTION = 'https://prod-api.servicepostal.com';
const SANDBOX = 'https://sandbox-api.servicepostal.com';
/** Garde-fou de dépense : au-delà, les avis attendent la semaine suivante. */
const MAX_LETTRES = 40;
const SAMY = { email: 'samy.santamarina@trudaines.com', nom: 'Samy Santamarina' };
const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${feuille}`;
const EXPEDITEUR = {
  nom: 'Samy Santamarina',
  nom_societe: 'Trudaines',
  adresse_ligne1: '2 rue Livingstone',
  code_postal: '75018',
  ville: 'PARIS',
  pays: 'FRANCE',
};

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
<div class="pied">TRUDAINES · 2 RUE LIVINGSTONE, 75018 PARIS · SAMY.SANTAMARINA@TRUDAINES.COM · TRUDAINES.COM<br>MIGA SAS · SIREN 930 663 646 · CARTE PROFESSIONNELLE CPI 9201 2024 000 000 114</div>
</section>`;
}

/**
 * Les lettres en HTML, une page A4 chacune, prêtes pour une enveloppe à fenêtre. Service Postal
 * ajoute en plus son porte-adresse (insertion_page_adresse) : l'adresse de la lettre reste un ornement.
 */
export function lettresHtml(textes, signature, jour) {
  const date = new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${stylePolices()}${STYLE_LETTRE}</style></head><body>
${textes.map((t) => pageLettre(t, signature, date)).join('\n')}
</body></html>`;
}

export const lettreHtml = (texte, signature, jour) => lettresHtml([texte], signature, jour);

/** Le PDF de la lettre, imprimé par Chrome sans en-tête ni pied de page. */
function pdf(html) {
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

/** Hôte de l'API : la production, ou la sandbox si la clé n'est valable que là. */
let hote = PRODUCTION;
const sandbox = () => hote === SANDBOX;

async function appel(chemin, corps) {
  const essayer = () =>
    fetch(`${hote}${chemin}`, { method: 'POST', headers: { apiKey: CLE, 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  let reponse = await essayer();
  if ((reponse.status === 401 || reponse.status === 403) && hote === PRODUCTION) {
    hote = SANDBOX;
    reponse = await essayer();
    if (reponse.status === 401 || reponse.status === 403) hote = PRODUCTION;
  }
  return { ok: reponse.ok, status: reponse.status, json: await reponse.json().catch(() => ({})) };
}

/**
 * Une lettre chez Service Postal, en écopli noir et blanc. En réel elle part le jour même
 * (POST /lettres) ; en essai elle est seulement prévisualisée (POST /lettres/previsualiser),
 * sans validation, donc ni postée ni facturée.
 */
async function poster(courrier, html, reel) {
  const [nom, adresse, cp, ville] = courrier.ligne;
  let contenu;
  try {
    contenu = pdf(html);
  } catch (e) {
    return { erreur: e.message };
  }
  const { ok, status, json } = await appel(reel ? '/lettres' : '/lettres/previsualiser', {
    type_affranchissement: 'ecopli',
    couleur: 'nb',
    recto_verso: 'recto',
    placement_adresse: 'insertion_page_adresse',
    impression_expediteur: true,
    reference: `Legataires ${courrier.type}`,
    adresse_expedition: EXPEDITEUR,
    adresse_destination: { nom, adresse_ligne1: adresse, code_postal: cp, ville: ville.toUpperCase(), pays: 'FRANCE' },
    fichier: { format: 'pdf', contenu_base64: contenu },
  });
  if (!ok || !json.uid) return { erreur: json.message ?? `HTTP ${status}` };
  return { id: json.uid, prix: Number(json.total) || 0, pdf: json.fichier_previsualisation?.url };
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
  const avis = lignes
    .map((l, i) => ({ ...Object.fromEntries(entete.map((c, j) => [c, l[j] ?? ''])), ligne: i + 2 }))
    .filter((a) => a.priorite === 'oui' && !a.statut.trim())
    .map((a) => ({ ...a, publication: iso(a.publication) }));
  console.log(`${avis.length} avis prioritaire(s) sans statut. Mode ${MODE}, ${CLE ? 'Service Postal' : 'PDF seul'}.`);
  if (!avis.length) process.exit(0);

  const notaires = new Map();
  const incomplets = [];
  for (const a of avis) {
    const lieu = codeEtVille(a.ville_notaire, a.adresse_notaire);
    const cle = `${a.notaire}|${a.adresse_notaire}|${lieu.cp}`.toLowerCase();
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
  for (const a of avis) {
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
    ? `<p>Non repris, adresse à compléter dans la feuille puis statut à vider :</p><ul>${incomplets.map(({ a, motif }) => `<li>${echapper(a.defunt)} : ${motif}</li>`).join('')}</ul>`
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

  if (CLE) {
    const lot = courriers.slice(0, MAX_LETTRES);
    const resultats = [];
    for (const c of lot) resultats.push({ c, ...(await poster(c, lettreHtml(c.texte, signature, jour), MODE === 'reel')) });
    const poste = MODE === 'reel' && !sandbox();
    const reussis = resultats.filter((r) => r.id);
    const echecs = resultats.filter((r) => !r.id);
    const total = reussis.reduce((s, r) => s + r.prix, 0);
    console.log(`${reussis.length} lettre(s) ${poste ? 'postée(s)' : 'prévisualisée(s)'}, ${echecs.length} refusée(s), ${courriers.length - lot.length} reportée(s).`);
    if (poste) for (const r of reussis) noter(r.c, `lettre ${r.c.type} envoyée le ${jour}`);

    const ligne = (r) =>
      `<li>${echapper(r.c.type)} : ${echapper(r.c.ligne[0])}, ${echapper(r.c.ligne[2])} ${echapper(r.c.ligne[3])}${r.pdf ? ` · <a href="${echapper(r.pdf)}">la lettre</a>` : ''}${r.erreur ? ` · refusée : ${echapper(r.erreur)}` : ''}</li>`;
    await prevenir(
      poste ? `${reussis.length} courriers légataires postés` : `Essai · ${reussis.length} courriers légataires prêts`,
      `<div style="${STYLE}">
<p>${
        poste
          ? `${reussis.length} lettres partent aujourd'hui par Service Postal, pour ${total.toFixed(2).replace('.', ',')} € HT environ. Rien à faire de ton côté.`
          : `Essai : ${reussis.length} lettres sont prêtes chez Service Postal, rien n'est posté ni facturé${sandbox() ? ' (clé de test)' : ''}. Ouvre une lettre pour voir le rendu.`
      }</p>
<ul>${resultats.map(ligne).join('')}</ul>${
        courriers.length > lot.length ? `<p>${courriers.length - lot.length} courriers attendent la semaine prochaine (plafond de ${MAX_LETTRES}).</p>` : ''
      }${manquants}</div>`,
      pdfJoint
    );
  } else {
    const liste = courriers.map((c) => `<li>${echapper(c.type)} : ${echapper(c.ligne[0])}, ${echapper(c.ligne[2])} ${echapper(c.ligne[3])}</li>`).join('');
    await prevenir(
      `${MODE === 'essai' ? 'Essai · ' : ''}${courriers.length} lettres légataires prêtes`,
      `<div style="${STYLE}">
<p>${courriers.length} lettres sont dans le PDF joint, signées, une par page, prêtes pour une enveloppe à fenêtre.</p>
<p>Pour qu'elles partent seules chaque lundi, il manque la clé Service Postal dans GitHub (secret <b>SERVICEPOSTAL_API_KEY</b>).</p>
<ol>${liste}</ol>${manquants}</div>`,
      pdfJoint
    );
    if (MODE === 'reel') for (const c of courriers) noter(c, `lettre ${c.type} préparée le ${jour}, non postée`);
  }
  console.log('Email envoyé à Samy.');

  if (MODE === 'reel' && (!CLE || !sandbox())) {
    for (const { a, motif } of incomplets) statuts.set(a.ligne, [...(statuts.get(a.ligne) ?? []), `non repris : ${motif}`]);
    const donnees = [...statuts].map(([ligne, textes]) => ({ range: `legataires!${colStatut}${ligne}`, values: [[textes.join(' ; ')]] }));
    if (donnees.length) await google(`${SHEETS}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: donnees }) });
    console.log(`${donnees.length} statut(s) mis à jour.`);
  }
}

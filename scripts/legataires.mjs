/**
 * Veille des légataires universels à Paris, pour écrire au notaire chargé de la
 * succession avant que le bien ne parte ailleurs.
 *
 * Source : les avis de saisine de légataire universel (article 1007 du Code
 * civil, article 1378-1 du code de procédure civile) que les notaires publient
 * dans les journaux d'annonces légales. Deux sources couvrent l'essentiel de Paris :
 * - le Journal spécial des sociétés, qui en publie le plus : son API publique
 *   (celle de jss.fr) donne les avis de type « Envoi en possession » du plus récent
 *   au plus ancien, cent par page, puis le texte de chacun ;
 * - annonces-legales.fr (Les Echos, Le Parisien, Libération). Son robots.txt
 *   interdit les pages filtrées (?department=) : le script ne lit que la liste
 *   générale de Paris, page par page, puis chaque avis « Testament / Succession ».
 * Le Figaro, Actu.fr et L'Itinérant en publient quelques-uns de plus, non suivis.
 *
 * Le dépôt est public : aucun nom ni aucune adresse n'est écrit ici ni dans le
 * journal de GitHub Actions, qui ne montre que des nombres. Les avis vont dans
 * l'onglet « legataires » de la feuille Google privée de Samy (la même que le
 * relevé Search Console, partagée avec le compte de service) et dans un email
 * à Samy, avec pour chaque avis des arrondissements visés les deux courriers :
 * au notaire, et aux ayants droit à l'adresse du défunt. L'envoi postal suit dans
 * scripts/legataires-envoi.mjs.
 * Courrier postal seulement : la prospection par email d'un particulier exige
 * son accord préalable.
 *
 * Variables :
 *   GSC_JETON, GSC_FEUILLE  accès à la feuille (absents : essai, rien n'est écrit)
 *   BREVO_API_KEY           envoi de l'email à Samy (absente : pas d'email)
 *   JOURS                   profondeur de lecture en jours, 10 par défaut
 *
 * Lancer : node scripts/legataires.mjs
 */
import { readFileSync } from 'node:fs';

const SITE = 'https://www.annonces-legales.fr';
const JSS = 'https://server.jss.fr/myjss/wordpress/announcement';
const JSS_ENVOI_EN_POSSESSION = 114974;
const LISTE = '/consultation/ile-de-france/paris-75';
const JOURS = Number(process.env.JOURS) || 10;
const PAGES_MAX = 40;
const ONGLET = 'legataires';
const ENTETE = [
  'publication', 'journal', 'code_postal', 'priorite', 'defunt', 'adresse', 'deces',
  'notaire', 'ville_notaire', 'adresse_notaire', 'crpcen', 'statut', 'lien', 'texte',
];
/** Arrondissements où Trudaines cherche ses mandats en priorité. */
const PRIORITAIRES = ['75009', '75010', '75017', '75018'];
const SAMY = { email: 'samy.santamarina@trudaines.com', nom: 'Samy Santamarina' };

const jeton = process.env.GSC_JETON;
const feuille = process.env.GSC_FEUILLE;
const cleBrevo = process.env.BREVO_API_KEY;
const essai = !jeton || !feuille;

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

async function page(chemin) {
  const reponse = await fetch(`${SITE}${chemin}`, {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; TrudainesVeille/1.0; +https://www.trudaines.com)',
      'accept-language': 'fr-FR,fr;q=0.9',
    },
  });
  // Le chemin d'un avis porte parfois le nom du défunt : le journal public n'en garde que le numéro.
  if (!reponse.ok) throw new Error(`GET ${chemin.replace(/[^/]*-(\d+)$/, '…-$1')} : HTTP ${reponse.status}`);
  await attendre(1500);
  return reponse.text();
}

const texteBrut = (html) =>
  html
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#039;|&rsquo;|&#8217;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « 23/11/2025 » ou « 23 novembre 2025 » vers 2025-11-23. */
const iso = (date) => {
  const longue = date?.toLowerCase().match(/^(\d{1,2})(?:er)?\s+(\p{L}+)\s+(\d{4})$/u);
  if (longue && MOIS.includes(longue[2])) {
    return `${longue[3]}-${String(MOIS.indexOf(longue[2]) + 1).padStart(2, '0')}-${longue[1].padStart(2, '0')}`;
  }
  return date ? date.split('/').reverse().join('-') : '';
};

/** Lignes du tableau de la liste parisienne : date, lien, journal, typologie. */
export function lignesDeListe(html) {
  return [...html.matchAll(/<tr class="tr__action">([\s\S]*?)<\/tr>/g)].map(([, ligne]) => {
    const cellules = [...ligne.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, c]) => c);
    return {
      publication: iso(texteBrut(cellules[0] ?? '')),
      lien: SITE + (cellules[1]?.match(/href="([^"]+)"/)?.[1] ?? ''),
      journal: texteBrut(cellules[3] ?? ''),
      type: texteBrut(cellules[4] ?? ''),
    };
  });
}

const TYPES_DE_VOIE = 'rue|avenue|boulevard|bd|place|quai|cours|chemin|route|impasse|square|allée|esplanade|passage|villa|faubourg|cité|sente|rond-point';
const NUMERO = String.raw`\d{1,4}(?:\s*[-,/]\s*\d{1,4})?(?:\s*(?:bis|ter|quater|[A-D](?=\s*,)))?`;
/** Une voie numérotée, arrêtée à la ponctuation ou aux mots qui reprennent la phrase de l'avis. */
const VOIE = new RegExp(
  String.raw`(?<![\d-])${NUMERO}\s*,?\s+(?:${TYPES_DE_VOIE})\s[^,.;()]{2,50}?(?=\s*(?:,|\.|;|\(|$)|\s(?:à|référence|réf|CRPCEN|code|identifiée?|dont|titulaire|immatriculée?|sous|en charge|chargée?|suivant|reçue?|notaires?|dans|pour|le\s\d|a\s)(?=\s|$|\d))`,
  'gi'
);
const ORDINAUX = ['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième', 'onzième', 'douzième', 'treizième', 'quatorzième', 'quinzième', 'seizième', 'dix-septième', 'dix-huitième', 'dix-neuvième', 'vingtième'];
const cpArrondissement = (rang) => (rang >= 1 && rang <= 20 ? `750${String(rang).padStart(2, '0')}` : '');

/** Une ligne d'adresse que La Poste peut servir : un numéro, un type de voie, un nom, et rien de la phrase de l'avis. */
export function ligneDeVoieValide(ligne) {
  return (
    new RegExp(String.raw`^(?:[^,\d]{0,40},\s*)?${NUMERO}\s*,?\s+(?:${TYPES_DE_VOIE})\s\S.{1,50}$`, 'i').test(ligne ?? '') &&
    !/\b(?:consenti|institu|legs|légataire|notaire|office|domicili|demeurant|identifi|titulaire|crpcen|testament|numéro|arrondissement)/i.test(ligne)
  );
}

/** Une ville plausible : pas un morceau de phrase. */
export const villeValide = (ville) => /^\p{L}[\p{L}' ’-]{1,38}$/u.test(ville ?? '') && !/\b(?:sein|office|soci[ée]t[ée]|sis|selarl|sas|notaires?)\b/i.test(ville);

/** Nom de famille d'un notaire : « Maître Marie LE BRUN » donne « BRUN ». */
const nomDeFamille = (notaire) => (notaire ?? '').replace(/^(?:ma[îi]tre|me)\.?\s+/i, '').split(',')[0].trim().split(/\s+/).at(-1);

/**
 * Adresse de l'étude : la voie imprimée après une mention du notaire, avec sa ville et son code
 * postal. La lecture s'arrête à un confrère, à une personne ou à un domicile : mieux vaut aucune
 * adresse que celle d'un autre.
 */
export function adresseEtude(texte, notaire) {
  const nom = nomDeFamille(notaire);
  if (!nom || nom.length < 3) return null;
  const plat = (texte ?? '').replace(/\s+/g, ' ');
  for (const mention of [...plat.matchAll(new RegExp(nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'))].reverse()) {
    const debut = mention.index + nom.length;
    const suite = plat
      .slice(debut, debut + 480)
      .split(/\s(?:Ma[îi]tre|MA[ÎI]TRE|Me|Madame|Monsieur|Mademoiselle|Mme|Mlle|M\.)\s+[A-ZÀ-Ý]|\s(?:ayant\s+)?(?:demeur|domicili)|\s[Nn][ée]e?\s+(?:à|le)\s|\s[Dd][ée]c[ée]d/)[0];
    for (const voie of suite.matchAll(VOIE)) {
      const avant = suite.slice(0, voie.index);
      const apres = suite.slice(voie.index + voie[0].length, voie.index + voie[0].length + 40);
      const lieu =
        apres.match(/^\s*,?\s*à\s+([^,(]{2,40}?)\s*\((\d{5})\)/) ?? avant.match(/^.*\s(?:à|au)\s+([^,(]{2,40}?)\s*\((\d{5})\)[\s,.–-]*$/i);
      const arrondissement = avant.match(/\bparis\s*\(?\s*(\d{1,2})\s*(?:er|ème|eme|è|e)(?![\p{L}])[^,]{0,20}[\s,]*$/iu)?.[1];
      const ordinal = avant.match(/\bparis\s*\(\s*([a-zè-]+)\s+arrondissement\s*\)[\s,]*$/i)?.[1]?.toLowerCase();
      const cp = cpArrondissement(arrondissement ? Number(arrondissement) : ORDINAUX.indexOf(ordinal) + 1);
      const adresse_notaire = voie[0].replace(/\s+/g, ' ').trim();
      const ville = lieu?.[2].startsWith('75') ? 'Paris' : lieu?.[1].trim();
      if (lieu && villeValide(ville)) return { adresse_notaire, ville_notaire: `${lieu[2]} ${ville}` };
      if (!lieu && cp) return { adresse_notaire, ville_notaire: `${cp} Paris` };
    }
  }
  return null;
}

const PARTICULE = String.raw`(?:de|du|des|la|le|van|von|d['’])`;
const MOT_NOM = String.raw`(?!Notaire|NOTAIRE)\p{Lu}[\p{L}'’.-]*`;
const NOM = String.raw`(?:${PARTICULE}\s*)*${MOT_NOM}(?:\s+(?:${PARTICULE}\s*)*${MOT_NOM}){0,8}`;

/** Notaires à qui adresser l'opposition, dans l'ordre de l'avis ; « susnommé » seul renvoie au dernier nommé avant. */
export function notairesCharges(plat) {
  const maitres = [...plat.matchAll(new RegExp(String.raw`\b(?:Ma[îi]tre|MA[ÎI]TRE|Me)\.?\s+(${NOM})`, 'gu'))];
  const phrases = [...plat.matchAll(/oppositions?\b(?=.{0,260}?(?:aupr[èe]s|entre les mains))/gi)];
  const debut = phrases.at(-1)?.index;
  // « Me X » se lit « Maître Prénom X » quand l'avis le nomme ainsi ailleurs.
  const complet = (nom) => maitres.map((m) => m[0].trim()).filter((m) => nomDeFamille(m) === nomDeFamille(nom)).sort((a, b) => b.length - a.length)[0] ?? nom;
  if (debut === undefined) return maitres.slice(-1).map((m) => complet(m[0].trim()));
  const apres = maitres.filter((m) => m.index > debut && m.index < debut + 520);
  const choisis = apres.length ? apres : maitres.filter((m) => m.index < debut).slice(-1);
  return choisis.map((m) => complet(m[0].trim()));
}

const CIVILITE = String.raw`(?:M\.|Mme|Mlle|Madame|Monsieur|Mademoiselle)`;
/** La personne décédée : jamais le conjoint, l'ex-conjoint ou le veuf cité dans la même phrase. */
const DEFUNT = new RegExp(
  String.raw`(?<!(?:\b(?:de|d'|avec|et|[ée]poux|[ée]pouse|veuve|veuf)\s))(${CIVILITE}\s+(?:${MOT_NOM}(?:,\s*${MOT_NOM}){1,5}\s+\p{Lu}{2,}[\p{Lu}'’-]*|${NOM})(?:\s*\([^)]{3,80}\)|\s+n[ée]e\s+(?!à\b|le\b)${NOM})?)(?=[\s,(;])(?:[^.]|(?<=\bM)\.){0,320}?(?:demeurant|ayant demeur[ée]|domicili)`,
  'u'
);

/** Champs d'un avis (page d'annonces-legales.fr ou texte du JSS), tels qu'imprimés ; vide quand le texte ne les donne pas. */
export function lireAvis(html) {
  const bloc = html.includes('class="ad-text-wrapper">')
    ? html.split('class="ad-text-wrapper">')[1].split('La présentation de votre annonce')[0]
    : html;
  const texte = texteBrut(bloc).replace(/\n+/g, ' ');
  const plat = texte.replace(/\s+/g, ' ');
  const defunt =
    plat.match(DEFUNT)?.[1] ??
    plat.match(/([A-ZÀ-Ý][A-ZÀ-Ý' -]{1,40}\s*\([^)]{3,80}\))\s*,?\s*(?:en son vivant\s+)?(?:demeurant|domicili)/)?.[1] ??
    '';
  const domicile =
    plat.match(
      /(?:demeurant|ayant demeur[ée]|domicili[ée]e?)\s+(?:(?:en|de) son vivant\s+)?(?:à|au|a)\s+(.{5,200}?)(?:\s*[,;]?\s*n[ée]e?\s+(?:à|le|en)\s|\.\s(?!\d)|\.$|\s*[,;]?\s*d[ée]c[ée]d|\s*,?\s+(?:a|à)\s+(?:consenti|institu|par\s|l[ée]gu)|\s*;)/i
    )?.[1] ?? '';
  // « demeurant à X (maison de retraite), mais domiciliée fiscalement à Y » : le logement est à Y.
  const adresse = domicile.replace(/^.*\bmais\s+(?:[^,]{0,20}\s)?(?:domicili[ée]e?|r[ée]sida?nte?)[^,]{0,20}?\s+à\s+/i, '').replace(/[\s,;]+(?:et|est)?$/, '');
  const codePostal = adresse.match(/\b75(?:0\d{2}|116)\b/)?.[0] ?? cpArrondissement(Number(adresse.match(/^paris\s*\(?\s*(\d{1,2})\s*(?:er|ème|eme|è|e)(?!\p{L})/iu)?.[1]));
  const deces = plat.match(/d[ée]c[ée]d[ée]e?\s.{0,160}?\ble\s+(\d{2}\/\d{2}\/\d{4}|\d{1,2}(?:er)?\s+\p{L}+\s+\d{4})/iu)?.[1] ?? '';
  const charges = notairesCharges(plat);
  const lus = charges.map((notaire) => ({ notaire, etude: adresseEtude(plat, notaire) }));
  const { notaire, etude } = lus.find((n) => n.etude) ?? lus[0] ?? { notaire: '', etude: null };
  return {
    legs: /l[ée]gataire\s+(?:à titre\s+)?universel|legs\s+universel/i.test(plat),
    defunt: defunt.trim(),
    adresse: adresse.trim(),
    code_postal: codePostal,
    deces: iso(deces),
    notaire,
    ville_notaire: etude?.ville_notaire ?? '',
    adresse_notaire: etude?.adresse_notaire ?? '',
    crpcen: plat.match(/CRPCEN\s*(?:n°|:)?\s*:?\s*(\d{5})/i)?.[1] ?? '',
    texte: plat.slice(0, 2000),
  };
}

/** annonces-legales.fr : avis « Testament / Succession » publiés depuis la date limite. */
async function avisAnnoncesLegales(limite) {
  const retenus = [];
  for (let n = 1; n <= PAGES_MAX; n += 1) {
    const lignes = lignesDeListe(await page(n === 1 ? LISTE : `${LISTE}/${n}`));
    if (!lignes.length) throw new Error(`page ${n} sans annonce lisible : la structure du site a changé`);
    retenus.push(...lignes.filter((l) => l.publication >= limite && /testament|succession/i.test(l.type)));
    if (lignes.at(-1).publication < limite) {
      console.log(`annonces-legales.fr : ${n} page(s) lue(s) jusqu'au ${limite}.`);
      return retenus.map((l) => ({ ...l, lire: () => page(l.lien.slice(SITE.length)) }));
    }
  }
  console.log(`annonces-legales.fr : arrêt à ${PAGES_MAX} pages, lecture incomplète.`);
  return retenus.map((l) => ({ ...l, lire: () => page(l.lien.slice(SITE.length)) }));
}

async function jss(chemin) {
  const reponse = await fetch(`${JSS}/${chemin}`, {
    headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; TrudainesVeille/1.0; +https://www.trudaines.com)' },
  });
  if (!reponse.ok) throw new Error(`JSS ${chemin.split('?')[0]} : HTTP ${reponse.status}`);
  const texte = await reponse.text();
  if (!texte.trimStart().startsWith('{')) throw new Error(`JSS ${chemin.split('?')[0]} : réponse non JSON, l'API a changé`);
  await attendre(1000);
  return JSON.parse(texte);
}

/** Plus longue chaîne d'une réponse : le texte de l'avis, quel que soit le nom du champ. */
const plusLongue = (valeur) =>
  typeof valeur === 'string'
    ? valeur
    : Object.values(valeur ?? {}).map(plusLongue).reduce((a, b) => (b.length > a.length ? b : a), '');

/**
 * JSS : avis « Envoi en possession » parus à Paris depuis la date limite. La liste par type
 * (related) est complète, du plus récent au plus ancien ; la recherche plein texte manque les
 * avis rédigés sans l'expression « envoi en possession ».
 */
async function avisJss(limite) {
  const content = [];
  for (let n = 0; n < 5; n += 1) {
    const { content: page = [] } = await jss(
      `related?page=${n}&pageSize=100&excludeAnnouncementId=0&noticeTypeId=${JSS_ENVOI_EN_POSSESSION}`
    );
    if (!page.length && !n) throw new Error('JSS : liste vide, l\'API a changé');
    content.push(...page);
    if (!page.length || page.at(-1).publicationDate < limite) break;
  }
  const retenus = content.filter(
    (a) =>
      a.department?.code === '75' &&
      a.publicationDate >= limite &&
      (a.noticeTypes ?? []).some((t) => t.id === JSS_ENVOI_EN_POSSESSION)
  );
  console.log(`JSS : ${content.length} avis « Envoi en possession » lus, ${retenus.length} à Paris depuis le ${limite}.`);
  return retenus.map((a) => ({
    publication: a.publicationDate,
    journal: 'le Journal spécial des sociétés',
    lien: `https://jss.fr/announcement/${a.id}`,
    nom: a.affaireLabel?.replace(/\s+/g, ' ').trim() ?? '',
    lire: async () => plusLongue(await jss(`unique?announcementId=${a.id}`)),
  }));
}

const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${feuille}`;

async function google(url, options = {}) {
  const reponse = await fetch(url, {
    ...options,
    headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
  });
  if (!reponse.ok) throw new Error(`${options.method ?? 'GET'} ${url} : HTTP ${reponse.status} ${await reponse.text()}`);
  return reponse.json();
}

/** Crée l'onglet au premier passage ; renvoie les liens déjà écrits. */
async function liensConnus() {
  const { sheets = [] } = await google(`${SHEETS}?fields=sheets.properties.title`);
  if (!sheets.some((s) => s.properties.title === ONGLET)) {
    await google(`${SHEETS}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: ONGLET } } }] }),
    });
    await google(`${SHEETS}/values/${ONGLET}!A1?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [ENTETE] }) });
    return new Set();
  }
  const colonne = String.fromCharCode(65 + ENTETE.indexOf('lien'));
  const { values = [] } = await google(`${SHEETS}/values/${ONGLET}!${colonne}2:${colonne}`);
  return new Set(values.flat());
}

async function ajouter(avis) {
  const lignes = avis.map((a) => ENTETE.map((c) => a[c] ?? ''));
  await google(`${SHEETS}/values/${ONGLET}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST',
    body: JSON.stringify({ values: lignes }),
  });
}

const echapper = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dateLongue = (d) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
/** « PARIS 12e (75012), 14 rue Santerre » devient « 14 rue Santerre, 75012 Paris ». */
export function adressePostale(adresse) {
  const parisienne = adresse.match(/^PARIS[^(]*\((75\d{3})\)\s*,?\s*(.+)$/i);
  if (parisienne) return `${parisienne[2]}, ${parisienne[1]} Paris`;
  const [, rang, voie] = adresse.match(/^PARIS\s*\(?\s*(\d{1,2})\s*(?:er|ème|eme|è|e)(?!\p{L})(?:\s*arrondissement)?\s*\)?\s*,?\s*(.+)$/iu) ?? [];
  return cpArrondissement(Number(rang)) ? `${voie}, ${cpArrondissement(Number(rang))} Paris` : adresse;
}

/** Adresse sur deux lignes pour l'enveloppe. */
const surDeuxLignes = (adresse) => adresse.replace(/,\s*(\d{5}\s[^,]+)$/, '\n$1');

const SIGNATURE = 'Samy Santamarina\nTrudaines\n2 rue Livingstone, 75018 Paris\n06 20 46 59 12 · samy.santamarina@trudaines.com';

/** « de Marie », « d'Annie ». */
const de = (nom) => (/^[aeiouyhàâéèêîôû]/i.test(nom) ? `d'${nom}` : `de ${nom}`);

/** « 16, rue Paul Féval, 75018 Paris » et « 10-14 rue Baudelique, 75018 Paris » donnent le nom de la rue. */
const rue = (adresse) => adresse.replace(/^\d+(?:\s*[-/]\s*\d+)?\s*(?:bis|ter)?\s*,?\s*/i, '').split(',')[0].trim();

/** Ventes DVF de la rue du bien (src/data/rues.json), pour citer un chiffre que le lecteur peut vérifier. */
let donneesRues;
export function ventesDeLaRue(a) {
  donneesRues ??= JSON.parse(readFileSync(new URL('../src/data/rues.json', import.meta.url), 'utf8'));
  const nom = rue(a.adresse ?? '');
  const cp = a.code_postal || a.adresse?.match(/\b(75\d{3})\b/)?.[1];
  if (!nom || !cp) return null;
  const base = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const candidats = [base, base.replace(/^bd-/, 'boulevard-').replace(/^av-/, 'avenue-'), base.replace('faubourg', 'fbg')];
  const fiche = donneesRues.rues.find((r) => candidats.some((c) => r.slug === `${c}-${cp.slice(-2)}`));
  return fiche ? { nom, ventes: fiche.ventes, periode: donneesRues.periode, lien: `trudaines.com/prix-immobilier/${fiche.slug}` } : null;
}

/** La phrase sur les ventes : chiffrée quand la rue est connue, sinon la source seule. */
function preuve(a) {
  const v = ventesDeLaRue(a);
  if (!v) return "Il s'appuie sur les ventes enregistrées par les services fiscaux (DVF) dans la rue et ses voisines.";
  return `Il s'appuie sur les ${v.ventes} ventes signées ${v.nom} de ${v.periode}, dont le relevé est en ligne sur ${v.lien}.`;
}

const EN_LETTRES = { 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six' };
/** Conditions de l'avis de valeur (CLAUDE.md) : offert si le bien se vend dans les trois mois, 300 € TTC sinon. */
const CONDITIONS = "L'avis de valeur est offert si le bien est vendu dans les trois mois. Sinon, il coûte 300 € TTC.";
const POLITESSE_NOTAIRE = 'Je vous prie de croire, Maître, à mes sentiments respectueux.';
const CLES =
  "Le légataire vit souvent loin et découvre l'appartement. Il peut me laisser les clés : visites et diagnostics se font sans lui, et votre étude reçoit un dossier complet pour l'avant-contrat.";

/** Courrier au notaire chargé de la succession. */
export function lettreNotaire(a) {
  const ou = rue(a.adresse ?? '');
  return [
    [a.notaire || 'Maître', a.adresse_notaire, a.ville_notaire].filter(Boolean).join('\n'),
    `Objet : succession ${de(a.defunt || 'votre client')}${a.adresse ? `, ${a.adresse}` : ''}`,
    'Maître,',
    `L'avis de saisine paru le ${dateLongue(a.publication)} dans ${a.journal} concerne une personne domiciliée ${ou || 'dans mon secteur'}. Si l'appartement fait partie de la succession, la déclaration en demandera la valeur vénale au jour du décès.`,
    `Je peux visiter le bien et vous remettre un avis de valeur écrit 24 heures après. ${preuve(a)}`,
    CLES,
    `${CONDITIONS} S'il vous semble utile, donnez mon numéro au légataire : 06 20 46 59 12.`,
    POLITESSE_NOTAIRE,
    SIGNATURE,
  ].join('\n\n');
}

/** Un seul courrier au notaire qui règle plusieurs des successions. */
export function lettreNotaireGroupee(liste) {
  if (liste.length === 1) return lettreNotaire(liste[0]);
  const [a] = liste;
  const preuves = liste.map((x) => ventesDeLaRue(x)).filter(Boolean);
  return [
    [a.notaire || 'Maître', a.adresse_notaire, a.ville_notaire].filter(Boolean).join('\n'),
    `Objet : successions ${liste.map((x) => `${de(x.defunt || 'votre client')}${x.adresse ? `, ${x.adresse}` : ''}`).join(' et ')}`,
    'Maître,',
    `Votre étude a publié ${EN_LETTRES[liste.length] ?? liste.length} avis de saisine pour des personnes domiciliées dans mon secteur : ${liste.map((x) => `${rue(x.adresse ?? '') || 'adresse non précisée'} (${dateLongue(x.publication)})`).join(', ')}. Quand l'appartement fait partie de la succession, la déclaration en demandera la valeur vénale au jour du décès.`,
    `Je peux visiter les biens et vous remettre pour chacun un avis de valeur écrit 24 heures après. Il s'appuie sur les ventes enregistrées par les services fiscaux (DVF) dans la rue.${preuves.length ? ` Les relevés sont en ligne : ${preuves.map((v) => `${v.lien} (${v.ventes} ventes)`).join(', ')}.` : ''}`,
    "Les légataires vivent souvent loin et découvrent les lieux. Ils peuvent me laisser les clés : visites et diagnostics se font sans eux, et votre étude reçoit des dossiers complets pour les avant-contrats.",
    `${CONDITIONS} S'il vous semble utile, donnez mon numéro aux légataires : 06 20 46 59 12.`,
    POLITESSE_NOTAIRE,
    SIGNATURE,
  ].join('\n\n');
}

/** Courrier aux ayants droit, à l'adresse du défunt. */
export function lettreAyantsDroit(a) {
  const v = ventesDeLaRue(a);
  return [
    `Aux ayants droit ${de(a.defunt || 'la succession')}${a.adresse ? `\n${surDeuxLignes(a.adresse)}` : ''}`,
    'Madame, Monsieur,',
    `J'écris à cette adresse sans savoir qui ouvrira ma lettre. Si c'est vous qui veillez sur la succession ${de(a.defunt || 'du défunt')}, permettez-moi d'abord de vous présenter mes condoléances.`,
    "Je m'appelle Samy Santamarina et je dirige Trudaines, une agence immobilière du 18e arrondissement.",
    `Si l'appartement fait partie de la succession, le notaire vous demandera tôt ou tard ce qu'il vaut. Je peux vous le dire, sans engagement, ${
      v
        ? `à partir des ${v.ventes} ventes signées ${v.nom} de ${v.periode}. Leur relevé est en ligne sur ${v.lien}.`
        : 'à partir des ventes réellement signées dans la rue et ses voisines.'
    }`,
    "Si vous habitez loin de Paris, vous pouvez me confier les clés. Je m'occupe des visites sur place et je vous appelle à chaque étape.",
    "L'avis de valeur écrit est offert si vous vendez dans les trois mois. Sinon, il coûte 300 € TTC.",
    'Rien ne presse. Le jour où vous voudrez en parler, je suis au 06 20 46 59 12.',
    'Bien à vous,',
    SIGNATURE,
  ].join('\n\n');
}

function message(avis) {
  const prioritaires = avis.filter((a) => a.priorite === 'oui');
  const bloc = (titre, corps) =>
    `<h3 style="margin:28px 0 8px;font-family:Georgia,serif;font-size:17px;color:#1d1d1b">${echapper(titre)}</h3>` +
    `<pre style="margin:0 0 16px;padding:16px;border:1px solid #e3e3e0;white-space:pre-wrap;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#1d1d1b">${echapper(corps)}</pre>`;
  const fiches = prioritaires
    .map(
      (a) =>
        `<h2 style="margin:36px 0 4px;font-family:Georgia,serif;font-size:20px;color:#1d1d1b">${echapper(a.defunt || 'Défunt non nommé')}, ${echapper(a.code_postal)}</h2>` +
        `<p style="margin:0 0 8px;font-size:13px;color:#5f6268">${echapper(a.adresse)} · décès ${echapper(dateLongue(a.deces))} · <a href="${echapper(a.lien)}">avis du ${echapper(dateLongue(a.publication))}</a></p>` +
        bloc('Au notaire', lettreNotaire(a)) +
        bloc('Aux ayants droit', lettreAyantsDroit(a)) +
        `<p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#5f6268">Avis tel que publié, pour vérifier le notaire : ${echapper(a.texte)}</p>`
    )
    .join('');
  const autres = avis
    .filter((a) => a.priorite !== 'oui')
    .map((a) => `<li>${echapper(a.code_postal || 'arrondissement non lu')} · ${echapper(a.defunt)} · ${echapper(a.notaire)} <a href="${echapper(a.lien)}">avis</a></li>`)
    .join('');
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#ffffff;font-family:Helvetica,Arial,sans-serif">
<div style="max-width:680px;margin:0 auto;padding:32px 24px;color:#1d1d1b;font-size:15px;line-height:1.6">
  <p>${prioritaires.length} avis dans le 9e, le 10e, le 17e ou le 18e, ${avis.length - prioritaires.length} ailleurs dans Paris.${essai ? ' Essai : rien n’est écrit dans la feuille.' : ' Tout est dans l’onglet « legataires » de la feuille.'}</p>
  <p>Les lettres partent demain matin. Pour écarter une succession, écris aujourd'hui « à écarter » dans sa colonne statut.</p>
  ${fiches}
  ${autres ? `<h2 style="margin:36px 0 8px;font-family:Georgia,serif;font-size:18px">Ailleurs</h2><ul>${autres}</ul>` : ''}
</div></body></html>`;
}

async function prevenir(avis) {
  if (!cleBrevo) return console.log('BREVO_API_KEY absente : pas d’email.');
  const n = avis.filter((a) => a.priorite === 'oui').length;
  const reponse = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': cleBrevo, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Veille Trudaines', email: SAMY.email },
      to: [SAMY],
      subject: `${essai ? 'Essai · ' : ''}Légataires universels : ${n} avis dans tes arrondissements, ${avis.length} à Paris`,
      htmlContent: message(avis),
      tags: ['veille-legataires'],
    }),
  });
  if (!reponse.ok) throw new Error(`Brevo smtp/email : HTTP ${reponse.status} ${await reponse.text()}`);
  console.log('Email envoyé à Samy.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const limite = new Date(Date.now() - JOURS * 86400000).toISOString().slice(0, 10);
  const lignes = [...(await avisJss(limite)), ...(await avisAnnoncesLegales(limite))];
  const connus = essai ? new Set() : await liensConnus();
  const nouveaux = lignes.filter((l) => !connus.has(l.lien));
  console.log(`${lignes.length} avis de succession sur ${JOURS} jours, ${nouveaux.length} nouveau(x).`);

  const avis = [];
  for (const { lire, nom, ...ligne } of nouveaux) {
    const champs = lireAvis(await lire());
    if (!champs.legs) continue;
    avis.push({
      ...ligne,
      ...champs,
      defunt: champs.defunt || nom || '',
      adresse: adressePostale(champs.adresse),
      priorite: PRIORITAIRES.includes(champs.code_postal) ? 'oui' : '',
      statut: '',
    });
  }
  const parArrondissement = avis.reduce((t, a) => ({ ...t, [a.code_postal || 'hors Paris']: (t[a.code_postal || 'hors Paris'] ?? 0) + 1 }), {});
  console.log(`${avis.length} legs universel(s) :`, JSON.stringify(parArrondissement));

  if (!avis.length) process.exit(0);
  if (!essai) await ajouter(avis);
  await prevenir(avis);
}

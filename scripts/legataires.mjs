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

const ABREGES = { St: 'Saint', Ste: 'Sainte', Dr: 'Docteur', Pr: 'Professeur', Gal: 'Général', Mal: 'Maréchal', Cdt: 'Commandant', Col: 'Colonel', Av: 'Avenue', Bd: 'Boulevard', Bld: 'Boulevard' };
/** Espaces simples, et abréviations développées : leur point couperait l'adresse (« 2 rue St. Vincent »). */
const aplatir = (texte) =>
  (texte ?? '').replace(/\s+/g, ' ').replace(/(?<![\p{L}])(St|Ste|Dr|Pr|Gal|Mal|Cdt|Col|Av|Bd|Bld)\.\s?(?=[\p{L}])/gu, (_, m) => `${ABREGES[m]} `);

/** Une ligne d'adresse que La Poste peut servir : un numéro, un type de voie, un nom, et rien de la phrase de l'avis. */
export function ligneDeVoieValide(ligne) {
  return (
    new RegExp(String.raw`^(?:[^,\d]{0,40},\s*)?${NUMERO}\s*,?\s+(?:${TYPES_DE_VOIE})\s\S.{1,50}$`, 'i').test(ligne ?? '') &&
    !/\b(?:consenti|institu|legs|légataire|notaire|office|domicili|demeurant|identifi|titulaire|crpcen|testament|numéro|arrondissement|célibataire|retrait|veu[fv]|épou|divorc|nationalité|lequel|laquelle|succession)/i.test(ligne) &&
    !/(?:\s|['’])(?:st|ste|dr|pr|gal|mal|cdt|col|du|de|des|d|la|le|les|l|et|est|a|à)$/i.test(ligne)
  );
}

/** Une ville plausible : pas un morceau de phrase. */
export const villeValide = (ville) => /^\p{L}[\p{L}' ’-]{1,38}$/u.test(ville ?? '') && !/\b(?:sein|office|soci[ée]t[ée]|sis|selarl|sas|notaires?)\b/i.test(ville);

/** Nom de famille d'un notaire : « Maître Marie LE BRUN » donne « BRUN ». */
const nomDeFamille = (notaire) => (notaire ?? '').replace(/^(?:ma[îi]tre|me)\.?\s+/i, '').split(',')[0].trim().split(/\s+/).at(-1);

/** Ce qui clôt la présentation d'un notaire : l'adresse imprimée ensuite est celle d'un autre. */
const FIN_ETUDE = new RegExp(
  [
    String.raw`\s(?:Ma[îi]tre|MA[ÎI]TRE|Me|Madame|Monsieur|Mademoiselle|Mme|Mlle|M\.)\s+\p{Lu}`,
    String.raw`\s(?:ayant\s+)?(?:demeur|domicili|r[ée]sidant)`,
    String.raw`\s[Nn][ée]e?\s+(?:à|le)\s`,
    String.raw`\s[Dd][ée]c[ée]d`,
    String.raw`[Ll][ée]gataire|LEGATAIRE|[Aa]ssociation|[Ff]ondation|[Gg]reffe|[Tt]ribunal|[Pp]our avis`,
    String.raw`\s(?:et|rang|minutes)\s+(?:de|à)\s+l['’][Oo]ffice`,
    String.raw`\sle\s+\d{1,2}(?:er)?\s+\p{L}+\s+\d{4}|\sen date du\s`,
  ].join('|'),
  'u'
);

const PARTICULE = String.raw`(?:de|du|des|la|le|van|von|d['’])`;
const MOT_NOM = String.raw`(?!Notaire|NOTAIRE)\p{Lu}[\p{L}'’.-]*`;
const NOM = String.raw`(?:${PARTICULE}\s*)*${MOT_NOM}(?:\s+(?:${PARTICULE}\s*)*${MOT_NOM}){0,8}`;
const MAITRE = String.raw`(?<!\p{L})(?:Ma[îi]tre|MA[ÎI]TRE|Me)\.?\s+(${NOM})`;

/**
 * Adresse de l'étude : la voie imprimée après une mention du notaire, avec sa ville et son code
 * postal. La lecture s'arrête à un confrère, à une personne, à un domicile ou à un autre
 * organisme : mieux vaut aucune adresse que celle d'un autre.
 */
export function adresseEtude(texte, notaire) {
  const nom = nomDeFamille(notaire);
  if (!nom || nom.length < 3) return null;
  const plat = aplatir(texte);
  const mentions = [...plat.matchAll(new RegExp(MAITRE, 'gu'))].filter((m) => [nom, nom.toUpperCase()].includes(nomDeFamille(m[0])));
  for (const mention of mentions.reverse()) {
    const debut = mention.index + mention[0].length;
    const suite = plat.slice(debut, debut + 480).split(FIN_ETUDE)[0];
    for (const voie of suite.matchAll(VOIE)) {
      const avant = suite.slice(0, voie.index);
      const apres = suite.slice(voie.index + voie[0].length, voie.index + voie[0].length + 40);
      // « 2 rue des Lilas, 78120, RAMBOUILLET ».
      const [, postal, commune] = apres.match(/^\s*,?\s*(\d{5})\s*,?\s+([^,.(\d]{2,38}?)(?=\s*[,.(]|$)/) ?? [];
      const lieu = postal ? [null, commune, postal] :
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

/**
 * Le notaire chargé de la succession : le premier nommé dans la phrase sur l'opposition, et ceux
 * que « et de Maître » lui associe. « Susnommé » renvoie au dernier nommé avant. Jamais le
 * notaire du dépôt ou le signataire de l'avis à sa place : vide plutôt qu'un autre.
 */
export function notairesCharges(plat) {
  const maitres = [...plat.matchAll(new RegExp(MAITRE, 'gu'))].map((m) => ({ nom: m[0].trim(), index: m.index, fin: m.index + m[0].length }));
  // « Me X » se lit « Maître Prénom X » quand l'avis le nomme ainsi ailleurs.
  const complet = ({ nom }) => maitres.map((m) => m.nom).filter((m) => nomDeFamille(m) === nomDeFamille(nom)).sort((a, b) => b.length - a.length)[0];
  const phrase = [...plat.matchAll(/oppositions?\b.{0,260}?(?:aupr[èe]s|entre les mains)/gi)].at(-1);
  if (!phrase) {
    const noms = new Set(maitres.map((m) => nomDeFamille(m.nom).toUpperCase()));
    return noms.size === 1 ? [complet(maitres[0])] : [];
  }
  const debut = phrase.index + phrase[0].length;
  const suite = plat.slice(debut).split(/\.\s+(?=\p{Lu})|[Pp]our avis|re[çc]ue?\s+par/u)[0];
  const premier = maitres.findIndex((m) => m.index >= debut && m.index < debut + suite.length);
  if (premier < 0) return /sus-?\s?(?:nomm|d[ée]sign|dit)|pr[ée]cit|dudit|ledit/i.test(suite) ? maitres.filter((m) => m.index < debut).slice(-1).map(complet) : [];
  const choisis = [maitres[premier]];
  for (const m of maitres.slice(premier + 1)) {
    if (!/^\s*,?\s*et\s+(?:de\s+)?$/.test(plat.slice(choisis.at(-1).fin, m.index))) break;
    choisis.push(m);
  }
  return choisis.map(complet);
}

const CIVILITE = String.raw`(?:M\.|Mme|Mlle|Madame|Monsieur|Mademoiselle)`;
const DEMEURANT = String.raw`(?:demeurant|ayant demeur[ée]|domicili[ée]e?|r[ée]sidant)(?:\s*,?\s*(?:(?:en|de) son vivant|en dernier lieu|au jour d[eu] (?:son )?d[ée]c[èe]s|lors de son d[ée]c[èe]s|fiscalement))*\s*,?\s+(?:(?:à|au|a)\s+|(?=\d))`;
/** La personne décédée, jusqu'à son domicile : jamais le conjoint, l'ex-conjoint ou un tiers cité dans la même phrase. */
const DEFUNT = new RegExp(
  String.raw`(?<!(?:(?<!\p{L})(?:de|d'|avec|et|par|[ée]poux|[ée]pouse|veuve|veuf)\s))(${CIVILITE}\s+(?:${MOT_NOM}(?:,\s*${MOT_NOM}){1,5}\s+\p{Lu}{2,}[\p{Lu}'’-]*|${NOM})(?:\s*\([^)]{3,80}\)|\s+n[ée]e\s+(?!à\b|le\b)${NOM})?)(?=[\s,(;])((?:[^.]|(?<=(?<!\p{L})M)\.){0,320}?)${DEMEURANT}`,
  'u'
);
const CONJOINT = new RegExp(String.raw`(?:[ée]poux|[ée]pouse|veuve|veuf|divorc[ée]e?|s[ée]par[ée]e?|mari[ée]e?|partenaire|pacs[ée]e?|conjointe?)[^,.]{0,40}?${CIVILITE}\s+${NOM}`, 'gu');
const FIN_DOMICILE =
  /\s*[,;]?\s*n[ée]e?\s+(?:à|le|en)\s|(?<!(?<!\p{L})\p{Lu})\.\s(?!\d)|\.$|\s*[,;]?\s*d[ée]c[ée]d|\s*,?\s+(?:a|à)\s+(?:consenti|institu|par\s|l[ée]gu)|\s*;|\s*,\s*(?:c[ée]libataire|retrait|veu[fv]|[ée]pou[xs]|divorc|mari[ée]|de nationalit|laquelle|lequel|non li|sans profession)/iu;

/** Le défunt et son domicile, lus ensemble et seulement avant la désignation des légataires, qui peuvent être nommés avec leur adresse. */
function lireDefunt(plat) {
  const zone = plat.split(/(?<!\p{L})(?:institu[ée]|consenti|l[ée]gu[ée])(?!\p{L})|l[ée]gataires?[^.:]{0,60}:/iu)[0];
  const m = zone.match(DEFUNT);
  if (!m) {
    // « Prénom NOM, retraitée, demeurant à », sans civilité, en tête de l'avis ou d'une phrase.
    const nu = zone.match(new RegExp(String.raw`(?:^\s*|[.:\d]\s+)((?:\p{Lu}[\p{Ll}'’-]+\s+){1,6}\p{Lu}{2}[\p{Lu}'’ -]*?)\s*,([^.]{0,80}?)${DEMEURANT}(.*)$`, 'u'));
    if (nu && !new RegExp(String.raw`${CIVILITE}\s+\p{Lu}`, 'u').test(nu[2])) return { defunt: nu[1], domicile: nu[3].split(FIN_DOMICILE)[0] };
    const [, defunt = '', reste = ''] = zone.match(new RegExp(String.raw`(?<!\p{L})(\p{Lu}[\p{Lu}' -]{1,40}\s*\([^)]{3,80}\))\s*,?\s*${DEMEURANT}(.*)$`, 'u')) ?? [];
    return { defunt, domicile: reste.split(FIN_DOMICILE)[0] };
  }
  // Une autre personne entre le défunt et « demeurant » : l'adresse peut être la sienne.
  if (new RegExp(String.raw`${CIVILITE}\s+\p{Lu}`, 'u').test(m[2].replace(CONJOINT, ''))) return { defunt: m[1], domicile: '' };
  return { defunt: m[1], domicile: zone.slice(m.index + m[0].length).split(FIN_DOMICILE)[0] };
}

/** Champs d'un avis (page d'annonces-legales.fr ou texte du JSS), tels qu'imprimés ; vide quand le texte ne les donne pas. */
export function lireAvis(html) {
  const bloc = html.includes('class="ad-text-wrapper">')
    ? html.split('class="ad-text-wrapper">')[1].split('La présentation de votre annonce')[0]
    : html;
  const plat = aplatir(texteBrut(bloc));
  const { defunt, domicile } = lireDefunt(plat);
  // « demeurant à X (maison de retraite), mais domiciliée fiscalement à Y » : le logement est à Y.
  const adresse = domicile.slice(0, 200).replace(/^.*\bmais\s+(?:[^,]{0,20}\s)?(?:domicili[ée]e?|r[ée]sida?nte?)[^,]{0,20}?\s+à\s+/i, '').replace(/[\s,;]+(?:(?:et|est|a|à)\s*)?$/, '');
  const codePostal = adresse.match(/\b75(?:0\d{2}|116)\b/)?.[0] ?? cpArrondissement(Number(adresse.match(/(?:^|\s)paris\s*\(?\s*(\d{1,2})\s*(?:er|ème|eme|è|e)(?!\p{L})/iu)?.[1]));
  const deces = plat.match(/d[ée]c[ée]d[ée]e?\s.{0,160}?\ble\s+(\d{2}\/\d{2}\/\d{4}|\d{1,2}(?:er)?\s+\p{L}+\s+\d{4})/iu)?.[1] ?? '';
  const lus = notairesCharges(plat).map((notaire) => ({ notaire, etude: adresseEtude(plat, notaire) }));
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
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ') : '';
/** « PARIS 12e (75012), 14 rue Santerre » devient « 14 rue Santerre, 75012 Paris ». */
export function adressePostale(adresse) {
  const parisienne = adresse.match(/^PARIS[^(]*\((75\d{3})\)\s*,?\s*(.+)$/i);
  if (parisienne) return `${parisienne[2]}, ${parisienne[1]} Paris`;
  const [, rang, voie] = adresse.match(/^PARIS\s*\(?\s*(\d{1,2})\s*(?:er|ème|eme|è|e)(?!\p{L})(?:\s*arrondissement)?\s*\)?\s*,?\s*(.+)$/iu) ?? [];
  if (cpArrondissement(Number(rang))) return `${voie}, ${cpArrondissement(Number(rang))} Paris`;
  // « 5 rue Lepic, 75018, PARIS ».
  const [, ligne, postal] = adresse.match(/^(\d.+?)\s*,?\s*(75\d{3})\s*,\s*PARIS$/i) ?? [];
  if (postal) return `${ligne}, ${postal} Paris`;
  // « 5 rue Lepic à PARIS (75018) », « 5 rue Lepic, PARIS 18ème ».
  const [, avant, code, numero] = adresse.match(/^(\d.+?)\s*,?\s+(?:à\s+)?PARIS\b[^(\d]*(?:\d{1,2}\s*(?:ER|ÈME|EME|È|E)[^(\d]*)?(?:\((75\d{3})\)|(?<=\s(\d{1,2})\s*(?:ER|ÈME|EME|È|E)\s*(?:arrondissement)?))\s*$/iu) ?? [];
  const cp = code ?? cpArrondissement(Number(numero));
  return cp ? `${avant}, ${cp} Paris` : adresse;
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

/** « Madame Jeanne Marie EXEMPLE » se dit « Madame Exemple » ; le nom entier reste dans l'objet. */
export function nomCourant(defunt) {
  const net = (defunt ?? '').replace(/\s*\([^)]*\)/g, '').replace(/\s+n[ée]e\s+.*$/i, '').trim();
  const [, civilite] = net.match(/^(M\.|Mme|Mlle|Madame|Monsieur|Mademoiselle)\s/) ?? [];
  const famille = net.match(/(?<!\S)(?:(?:de|du|des|la|le|van|von)\s+|d['’])*\p{Lu}[\p{Lu}'’-]+(?:\s+(?:(?:de|du|des|la|le)\s+)*\p{Lu}[\p{Lu}'’-]+)*(?!\S)/u)?.[0];
  if (!famille) return net;
  const lisible = famille.replace(/\p{Lu}[\p{Lu}'’-]+/gu, (mot) => mot.toLocaleLowerCase('fr').replace(/(^|['’-])(\p{L})/gu, (_, avant, lettre) => avant + lettre.toLocaleUpperCase('fr')));
  return civilite ? `${{ 'M.': 'Monsieur', Mme: 'Madame', Mlle: 'Mademoiselle' }[civilite] ?? civilite} ${lisible}` : net.replace(famille, lisible);
}

/** « Madame Exemple et de Monsieur Modèle », après « de ». */
const noms = (liste) => liste.map((a) => de(nomCourant(a.defunt) || 'votre client')).join(' et ');

/** Les ventes sur lesquelles s'appuie l'avis de valeur : chiffrées pour une seule rue connue. */
function appui(liste) {
  const v = liste.length === 1 ? ventesDeLaRue(liste[0]) : null;
  if (v && v.ventes > 1) return `les ${v.ventes} ventes signées ${v.nom.charAt(0).toLocaleLowerCase('fr')}${v.nom.slice(1)} de ${v.periode}`;
  return liste.length === 1 ? 'les ventes signées dans la rue et ses voisines' : 'les ventes signées dans chaque rue et ses voisines';
}

const EN_LETTRES = { 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six' };

/*
 * Ton des lettres (Samy, 30 décembre 2026) : très diplomate, court, à la place de celui qui lit.
 * Au notaire, une aide proposée, jamais une leçon sur son métier ni un tarif : les conditions de
 * l'avis de valeur se disent de vive voix, avant la visite. Aux proches, des condoléances,
 * aucune pression, aucun tarif, et la promesse de ne pas relancer, tenue par la colonne statut.
 */

/** Courrier au notaire chargé de la succession, ou de plusieurs. */
export function lettreNotaireGroupee(liste) {
  const [a] = liste;
  const plusieurs = liste.length > 1;
  return [
    [a.notaire || 'Maître', a.adresse_notaire, a.ville_notaire].filter(Boolean).join('\n'),
    `Objet : succession${plusieurs ? 's' : ''} ${liste.map((x) => `${de(x.defunt || 'votre client')}${x.adresse ? `, ${x.adresse}` : ''}`).join(' et ')}`,
    'Maître,',
    plusieurs
      ? `Je me permets de vous écrire à la suite des avis parus au sujet de ${EN_LETTRES[liste.length] ?? liste.length} successions dont vous avez la charge, celles ${noms(liste)}.`
      : `Je me permets de vous écrire à la suite de l'avis paru le ${dateLongue(a.publication)} au sujet de la succession ${noms(liste)}, dont vous avez la charge.`,
    plusieurs
      ? `Si leurs logements en font partie, je serais heureux de vous aider à en établir la valeur au jour du décès. Je m'y rends à votre convenance et je vous remets, pour chacun, un avis écrit 24 heures après la visite. Il s'appuie sur ${appui(liste)}.`
      : `Si le logement en fait partie, je serais heureux de vous aider à en établir la valeur au jour du décès. Je m'y rends à votre convenance et je vous remets un avis écrit 24 heures après la visite. Il s'appuie sur ${appui(liste)}.`,
    'Je vous préciserai les conditions avant de me déplacer. Vous pouvez me joindre au 06 20 46 59 12.',
    "Je vous prie d'agréer, Maître, l'expression de mes sentiments respectueux.",
    SIGNATURE,
  ].join('\n\n');
}

export const lettreNotaire = (a) => lettreNotaireGroupee([a]);

/** Destinataire de la lettre à la famille : ni « ayants droit », ni le nom du défunt seul. */
export const auxProches = (a) => `Aux proches ${de(nomCourant(a.defunt) || 'la famille')}`;

/** Courrier aux proches, à l'adresse du défunt. */
export function lettreAyantsDroit(a) {
  const nom = nomCourant(a.defunt);
  return [
    `${auxProches(a)}${a.adresse ? `\n${surDeuxLignes(a.adresse)}` : ''}`,
    'Madame, Monsieur,',
    `Je vous présente mes condoléances pour le décès ${de(nom || 'votre proche')}. Si cette lettre arrive à un mauvais moment, je vous prie de m'en excuser.`,
    `Je m'appelle Samy Santamarina et je dirige Trudaines, une agence immobilière parisienne. J'ai appris la succession par l'avis légal paru le ${dateLongue(a.publication)}.`,
    'Si vous vous posez un jour une question sur le logement, sa valeur ou sa vente, je vous répondrai volontiers, sans engagement de votre part. Si vous habitez loin, je me déplacerai pour vous.',
    'Rien ne presse, et je ne vous relancerai pas. Vous pouvez me joindre au 06 20 46 59 12.',
    'Avec toute ma considération,',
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
        bloc('Aux proches', lettreAyantsDroit(a)) +
        `<p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#5f6268">Avis tel que publié, pour vérifier le notaire : ${echapper(a.texte)}</p>`
    )
    .join('');
  const nonLus = avis
    .filter((a) => a.priorite !== 'oui' && !a.code_postal)
    .map((a) => `<li>${echapper(a.defunt || 'Défunt non lu')} <a href="${echapper(a.lien)}">avis</a></li>`)
    .join('');
  const autres = avis
    .filter((a) => a.priorite !== 'oui' && a.code_postal)
    .map((a) => `<li>${echapper(a.code_postal)} · ${echapper(a.defunt)} · ${echapper(a.notaire)} <a href="${echapper(a.lien)}">avis</a></li>`)
    .join('');
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#ffffff;font-family:Helvetica,Arial,sans-serif">
<div style="max-width:680px;margin:0 auto;padding:32px 24px;color:#1d1d1b;font-size:15px;line-height:1.6">
  <p>${prioritaires.length} avis dans le 9e, le 10e, le 17e ou le 18e, ${avis.length - prioritaires.length} ailleurs dans Paris.${essai ? ' Essai : rien n’est écrit dans la feuille.' : ' Tout est dans l’onglet « legataires » de la feuille.'}</p>
  <p>Les lettres partent mardi matin. Pour écarter une succession, écris avant « à écarter » dans sa colonne statut.</p>
  ${nonLus ? `<p>Adresse illisible, à regarder. Si le bien est chez toi, complète la ligne dans la feuille et mets « oui » en priorité :</p><ul>${nonLus}</ul>` : ''}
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
  // Une annonce publiée pendant la lecture décale les pages : le même lien peut revenir deux fois.
  const nouveaux = lignes.filter((l, i) => !connus.has(l.lien) && lignes.findIndex((x) => x.lien === l.lien) === i);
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

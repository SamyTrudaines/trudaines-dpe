/**
 * La garde commune du site : preuve d'humain et compteurs partagés.
 *
 * Trois vagues de robots en sept semaines (nuits du 12 et du 13 novembre, 16 novembre, 28 et 29 décembre
 * 2026), et chacune a trouvé une porte laissée ouverte. La règle est donc inversée : toute porte est
 * fermée sans preuve d'humain. Les rares exceptions sont nommées dans functions/_middleware.js, et
 * scripts/test-formulaires.mjs refuse toute fonction nouvelle qui n'a pas été éprouvée sans jeton.
 */

/* ---------------------------------------------------------------- Compteurs */

/** Compteur d'un même centre Cloudflare (Cache API). Rapide, mais aveugle aux autres centres. */
export async function compter(cle, dureeSecondes) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return 0;
    const fenetre = Math.floor(Date.now() / 1000 / dureeSecondes);
    const adresse = `https://compteur.trudaines.invalid/${encodeURIComponent(cle)}/${fenetre}`;
    const existant = await caches.default.match(adresse);
    const total = (existant ? parseInt(await existant.text(), 10) || 0 : 0) + 1;
    await caches.default.put(adresse, new Response(String(total), { headers: { 'Cache-Control': `max-age=${dureeSecondes}` } }));
    return total;
  } catch {
    return 0;
  }
}

/** Une adresse IPv6 se renouvelle à volonté dans son réseau /64 : c'est le réseau que l'on compte. */
export function reseau(ip) {
  if (!ip.includes(':')) return ip;
  const [gauche, droite] = ip.toLowerCase().split('::');
  const debut = gauche ? gauche.split(':') : [];
  if (droite === undefined) return debut.slice(0, 4).join(':');
  const fin = droite ? droite.split(':') : [];
  return [...debut, ...Array(Math.max(0, 8 - debut.length - fin.length)).fill('0'), ...fin].slice(0, 4).join(':');
}

const prets = new WeakSet();

async function base(env) {
  const db = env && env.WINWIN_DB;
  if (!db) return null;
  if (!prets.has(db)) {
    await db.prepare(`CREATE TABLE IF NOT EXISTS compteurs (cle TEXT NOT NULL, fenetre INTEGER NOT NULL,
      total INTEGER NOT NULL, expire_le INTEGER NOT NULL, PRIMARY KEY (cle, fenetre))`).run();
    prets.add(db);
  }
  return db;
}

/**
 * Compteur commun à tous les centres Cloudflare (base D1). Un robot qui change d'adresse IP et de pays à
 * chaque envoi échappe à un compteur local, pas à celui-ci. Sans base, repli sur le compteur local.
 */
export async function compterPartout(env, cle, dureeSecondes, garderSecondes = 2 * dureeSecondes) {
  try {
    const db = await base(env);
    if (!db) return compter(cle, dureeSecondes);
    const maintenant = Math.floor(Date.now() / 1000);
    const ligne = await db.prepare(`INSERT INTO compteurs (cle, fenetre, total, expire_le) VALUES (?, ?, 1, ?)
      ON CONFLICT(cle, fenetre) DO UPDATE SET total = total + 1 RETURNING total`)
      .bind(cle, Math.floor(maintenant / dureeSecondes), maintenant + garderSecondes).first();
    const total = Number(ligne && ligne.total) || 1;
    if (total === 1) await db.prepare('DELETE FROM compteurs WHERE expire_le < ?').bind(maintenant).run();
    return total;
  } catch (erreur) {
    console.error('Compteur commun indisponible', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return compter(cle, dureeSecondes);
  }
}

/** Efface la fenêtre en cours d'un compteur, quand ce qu'il comptait n'a finalement pas eu lieu. */
export async function oublier(env, cle, dureeSecondes) {
  try {
    const db = await base(env);
    if (db) await db.prepare('DELETE FROM compteurs WHERE cle = ? AND fenetre = ?').bind(cle, Math.floor(Date.now() / 1000 / dureeSecondes)).run();
  } catch { /* le compteur reste : rien de plus ne partira avant la fenêtre suivante */ }
}

/* ---------------------------------------------------------------- Envois bloqués */

const JOUR = 86400;
/** Motifs tels qu'ils s'affichent sur le relevé. */
export const MOTIFS = {
  jeton: 'Envoi sans preuve d’humain',
  'jeton-faux': 'Preuve d’humain falsifiée',
  rythme: 'Trop d’envois depuis la même adresse',
  plafond: 'Plafond des envois non vérifiés atteint',
  lien: 'Lien glissé dans un formulaire',
  code: 'Code glissé dans un formulaire',
};

/** Note un envoi bloqué, pour le relevé. Au-delà de 500 par heure et par centre, on bloque sans compter. */
export async function noterBlocage(env, motif) {
  if ((await compter('blocages', 3600)) > 500) return;
  await compterPartout(env, `bloque:${motif}`, JOUR, 9 * JOUR);
}

/** Envois bloqués des sept derniers jours, par motif : [[libellé, total], ...]. */
export async function blocagesRecents(env) {
  try {
    const db = await base(env);
    if (!db) return [];
    const depuis = Math.floor(Date.now() / 1000 / JOUR) - 6;
    const { results = [] } = await db.prepare(
      "SELECT cle, SUM(total) AS total FROM compteurs WHERE cle LIKE 'bloque:%' AND fenetre >= ? GROUP BY cle ORDER BY total DESC"
    ).bind(depuis).all();
    return results.map((r) => [MOTIFS[r.cle.slice(7)] || r.cle.slice(7), r.total]);
  } catch {
    return [];
  }
}

/* ---------------------------------------------------------------- Preuve d'humain */

/**
 * Verdict du contrôle anti-robot de Cloudflare (Turnstile) :
 *   humain    jeton valable et neuf ;
 *   inactif   essai sur l'ordinateur, sans TURNSTILE_SECRET : rien n'est vérifié. En ligne, un secret
 *             effacé par mégarde vaut « absent » : la porte se ferme, elle ne s'ouvre pas ;
 *   absent    aucun jeton : bloqueur de publicité, réseau d'entreprise, ou robot ;
 *   perime    jeton expiré ou déjà présenté, Cloudflare injoignable ou secret mal réglé : rien de prouvé ;
 *   faux      jeton forgé.
 */
export async function verdictTurnstile(env, jeton, ip, local = false) {
  if (!env.TURNSTILE_SECRET) return local ? 'inactif' : 'absent';
  if (!jeton) return 'absent';
  const corps = new FormData();
  corps.append('secret', env.TURNSTILE_SECRET);
  corps.append('response', String(jeton).slice(0, 2100));
  if (ip) corps.append('remoteip', ip);
  const verdict = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: corps })
    .then((r) => r.json())
    .catch(() => null);
  if (!verdict) return 'perime';
  if (verdict.success) return 'humain';
  const codes = Array.isArray(verdict['error-codes']) ? verdict['error-codes'] : [];
  const rienDeProuve = ['timeout-or-duplicate', 'internal-error', 'missing-input-secret', 'invalid-input-secret'];
  return codes.length && codes.every((code) => rienDeProuve.includes(code)) ? 'perime' : 'faux';
}

export const estHumain = (verdict) => verdict === 'humain' || verdict === 'inactif';

/**
 * Une personne dont le navigateur bloque le contrôle peut quand même nous joindre, par les quelques portes
 * qui l'admettent (vendeur, acquéreur, prescripteur). Leur nombre est plafonné pour tout le site, par heure et
 * par jour. Les vendeurs (estimation, rappel) ont leur propre réserve : vider l'autre ne les touche pas.
 */
const RESERVES = { vendeurs: [5, 15], autres: [3, 10] };

export async function sansPreuveAdmis(env, reserve = 'autres') {
  const [heure, jour] = RESERVES[reserve];
  // Le compteur local d'abord : une rafale s'arrête sans écrire en base.
  if ((await compter(`sans-preuve-${reserve}`, 3600)) > heure) return false;
  if ((await compterPartout(env, `sans-preuve-${reserve}`, 3600)) > heure) return false;
  return (await compterPartout(env, `sans-preuve-${reserve}-jour`, 86400)) <= jour;
}

/** Numéro du jour à Paris, qui change à minuit heure de l'agence, hiver comme été. */
function jourDeParis() {
  const parties = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  return Date.UTC(Number(parties.year), Number(parties.month) - 1, Number(parties.day)) / (JOUR * 1000);
}

/**
 * Contacts à vérifier (accord de Samy du 30 décembre 2026) : cinq par jour pour tout le site, estimation et rappel
 * réunis. Les deux seuls cas admis sont décrits dans functions/_lib/demandes.js. Un contact est un numéro de
 * téléphone, connu ici par son `empreinte` : il compte une fois, et peut envoyer ses coordonnées, sa demande
 * complète, et un nouvel essai de chacune. Le jour est celui de Paris : les places reviennent à minuit.
 *
 * Une seule instruction compte et décide, pour que vingt envois simultanés ne passent pas ensemble. Sans base, rien
 * ne garantit le nombre : la porte reste fermée et le visiteur est invité à appeler.
 *
 * Renvoie « admis », « plein » (cinq autres contacts aujourd'hui) ou « ferme ».
 */
const CONTACTS_PAR_JOUR = 5;
const ENVOIS_PAR_CONTACT = 4;

export async function placeAVerifier(env, empreinte) {
  try {
    const db = empreinte && (await base(env));
    if (!db) return 'ferme';
    const jour = jourDeParis();
    const cle = `a-verifier:${empreinte}`;
    const ligne = await db.prepare(`INSERT INTO compteurs (cle, fenetre, total, expire_le) SELECT ?, ?, 1, ?
      WHERE EXISTS (SELECT 1 FROM compteurs WHERE cle = ? AND fenetre = ?)
        OR (SELECT COUNT(*) FROM compteurs WHERE cle GLOB 'a-verifier:*' AND fenetre = ?) < ?
      ON CONFLICT(cle, fenetre) DO UPDATE SET total = total + 1 RETURNING total`)
      .bind(cle, jour, Math.floor(Date.now() / 1000) + 2 * JOUR, cle, jour, jour, CONTACTS_PAR_JOUR).first();
    if (!ligne) return 'plein';
    return Number(ligne.total) <= ENVOIS_PAR_CONTACT ? 'admis' : 'ferme';
  } catch (erreur) {
    console.error('Contacts à vérifier : base indisponible', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return 'ferme';
  }
}

/* ---------------------------------------------------------------- Texte libre dans un email */

/** Nom de domaine écrit sans http ni www : une messagerie le rend cliquable. */
export const DOMAINE_NU = /[\p{L}\d-]{2,}\s?\.\s?(?:com|net|org|fr|eu|be|ch|de|es|it|uk|ru|io|co|me|ly|gg|cc|tk|top|xyz|info|biz|pro|link|site|click|online|shop|store|live|app|dev|vip|club|icu)(?![\p{L}\d])/iu;

/**
 * Un prénom ou un nom : des lettres, des espaces, des apostrophes, des traits d'union, un point
 * d'initiale. Ni chiffre, ni adresse de site : un prénom part dans des emails signés par notre domaine,
 * et « Gagnez 500 sur exemple.com » y ferait un appât.
 */
export function nomPropre(valeur, longueur = 40, mots = 5) {
  const propre = String(valeur ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!propre || propre.length > longueur) return '';
  if (!/^\p{L}[\p{L} '’.-]*$/u.test(propre) || /\.\p{L}/u.test(propre)) return '';
  return propre.split(' ').length <= mots ? propre : '';
}

/** « Bonjour Claire, », ou « Bonjour, » quand le prénom n'en est pas un : au-delà de deux mots, c'est une phrase. */
export function saluer(prenom, formule = 'Bonjour') {
  const propre = nomPropre(prenom, 25, 2);
  return propre ? `${formule} ${propre},` : `${formule},`;
}

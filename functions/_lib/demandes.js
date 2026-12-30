/**
 * Journal des demandes de vendeurs (estimation, rappel) et lien « appelé ».
 *
 * Pourquoi : du 1er septembre au 18 décembre 2026, la moitié des demandes n'a pas reçu de réponse
 * écrite et aucune n'a donné de rendez-vous. Chaque demande est donc notée dans la base D1 déjà
 * liée (WINWIN_DB, juridiction Union européenne), et chaque SMS et email à l'agence porte un lien
 * signé qui ouvre la demande et horodate le premier appel. Le relevé mesure le délai de rappel.
 *
 * Sans base liée (essai local, tests), tout se passe comme avant : la demande part sans journal.
 * Aucune donnée personnelle ne va dans les journaux de Cloudflare.
 */
import {
  borner, telephoneInternational, reponse, suspect, ligneControle, envoyerEmail, gabaritNotification, expediteurNotifications,
} from './brevo.js';
import { compterPartout, noterBlocage, oublier, placeAVerifier } from './garde.js';

/* ---------------------------------------------------------------- Base */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS demandes (
    id TEXT PRIMARY KEY, genre TEXT NOT NULL, etape TEXT NOT NULL, recue_le TEXT NOT NULL,
    prenom TEXT NOT NULL DEFAULT '', telephone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
    adresse TEXT NOT NULL DEFAULT '', commune TEXT NOT NULL DEFAULT '', horizon TEXT NOT NULL DEFAULT '',
    proprietaire TEXT NOT NULL DEFAULT '', moment TEXT NOT NULL DEFAULT '', appele_le TEXT,
    statut TEXT NOT NULL DEFAULT 'nouvelle', note TEXT NOT NULL DEFAULT '', maj_le TEXT)`,
  'CREATE INDEX IF NOT EXISTS demandes_recue ON demandes(recue_le)',
  'CREATE INDEX IF NOT EXISTS demandes_telephone ON demandes(telephone)',
];

const prets = new WeakSet();

/** La table se crée seule au premier appel. Renvoie null sans base liée ou si la base ne répond pas. */
export async function journal(env) {
  const db = env && env.WINWIN_DB;
  if (!db) return null;
  try {
    if (!prets.has(db)) {
      await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
      prets.add(db);
    }
    return db;
  } catch (erreur) {
    console.error('Journal des demandes indisponible', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return null;
  }
}

/* ---------------------------------------------------------------- Référentiels */

export const STATUTS = [
  ['appele', 'Appelé'],
  ['rdv', 'Rendez-vous pris'],
  ['message', 'Message laissé'],
  ['pas_vendeur', 'Pas vendeur'],
];
export const libelleStatut = (statut) => (STATUTS.find(([v]) => v === statut) || [statut, 'À rappeler'])[1];

const UNE_HEURE = 3600000;
const UN_JOUR = 24 * UNE_HEURE;

/** Identifiant court, pour que le lien tienne dans un SMS : 12 signes, sans 0, O, 1, l, I. */
export function identifiantDemande() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint8Array(12))].map((o) => alphabet[o % alphabet.length]).join('');
}

export const identifiantValide = (id) => /^[a-z2-9]{12}$/.test(String(id || ''));

/** « 75009 Paris » devient « Paris 9e », « 92100 Boulogne-Billancourt » reste la commune. */
export function communeDepuis(adresse, secteur = '') {
  const texte = String(adresse || '');
  const paris = /\b75(0\d{2}|116)\b/.exec(texte);
  if (paris) {
    const n = paris[1] === '116' ? 16 : Number(paris[1]);
    if (n >= 1 && n <= 20) return `Paris ${n === 1 ? '1er' : `${n}e`}`;
  }
  const autre = /\b(\d{5})\s+([A-Za-zÀ-ÿ' -]{2,40})/.exec(texte);
  if (autre) return borner(`${autre[2].trim()} (${autre[1]})`, 60);
  const s = /^paris-(\d{1,2})$/.exec(String(secteur || '').trim());
  return s ? `Paris ${s[1] === '1' ? '1er' : `${s[1]}e`}` : borner(secteur, 60);
}

/**
 * Un numéro que l'on peut composer, et pas une suite fictive (choix de Samy du 9 décembre 2026 pour la demande
 * complète, repris pour les contacts à vérifier).
 */
export function telephoneAccepte(telephone) {
  const international = telephoneInternational(telephone);
  if (!international) return false;
  const national = international.startsWith('+33') ? `0${international.slice(3)}` : international;
  return !/^(\d)\1+$/.test(national.replace(/^\+?0?/, '')) && !/^0?(123456789|612345678|712345678)$/.test(national) && !/^0[67]0{8}$/.test(national);
}

/** Numéro tel que la table le garde. */
const telephoneNote = (telephone) => telephoneInternational(telephone) || borner(String(telephone || '').replace(/[^\d+]/g, ''), 20);

/**
 * Note une demande et renvoie son identifiant, ou null sans journal. Une demande complète qui suit
 * une demande commencée du même téléphone depuis moins de 24 heures reprend sa ligne : l'heure de
 * réception reste celle du premier signal, qui est celle que le rappel doit battre. Un nouvel essai (même
 * téléphone, même prénom, même adresse, pas encore appelé) reprend aussi la sienne. `ligne` : celle que cette
 * demande complète a déjà réservée (prendreSuite).
 *
 * `maj_le` date le dernier envoi du visiteur : le bouton « appelé » n'y touche pas.
 */
export async function noterDemande(env, { genre, etape, prenom, telephone, email, adresse, commune, horizon, proprietaire, moment, ligne }) {
  const db = await journal(env);
  if (!db) return null;
  const tel = telephoneNote(telephone);
  const champs = {
    prenom: borner(prenom, 80), email: borner(email, 120), adresse: borner(adresse, 200),
    commune: borner(commune, 60), horizon: borner(horizon, 60), proprietaire: borner(proprietaire, 20), moment: borner(moment, 40),
  };
  const maintenant = new Date().toISOString();
  try {
    if (genre === 'estimation' && etape === 'complete' && tel) {
      const depuis = new Date(Date.now() - UN_JOUR).toISOString();
      const commencee = ligne ? { id: ligne } : await db.prepare(
        `SELECT id FROM demandes WHERE genre = 'estimation' AND telephone = ? AND recue_le >= ?
         AND (etape = 'commencee' OR (adresse = ? AND prenom = ? AND appele_le IS NULL)) ORDER BY etape = 'commencee' DESC, recue_le DESC LIMIT 1`
      ).bind(tel, depuis, champs.adresse, champs.prenom).first();
      if (commencee) {
        await db.prepare(
          `UPDATE demandes SET etape = 'complete', prenom = ?, email = CASE WHEN ? <> '' THEN ? ELSE email END, adresse = ?,
           commune = ?, horizon = ?, proprietaire = ?, maj_le = ? WHERE id = ?`
        ).bind(champs.prenom, champs.email, champs.email, champs.adresse, champs.commune, champs.horizon, champs.proprietaire, maintenant, commencee.id).run();
        return commencee.id;
      }
    }
    /*
     * Coordonnées renvoyées par le même téléphone dans les 24 heures (page rechargée, second onglet) :
     * même demande, pour ne pas compter deux fois un vendeur ni lui laisser une ligne « à rappeler »
     * fantôme. Une ligne déjà complète n'est pas ramenée à « commencée » ; un second bien a la sienne.
     */
    if (genre === 'estimation' && etape === 'commencee' && tel) {
      const depuis = new Date(Date.now() - UN_JOUR).toISOString();
      const existante = await db.prepare(
        "SELECT id FROM demandes WHERE genre = 'estimation' AND telephone = ? AND recue_le >= ? AND (etape = 'commencee' OR adresse = ?) ORDER BY recue_le DESC LIMIT 1"
      ).bind(tel, depuis, champs.adresse).first();
      if (existante) {
        await db.prepare(
          `UPDATE demandes SET prenom = ?, email = CASE WHEN ? <> '' THEN ? ELSE email END, adresse = ?, commune = ?, maj_le = ?
           WHERE id = ? AND etape = 'commencee'`
        ).bind(champs.prenom, champs.email, champs.email, champs.adresse, champs.commune, maintenant, existante.id).run();
        return existante.id;
      }
    }
    /* Rappel redemandé avant l'appel par la même personne, par exemple après un envoi en échec : même ligne. */
    if (genre === 'rappel' && tel) {
      const attendu = await db.prepare(
        "SELECT id FROM demandes WHERE genre = 'rappel' AND telephone = ? AND prenom = ? AND recue_le >= ? AND appele_le IS NULL ORDER BY recue_le DESC LIMIT 1"
      ).bind(tel, champs.prenom, new Date(Date.now() - UN_JOUR).toISOString()).first();
      if (attendu) {
        await db.prepare(
          `UPDATE demandes SET prenom = ?, moment = ?, email = COALESCE(NULLIF(?, ''), email), adresse = COALESCE(NULLIF(?, ''), adresse),
           commune = COALESCE(NULLIF(?, ''), commune), maj_le = ? WHERE id = ?`
        ).bind(champs.prenom, champs.moment, champs.email, champs.adresse, champs.commune, maintenant, attendu.id).run();
        return attendu.id;
      }
    }
    const id = identifiantDemande();
    await db.prepare(
      `INSERT INTO demandes (id, genre, etape, recue_le, prenom, telephone, email, adresse, commune, horizon, proprietaire, moment, statut, maj_le)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'nouvelle',?)`
    ).bind(id, genre, etape, maintenant, champs.prenom, tel, champs.email, champs.adresse, champs.commune, champs.horizon, champs.proprietaire, champs.moment, maintenant).run();
    return id;
  } catch (erreur) {
    console.error('Demande non journalisée', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return null;
  }
}

/* ---------------------------------------------------------------- Signature du lien */

const encodeur = new TextEncoder();

async function cleHmac(secret) {
  return crypto.subtle.importKey('raw', typeof secret === 'string' ? encodeur.encode(secret) : secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

/**
 * Secret de signature : DEMANDES_SECRET s'il existe ; sinon une clé dérivée de BREVO_API_KEY par
 * HMAC (la clé Brevo n'apparaît jamais, ni dans le lien, ni ailleurs). Sans l'une ni l'autre,
 * aucun lien n'est produit.
 */
async function secret(env) {
  if (env.DEMANDES_SECRET) return String(env.DEMANDES_SECRET);
  if (!env.BREVO_API_KEY) return null;
  const derivee = await crypto.subtle.sign('HMAC', await cleHmac(String(env.BREVO_API_KEY)), encodeur.encode('trudaines-demandes-v1'));
  return new Uint8Array(derivee);
}

export const base64url = (octets) => btoa(String.fromCharCode(...octets)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** HMAC-SHA256 d'un texte, tronqué à `octets`. L'usage préfixe le texte : un lien ne sert jamais ailleurs. */
export async function signerTexte(env, usage, texte, octets) {
  const s = await secret(env);
  if (!s) return null;
  const empreinte = await crypto.subtle.sign('HMAC', await cleHmac(s), encodeur.encode(`${usage}:${texte}`));
  return base64url(new Uint8Array(empreinte).slice(0, octets));
}

/** Signature du lien : 16 signes, 96 bits de HMAC-SHA256 de l'identifiant. */
export const signer = (env, id) => signerTexte(env, 'demande', id, 12);

/** Comparaison en temps constant de deux signatures. */
export function memeSignature(attendue, recue) {
  if (!attendue || typeof recue !== 'string' || recue.length !== attendue.length) return false;
  let ecart = 0;
  for (let i = 0; i < attendue.length; i++) ecart |= attendue.charCodeAt(i) ^ recue.charCodeAt(i);
  return ecart === 0;
}

export async function signatureValide(env, id, signature) {
  if (!identifiantValide(id) || typeof signature !== 'string' || signature.length !== 16) return false;
  return memeSignature(await signer(env, id), signature);
}

/** Lien « appelé » d'une demande, ou chaîne vide sans journal ni secret. */
export async function lienDemande(env, id) {
  if (!id) return '';
  const signature = await signer(env, id).catch(() => null);
  if (!signature) return '';
  const site = String(env.SITE_URL || 'https://www.trudaines.com').replace(/\/+$/, '');
  return `${site}/api/demandes/${id}?s=${signature}`;
}

/* ---------------------------------------------------------------- Contacts à vérifier */

/** Ni l'email ni le SMS à l'agence ne sont partis : le visiteur doit savoir que personne n'est prévenu. */
export function nonParvenue(request) {
  console.error('Demande non transmise : ni email ni SMS à l’agence');
  return reponse(request, { ok: false, message: 'Votre demande n’a pas pu nous parvenir. Appelez-nous au 06 20 46 59 12, nous la prenons de vive voix.' }, 503);
}

/** Demande non transmise par choix : le visiteur le lit, jamais « Reçu ». */
export const inviterAAppeler = (request) =>
  reponse(request, { ok: false, message: 'Votre demande n’est pas partie : notre site n’a pas pu la vérifier. Appelez-nous au 06 20 46 59 12, nous la prenons de vive voix.' }, 429);

/**
 * Deux cas, et pas un de plus sans l'accord de Samy, partagent les cinq contacts à vérifier du jour :
 *   champ     visiteur vérifié par Cloudflare, mais champ caché rempli : une extension ou le remplissage automatique
 *             le font chez de vraies personnes. Tous les autres contrôles d'un envoi non vérifié s'appliquent ;
 *   suite     contrôle bloqué par le navigateur, réserve des vendeurs pleine, demande complète d'un vendeur dont les
 *             coordonnées ont été acceptées dans l'heure (functions/_middleware.js). Une seule par coordonnées acceptées.
 * L'agence seule les reçoit, avec cette mention : aucun email au visiteur, aucune liste.
 */
const MENTIONS = {
  champ: 'À vérifier. Contrôle passé, mais le champ caché du formulaire était rempli : souvent une extension ou le remplissage automatique du navigateur, parfois un robot. Le téléphone tranchera. Aucun email n’est parti vers le visiteur.',
  suite: 'À vérifier. Contrôle non passé et réserve des vendeurs pleine : cette demande est admise parce que ses coordonnées avaient été acceptées dans l’heure. Le téléphone tranchera. Aucun email n’est parti vers le visiteur.',
};

/** Tri d'un envoi de vendeur : `refus` à rendre tel quel, sinon de quoi écrire la notification et le SMS. */
export function trierVendeur(request, donnees, data) {
  const verifie = data?.humain === true;
  const champ = verifie && String(donnees.get('controle') || '').trim() !== '';
  if (champ) donnees.delete('controle');
  const motif = champ ? 'champ' : data?.aVerifier === true ? 'suite' : '';
  const humain = verifie && !champ;
  let refus = null;
  // Un visiteur vérifié n'est jamais laissé sur un « Reçu » trompeur. « societe » n'est rempli que par nos outils de recette.
  if (suspect(donnees, humain)) refus = motif || (verifie && !donnees.get('societe')) ? inviterAAppeler(request) : reponse(request, { ok: true, message: 'Reçu' });
  return {
    refus,
    humain,
    aVerifier: Boolean(motif),
    suite: motif === 'suite',
    ligne: null,
    mention: motif ? ['Contrôle anti-robot', MENTIONS[motif]] : ligneControle(humain),
    objet: motif ? 'À VÉRIFIER · ' : '',
    sms: motif ? 'A verifier. ' : humain ? '' : 'Non verifie. ',
  };
}

/**
 * Prend la place d'un contact à vérifier, une fois ses champs validés. Renvoie null s'il est admis (ou s'il n'est pas
 * concerné), sinon la réponse à rendre. Un numéro que personne ne peut composer n'est pas un contact : le visiteur est
 * invité à le corriger, et aucune place n'est prise.
 */
export async function refuserAuDela(request, env, tri, telephone) {
  if (!tri.aVerifier) return null;
  if (!telephoneAccepte(telephone)) {
    return reponse(request, { ok: false, message: 'Votre numéro de téléphone semble incomplet. Vérifiez-le, ou appelez-nous au 06 20 46 59 12.' }, 400);
  }
  // Le même numéro, qu'il soit écrit 06, +33 6, 0033 6 ou +33 (0)6.
  const place = await placeAVerifier(env, await signerTexte(env, 'a-verifier', telephoneInternational(telephone), 12).catch(() => null));
  if (place === 'admis' && tri.suite) tri.ligne = await prendreSuite(env, telephone);
  if (place === 'admis' && (!tri.suite || tri.ligne)) return null;
  await noterBlocage(env, 'plafond');
  if (place === 'plein') await alerterReserve(env);
  return inviterAAppeler(request);
}

/** Un email à l'agence au plus par tranche de six heures. Il ne reprend rien du formulaire refusé. */
async function alerterReserve(env) {
  if ((await compterPartout(env, 'alerte-a-verifier', 21600)) !== 1) return;
  const partie = await envoyerEmail(env, {
    sujet: 'Contacts à vérifier : les cinq places du jour sont prises',
    html: gabaritNotification('Un contact de plus que les cinq du jour a été invité à vous appeler', [
      ['Pourquoi', 'Le site transmet au plus cinq contacts à vérifier par jour. Ce nombre est atteint.'],
      ['Ce que lit le visiteur', 'Une invitation à appeler le 06 20 46 59 12.'],
      ['À faire', 'Répondre aux numéros inconnus. Les places se libèrent chaque nuit. Si cet email revient plusieurs jours de suite, faire vérifier le contrôle anti-robot du site.'],
      ['Autres visiteurs', 'Aucun changement pour ceux que le contrôle a vérifiés.'],
    ]),
    expediteur: expediteurNotifications(env),
  }).catch(() => null);
  if (partie) return;
  // Email refusé par Brevo : l'alerte repart au prochain contact de trop, sans attendre six heures.
  console.error('Alerte « contacts à vérifier » non partie');
  await oublier(env, 'alerte-a-verifier', 21600);
}

/** Coordonnées acceptées dans l'heure, dont la demande complète n'est pas arrivée. */
const EN_ATTENTE = "SELECT id FROM demandes WHERE genre = 'estimation' AND etape = 'commencee' AND telephone = ? AND maj_le >= ? ORDER BY maj_le DESC LIMIT 1";

async function lireSuite(env, sql, telephone) {
  try {
    const tel = telephoneNote(telephone);
    const db = tel && (await journal(env));
    return db ? await db.prepare(sql).bind(tel, new Date(Date.now() - UNE_HEURE).toISOString()).first() : null;
  } catch {
    return null;
  }
}

export const coordonneesRecues = async (env, telephone) => Boolean(await lireSuite(env, EN_ATTENTE, telephone));

/**
 * Réserve ces coordonnées pour une demande complète, et une seule : une instruction lit et marque, pour que vingt
 * envois simultanés n'en fassent pas passer vingt.
 */
export const prendreSuite = (env, telephone) => lireSuite(env, `UPDATE demandes SET etape = 'complete' WHERE id = (${EN_ATTENTE}) RETURNING id, maj_le`, telephone);

/** Demande complète non transmise : ses coordonnées attendent de nouveau la suite, sans prolonger leur heure. */
export async function rendreSuite(env, tri) {
  if (!tri.ligne) return;
  try {
    const db = await journal(env);
    if (db) await db.prepare("UPDATE demandes SET etape = 'commencee', maj_le = ? WHERE id = ?").bind(tri.ligne.maj_le, tri.ligne.id).run();
  } catch { /* le visiteur lit déjà l'invitation à appeler */ }
}

/* ---------------------------------------------------------------- SMS */

/**
 * Texte d'un SMS à l'agence, lien compris, dans 160 signes autant que possible. Accents retirés,
 * pour rester dans l'alphabet des SMS (un seul accent hors alphabet ramène un SMS à 70 signes).
 * Le texte est coupé avant le lien, jamais le lien.
 */
export function texteSms(texte, lien = '', maximum = 160) {
  const simple = String(texte)
    .replace(/²/g, '2').replace(/[’‘]/g, "'").replace(/[«»“”]/g, '"')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
    // Hors de l'alphabet de base des SMS : ` passe tout le message en Unicode, crochets, accolades, ^ ~ | et barre inverse comptent double.
    .replace(/`/g, "'").replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/[\\^~|]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!lien) return simple;
  const place = Math.max(40, maximum - lien.length - 1);
  if (simple.length <= place) return `${simple} ${lien}`;
  // Coupé au dernier mot entier, marqué de trois points.
  const debut = simple.slice(0, place - 3);
  const mot = debut.lastIndexOf(' ');
  return `${(mot > place / 2 ? debut.slice(0, mot) : debut).replace(/[\s,.;:]+$/, '')}... ${lien}`;
}

/* ---------------------------------------------------------------- Lecture */

export const delaiMinutes = (debut, fin) => {
  const a = Date.parse(debut);
  const b = Date.parse(fin);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 60000)) : null;
};

export function delaiLisible(minutes) {
  if (minutes === null || minutes === undefined) return '';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  }
  return `${Math.round(minutes / 1440)} jours`;
}

export function dateLisible(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    .replace(':', ' h ');
}

export { UNE_HEURE };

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
import { borner, telephoneInternational } from './brevo.js';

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

/** Colonne née après la table : ajoutée si elle manque. Un échec ne ferme pas le journal. */
async function ajouterProvenance(db) {
  try {
    const { results = [] } = await db.prepare("SELECT name FROM pragma_table_info('demandes')").all();
    if (!results.some((c) => c.name === 'provenance')) await db.prepare("ALTER TABLE demandes ADD COLUMN provenance TEXT NOT NULL DEFAULT ''").run();
  } catch (erreur) {
    console.error('Colonne provenance non ajoutée', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
  }
}

/** La table se crée seule au premier appel. Renvoie null sans base liée ou si la base ne répond pas. */
export async function journal(env) {
  const db = env && env.WINWIN_DB;
  if (!db) return null;
  try {
    if (!prets.has(db)) {
      await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
      await ajouterProvenance(db);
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
 * Origine jointe par la page (utm, site d'où arrive le visiteur ou « direct », public/js/formulaires.js) : quelques
 * mots courts, sans lien ni code. Toute autre valeur est ignorée, la demande passe. Pour l'agence seule.
 */
export function provenanceSure(valeur) {
  const texte = String(valeur ?? '').trim();
  return /^(?!.*www\.)[a-zà-öø-ÿ0-9._ -]{1,125}$/i.test(texte) ? texte.toLowerCase() : '';
}

/**
 * Note une demande, puis son origine. L'origine s'écrit à part : son échec ne perd jamais une demande.
 * La première origine connue reste ; « direct » cède la place à une origine plus précise.
 */
export async function noterDemande(env, { provenance, ...demande }) {
  const id = await noterLigne(env, demande);
  const origine = provenanceSure(provenance);
  if (!id || !origine) return id;
  try {
    await env.WINWIN_DB.prepare("UPDATE demandes SET provenance = ? WHERE id = ? AND provenance IN ('', 'direct')").bind(origine, id).run();
  } catch (erreur) {
    console.error('Origine non notée', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
  }
  return id;
}

/**
 * Note une demande et renvoie son identifiant, ou null sans journal. Une demande complète qui suit
 * une demande commencée du même téléphone depuis moins de 24 heures reprend sa ligne : l'heure de
 * réception reste celle du premier signal, qui est celle que le rappel doit battre.
 */
async function noterLigne(env, { genre, etape, prenom, telephone, email, adresse, commune, horizon, proprietaire, moment }) {
  const db = await journal(env);
  if (!db) return null;
  const tel = telephoneInternational(telephone) || borner(String(telephone || '').replace(/[^\d+]/g, ''), 20);
  const champs = {
    prenom: borner(prenom, 80), email: borner(email, 120), adresse: borner(adresse, 200),
    commune: borner(commune, 60), horizon: borner(horizon, 60), proprietaire: borner(proprietaire, 20), moment: borner(moment, 40),
  };
  const maintenant = new Date().toISOString();
  try {
    if (genre === 'estimation' && etape === 'complete' && tel) {
      const depuis = new Date(Date.now() - UN_JOUR).toISOString();
      const commencee = await db.prepare(
        "SELECT id FROM demandes WHERE genre = 'estimation' AND etape = 'commencee' AND telephone = ? AND recue_le >= ? ORDER BY recue_le DESC LIMIT 1"
      ).bind(tel, depuis).first();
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
     * fantôme. Une ligne déjà complète n'est pas ramenée à « commencée ».
     */
    if (genre === 'estimation' && etape === 'commencee' && tel) {
      const depuis = new Date(Date.now() - UN_JOUR).toISOString();
      const existante = await db.prepare(
        "SELECT id FROM demandes WHERE genre = 'estimation' AND telephone = ? AND recue_le >= ? ORDER BY recue_le DESC LIMIT 1"
      ).bind(tel, depuis).first();
      if (existante) {
        await db.prepare(
          `UPDATE demandes SET prenom = ?, email = CASE WHEN ? <> '' THEN ? ELSE email END, adresse = ?, commune = ?, maj_le = ?
           WHERE id = ? AND etape = 'commencee'`
        ).bind(champs.prenom, champs.email, champs.email, champs.adresse, champs.commune, maintenant, existante.id).run();
        return existante.id;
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

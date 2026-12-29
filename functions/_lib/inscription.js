/**
 * Inscriptions par email seul (lettre, suivi de rue), confirmées depuis la boîte de la personne.
 *
 * Attaque des 28 et 29 décembre 2026 : un robot a inscrit à la lettre une adresse de vraie personne
 * toutes les quinze minutes, 42 en une nuit, pour que chaque victime reçoive un email de plus parmi
 * des centaines. Il change d'adresse IP à chaque envoi : ni la limite par IP, ni le délai de saisie ne
 * l'arrêtent. Un formulaire d'un seul champ ne prouve pas que l'adresse appartient à qui la donne.
 *
 * L'adresse n'entre donc dans Brevo, et Samy n'est prévenu, qu'après un clic dans l'email reçu. Le lien
 * est signé et porte lui-même la demande : rien n'est gardé d'une adresse jamais confirmée, sinon une
 * empreinte illisible, le temps de ne pas lui réécrire.
 */
import { compter } from './brevo.js';
import { base64url, memeSignature, signerTexte } from './demandes.js';

const VALIDITE = 7 * 24 * 3600000;
const HEURE = 3600000;
const JOUR = 24 * HEURE;
/** Emails de confirmation par heure, tout le site, et par adresse et par jour. */
const PAR_HEURE = 10;
const PAR_ADRESSE_ET_JOUR = 3;
const GENRES = new Set(['lettre', 'rue']);

const enOctets = (texte) => new TextEncoder().encode(texte);
function depuisBase64url(texte) {
  const binaire = atob(texte.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(binaire, (c) => c.charCodeAt(0)));
}

/** Lien de confirmation d'une demande { genre, email, proprietaire, rue }. */
export async function lienConfirmation(env, { genre, email, proprietaire, rue = '' }) {
  const charge = base64url(enOctets(JSON.stringify({ g: genre, e: email, p: proprietaire ? 1 : 0, r: rue, t: Date.now() })));
  const signature = await signerTexte(env, 'inscription', charge, 16);
  if (!signature) throw new Error('Aucun secret pour signer le lien de confirmation');
  return `https://www.trudaines.com/api/inscription?j=${charge}.${signature}`;
}

/** Relit un lien. Renvoie la demande, ou { erreur } : « invalide » ou « expire ». */
export async function lireConfirmation(env, jeton) {
  const [charge, signature, reste] = String(jeton || '').slice(0, 2000).split('.');
  if (!charge || !signature || reste !== undefined) return { erreur: 'invalide' };
  if (!memeSignature(await signerTexte(env, 'inscription', charge, 16), signature)) return { erreur: 'invalide' };
  try {
    const d = JSON.parse(depuisBase64url(charge));
    if (!GENRES.has(d.g) || !d.e) return { erreur: 'invalide' };
    if (!(Date.now() - d.t < VALIDITE)) return { erreur: 'expire' };
    return { genre: d.g, email: d.e, proprietaire: d.p === 1, rue: String(d.r || '') };
  } catch {
    return { erreur: 'invalide' };
  }
}

/* ---------------------------------------------------------------- Garde d'envoi */

const prets = new WeakSet();

async function base(env) {
  const db = env && env.WINWIN_DB;
  if (!db) return null;
  try {
    if (!prets.has(db)) {
      await db.prepare(`CREATE TABLE IF NOT EXISTS inscriptions (
        cle TEXT PRIMARY KEY, adresse TEXT NOT NULL, envoyee_le TEXT NOT NULL, confirmee_le TEXT)`).run();
      prets.add(db);
    }
    return db;
  } catch (erreur) {
    console.error('Garde des inscriptions indisponible', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return null;
  }
}

/** Empreintes à clé : l'adresse ne peut pas être retrouvée depuis la base. */
async function empreintes(env, { genre, email, rue = '' }) {
  const e = email.toLowerCase();
  return {
    adresse: await signerTexte(env, 'adresse', e, 16),
    cle: await signerTexte(env, 'adresse', `${genre}|${e}|${rue}`, 16),
  };
}

/**
 * Décide si l'email de confirmation peut partir : « oui », « deja » (déjà envoyé depuis moins d'un
 * jour, ou trop de demandes pour cette adresse) ou « plafond » (trop d'envois dans l'heure).
 * Les compteurs vivent dans la base, commune à tous les centres Cloudflare ; sans base, repli sur le
 * compteur local.
 */
export async function autoriserEnvoi(env, demande) {
  const db = await base(env);
  if (!db) return (await compter('confirmations', 3600)) > PAR_HEURE ? 'plafond' : 'oui';
  const { adresse, cle } = await empreintes(env, demande);
  const maintenant = Date.now();
  const depuis = (duree) => new Date(maintenant - duree).toISOString();
  try {
    const { memes, jour, heure } = await db.prepare(
      `SELECT SUM(cle = ?1 AND envoyee_le >= ?3) AS memes, SUM(adresse = ?2 AND envoyee_le >= ?3) AS jour,
       SUM(envoyee_le >= ?4) AS heure FROM inscriptions WHERE envoyee_le >= ?3`
    ).bind(cle, adresse, depuis(JOUR), depuis(HEURE)).first();
    if (memes > 0 || jour >= PAR_ADRESSE_ET_JOUR) return 'deja';
    if (heure >= PAR_HEURE) return 'plafond';
    await db.batch([
      db.prepare('DELETE FROM inscriptions WHERE confirmee_le IS NULL AND envoyee_le < ?').bind(depuis(30 * JOUR)),
      db.prepare(`INSERT INTO inscriptions (cle, adresse, envoyee_le) VALUES (?1, ?2, ?3)
        ON CONFLICT(cle) DO UPDATE SET envoyee_le = ?3`).bind(cle, adresse, new Date(maintenant).toISOString()),
    ]);
    return 'oui';
  } catch (erreur) {
    console.error('Garde des inscriptions en erreur', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return (await compter('confirmations', 3600)) > PAR_HEURE ? 'plafond' : 'oui';
  }
}

/**
 * Envoie l'email de confirmation. S'il n'est pas parti (panne, quota), la trace est effacée : la
 * personne peut réessayer aussitôt au lieu d'attendre un jour un message qui n'existe pas.
 */
export async function envoyerConfirmation(env, demande, envoyer) {
  let parti = null;
  try {
    parti = await envoyer(await lienConfirmation(env, demande));
  } finally {
    if (!parti) {
      const db = await base(env);
      const { cle } = await empreintes(env, demande);
      if (db) await db.prepare('DELETE FROM inscriptions WHERE cle = ? AND confirmee_le IS NULL').bind(cle).run().catch(() => null);
    }
  }
  if (!parti) throw new Error('Email de confirmation non parti');
}

/** Annule une confirmation que Brevo n'a pas pu enregistrer : la personne peut cliquer de nouveau. */
export async function annulerConfirmation(env, demande) {
  const db = await base(env);
  if (!db) return;
  const { cle } = await empreintes(env, demande);
  await db.prepare('UPDATE inscriptions SET confirmee_le = NULL WHERE cle = ?').bind(cle).run().catch(() => null);
}

/** Note la confirmation. Renvoie faux si elle l'était déjà : un second clic ne prévient pas Samy deux fois. */
export async function noterConfirmation(env, demande) {
  const db = await base(env);
  if (!db) return true;
  try {
    const { adresse, cle } = await empreintes(env, demande);
    const maintenant = new Date().toISOString();
    const r = await db.prepare(`INSERT INTO inscriptions (cle, adresse, envoyee_le, confirmee_le) VALUES (?1, ?2, ?3, ?3)
      ON CONFLICT(cle) DO UPDATE SET confirmee_le = ?3 WHERE confirmee_le IS NULL`).bind(cle, adresse, maintenant).run();
    return !(r && r.meta && r.meta.changes === 0);
  } catch {
    return true;
  }
}

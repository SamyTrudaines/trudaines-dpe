/**
 * Trudaines WinWin : l'application des prescripteurs (courtiers, notaires, diagnostiqueurs,
 * anciens clients, gardiens, commerçants). Données dans la base D1 liée sous le nom WINWIN_DB,
 * emails et SMS par Brevo, avec la clé déjà utilisée par les formulaires du site.
 */
import { echapper, borner, SIGNATURE } from './brevo.js';
import { compterPartout, DOMAINE_NU, nomPropre } from './garde.js';

const API_BREVO = 'https://api.brevo.com/v3';

/* ---------------------------------------------------------------- Barème */

/** Part des honoraires hors taxes versée au prescripteur : la même que `parrainage.part` de src/data/site.ts. */
export const PART_PRESCRIPTEUR = 0.15;
/**
 * Prime d'invitation (choix de Samy, 22 décembre 2026) : entre 200 et 500 €, selon le montant de la
 * recommandation de la personne invitée. Un dixième de sa prime, arrondi à la dizaine, dans ces bornes.
 */
export const INVITATION = { minimum: 200, maximum: 500, part: 0.1 };
export function primeInvitation(prime) {
  if (!(prime > 0)) return null;
  return Math.min(INVITATION.maximum, Math.max(INVITATION.minimum, Math.round((prime * INVITATION.part) / 10) * 10));
}

/** Une prime déjà versée garde son montant ; les autres suivent la règle en vigueur, même enregistrées avant elle. */
export const primeInvitationDe = (reco) =>
  reco.prime_parrain == null || reco.statut === 'prescripteur_paye' ? reco.prime_parrain : primeInvitation(reco.prime);

/** Ce que rapporte une recommandation, en euros : repères donnés par Samy le 22 décembre 2026. */
export const REPERES = { bas: 1500, courant: 4500, haut: 10000, exemplePrix: 900000 };
const TVA = 0.2;

/** Barème publié sur /honoraires (src/data/site.ts) : vente en mandat exclusif, mandat de recherche, gestion. */
const VENTE = [[1500000, 0.04], [null, 0.03]];
const VENTE_MINIMUM_TTC = 9600;
const ACHAT = [[400000, 0.04], [800000, 0.037], [1200000, 0.035], [1600000, 0.03], [2500000, 0.029], [null, null]];
const GESTION = 0.1;

/** Le barème tel que l'application le reçoit : le simulateur calcule avec lui, sans recopier un taux. */
export const BAREME = { vente: VENTE, minimumVente: VENTE_MINIMUM_TTC, achat: ACHAT, gestion: GESTION, tva: TVA };

const tranche = (prix, tranches) => tranches.find(([plafond]) => plafond === null || prix <= plafond);

/** Honoraires hors taxes d'un dossier : prix réel s'il est connu, valeur estimée sinon. */
export function honorairesHT(reco) {
  const base = Number(reco.prix) || Number(reco.valeur) || 0;
  const taux = Number(reco.taux) || 0;
  if (reco.type === 'gestion') {
    const loyer = Number(reco.loyer) || 0;
    return loyer > 0 ? (loyer * 12 * (taux > 0 ? taux / 100 : GESTION)) / (1 + TVA) : null;
  }
  if (base <= 0) return null;
  if (taux > 0) return (base * taux) / 100 / (1 + TVA);
  if (reco.type === 'achat') {
    const t = tranche(base, ACHAT);
    return t[1] === null ? null : (base * t[1]) / (1 + TVA);
  }
  return Math.max(base * tranche(base, VENTE)[1], VENTE_MINIMUM_TTC) / (1 + TVA);
}

export function chiffrer(reco, aUnParrain) {
  const ht = honorairesHT(reco);
  const prime = ht === null ? null : Math.round(ht * PART_PRESCRIPTEUR);
  return {
    honoraires_ht: ht === null ? null : Math.round(ht),
    prime,
    prime_parrain: aUnParrain ? primeInvitation(prime) : null,
  };
}

/* ---------------------------------------------------------------- Référentiels */

export const TYPES = { vente: 'Vente', achat: 'Achat', gestion: 'Gestion locative', autre: 'Autre projet' };

export const STATUTS = [
  ['nouveau', 'Recommandation reçue'],
  ['contacte', 'Contact pris'],
  ['rdv_estimation', 'Rendez-vous fixé'],
  ['mandat_signe', 'Mandat signé'],
  ['offre_acceptee', 'Offre acceptée'],
  ['compromis', 'Compromis signé'],
  ['acte_signe', 'Acte signé'],
  ['honoraires_percus', 'Honoraires perçus'],
  ['prescripteur_paye', 'Commission versée'],
  ['perdu', 'Sans suite'],
];
export const libelleStatut = (s) => (STATUTS.find(([v]) => v === s) || [s, s])[1];

export const METIERS = ['Courtier', 'Notaire', 'Diagnostiqueur', 'Ancien client', 'Gardien', 'Commerçant', 'Syndic', 'Autre'];

/* ---------------------------------------------------------------- Base */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, prenom TEXT NOT NULL DEFAULT '', nom TEXT NOT NULL DEFAULT '',
    telephone TEXT NOT NULL DEFAULT '', metier TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'prescripteur',
    code TEXT NOT NULL UNIQUE, parrain_id TEXT, origine TEXT NOT NULL DEFAULT '', cree_le TEXT NOT NULL, vu_le TEXT)`,
  `CREATE TABLE IF NOT EXISTS sessions (jeton TEXT PRIMARY KEY, user_id TEXT NOT NULL, expire_le INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS liens (jeton TEXT PRIMARY KEY, user_id TEXT NOT NULL, expire_le INTEGER NOT NULL, utilise INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS recos (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'vente',
    contact_prenom TEXT NOT NULL DEFAULT '', contact_nom TEXT NOT NULL DEFAULT '', contact_telephone TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '', lieu TEXT NOT NULL DEFAULT '', valeur REAL, loyer REAL, commentaire TEXT NOT NULL DEFAULT '',
    statut TEXT NOT NULL DEFAULT 'nouveau', date_rdv TEXT, prix REAL, taux REAL, honoraires_ht REAL, prime REAL, prime_parrain REAL,
    message TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', paye_le TEXT, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS recos_user ON recos(user_id)`,
  `CREATE TABLE IF NOT EXISTS etapes (id INTEGER PRIMARY KEY AUTOINCREMENT, reco_id TEXT NOT NULL, statut TEXT NOT NULL, cree_le TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS etapes_reco ON etapes(reco_id)`,
  `CREATE TABLE IF NOT EXISTS emails (id INTEGER PRIMARY KEY AUTOINCREMENT, genre TEXT NOT NULL, destinataire TEXT NOT NULL,
    sujet TEXT NOT NULL, etat TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', cree_le TEXT NOT NULL)`,
  // « humain » : compte ouvert avec une preuve d'humain. « adresse » : lien ouvert depuis la boîte du titulaire.
  `CREATE TABLE IF NOT EXISTS preuves (user_id TEXT NOT NULL, genre TEXT NOT NULL, le TEXT NOT NULL, PRIMARY KEY (user_id, genre))`,
];

const pretes = new WeakSet();

/** La base se crée seule au premier appel : aucune commande à lancer après la liaison D1. */
export async function base(env) {
  const db = env.WINWIN_DB;
  if (!db) return null;
  if (!pretes.has(db)) {
    await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
    pretes.add(db);
  }
  return db;
}

export const maintenant = () => new Date().toISOString();
export const identifiant = () => crypto.randomUUID();

export function codeParrainage() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(7))].map((o) => alphabet[o % alphabet.length]).join('');
}

export function jetonAleatoire() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((o) => o.toString(16).padStart(2, '0')).join('');
}

export async function empreinte(texte) {
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

/* ---------------------------------------------------------------- Saisie */

const LIEN_OU_CODE = /https?:|www\.|<\s*\/?\s*[a-z!]|javascript\s*:/i;

/** Texte de formulaire : borné, sans lien ni balise. Renvoie null quand le contenu est refusé. */
export function texte(valeur, longueur = 120) {
  const propre = borner(valeur, longueur);
  return LIEN_OU_CODE.test(propre) ? null : propre;
}

/** Nom d'une personne présentée : « M. et Mme Petit (gardien) » passe, un nom de site non. Il part dans des emails. */
export function texteNom(valeur) {
  const propre = texte(valeur, 60);
  return propre === null || DOMAINE_NU.test(propre) ? null : propre;
}

export { nomPropre };

export const nombre = (valeur, maximum) => {
  const n = Number(String(valeur ?? '').replace(/[\s  €]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= maximum ? n : null;
};

/* ---------------------------------------------------------------- Administrateurs */

export function estAdmin(env, email) {
  const liste = String(env.WINWIN_ADMINS || 'samy.santamarina@trudaines.com,samysantamarina@trudaines.com')
    .toLowerCase().split(',').map((e) => e.trim()).filter(Boolean);
  return liste.includes(String(email || '').toLowerCase());
}

/** Admin par l'adresse email, consultant par le choix de l'administrateur (colonne role), apporteur sinon. */
export const roleDe = (env, user) => (estAdmin(env, user.email) ? 'admin' : user.role === 'consultant' ? 'consultant' : 'prescripteur');

/**
 * Le consultant qui suit une personne : lui-même s'il en est un, sinon le premier consultant en
 * remontant la chaîne des invitations. Personne : l'agence, donc Samy, et la fonction rend null.
 */
export function consultantParmi(users, user) {
  const parId = new Map(users.map((u) => [u.id, u]));
  const vus = new Set();
  for (let u = user; u && !vus.has(u.id); u = parId.get(u.parrain_id)) {
    if (u.role === 'consultant') return u;
    vus.add(u.id);
  }
  return null;
}
export async function consultantDe(db, user) {
  const vus = new Set();
  for (let u = user; u && !vus.has(u.id);) {
    if (u.role === 'consultant') return u;
    vus.add(u.id);
    u = u.parrain_id ? await db.prepare('SELECT * FROM users WHERE id = ?').bind(u.parrain_id).first() : null;
  }
  return null;
}

/** Une invitation ne rapporte qu'à un apporteur : ni à un consultant de l'agence, ni sans invitant. */
export async function invitantRemunere(db, user) {
  if (!user || !user.parrain_id) return false;
  const parrain = await db.prepare('SELECT role FROM users WHERE id = ?').bind(user.parrain_id).first();
  return Boolean(parrain) && parrain.role !== 'consultant';
}

/* ---------------------------------------------------------------- Session */

/** L'agence voit tous les prescripteurs et tous leurs contacts : sa session dure un mois, celle d'un prescripteur un an. */
export const SESSION_JOURS = 365;
export const SESSION_AGENCE_JOURS = 30;
const JOUR = 86400000;

/** Jeton de session WinWin, posé par l'application (cookie ww, chemin /). Aussi lu par /api/demandes/releve. */
export function lireCookie(request) {
  const trouve = /(?:^|;\s*)ww=([a-f0-9]{64})/.exec(request.headers.get('Cookie') || '');
  return trouve ? trouve[1] : null;
}

export async function utilisateurCourant(request, env, db) {
  const jeton = lireCookie(request);
  if (!jeton) return null;
  const ligne = await db.prepare(
    'SELECT u.*, s.expire_le AS session_expire FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.jeton = ? AND s.expire_le > ?'
  ).bind(await empreinte(jeton), Date.now()).first();
  if (!ligne) return null;
  ligne.role = roleDe(env, ligne);
  // Session d'agence ouverte pour un an avant le 29 décembre 2026 : elle ne vaut plus, un nouveau lien la remplace.
  if (ligne.role !== 'prescripteur' && ligne.session_expire > Date.now() + (SESSION_AGENCE_JOURS + 1) * JOUR) return null;
  return ligne;
}

/* ---------------------------------------------------------------- Preuves d'un compte */

/** Les comptes d'avant cette date gardent leurs emails : ils ont été ouverts un par un, par des personnes connues. */
const REGLE_DU = '2026-12-29T14:00:00.000Z';

const preuve = (db, userId, genre) => db.prepare('SELECT le FROM preuves WHERE user_id = ? AND genre = ?').bind(userId, genre).first();
export const noterPreuve = (db, userId, genre) =>
  db.prepare('INSERT OR IGNORE INTO preuves (user_id, genre, le) VALUES (?, ?, ?)').bind(userId, genre, maintenant()).run();

/**
 * Que sait-on de ce compte ? `humain` : ce n'est pas un robot. `joignable` : l'adresse est bien la sienne, elle
 * peut recevoir un email sans autre preuve. Quelqu'un inscrit avec l'adresse d'un inconnu ferait sinon partir
 * chez lui un email à chaque recommandation, ou à chaque demande de lien.
 */
export async function confiance(db, user) {
  if (String(user.cree_le) < REGLE_DU || (await preuve(db, user.id, 'adresse'))) return { humain: true, joignable: true };
  return { humain: Boolean(await preuve(db, user.id, 'humain')), joignable: false };
}

/**
 * Une recommandation arrive, sans session, sur un compte dont l'adresse n'est pas prouvée : les sessions déjà
 * ouvertes sont fermées avant de l'y ranger. Sinon, qui aurait ouvert ce compte à la place du titulaire la lirait.
 */
export async function fermerSiNonProuve(db, user) {
  if (!(await confiance(db, user)).joignable) await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
}

/** Lien ouvert depuis la boîte : l'adresse est prouvée. La première fois, toute session ouverte avant ce lien est fermée. */
export async function confirmerAdresse(db, userId) {
  if (await preuve(db, userId, 'adresse')) return;
  await noterPreuve(db, userId, 'adresse');
  await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
}

/* ---------------------------------------------------------------- Emails */

const euros = (n) => `${Math.abs(n) < 9999.5 ? Math.round(n) : Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u00a0')}\u00a0€`;
export { euros };

function gabarit({ titre, paragraphes = [], bouton, lignes = [], signature = true }) {
  const corps = paragraphes.filter(Boolean)
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#38291d">${echapper(borner(p, 1500))}</p>`).join('');
  const table = lignes.filter((l) => l && l[1]).map(([libelle, valeur]) =>
    `<tr><td style="padding:8px 16px 8px 0;color:#6f6156;font-size:13px;vertical-align:top;white-space:nowrap">${echapper(libelle)}</td><td style="padding:8px 0;color:#38291d;font-size:14px">${echapper(borner(valeur, 2000)).replace(/\n/g, '<br>')}</td></tr>`).join('');
  const action = bouton
    ? `<p style="margin:24px 0"><a href="${echapper(bouton.url)}" style="display:inline-block;background:#f8b365;color:#38291d;padding:14px 26px;text-decoration:none;font-size:14px;font-weight:600;letter-spacing:0.5px">${echapper(bouton.texte)}</a></p>`
    : '';
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#ffffff;font-family:Helvetica,Arial,sans-serif">
  <div style="max-width:600px;margin:0 auto;padding:40px 24px">
    <p style="margin:0 0 8px;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#6f6156">Trudaines WinWin</p>
    <h1 style="margin:0 0 24px;font-family:Georgia,serif;font-size:24px;font-weight:400;color:#38291d">${echapper(titre)}</h1>
    ${corps}
    ${table ? `<table style="width:100%;border-collapse:collapse;border-top:1px solid #e3e3e0;margin:0 0 16px">${table}</table>` : ''}
    ${action}
    ${signature ? SIGNATURE : ''}
    <p style="margin:32px 0 0;padding-top:24px;border-top:1px solid #e3e3e0;font-size:11px;line-height:1.7;color:#6f6156">
      Trudaines (Miga SASU) · Carte pro CPI 9201 2024 000 000 114
    </p>
  </div></body></html>`;
}

const AGENCE = (env) => env.NOTIFICATION_EMAIL || 'samy.santamarina@trudaines.com';
/** Emails nés d'une saisie publique. Ceux que Samy déclenche depuis l'espace agence ne sont pas comptés. */
const PLAFOND_HEURE = 40;
const PLAFOND_EXTERNES_HEURE = 20;
const PLAFOND_EXTERNES_JOUR = 100;

/**
 * Envoi d'un email et inscription au journal du back-office. Ne lève jamais d'erreur : une panne
 * de Brevo ne doit pas faire échouer une inscription ou une recommandation.
 *
 * Les alertes destinées à l'agence partent d'une adresse distincte de la boîte de Samy. Envoyées
 * depuis sa propre adresse, Gmail les classe comme des messages « envoyés » et ne fait pas sonner
 * le téléphone. Si Brevo refuse cet expéditeur, l'envoi repart avec l'expéditeur habituel.
 *
 * Vers l'extérieur, rien ne part sans `autorise` (preuve d'humain à cet instant, ou adresse prouvée) ou `agence` (geste de
 * Samy depuis son espace) : un appel qui l'oublie n'envoie rien.
 */
export async function courrier(env, db, { genre, a, sujet, repondreA, equipe = false, autorise = false, agence = false, ...contenu }) {
  const destinataire = a || AGENCE(env);
  // Un email adressé à un administrateur suit la même règle qu'une alerte : jamais expédié depuis sa propre adresse.
  const interne = !a || equipe || estAdmin(env, a);
  const sujetPropre = borner(sujet, 140).replace(/[<>]/g, '');
  const noter = (etat, detail = '') =>
    db.prepare('INSERT INTO emails (genre, destinataire, sujet, etat, detail, cree_le) VALUES (?,?,?,?,?,?)')
      .bind(genre, destinataire, sujetPropre, etat, borner(detail, 300), maintenant()).run().catch(() => null);

  if (!env.BREVO_API_KEY) { await noter('non envoyé', 'Clé Brevo absente de cet environnement'); return false; }
  if (!interne && !agence && autorise !== true) { await noter('non envoyé', 'Adresse non prouvée'); return false; }
  if (!agence) {
    const plein = (await compterPartout(env, 'winwin-emails', 3600)) > PLAFOND_HEURE
      || (!interne && ((await compterPartout(env, 'winwin-externes', 3600)) > PLAFOND_EXTERNES_HEURE
        || (await compterPartout(env, 'emails-externes-jour', 86400)) > PLAFOND_EXTERNES_JOUR));
    if (plein) { await noter('non envoyé', 'Plafond atteint'); return false; }
  }

  const habituel = { email: env.BREVO_SENDER_EMAIL || 'samy.santamarina@trudaines.com', name: interne ? 'Trudaines WinWin' : 'Samy Santamarina, Trudaines' };
  const expediteurs = interne ? [{ email: env.WINWIN_EXPEDITEUR || 'winwin@trudaines.com', name: 'Trudaines WinWin' }, habituel] : [habituel];
  let detail = '';
  for (const sender of expediteurs) {
    try {
      const corps = { sender, to: [{ email: destinataire }], subject: sujetPropre, htmlContent: gabarit({ ...contenu, signature: !interne }) };
      corps.replyTo = { email: repondreA || AGENCE(env) };
      const reponse = await fetch(`${API_BREVO}/smtp/email`, {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(corps),
      });
      if (reponse.ok) { await noter('envoyé', sender.email); return true; }
      detail = `${reponse.status} ${await reponse.text()}`;
    } catch (erreur) {
      detail = String(erreur);
    }
  }
  console.error(`WinWin, email refusé : ${detail}`);
  await noter('échec', detail);
  return false;
}

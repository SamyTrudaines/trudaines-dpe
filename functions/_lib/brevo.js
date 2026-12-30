/**
 * Utilitaires partagés par les fonctions Cloudflare Pages.
 * Un seul service externe : Brevo, pour l'email transactionnel et le CRM.
 */

import { compter, compterPartout, saluer, nomPropre } from './garde.js';

export { compter, saluer, nomPropre };

const API = 'https://api.brevo.com/v3';

export function echapper(valeur) {
  return String(valeur ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Toute donnée venue du formulaire est bornée avant d'entrer dans un email ou
 * dans un objet de message. Sans cette borne, un tiers peut faire envoyer par
 * notre propre expéditeur Brevo, donc signé par notre domaine, un message dont
 * il choisit le contenu : c'est un vecteur d'hameçonnage au nom de l'agence.
 */
export function borner(valeur, longueur = 400) {
  return String(valeur ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, longueur);
}

/**
 * Objet d'email : une seule ligne, sans balise, longueur bornée. Un objet
 * s'affiche comme du texte, mais il porte l'appât d'un hameçonnage aussi bien
 * qu'un corps de message : il ne contient donc aucune balise, et jamais de texte
 * libre venu d'un formulaire.
 */
export function objetSur(valeur, longueur = 120) {
  return borner(valeur, longueur)
    .replace(/<[^>]*>?/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Identifiant de fichier servi par le site, référence de bien ou slug de guide.
 * La liste blanche interdit à la fois la traversée de chemin et l'injection de
 * texte libre dans un email.
 */
export function identifiantValide(valeur, longueur = 64) {
  return new RegExp(`^[a-z0-9][a-z0-9-]{0,${longueur - 1}}$`).test(String(valeur || '').trim().toLowerCase());
}

/**
 * Référence d'un bien (« T-2640 », « T-2025-04 », « T-SVMA40000095 ») : un numéro, jamais des mots. Elle
 * part dans l'objet d'un email ; « gagnez-1000-euros » passait la règle générale ci-dessus.
 */
export function referenceValide(valeur) {
  return /^t-(?:svma)?\d{1,12}(?:-\d{2})?$/i.test(String(valeur || '').trim());
}

/**
 * Réponse JSON pour les envois en fetch, redirection 303 pour les envois sans
 * JavaScript. `complements` ajoute des champs à la réponse JSON, par exemple
 * { doi: true } quand une confirmation d'inscription vient de partir.
 */
export function reponse(request, { ok, message, redirection = '/merci', complements = {} }, statut = 200) {
  const accepte = request.headers.get('Accept') || '';
  if (accepte.includes('application/json')) {
    return new Response(JSON.stringify({ ok, message, ...complements }), {
      status: ok ? statut : statut,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  if (ok) {
    return Response.redirect(new URL(redirection, request.url).href, 303);
  }
  return new Response(message, { status: statut, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

/**
 * Champs pièges. Les formulaires portent « controle » : un champ nommé
 * « societe » est reconnu par le remplissage automatique de Chrome comme le nom
 * d'une entreprise, et pouvait se remplir seul chez un vrai visiteur, dont la
 * demande était alors écartée sans qu'il le sache. « societe » reste lu pour
 * les outils de recette, qui l'envoient exprès.
 */
const PIEGES = ['controle', 'societe'];
const DELAI_MINIMUM = 2500;

/**
 * Contrôles anti robots : champ piège et délai de saisie minimal. La durée de
 * saisie est mesurée par le navigateur sur sa propre horloge (champ duree) :
 * une horloge d'appareil en avance ne fait plus passer un visiteur pour un
 * robot. Sans elle, l'horodatage n'écarte un envoi que sur un écart positif.
 */
/*
 * Signature des robots qui remplissent les formulaires depuis octobre 2026 : un prénom d'un seul
 * mot collé à deux majuscules (« CharlestotNZ », « DanieltedGM », « RobertGM »). Aucun prénom réel
 * ne s'écrit ainsi ; un prénom tout en capitales (« JEAN ») ou composé (« Jean-Marie ») passe.
 */
function signatureRobot(donnees, humain) {
  const prenom = String(donnees.get('prenom') || '').trim();
  if (/^\p{Lu}\p{Ll}+\p{Lu}{2}$/u.test(prenom)) return true;
  // Les indices qui suivent tombent aussi sur de vraies personnes : un acquéreur qui écrit son nom en
  // chinois, un « Martin Martin ». Une preuve d'humain les lève.
  if (humain) return false;

  /*
   * Rafale du 12 novembre 2026 à 2 h 59 : une centaine d'envois en une seconde, avec dans « prénom » et
   * « nom » un appât russe (« Вам перевод … забрать тут https://tinyurl.com/… »). Un prénom ou un nom
   * n'a ni lien, ni alphabet cyrillique, arabe ou asiatique, ni plus de 60 signes. Les champs d'identité
   * et de sujet sont contrôlés ici, donc pour tous les formulaires du site.
   */
  const identite = ['prenom', 'nom', 'sujet', 'ville', 'adresse']
    .map((champ) => String(donnees.get(champ) || ''))
    .join(' ');
  if (/https?:|www\.|\b(?:tinyurl|goo\.su|bit\.ly|t\.me|cutt\.ly)\b/i.test(identite)) return true;
  if (/[Ѐ-ӿ؀-ۿ฀-๿぀-ヿ一-鿿가-힯]/.test(identite)) return true;
  if (['prenom', 'nom'].some((champ) => String(donnees.get(champ) || '').trim().length > 60)) return true;

  /*
   * Vague du 16 novembre 2026 : démarchage commercial en noms latins (« AndrewBag AndrewBag »,
   * « PRESTALGO PRESTALGO »). Le robot remplit prénom et nom avec le même mot. Un prénom identique
   * au nom, de quatre signes ou plus, n'existe pas chez un vrai visiteur.
   */
  const nom = String(donnees.get('nom') || '').trim().toLowerCase();
  if (nom.length >= 4 && nom === prenom.toLowerCase()) return true;
  return false;
}

export function suspect(donnees, humain = false) {
  if (PIEGES.some((champ) => String(donnees.get(champ) || '').trim() !== '')) return true;
  if (signatureRobot(donnees, humain)) return true;
  if (humain) return false;
  const duree = parseInt(donnees.get('duree') || '', 10);
  if (Number.isFinite(duree)) return duree >= 0 && duree < DELAI_MINIMUM;
  const horodatage = parseInt(donnees.get('horodatage') || '0', 10);
  const ecart = Date.now() - horodatage;
  return Boolean(horodatage) && ecart >= 0 && ecart < DELAI_MINIMUM;
}

export function champsManquants(donnees, requis) {
  return requis.filter((champ) => !String(donnees.get(champ) || '').trim());
}

/** Une adresse, une seule : ni virgule, ni point-virgule, ni chevron, qui en glisseraient une seconde. */
export function emailValide(valeur) {
  const adresse = String(valeur || '').trim();
  return adresse.length <= 254 && /^[^\s@<>()[\]\\,;:"]{1,64}@(?:[\p{L}\d](?:[\p{L}\d-]{0,61}[\p{L}\d])?\.)+\p{L}{2,24}$/u.test(adresse);
}

/**
 * Garde des emails envoyés hors de l'agence (confirmation, fourchette, guide).
 *
 * Nuits du 12 et du 13 novembre 2026 : des robots ont rempli les formulaires avec l'adresse
 * de victimes et une arnaque dans le nom, pour que Trudaines leur envoie l'appât et épuise le
 * quota Brevo. Un email destiné à un visiteur ne part donc que s'il ne contient aucun lien
 * étranger au site ni d'alphabet non latin, et dans la limite d'un plafond horaire.
 *
 * Depuis le 29 décembre 2026, il lui faut d'abord une preuve d'humain (`humain`, posée par
 * functions/_middleware.js) : sans elle, l'agence est prévenue mais rien ne part vers une adresse que
 * n'importe qui a pu taper. Un appel qui oublie ce paramètre n'envoie rien : l'oubli ferme la porte.
 */
const HOTES_AUTORISES = /^(?:www\.)?(?:trudaines\.com|linkedin\.com|g\.page|[a-z0-9-]+\.googleusercontent\.com)$/i;
const PLAFOND_EXTERNES_HEURE = 10;
/** Le compte Brevo gratuit envoie 300 emails par jour : les deux tiers restent aux alertes de l'agence. */
const PLAFOND_EXTERNES_JOUR = 100;

/** Un email de plus vers l'extérieur ? Compteur commun à toutes les portes, confirmations Brevo comprises. */
async function placeExterne(env) {
  return (await compterPartout(env, 'emails-externes', 3600)) <= PLAFOND_EXTERNES_HEURE
    && (await compterPartout(env, 'emails-externes-jour', 86400)) <= PLAFOND_EXTERNES_JOUR;
}

function contenuDouteux(texte) {
  if (/[\u0400-\u04FF\u0600-\u06FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(texte)) return true;
  for (const lien of texte.matchAll(/https?:\/\/([^\/\s"'<>?#]+)/gi)) {
    if (!HOTES_AUTORISES.test(lien[1])) return true;
  }
  return /\b(?:tinyurl|goo\.su|bit\.ly|t\.me|cutt\.ly)\b/i.test(texte);
}

/**
 * Expéditeur des notifications de demandes à l'agence (estimation, rappel). Envoyées depuis
 * l'adresse de Samy, Gmail les range dans « envoyés » et ne les signale pas : sur les 8 demandes
 * du 1er septembre au 18 décembre 2026, 4 sont restées sans réponse écrite. WinWin avait déjà
 * contourné le problème avec winwin@trudaines.com (functions/_lib/winwin.js).
 */
export function expediteurNotifications(env) {
  return { email: env.NOTIFICATION_EXPEDITEUR || 'demandes@trudaines.com', name: 'Trudaines Demandes' };
}

/**
 * Envoi d'un email transactionnel via Brevo.
 *
 * `expediteur` ne sert qu'aux notifications de l'agence : si Brevo le refuse (adresse non
 * validée dans le compte), l'email repart aussitôt avec l'expéditeur habituel, comme dans WinWin.
 */
export async function envoyerEmail(env, { sujet, html, destinataire, repondreA, piecesJointes, expediteur, humain }) {
  if (!env.BREVO_API_KEY) throw new Error('BREVO_API_KEY absente');

  const agence = String(env.NOTIFICATION_EMAIL || 'samy.santamarina@trudaines.com').toLowerCase();
  const externe = Boolean(destinataire) && String(destinataire).trim().toLowerCase() !== agence;
  if (externe) {
    if (humain !== true) {
      console.warn('Email visiteur non envoyé : aucune preuve d’humain');
      return null;
    }
    if (contenuDouteux(`${sujet} ${html}`)) {
      console.error('Email visiteur bloqué, contenu douteux');
      return null;
    }
    if (!(await placeExterne(env))) {
      console.error('Email visiteur bloqué, plafond atteint');
      return null;
    }
  }

  const habituel = {
    // Le repli est le seul expéditeur validé du compte Brevo : avec lui,
    // BREVO_API_KEY est la seule variable indispensable pour que les
    // formulaires fonctionnent, tout le reste ayant une valeur par défaut.
    email: env.BREVO_SENDER_EMAIL || 'samy.santamarina@trudaines.com',
    name: env.BREVO_SENDER_NOM || 'Trudaines Immobilier',
  };
  const expediteurs = !externe && expediteur && expediteur.email && expediteur.email !== habituel.email ? [expediteur, habituel] : [habituel];

  let reponseApi = null;
  for (const [rang, sender] of expediteurs.entries()) {
    const corps = {
      sender,
      to: [{ email: destinataire || env.NOTIFICATION_EMAIL || 'samy.santamarina@trudaines.com' }],
      subject: objetSur(sujet),
      htmlContent: html,
    };
    // Sans email du visiteur, une réponse à la notification revient à l'agence, pas à l'expéditeur distinct.
    if (repondreA) corps.replyTo = { email: repondreA };
    else if (sender !== habituel) corps.replyTo = { email: env.NOTIFICATION_EMAIL || 'samy.santamarina@trudaines.com' };
    if (piecesJointes && piecesJointes.length) corps.attachment = piecesJointes;

    reponseApi = await fetch(`${API}/smtp/email`, {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(corps),
    });
    if (reponseApi.ok || rang === expediteurs.length - 1) break;
    console.error(`Expéditeur ${sender.email} refusé par Brevo (${reponseApi.status}), nouvel essai avec l'expéditeur habituel`);
  }

  if (!reponseApi.ok) {
    const detail = await reponseApi.text();
    /*
     * La notification de l'agence ne doit jamais faire échouer une demande : quota Brevo épuisé
     * ou panne, le contact est quand même enregistré et le SMS part. Seuls les emails aux
     * visiteurs remontent l'erreur, que chaque formulaire traite déjà.
     */
    if (!externe) {
      console.error(`Notification agence refusée par Brevo : ${reponseApi.status} ${detail}`);
      return null;
    }
    throw new Error(`Brevo smtp/email ${reponseApi.status} ${detail}`);
  }
  return reponseApi.json().catch(() => ({}));
}

/**
 * Attributs présents dans le compte Brevo dès l'ouverture. Un attribut métier,
 * ORIGINE, SECTEUR ou GUIDE, doit d'abord être créé dans Brevo, Contacts puis
 * Paramètres puis Attributs de contact ; tant qu'il n'existe pas, Brevo refuse
 * le contact entier. L'enregistrement se replie alors sur ces attributs sûrs :
 * mieux vaut un contact embasé sans son origine qu'un contact perdu.
 */
const ATTRIBUTS_NATIFS = new Set(['PRENOM', 'NOM', 'SMS', 'OPT_IN', 'WHATSAPP', 'LANDLINE_NUMBER']);

/**
 * Attributs relevés dans le compte Brevo le 4 octobre 2026. Un attribut ajouté
 * depuis au code, tant qu'il n'est pas créé dans Brevo, fait refuser le contact
 * entier : l'enregistrement repart alors avec ceux-ci, plutôt que de tomber
 * d'un coup aux seuls attributs natifs et de perdre secteur, budget ou origine.
 */
const ATTRIBUTS_CONNUS = new Set([
  ...ATTRIBUTS_NATIFS,
  'DATE_OPTIN', 'ORIGINE', 'SECTEUR', 'SECTEUR_RECHERCHE', 'SECTEUR_SOUHAITE', 'PIECES_MIN', 'BUDGET_MAX',
  'SURFACE_MIN', 'ADRESSE_BIEN', 'TYPE_BIEN', 'SURFACE', 'PIECES', 'HORIZON_VENTE', 'BIEN_REFERENCE', 'SUJET',
  'GUIDE', 'PROFIL',
]);

/** Garde les seuls attributs nommés, sans les valeurs vides. */
const garder = (attributs, retenir) =>
  Object.fromEntries(Object.entries(attributs).filter(([nom, valeur]) => retenir(nom) && valeur !== '' && valeur != null));

/**
 * Essais successifs d'un envoi à Brevo, du plus complet au plus sûr. Une valeur
 * vide n'est jamais envoyée : un formulaire court ne doit pas effacer ce qu'un
 * formulaire plus complet a déjà enregistré. Le téléphone tombe avant les
 * attributs natifs, parce que Brevo refuse un numéro qu'il juge mal formé ou
 * déjà porté par un autre contact : mieux vaut un contact sans téléphone, qui
 * reste dans la notification interne, qu'un contact perdu.
 */
function essais(bruts) {
  const attributs = { ...bruts };
  // Une campagne écrira « Bonjour {{ PRENOM }} » : même filtre que dans nos propres emails.
  for (const nom of ['PRENOM', 'NOM']) if (attributs[nom]) attributs[nom] = nomPropre(attributs[nom], 60);
  const liste = [
    garder(attributs, () => true),
    garder(attributs, (nom) => ATTRIBUTS_CONNUS.has(nom)),
    garder(attributs, (nom) => ATTRIBUTS_CONNUS.has(nom) && nom !== 'SMS'),
    garder(attributs, (nom) => ATTRIBUTS_NATIFS.has(nom) && nom !== 'SMS'),
    garder(attributs, (nom) => nom === 'OPT_IN'),
  ];
  return liste.filter((essai, i) => i === 0 || JSON.stringify(essai) !== JSON.stringify(liste[i - 1]));
}

/**
 * Numéro au format international attendu par l'attribut SMS de Brevo : un
 * numéro français à dix chiffres devient +33 suivi de neuf chiffres, un numéro
 * déjà international est gardé. Le zéro de « +33 (0)6 » ne se compose pas : il
 * tombe. Tout le reste est écarté du contact ; le numéro tel que saisi reste
 * dans la notification interne.
 */
export function telephoneInternational(valeur) {
  const brut = String(valeur || '').replace(/[\s.()-]/g, '').replace(/^(\+33|0033)0(?=[1-9]\d{8}$)/, '$1');
  if (/^\+\d{8,15}$/.test(brut)) return brut;
  if (/^00\d{8,15}$/.test(brut)) return `+${brut.slice(2)}`;
  if (/^0[1-9]\d{8}$/.test(brut)) return `+33${brut.slice(1)}`;
  return '';
}

/**
 * Trace du consentement. La case cochée devient l'attribut OPT_IN, daté du
 * jour : c'est la preuve que demande le RGPD, portée par le contact lui même,
 * et l'email de notification reçu par l'agence en garde le double. Une
 * campagne ne part jamais vers un contact dont OPT_IN est faux.
 */
export function optIn(donnees) {
  if (String(donnees.get('consentement') || '') !== 'oui') return { OPT_IN: false };
  return { OPT_IN: true, DATE_OPTIN: new Date().toISOString().slice(0, 10) };
}

/** Création ou mise à jour d'un contact Brevo, avec ajout à une ou plusieurs listes. */
export async function enregistrerContact(env, { email, attributs = {}, listes = [], miseAJour = true }) {
  if (!env.BREVO_API_KEY) throw new Error('BREVO_API_KEY absente');

  const listIds = listes
    .map((liste) => parseInt(liste, 10))
    .filter((identifiant) => Number.isInteger(identifiant) && identifiant > 0);

  const envoyer = (retenus) =>
    fetch(`${API}/contacts`, {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        email,
        attributes: retenus,
        listIds,
        updateEnabled: miseAJour,
      }),
    });

  let reponseApi = null;
  let detail = '';
  for (const retenus of essais(attributs)) {
    reponseApi = await envoyer(retenus);
    if (reponseApi.status !== 400) break;
    detail = await reponseApi.text();
    // Sans mise à jour permise, un contact déjà connu est refusé : il garde ce qu'il contenait.
    if (!miseAJour && /duplicate_parameter/.test(detail)) return true;
    console.error(`Brevo contacts 400, nouvel essai avec moins d'attributs : ${detail}`);
  }

  if (!reponseApi.ok && reponseApi.status !== 204) {
    if (!reponseApi.bodyUsed) detail = await reponseApi.text();
    throw new Error(`Brevo contacts ${reponseApi.status} ${detail}`);
  }
  return true;
}

/**
 * Double opt-in Brevo pour l'abonnement aux mises à jour d'un livre blanc.
 *
 * Il n'est actif que si BREVO_DOI_MODELE (identifiant numérique du modèle de
 * confirmation, créé dans Brevo) et BREVO_DOI_REDIRECTION (adresse absolue de la
 * page de remerciement, https) sont toutes les deux renseignées. Sinon la
 * fonction renvoie null et le parcours historique reste en place : inscription
 * directe à la liste. Une configuration à moitié faite n'allume donc rien.
 */
export function configurationDoubleOptIn(env) {
  const modele = parseInt(env.BREVO_DOI_MODELE, 10);
  const redirection = String(env.BREVO_DOI_REDIRECTION || '').trim();
  if (!Number.isInteger(modele) || modele <= 0) return null;
  if (!/^https:\/\/[^\s]+$/.test(redirection)) return null;
  return { modele, redirection };
}

/**
 * Demande de confirmation d'inscription : POST /v3/contacts/doubleOptinConfirmation.
 * Brevo envoie au visiteur le modèle de confirmation, et ne crée le contact dans
 * les listes demandées qu'au clic sur le lien. Avant ce clic, la liste ne
 * contient donc personne de plus : c'est tout l'intérêt.
 *
 * Seules les listes passées en paramètre sont concernées, celles du site
 * (variables BREVO_LISTE_*). Les listes de salon présentes dans le compte
 * n'ont rien à voir avec ce formulaire et ne sont jamais nommées ici.
 *
 * Même repli que l'enregistrement d'un contact, en un cran de plus : si Brevo
 * refuse la demande à cause d'un attribut (un attribut métier qui n'existe pas
 * encore dans le compte, puis un numéro de téléphone qu'il juge mal formé), elle
 * repart avec les seuls attributs natifs, puis avec la seule trace du
 * consentement. Mieux vaut une inscription sans téléphone qu'une inscription
 * perdue : le numéro reste dans la notification interne.
 */
export async function demanderConfirmation(env, { email, attributs = {}, listes = [], modele, redirection, humain }) {
  if (humain !== true) throw new Error('Confirmation non demandée : aucune preuve d’humain');
  /* Un parcours qui a son propre modèle et sa propre page d'arrivée les passe ici ; sinon, ceux du livre blanc. */
  const configuration = modele && redirection ? { modele, redirection } : configurationDoubleOptIn(env);
  if (!configuration) throw new Error('Double opt-in non configuré');
  if (!env.BREVO_API_KEY) throw new Error('BREVO_API_KEY absente');

  const includeListIds = listes
    .map((liste) => parseInt(liste, 10))
    .filter((identifiant) => Number.isInteger(identifiant) && identifiant > 0);
  if (!includeListIds.length) throw new Error('Aucune liste du site pour le double opt-in');
  if (!(await placeExterne(env))) throw new Error('Plafond des emails visiteurs atteint');

  const envoyer = (retenus) =>
    fetch(`${API}/contacts/doubleOptinConfirmation`, {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        email,
        attributes: retenus,
        includeListIds,
        templateId: configuration.modele,
        redirectionUrl: configuration.redirection,
      }),
    });

  let reponseApi = null;
  let detail = '';
  for (const retenus of essais(attributs)) {
    reponseApi = await envoyer(retenus);
    if (reponseApi.status !== 400) break;
    detail = await reponseApi.text();
    console.error(`Brevo doubleOptinConfirmation 400, nouvel essai avec moins d'attributs : ${detail}`);
  }

  if (!reponseApi.ok) {
    if (!reponseApi.bodyUsed) detail = await reponseApi.text();
    throw new Error(`Brevo doubleOptinConfirmation ${reponseApi.status} ${detail}`);
  }
  return true;
}

/**
 * Même enregistrement, sans jamais faire échouer le parcours du visiteur. La
 * notification interne part avant lui et contient tout le contact : un
 * embasement en panne se répare depuis la boîte de réception, un visiteur
 * devant un message d'échec ne revient pas.
 *
 * Sans preuve d'humain, l'adresse n'a été confirmée par personne : le contact entre hors de toute liste, sans
 * consentement, et n'écrase jamais une fiche existante.
 */
export async function embaser(env, contact, humain) {
  try {
    const { OPT_IN, DATE_OPTIN, ...sansConsentement } = contact.attributs || {};
    await enregistrerContact(env, humain === true ? contact : { ...contact, attributs: sansConsentement, listes: [], miseAJour: false });
  } catch (erreur) {
    console.error('Embasement Brevo échoué, le contact reste dans l’email de notification', erreur);
  }
}

/**
 * SMS à l'agence pour une demande à rappeler vite (estimation, rappel).
 * Destinataire : variable NOTIFICATION_SMS, sinon le portable de l'agence de site.ts.
 * Expéditeur alphanumérique de 11 caractères au plus. Un échec n'empêche jamais la
 * demande d'aboutir : l'email de notification et Brevo la portent déjà.
 *
 * Plafond commun à tout le site : un robot ne doit ni vider le crédit de SMS, ni faire sonner le
 * téléphone toute la nuit. L'agence reçoit quelques demandes par jour ; au-delà, l'email suffit.
 * Une demande sans preuve d'humain ne sonne qu'entre 8 h et 21 h.
 */
const PLAFOND_SMS_HEURE = 20;
const PLAFOND_SMS_JOUR = 60;

export function enJournee(date = new Date()) {
  const heure = parseInt(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(date), 10);
  return heure >= 8 && heure < 21;
}

export async function envoyerSmsAgence(env, texte, humain) {
  if (!env.BREVO_API_KEY) return false;
  if (humain !== true && !enJournee()) return false;
  if ((await compterPartout(env, 'sms', 3600)) > PLAFOND_SMS_HEURE || (await compterPartout(env, 'sms-jour', 86400)) > PLAFOND_SMS_JOUR) {
    console.error('SMS agence non envoyé, plafond atteint : la demande est dans l’email');
    return false;
  }
  const destinataire = String(env.NOTIFICATION_SMS || '33620465912').replace(/\D/g, '');
  try {
    const reponseApi = await fetch(`${API}/transactionalSMS/send`, {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: String(env.BREVO_SMS_EXPEDITEUR || 'Trudaines').slice(0, 11),
        recipient: destinataire,
        content: borner(texte.replace(/\s+/g, ' ').trim(), 300),
        type: 'transactional',
        tag: 'notification-agence',
      }),
    });
    if (!reponseApi.ok) {
      console.error(`SMS agence refusé par Brevo : ${reponseApi.status} ${await reponseApi.text()}`);
      return false;
    }
    return true;
  } catch (erreur) {
    console.error('SMS agence échoué', erreur);
    return false;
  }
}

/** Ligne d'une notification quand la demande est entrée sans preuve d'humain. Vide, elle ne s'affiche pas. */
export const ligneControle = (humain) => [
  'Contrôle anti-robot',
  humain ? '' : 'Non passé. Son navigateur l’a peut-être bloqué, ou c’est un robot : le téléphone tranchera. Aucun email n’est parti vers le visiteur.',
];

/** Numéro à redonner dans un email : « 06 01 02 03 04 », ou vide si la saisie n'est pas un numéro. */
export function telephoneLisible(valeur) {
  const n = telephoneInternational(valeur);
  return /^\+33\d{9}$/.test(n) ? `0${n.slice(3)}`.replace(/(\d{2})(?=\d)/g, '$1 ') : n;
}

/** Listes Brevo, identifiants numériques passés en variables d'environnement. */
export function liste(env, nom) {
  const table = {
    vendeurs: env.BREVO_LISTE_VENDEURS,
    acheteurs: env.BREVO_LISTE_ACHETEURS,
    candidats: env.BREVO_LISTE_CANDIDATS,
    telechargements: env.BREVO_LISTE_TELECHARGEMENTS,
  };
  return table[nom] ? [table[nom]] : [];
}

/**
 * Gabarit sobre pour les emails de notification interne. `action` ({ texte, url }) ajoute un
 * bouton sous le titre : le lien « appelé » des demandes de vendeurs.
 */
export function gabaritNotification(titre, lignes, action) {
  const bouton = action && /^https:\/\/[^\s"<>]+$/.test(String(action.url || ''))
    ? `<p style="margin:0 0 24px"><a href="${echapper(action.url)}" style="display:inline-block;background:#1d1d1b;color:#ffffff;padding:14px 24px;text-decoration:none;font-size:14px;font-weight:600">${echapper(action.texte)}</a></p>`
    : '';
  const corps = lignes
    .filter((ligne) => ligne && ligne[1])
    .map(
      ([libelle, valeur]) =>
        `<tr><td style="padding:8px 16px 8px 0;color:#5f6268;font-size:13px;vertical-align:top;white-space:nowrap">${echapper(
          borner(libelle, 80)
        )}</td><td style="padding:8px 0;color:#1d1d1b;font-size:14px">${echapper(borner(valeur, 4000)).replace(
          /\n/g,
          '<br>'
        )}</td></tr>`
    )
    .join('');

  return `<!doctype html><html lang="fr"><body style="margin:0;background:#ffffff;font-family:Helvetica,Arial,sans-serif">
  <div style="max-width:640px;margin:0 auto;padding:32px 24px">
    <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#5f6268">Trudaines</p>
    <h1 style="margin:0 0 24px;font-family:Georgia,serif;font-size:22px;font-weight:400;color:#1d1d1b">${echapper(titre)}</h1>
    ${bouton}
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #e3e3e0">${corps}</table>
    <p style="margin:32px 0 0;font-size:12px;color:#5f6268">Message envoyé automatiquement depuis trudaines.com</p>
  </div></body></html>`;
}

/**
 * Signature de Samy, reprise de celle de sa messagerie : photo, nom, fonction,
 * téléphone, logotype et quatre liens. La photo est celle que Gmail sert pour
 * sa signature ; si elle change dans Gmail, remplacer l'adresse ici.
 */
const PHOTO_SIGNATURE =
  'https://ci3.googleusercontent.com/mail-sig/AIorK4xPjfK4ishzP1FGxJT9LzP5Wca-qhajsKSTzUAYHlsl0ZY1dXY9z34lF9yPaQDO3KwMMrX7a-eoyZfC';

/** Logo de la charte, tracé depuis le vectoriel (scripts/logo-png.mjs), servi par le site. */
const LOGO_EMAIL = 'https://www.trudaines.com/images/mail/logo-trudaines-complet.png';

export const SIGNATURE = `<table cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;border-collapse:collapse;color:#2d2d2d;font-family:Helvetica,Arial,sans-serif">
  <tr>
    <td style="vertical-align:top;padding:0 18px 0 0"><img src="${PHOTO_SIGNATURE}" width="92" height="96" alt="Samy Santamarina" style="display:block;border:0"></td>
    <td style="vertical-align:top">
      <p style="margin:0 0 2px;font-size:14px;font-weight:bold;letter-spacing:2px">SAMY SANTAMARINA</p>
      <p style="margin:0 0 10px;font-size:9px;letter-spacing:2px;color:#999999">FONDATEUR</p>
      <p style="margin:0 0 10px;font-size:11px;letter-spacing:0.3px"><a href="tel:+33620465912" style="color:#666666;text-decoration:none">+33 6 20 46 59 12</a></p>
      <img src="${LOGO_EMAIL}" width="130" alt="Trudaines Immobilier" style="display:block;border:0;width:130px;height:auto">
    </td>
  </tr>
  <tr><td colspan="2" style="padding:12px 0 0"><div style="width:320px;max-width:100%;height:1px;background:#eeeeee;font-size:0;line-height:0">&nbsp;</div></td></tr>
  <tr><td colspan="2" style="padding:12px 0 0;font-size:9px;letter-spacing:1px">
    <a href="https://www.trudaines.com/recommander" style="color:#e9a64c;font-weight:bold;text-decoration:none">DEVENIR APPORTEUR</a><span style="color:#dddddd">&nbsp;&nbsp;|&nbsp;&nbsp;</span><a href="https://g.page/r/CaBmZJ_RxDBgEBM/review" style="color:#999999;text-decoration:none">VOTRE AVIS</a><span style="color:#dddddd">&nbsp;&nbsp;|&nbsp;&nbsp;</span><a href="https://www.linkedin.com/in/samysantamarina/" style="color:#999999;font-weight:bold;text-decoration:none">in</a><span style="color:#dddddd">&nbsp;&nbsp;|&nbsp;&nbsp;</span><a href="https://www.trudaines.com" style="color:#999999;text-decoration:none">TRUDAINES.COM</a>
  </td></tr>
</table>`;

/**
 * Gabarit pour les emails envoyés au prospect.
 *
 * Titre et paragraphes sont échappés sans exception. Un paragraphe est du texte,
 * jamais du balisage : c'est ce qui empêche qu'une valeur de formulaire glisse un
 * lien dans un message expédié par notre domaine. `action` ({ texte, url }) ajoute un bouton, vers
 * une adresse de www.trudaines.com seulement.
 */
export function gabaritClient(titre, paragraphes, action) {
  const bouton = action && /^https:\/\/www\.trudaines\.com\/[^\s"<>]+$/.test(String(action.url || ''))
    ? `<p style="margin:8px 0 24px"><a href="${echapper(action.url)}" style="display:inline-block;background:#1d1d1b;color:#ffffff;padding:14px 24px;text-decoration:none;font-size:15px;font-weight:600">${echapper(action.texte)}</a></p>`
    : '';
  const corps = paragraphes
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#1d1d1b">${echapper(borner(p, 1200))}</p>`
    )
    .join('');

  return `<!doctype html><html lang="fr"><body style="margin:0;background:#ffffff;font-family:Helvetica,Arial,sans-serif">
  <div style="max-width:600px;margin:0 auto;padding:40px 24px">
    <p style="margin:0 0 32px"><img src="${LOGO_EMAIL}" width="200" alt="Trudaines Immobilier" style="display:block;border:0;width:200px;height:auto"></p>
    <h1 style="margin:0 0 24px;font-family:Georgia,serif;font-size:24px;font-weight:400;color:#1d1d1b">${echapper(titre)}</h1>
    ${bouton}
    ${corps}
    ${SIGNATURE}
    <p style="margin:32px 0 0;padding-top:24px;border-top:1px solid #e3e3e0;font-size:11px;line-height:1.7;color:#5f6268">
      Trudaines Immobilier, 2 rue Livingstone, 75018 Paris<br>
      06 20 46 59 12 · samy.santamarina@trudaines.com<br>
      Carte professionnelle CPI 9201 2024 000 000 114
    </p>
  </div></body></html>`;
}

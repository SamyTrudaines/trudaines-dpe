/**
 * Test des fonctions de formulaire sans appel réseau réel.
 * Vérifie la validation, l'envoi des emails, l'inscription aux listes Brevo,
 * le piège à robots et le fonctionnement sans JavaScript.
 * Lancer : npm run test-formulaires
 */
import { readFileSync } from 'node:fs';

const appels = [];
globalThis.fetch = async (url, options = {}) => {
  appels.push({ url: String(url), corps: options.body ? JSON.parse(options.body) : null });
  if (String(url).includes('/fiches/') || String(url).includes('/guides/')) return new Response('pdf', { status: 200 });
  return new Response(JSON.stringify({ messageId: 'test' }), { status: 201 });
};

const env = {
  BREVO_API_KEY: 'test',
  BREVO_SENDER_EMAIL: 'contact@trudaines.com',
  NOTIFICATION_EMAIL: 'samy.santamarina@trudaines.com',
  BREVO_LISTE_VENDEURS: '3',
  BREVO_LISTE_ACHETEURS: '4',
  BREVO_LISTE_CANDIDATS: '5',
  BREVO_LISTE_TELECHARGEMENTS: '6',
  SITE_URL: 'https://www.trudaines.com',
  // Liste des rues du site, telle que construite : c'est elle qui nomme une rue dans un email.
  ASSETS: { fetch: async () => new Response(JSON.stringify({ voies: Object.fromEntries(JSON.parse(readFileSync(new URL('../src/data/rues.json', import.meta.url), 'utf8')).rues.map((r) => [r.slug, { n: r.nom }])) })) },
};

function requete(donnees, { json = true } = {}) {
  const fd = new FormData();
  for (const [cle, valeur] of Object.entries(donnees)) fd.append(cle, valeur);
  return new Request('https://www.trudaines.com/api/test', {
    method: 'POST',
    body: fd,
    headers: json ? { Accept: 'application/json' } : {},
  });
}

const recent = () => String(Date.now() - 20000);

/** Ce que la garde du site (functions/_middleware.js) pose quand le contrôle anti-robot est passé. */
const HUMAIN = { humain: true };

const cas = [
  ['estimation', '../functions/api/estimation.js', { adresse: '12 avenue Trudaine, 75009 Paris', type: 'Appartement', surface: '72', pieces: '3', chambres: '2', etage: '3', etages: '7', ascenseur: 'Oui', exterieur: 'Balcon', surfaceExterieure: '6', proprietaire: 'Oui', usage: 'Résidence principale', horizon: 'Moins de 3 mois', prenom: 'Claire', nom: 'Martin', email: 'claire@example.com', telephone: '0601020304', accordRappel: 'oui', consentement: 'oui', secteur: 'paris-9', horodatage: recent() }, 3],
  ['estimation maison, sans étage', '../functions/api/estimation.js', { adresse: '8 villa des Lilas, 75019 Paris', type: 'Maison', surface: '140', terrain: '320', pieces: '6 et plus', chambres: '4', sallesDeBain: '2', etat: 'Rénové', horizon: 'Plus tard', prenom: 'Luc', nom: 'Bernard', email: 'luc@example.com', telephone: '0601020304', accordRappel: 'oui', horodatage: recent() }, 3],
  ['rappel', '../functions/api/rappel.js', { prenom: 'Odile', telephone: '06 01 02 03 04', moment: 'Le matin', adresse: '8 rue Lepic, 75018 Paris', consentement: 'oui', secteur: 'paris-18', horodatage: recent() }, 3],
  ['visite', '../functions/api/visite.js', { prenom: 'Paul', nom: 'Durand', email: 'paul@example.com', telephone: '0601020304', creneaux: 'Samedi matin', reference: 'T-2640', bien: 'Trois pièces', horodatage: recent() }, 4],
  ['fiche-bien', '../functions/api/fiche-bien.js', { email: 'paul@example.com', telephone: '0601020304', reference: 'T-2640', bien: 'Trois pièces', horodatage: recent() }, 4],
  ['guide', '../functions/api/guide.js', { email: 'paul@example.com', telephone: '0601020304', guide: 'guide-prix-2026-9e-nord', titreGuide: 'Guide des prix 2026', horodatage: recent() }, 6],
  ['alerte', '../functions/api/alerte.js', { prenom: 'Léa', email: 'lea@example.com', secteur: 'Paris 9e', pieces: '3', budget: '800000', surface: '60', consentement: 'oui', horodatage: recent() }, 4],
  ['alerte express', '../functions/api/alerte.js', { email: 'leo@example.com', secteur: 'Paris 18e', budget: '650000', consentement: 'oui', formule: 'express', origine: 'Accueil', horodatage: recent() }, 4],
  ['contact', '../functions/api/contact.js', { prenom: 'Marc', nom: 'Petit', email: 'marc@example.com', telephone: '0601020304', sujet: 'Vendre', message: 'Bonjour', consentement: 'oui', horodatage: recent() }, 3],
  ['recommandation', '../functions/api/recommandation.js', { prenom: 'Hélène', nom: 'Girard', email: 'helene@example.com', telephone: '0601020304', projet: 'Vente', contexte: 'Un voisin vend son trois pièces au printemps.', consentement: 'oui', horodatage: recent() }, 3],
  ['temoignage', '../functions/api/temoignage.js', { prenom: 'Julien', email: 'julien@example.com', note: '5', texte: 'Vente conclue en trois semaines, comptes rendus après chaque visite.', quartier: 'Montmartre', projet: 'Vente', publication: 'oui', horodatage: recent() }, null],
  ['suivi de rue, propriétaire', '../functions/api/suivi-rue.js', { email: 'anne@example.com', rue: 'rue Lepic', proprietaire: 'oui', origine: '/prix-immobilier/rue-lepic-18', horodatage: recent() }, null],
  ['suivi de rue, visiteur', '../functions/api/suivi-rue.js', { email: 'yves@example.com', rue: 'rue Lepic', origine: '/prix-immobilier/rue-lepic-18', horodatage: recent() }, null],
  ['lettre, propriétaire', '../functions/api/lettre.js', { email: 'anne@example.com', proprietaire: 'oui', origine: '/', horodatage: recent() }, null],
  ['lettre, visiteur', '../functions/api/lettre.js', { email: 'yves@example.com', origine: '/', horodatage: recent() }, null],
  ['candidature', '../functions/api/candidature.js', { prenom: 'Inès', nom: 'Roux', email: 'ines@example.com', telephone: '0601020304', profil: 'Étudiant ou jeune diplômé', secteurSouhaite: 'Paris 9e', message: 'Bonjour', consentement: 'oui', horodatage: recent() }, 5],
];

let echecs = 0;
for (const [nom, chemin, donnees, listeAttendue] of cas) {
  appels.length = 0;
  const module = await import(new URL(chemin, import.meta.url).href);
  const reponse = await module.onRequestPost({ data: HUMAIN, request: requete(donnees), env });
  const corps = await reponse.clone().json().catch(() => ({}));
  const listes = appels.filter((a) => a.url.endsWith('/contacts')).flatMap((a) => a.corps.listIds || []);
  const emails = appels.filter((a) => a.url.endsWith('/smtp/email')).length;
  // listeAttendue à null : le point d'entrée ne doit inscrire personne, comme
  // le dépôt de témoignage, dont l'auteur n'a pas demandé à recevoir des messages.
  const listeOk = listeAttendue === null ? listes.length === 0 : listes.includes(listeAttendue);
  const ok = reponse.status === 200 && corps.ok === true && emails >= 1 && listeOk;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} · statut ${reponse.status} · emails ${emails} · listes ${JSON.stringify(listes)}`);
}

/* SMS à l'agence : une estimation et une demande de rappel envoient chacune un SMS au portable de l'agence. */
for (const [nom, chemin, donnees] of [
  ['estimation', '../functions/api/estimation.js', cas[0][2]],
  ['rappel', '../functions/api/rappel.js', cas.find((c) => c[0] === 'rappel')[2]],
]) {
  appels.length = 0;
  const module = await import(new URL(chemin, import.meta.url).href);
  await module.onRequestPost({ data: HUMAIN, request: requete(donnees), env });
  const sms = appels.filter((a) => a.url.endsWith('/transactionalSMS/send'));
  const ok = sms.length === 1 && sms[0].corps.recipient === '33620465912' && sms[0].corps.sender.length <= 11 && sms[0].corps.type === 'transactional';
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} : SMS à l'agence · ${sms[0] ? sms[0].corps.content : 'aucun'}`);
}

/*
 * Coordonnées reçues à la deuxième étape (etape=contact) : SMS et email à l'agence aussitôt, sans
 * confirmation au visiteur ni inscription Brevo ; sans téléphone, refus 400 et rien ne part.
 */
{
  const contact = {
    etape: 'contact', adresse: '12 avenue Trudaine, 75009 Paris', type: 'Appartement', prenom: 'Claire', nom: 'Martin',
    email: 'claire.martin@example.com', telephone: '06 01 02 03 04', secteur: 'paris-9', horodatage: String(Date.now() - 30000),
  };
  const fonction = await import(new URL('../functions/api/estimation.js', import.meta.url).href);
  appels.length = 0;
  const r = await fonction.onRequestPost({ data: HUMAIN, request: requete(contact), env });
  const courriels = appels.filter((a) => a.url.endsWith('/smtp/email'));
  const sms = appels.filter((a) => a.url.endsWith('/transactionalSMS/send'));
  const ok = r.status === 200 && courriels.length === 1 && courriels[0].corps.to?.[0]?.email === env.NOTIFICATION_EMAIL
    && courriels[0].corps.subject.startsWith('ESTIMATION COMMENCÉE ·') && courriels[0].corps.subject.includes('Claire Martin')
    && sms.length === 1 && /^Estimation commencee/.test(sms[0].corps.content)
    && !appels.some((a) => a.url.endsWith('/contacts'));
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} estimation, coordonnées à la 2e étape : « ${courriels[0]?.corps.subject} » · SMS ${sms.length}`);

  appels.length = 0;
  const { telephone, ...sansTelephone } = contact;
  const refus = await fonction.onRequestPost({ data: HUMAIN, request: requete(sansTelephone), env });
  const okRefus = refus.status === 400 && appels.length === 0;
  if (!okRefus) echecs++;
  console.log(`${okRefus ? 'OK   ' : 'ÉCHEC'} estimation, coordonnées sans téléphone : statut ${refus.status}, ${appels.length} appel(s) Brevo`);

  /* Email facultatif quand le téléphone est donné (choix de Samy du 26 novembre 2026). */
  appels.length = 0;
  const { email, ...sansEmailContact } = contact;
  const sansMail = await fonction.onRequestPost({ data: HUMAIN, request: requete(sansEmailContact), env });
  const smsSansMail = appels.filter((a) => a.url.endsWith('/transactionalSMS/send')).length;
  const okSansMail = sansMail.status === 200 && smsSansMail === 1 && appels.filter((a) => a.url.endsWith('/smtp/email')).length === 1;
  if (!okSansMail) echecs++;
  console.log(`${okSansMail ? 'OK   ' : 'ÉCHEC'} estimation, coordonnées sans email : statut ${sansMail.status}, SMS ${smsSansMail}`);
}

/* Rappel sans email : la demande passe, le contact Brevo est créé par son numéro. */
appels.length = 0;
const rappel = await import(new URL('../functions/api/rappel.js', import.meta.url).href);
const sansEmail = await rappel.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Odile', telephone: '0601020304', consentement: 'oui', horodatage: recent() }), env });
const contactSms = appels.find((a) => a.url.endsWith('/contacts'));
{
  const ok = sansEmail.status === 200 && contactSms && !contactSms.corps.email && contactSms.corps.attributes.SMS === '+33601020304';
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} rappel sans email : contact Brevo par le téléphone`);
}
const rappelSansCase = await rappel.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Odile', telephone: '0601020304', horodatage: recent() }), env });
if (rappelSansCase.status !== 200) echecs++;
console.log(`${rappelSansCase.status === 200 ? 'OK   ' : 'ÉCHEC'} rappel sans case à cocher : demande acceptée · statut ${rappelSansCase.status}`);

const contactModule = await import(new URL('../functions/api/contact.js', import.meta.url).href);
appels.length = 0;
const robot = await contactModule.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'CharlestotNZ', nom: 'Charlestot', email: 'bot@example.com', sujet: 'Acheter', message: 'x', consentement: 'oui', horodatage: recent() }), env });
const robotIgnore = robot.status === 200 && !appels.some((a) => a.url.endsWith('/contacts'));
if (!robotIgnore) echecs++;
console.log(`${robotIgnore ? 'OK   ' : 'ÉCHEC'} contact : robot « CharlestotNZ Charlestot » ignoré, rien dans Brevo`);
appels.length = 0;
const robot2 = await contactModule.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'DanieltedGM', nom: 'Robertted', email: 'bot@example.com', telephone: '87868869324', sujet: 'Acheter', message: 'Xin chào, tôi muốn biết giá của bạn.', consentement: 'oui', horodatage: recent() }), env });
const robot2Ignore = robot2.status === 200 && appels.length === 0;
if (!robot2Ignore) echecs++;
console.log(`${robot2Ignore ? 'OK   ' : 'ÉCHEC'} contact : robot « DanieltedGM Robertted » ignoré, ni email ni Brevo`);
appels.length = 0;
const prenomCompose = await contactModule.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Jean-Marie', nom: 'Dupont', email: 'jm@example.com', telephone: '0601020304', sujet: 'Acheter', message: 'Bonjour', consentement: 'oui', horodatage: recent() }), env });
const prenomComposeOk = prenomCompose.status === 200 && appels.length > 0;
if (!prenomComposeOk) echecs++;
console.log(`${prenomComposeOk ? 'OK   ' : 'ÉCHEC'} contact : prénom composé « Jean-Marie » bien transmis`);

const rappelRefuse = await rappel.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Odile', telephone: '12', consentement: 'oui', horodatage: recent() }), env });
if (rappelRefuse.status !== 400) echecs++;
console.log(`${rappelRefuse.status === 400 ? 'OK   ' : 'ÉCHEC'} rappel : refus d'un numéro invalide · statut ${rappelRefuse.status}`);

const estimation = await import(new URL('../functions/api/estimation.js', import.meta.url).href);

/* La fourchette vue à l'écran revient dans l'email du vendeur ; un texte libre glissé à sa place, jamais. */
for (const [fourchette, attendue, montant, base] of [
  ['380 000 € à 440 000 € (rue)', true, '380 000', 'de votre rue'],
  ['420 000 € à 470 000 € (commune)', true, '420 000', 'de votre commune'],
  ['<a href="x">gagné</a> (rue)', false],
]) {
  appels.length = 0;
  await estimation.onRequestPost({ data: HUMAIN, request: requete({ ...cas[0][2], fourchette }), env });
  const client = appels.filter((a) => a.url.endsWith('/smtp/email')).find((a) => a.corps.to?.[0]?.email === cas[0][2].email);
  const contenu = client ? JSON.stringify(client.corps) : '';
  const ok = attendue ? contenu.includes(montant) && contenu.includes(base) : !contenu.includes('gagné');
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} estimation : fourchette dans l'email du vendeur${attendue ? '' : ', texte libre refusé'}`);
}

/*
 * Tri des demandes : l'objet de la notification et le SMS portent la priorité, chaque demande
 * envoie un SMS, et la confirmation suit le projet (rappel promis, ou page de la rue et guide).
 */
for (const [nom, champs, prefixe, sms, attendus, absents] of [
  ['vendeur < 6 mois', { proprietaire: 'Oui', horizon: 'Moins de 3 mois' }, 'VENDEUR PRESSÉ, 3 MOIS ·', 1, ['24 heures ouvrées', 'offert si vous vendez dans les trois mois'], ['300 €']],
  ['vendeur non propriétaire', { proprietaire: 'Non', horizon: 'Vente commencée' }, 'VENDEUR PRESSÉ, 3 MOIS, NON PROPRIÉTAIRE ·', 1, ['24 heures ouvrées'], ['300 €']],
  ['vendeur 3 à 6 mois', { proprietaire: 'Oui', horizon: '3 à 6 mois' }, 'VENDEUR 3 À 6 MOIS ·', 1, ['24 heures ouvrées'], ['300 €']],
  ['vendeur > 6 mois', { proprietaire: 'Oui', horizon: 'Plus de 6 mois' }, 'VENDEUR PLUS DE 6 MOIS ·', 1, ['24 heures ouvrées'], ['300 €']],
  ['curiosité', { proprietaire: 'Oui', horizon: 'Pas de projet', rue: 'avenue-trudaine-09' }, 'CURIOSITÉ ·', 1, ['/prix-immobilier/avenue-trudaine-09', 'bien-vendre-paris-2026.pdf', '300 € TTC'], ['24 heures ouvrées']],
  ['curiosité, rue douteuse', { proprietaire: 'Non', horizon: 'Vient de vendre', rue: '<a>piege</a>' }, 'CURIOSITÉ ·', 1, ['/prix-immobilier', '300 € TTC'], ['piege']],
  ['location', { proprietaire: 'Oui', horizon: 'Mise en location' }, 'CURIOSITÉ, LOCATION ·', 1, ['300 € TTC'], ['24 heures ouvrées']],
]) {
  appels.length = 0;
  await estimation.onRequestPost({ data: HUMAIN, request: requete({ ...cas[0][2], ...champs }), env });
  const courriels = appels.filter((a) => a.url.endsWith('/smtp/email'));
  const agence = courriels.find((a) => a.corps.to?.[0]?.email === env.NOTIFICATION_EMAIL);
  const client = JSON.stringify(courriels.find((a) => a.corps.to?.[0]?.email === cas[0][2].email)?.corps || '');
  const nbSms = appels.filter((a) => a.url.endsWith('/transactionalSMS/send')).length;
  const ok = agence?.corps.subject.startsWith(prefixe) && nbSms === sms
    && attendus.every((t) => client.includes(t)) && absents.every((t) => !client.includes(t));
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} estimation, ${nom} : « ${agence?.corps.subject} » · SMS ${nbSms}`);
}

/*
 * Depuis le 9 décembre 2026 (choix de Samy), la demande complète exige un email valable, un
 * téléphone complet et l'accord de rappel : sinon refus, aucun envoi, pas de fourchette.
 */
{
  const { email: _sansEmail, ...sansEmail } = cas[0][2];
  const { accordRappel: _sansAccord, ...sansAccord } = cas[0][2];
  for (const [nom, donnees] of [
    ['sans email', sansEmail],
    ['email mal formé', { ...cas[0][2], email: 'claire@' }],
    ['adresse jetable', { ...cas[0][2], email: 'claire@yopmail.com' }],
    ['téléphone tronqué', { ...cas[0][2], telephone: '06 12 34 56' }],
    ['téléphone fictif', { ...cas[0][2], telephone: '06 00 00 00 00' }],
    ['sans accord de rappel', sansAccord],
  ]) {
    appels.length = 0;
    const r = await estimation.onRequestPost({ data: HUMAIN, request: requete(donnees), env });
    const ok = r.status === 400 && appels.length === 0;
    if (!ok) echecs++;
    console.log(`${ok ? 'OK   ' : 'ÉCHEC'} estimation refusée, ${nom} · statut ${r.status}, appels réseau ${appels.length}`);
  }
  appels.length = 0;
  const etranger = await estimation.onRequestPost({ data: HUMAIN, request: requete({ ...cas[0][2], telephone: '+44 20 7946 0958' }), env });
  if (etranger.status !== 200) echecs++;
  console.log(`${etranger.status === 200 ? 'OK   ' : 'ÉCHEC'} estimation acceptée, numéro étranger · statut ${etranger.status}`);
}

const incomplete = await estimation.onRequestPost({ data: HUMAIN, request: requete({ adresse: 'x' }), env });
if (incomplete.status !== 400) echecs++;
console.log(`${incomplete.status === 400 ? 'OK   ' : 'ÉCHEC'} refus des champs manquants · statut ${incomplete.status}`);

appels.length = 0;
const piege = await estimation.onRequestPost({ data: HUMAIN, request: requete({ societe: 'robot', adresse: 'x', horodatage: recent() }), env });
const piegeOk = piege.status === 200 && appels.length === 0;
if (!piegeOk) echecs++;
console.log(`${piegeOk ? 'OK   ' : 'ÉCHEC'} piège à robots · appels réseau ${appels.length}`);

/*
 * Filtre anti robots : le piège des formulaires et celui des outils de recette
 * écartent l'envoi ; une saisie de moins de 2,5 secondes aussi ; un appareil
 * dont l'horloge avance de dix minutes n'est plus pris pour un robot.
 */
const demandeComplete = { adresse: '12 avenue Trudaine, 75009 Paris', type: 'Appartement', surface: '72', pieces: '3', chambres: '2', etage: '2e à 4e', ascenseur: 'Oui', horizon: 'Moins de 3 mois', prenom: 'Claire', nom: 'Martin', email: 'claire@example.com', telephone: '0601020304', accordRappel: 'oui', consentement: 'oui', secteur: 'paris-9' };
const enAvance = String(Date.now() + 10 * 60 * 1000);
for (const [nom, champs, ecarte] of [
  ['piège controle rempli', { controle: 'robot', horodatage: recent(), duree: '20000' }, true],
  ['saisie en 1,2 seconde', { horodatage: recent(), duree: '1200' }, true],
  ['horloge en avance de 10 min, saisie de 40 s', { horodatage: enAvance, duree: '40000' }, false],
  ['horloge en avance de 10 min, sans durée', { horodatage: enAvance }, false],
  ['envoi sans JavaScript', {}, false],
]) {
  appels.length = 0;
  await estimation.onRequestPost({ data: {}, request: requete({ ...demandeComplete, ...champs }), env });
  const ok = ecarte ? appels.length === 0 : appels.length > 0;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} · ${ecarte ? 'écarté' : 'transmis'} attendu, appels réseau ${appels.length}`);
}

const sansJs = await estimation.onRequestPost({
  data: HUMAIN,
  request: requete({ adresse: '12 avenue Trudaine', type: 'Appartement', surface: '72', pieces: '3', chambres: '2', etage: '2e à 4e', ascenseur: 'Oui', horizon: 'Moins de 3 mois', prenom: 'Claire', nom: 'Martin', email: 'c@example.com', telephone: '0601020304', accordRappel: 'oui', consentement: 'oui', horodatage: recent() }, { json: false }),
  env,
});
if (sansJs.status !== 303) echecs++;
console.log(`${sansJs.status === 303 ? 'OK   ' : 'ÉCHEC'} envoi sans JavaScript · statut ${sansJs.status}`);

/* ------------------------------------------- non régression de sécurité ---- */

/**
 * Ces trois contrôles ferment un vecteur d'hameçonnage réel : sans eux, un tiers
 * faisait expédier par notre propre expéditeur Brevo, donc signé par notre
 * domaine, un email dont il choisissait le contenu et le destinataire.
 */
function verifier(nom, condition, detail = '') {
  if (!condition) echecs++;
  console.log(`${condition ? 'OK   ' : 'ÉCHEC'} ${nom}${detail ? ` · ${detail}` : ''}`);
}

const ficheBien = await import(new URL('../functions/api/fiche-bien.js', import.meta.url).href);
const guide = await import(new URL('../functions/api/guide.js', import.meta.url).href);
const candidature = await import(new URL('../functions/api/candidature.js', import.meta.url).href);

appels.length = 0;
const referenceHostile = await ficheBien.onRequestPost({
  data: HUMAIN,
  request: requete({
    email: 'victime@example.com',
    telephone: '0601020304',
    reference: 'EXEMPLE <a href="https://exemple-hameconnage.test">cliquez ici</a>',
    horodatage: recent(),
  }),
  env,
});
verifier(
  'référence de bien hors liste blanche refusée',
  referenceHostile.status === 400 && appels.length === 0,
  `statut ${referenceHostile.status}, appels ${appels.length}`
);

appels.length = 0;
const guideHostile = await guide.onRequestPost({
  data: HUMAIN,
  request: requete({
    email: 'victime@example.com',
    telephone: '0601020304',
    guide: '../../etc/passwd',
    horodatage: recent(),
  }),
  env,
});
verifier(
  'slug de guide hors liste blanche refusé',
  guideHostile.status === 400 && appels.length === 0,
  `statut ${guideHostile.status}`
);

appels.length = 0;
await guide.onRequestPost({
  data: HUMAIN,
  request: requete({
    email: 'victime@example.com',
    telephone: '0601020304',
    guide: 'guide-prix-2026-9e-nord',
    titreGuide: '<a href="https://exemple-hameconnage.test">Cliquez pour valider</a>',
    horodatage: recent(),
  }),
  env,
});
const corpsEnvoyes = appels
  .filter((a) => a.url.endsWith('/smtp/email'))
  .map((a) => `${a.corps.subject} ${a.corps.htmlContent}`)
  .join(' ');
verifier(
  'balise HTML d’un champ libre neutralisée dans l’email',
  corpsEnvoyes.length > 0 && !/<a\s+href="https:\/\/exemple-hameconnage/i.test(corpsEnvoyes),
  `${appels.filter((a) => a.url.endsWith('/smtp/email')).length} email(s) inspecté(s)`
);

appels.length = 0;
const formulaireCv = new FormData();
for (const [cle, valeur] of Object.entries({
  prenom: 'Inès', nom: 'Roux', email: 'ines@example.com', telephone: '0601020304',
  profil: 'Étudiant ou jeune diplômé', secteurSouhaite: 'Paris 9e', message: 'Bonjour',
  consentement: 'oui', horodatage: recent(),
})) formulaireCv.append(cle, valeur);
formulaireCv.append('cv', new File(['MZ executable'], 'cv.pdf', { type: 'application/x-msdownload' }));
const cvHostile = await candidature.onRequestPost({
  data: HUMAIN,
  request: new Request('https://www.trudaines.com/api/candidature', {
    method: 'POST', body: formulaireCv, headers: { Accept: 'application/json' },
  }),
  env,
});
verifier(
  'pièce jointe de type non autorisé refusée',
  cvHostile.status === 400 && appels.length === 0,
  `statut ${cvHostile.status}`
);

appels.length = 0;
const formulairePdfMenteur = new FormData();
for (const [cle, valeur] of Object.entries({
  prenom: 'Inès', nom: 'Roux', email: 'ines@example.com', telephone: '0601020304',
  profil: 'Étudiant ou jeune diplômé', secteurSouhaite: 'Paris 9e', message: 'Bonjour',
  consentement: 'oui', horodatage: recent(),
})) formulairePdfMenteur.append(cle, valeur);
formulairePdfMenteur.append('cv', new File(['<html>pas un pdf</html>'], 'cv.pdf', { type: 'application/pdf' }));
const pdfMenteur = await candidature.onRequestPost({
  data: HUMAIN,
  request: new Request('https://www.trudaines.com/api/candidature', {
    method: 'POST', body: formulairePdfMenteur, headers: { Accept: 'application/json' },
  }),
  env,
});
verifier(
  'fichier annoncé PDF mais sans signature PDF refusé',
  pdfMenteur.status === 400 && appels.length === 0,
  `statut ${pdfMenteur.status}`
);

/* Note vocale : le conteneur annoncé doit être celui du fichier. */
function candidatureAvecVoix(fichier) {
  const formulaire = new FormData();
  for (const [cle, valeur] of Object.entries({
    prenom: 'Inès', nom: 'Roux', email: 'ines@example.com', telephone: '0601020304',
    profil: 'Étudiant ou jeune diplômé', secteurSouhaite: 'Paris 9e', message: 'Bonjour',
    consentement: 'oui', horodatage: recent(),
  })) formulaire.append(cle, valeur);
  formulaire.append('note_vocale', fichier);
  formulaire.append('duree_vocale', '42 secondes');
  return new Request('https://www.trudaines.com/api/candidature', {
    method: 'POST', body: formulaire, headers: { Accept: 'application/json' },
  });
}

appels.length = 0;
const voixMenteuse = await candidature.onRequestPost({
  data: HUMAIN,
  request: candidatureAvecVoix(new File(['<html>pas un son</html>'], 'voix.webm', { type: 'audio/webm' })),
  env,
});
verifier(
  'note vocale annoncée webm sans signature EBML refusée',
  voixMenteuse.status === 400 && appels.length === 0,
  `statut ${voixMenteuse.status}`
);

appels.length = 0;
const voixExecutable = await candidature.onRequestPost({
  data: HUMAIN,
  request: candidatureAvecVoix(new File(['MZ'], 'voix.exe', { type: 'application/x-msdownload' })),
  env,
});
verifier(
  'note vocale de type non autorisé refusée',
  voixExecutable.status === 400 && appels.length === 0,
  `statut ${voixExecutable.status}`
);

appels.length = 0;
const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03, 0x04]);
const voixValide = await candidature.onRequestPost({
  data: HUMAIN,
  request: candidatureAvecVoix(new File([webm], 'voix.webm', { type: 'audio/webm;codecs=opus' })),
  env,
});
const piecesVoix = appels
  .filter((a) => a.url.endsWith('/smtp/email'))
  .flatMap((a) => a.corps.attachment || []);
verifier(
  'note vocale valide jointe à la notification',
  voixValide.status === 200 && piecesVoix.some((p) => String(p.name).endsWith('.webm')),
  `statut ${voixValide.status}, pièces ${JSON.stringify(piecesVoix.map((p) => p.name))}`
);

/* ------------------------------------- embasement, opt-in et résilience ---- */

const brevo = await import(new URL('../functions/_lib/brevo.js', import.meta.url).href);

appels.length = 0;
await guide.onRequestPost({
  data: HUMAIN,
  request: requete({
    email: 'prospect@example.com', telephone: '0601020304',
    guide: 'guide-prix-2026-9e-nord', consentement: 'oui', horodatage: recent(),
  }),
  env,
});
const contactGuide = appels.find((a) => a.url.endsWith('/contacts'));
const aujourdHui = new Date().toISOString().slice(0, 10);
verifier(
  'consentement coché : OPT_IN vrai et daté sur le contact',
  contactGuide && contactGuide.corps.attributes.OPT_IN === true && contactGuide.corps.attributes.DATE_OPTIN === aujourdHui,
  contactGuide ? JSON.stringify({ OPT_IN: contactGuide.corps.attributes.OPT_IN, DATE_OPTIN: contactGuide.corps.attributes.DATE_OPTIN }) : 'aucun appel /contacts'
);

/*
 * Attribut métier absent du compte Brevo : l'API répond 400 et refuserait le
 * contact entier. L'enregistrement doit réessayer avec les seuls attributs
 * natifs plutôt que de perdre le contact.
 */
const fetchNormal = globalThis.fetch;
const erreurNormale = console.error;
console.error = () => {};

const essais = [];
globalThis.fetch = async (url, options = {}) => {
  if (String(url).endsWith('/contacts')) {
    essais.push(JSON.parse(options.body));
    if (essais.length === 1) {
      return new Response(JSON.stringify({ code: 'invalid_parameter', message: 'Attribute ORIGINE does not exist' }), { status: 400 });
    }
    return new Response(null, { status: 204 });
  }
  return fetchNormal(url, options);
};
await brevo.enregistrerContact(env, {
  email: 'repli@example.com',
  attributs: { PRENOM: 'Test', ORIGINE: 'Essai', OPT_IN: true },
  listes: ['3'],
});
verifier(
  'attribut inconnu du compte : repli sur les attributs natifs, contact conservé',
  essais.length === 2 && !('ORIGINE' in essais[1].attributes) && essais[1].attributes.PRENOM === 'Test' && essais[1].attributes.OPT_IN === true,
  `${essais.length} essai(s)`
);

/* Panne d'embasement totale : le visiteur reçoit quand même sa confirmation. */
globalThis.fetch = async (url, options = {}) => {
  if (String(url).endsWith('/contacts')) return new Response('indisponible', { status: 500 });
  return fetchNormal(url, options);
};
appels.length = 0;
const malgrePanne = await estimation.onRequestPost({
  data: HUMAIN,
  request: requete({ adresse: '12 avenue Trudaine, 75009 Paris', type: 'Appartement', surface: '72', pieces: '3', chambres: '2', etage: '2e à 4e', ascenseur: 'Oui', horizon: 'Moins de 3 mois', prenom: 'Claire', nom: 'Martin', email: 'claire@example.com', telephone: '0601020304', accordRappel: 'oui', consentement: 'oui', horodatage: recent() }),
  env,
});
verifier(
  'Brevo contacts en panne : la demande aboutit et la notification part',
  malgrePanne.status === 200 && appels.filter((a) => a.url.endsWith('/smtp/email')).length >= 1,
  `statut ${malgrePanne.status}`
);

globalThis.fetch = fetchNormal;
console.error = erreurNormale;

/* ------------------------------------------------ double opt-in des guides ----
 *
 * Deux chemins. Sans BREVO_DOI_MODELE et BREVO_DOI_REDIRECTION, le contact entre
 * dans la liste des téléchargements tout de suite, comme avant. Avec les deux,
 * le guide part toujours immédiatement, mais la liste n'est visée que par la
 * demande de confirmation de Brevo : le contact n'y entre qu'au clic.
 */

const envDoi = {
  ...env,
  BREVO_DOI_MODELE: '12',
  BREVO_DOI_REDIRECTION: 'https://www.trudaines.com/merci-abonnement',
};
const donneesGuide = (supplement = {}) => ({
  email: 'abonne@example.com',
  telephone: '0601020304',
  guide: 'guide-prix-2026-9e-nord',
  horodatage: recent(),
  ...supplement,
});
const appelsConfirmation = () => appels.filter((a) => a.url.endsWith('/contacts/doubleOptinConfirmation'));
const appelsContacts = () => appels.filter((a) => a.url.endsWith('/contacts'));
const emailsEnvoyes = () => appels.filter((a) => a.url.endsWith('/smtp/email'));

/* Chemin historique : double opt-in non configuré, la case cochée inscrit directement. */
appels.length = 0;
const sansDoi = await guide.onRequestPost({ data: HUMAIN, request: requete(donneesGuide({ consentement: 'oui' })), env });
const sansDoiCorps = await sansDoi.json();
verifier(
  'sans configuration, aucune demande de confirmation et inscription directe à la liste du site',
  sansDoi.status === 200 && sansDoiCorps.doi === undefined && appelsConfirmation().length === 0 &&
    appelsContacts().some((a) => a.corps.listIds.join() === '6' && a.corps.attributes.OPT_IN === true),
  `listes ${JSON.stringify(appelsContacts().map((a) => a.corps.listIds))}`
);

/* Une configuration à moitié faite n'allume rien : modèle sans redirection, puis redirection non sécurisée. */
for (const [nom, partiel] of [
  ['modèle sans adresse de redirection', { ...env, BREVO_DOI_MODELE: '12' }],
  ['adresse de redirection sans modèle', { ...env, BREVO_DOI_REDIRECTION: 'https://www.trudaines.com/merci-abonnement' }],
  ['redirection hors https', { ...env, BREVO_DOI_MODELE: '12', BREVO_DOI_REDIRECTION: 'http://www.trudaines.com/merci-abonnement' }],
]) {
  appels.length = 0;
  await guide.onRequestPost({ data: HUMAIN, request: requete(donneesGuide({ consentement: 'oui' })), env: partiel });
  verifier(
    `double opt-in mal configuré (${nom}) : parcours historique conservé`,
    appelsConfirmation().length === 0 && appelsContacts().some((a) => a.corps.listIds.join() === '6'),
    `confirmations ${appelsConfirmation().length}`
  );
}

/* Double opt-in configuré, case cochée : guide immédiat, confirmation demandée, liste intacte. */
appels.length = 0;
const avecDoi = await guide.onRequestPost({
  data: HUMAIN,
  request: requete(donneesGuide({ consentement: 'oui', contexte: 'Quartier Martyrs Lorette' })),
  env: envDoi,
});
const avecDoiCorps = await avecDoi.json();
const demande = appelsConfirmation()[0];
const premierEmail = emailsEnvoyes()[0];
verifier(
  'double opt-in : le guide part tout de suite, avec son PDF, avant toute confirmation',
  avecDoi.status === 200 && avecDoiCorps.ok === true && emailsEnvoyes().length >= 2 &&
    premierEmail.corps.to[0].email === 'abonne@example.com' && (premierEmail.corps.attachment || []).length === 1,
  `${emailsEnvoyes().length} email(s)`
);
verifier(
  'double opt-in : une demande de confirmation avec modèle, redirection et attributs',
  appelsConfirmation().length === 1 && demande.corps.email === 'abonne@example.com' &&
    demande.corps.templateId === 12 &&
    demande.corps.redirectionUrl === 'https://www.trudaines.com/merci-abonnement' &&
    demande.corps.attributes.GUIDE === 'Guide des prix 2026 du 9e nord' &&
    demande.corps.attributes.OPT_IN === true,
  demande ? JSON.stringify(demande.corps).slice(0, 160) : 'aucun appel'
);
verifier(
  'double opt-in : seule la liste du site est visée, et le contact n’y entre pas avant le clic',
  demande && demande.corps.includeListIds.join() === '6' && appelsContacts().length === 0,
  `includeListIds ${demande ? JSON.stringify(demande.corps.includeListIds) : '-'}, inscriptions directes ${appelsContacts().length}`
);
verifier(
  'double opt-in : la réponse prévient la page qu’un second email arrive',
  avecDoiCorps.doi === true,
  JSON.stringify(avecDoiCorps)
);
verifier(
  'double opt-in : la notification dit l’état de l’abonnement et la page d’origine',
  emailsEnvoyes().some((a) => /en attente du clic de confirmation/.test(a.corps.htmlContent) && /Quartier Martyrs Lorette/.test(a.corps.htmlContent)),
  'notification interne'
);

/* Double opt-in configuré, case non cochée : guide seul, contact sans liste, consentement non touché. */
appels.length = 0;
const sansCase = await guide.onRequestPost({ data: HUMAIN, request: requete(donneesGuide()), env: envDoi });
const sansCaseCorps = await sansCase.json();
const contactSansListe = appelsContacts()[0];
verifier(
  'double opt-in, case non cochée : guide envoyé, aucune confirmation, contact enregistré sans liste',
  sansCase.status === 200 && sansCaseCorps.doi === undefined && appelsConfirmation().length === 0 &&
    emailsEnvoyes().length >= 2 && contactSansListe && contactSansListe.corps.listIds.length === 0,
  `listes ${contactSansListe ? JSON.stringify(contactSansListe.corps.listIds) : 'aucun contact'}`
);
verifier(
  'case non cochée : OPT_IN n’est pas écrit, un abonné existant garde son consentement',
  contactSansListe && !('OPT_IN' in contactSansListe.corps.attributes),
  contactSansListe ? JSON.stringify(Object.keys(contactSansListe.corps.attributes)) : '-'
);

/* Brevo refuse la demande de confirmation : le visiteur a son guide, le contact est gardé sans liste. */
{
  const fetchAvant = globalThis.fetch;
  const erreurAvant = console.error;
  console.error = () => {};
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).endsWith('/contacts/doubleOptinConfirmation')) {
      appels.push({ url: String(url), corps: JSON.parse(options.body) });
      return new Response('modèle introuvable', { status: 404 });
    }
    return fetchAvant(url, options);
  };
  appels.length = 0;
  const refus = await guide.onRequestPost({ data: HUMAIN, request: requete(donneesGuide({ consentement: 'oui' })), env: envDoi });
  const refusCorps = await refus.json();
  const repli = appelsContacts()[0];
  verifier(
    'double opt-in refusé par Brevo : le guide est parti, pas de faux message de confirmation, contact sans liste',
    refus.status === 200 && refusCorps.ok === true && refusCorps.doi === undefined &&
      emailsEnvoyes().length >= 2 && repli && repli.corps.listIds.length === 0 &&
      emailsEnvoyes().some((a) => /n’a pas pu partir/.test(a.corps.htmlContent)),
    `statut ${refus.status}`
  );

  /* Attribut inconnu ou téléphone refusé : la demande repart avec moins d'attributs, jamais avec d'autres listes. */
  const essaisConfirmation = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).endsWith('/contacts/doubleOptinConfirmation')) {
      const corps = JSON.parse(options.body);
      essaisConfirmation.push(corps);
      appels.push({ url: String(url), corps });
      return essaisConfirmation.length < 3
        ? new Response(JSON.stringify({ code: 'invalid_parameter', message: 'attribut refusé' }), { status: 400 })
        : new Response(null, { status: 201 });
    }
    return fetchAvant(url, options);
  };
  appels.length = 0;
  const repliAttributs = await guide.onRequestPost({ data: HUMAIN, request: requete(donneesGuide({ consentement: 'oui' })), env: envDoi });
  const repliCorps = await repliAttributs.json();
  verifier(
    'double opt-in : trois essais, du complet aux attributs connus sans téléphone puis au seul consentement',
    essaisConfirmation.length === 3 && 'GUIDE' in essaisConfirmation[0].attributes &&
      essaisConfirmation[0].attributes.SMS === '+33601020304' &&
      'GUIDE' in essaisConfirmation[1].attributes && !('SMS' in essaisConfirmation[1].attributes) &&
      Object.keys(essaisConfirmation[2].attributes).join() === 'OPT_IN' &&
      essaisConfirmation.every((c) => c.includeListIds.join() === '6') && repliCorps.doi === true,
    `${essaisConfirmation.length} essai(s)`
  );

  globalThis.fetch = fetchAvant;
  console.error = erreurAvant;
}

/* La page d'où part une demande d'estimation arrive dans la notification de l'agence. */
appels.length = 0;
await estimation.onRequestPost({
  data: HUMAIN,
  request: requete({ adresse: '12 avenue Trudaine, 75009 Paris', type: 'Appartement', surface: '72', pieces: '3', chambres: '2', etage: '2e à 4e', ascenseur: 'Oui', horizon: 'Moins de 3 mois', prenom: 'Claire', nom: 'Martin', email: 'claire@example.com', telephone: '0601020304', accordRappel: 'oui', consentement: 'oui', origine: 'Rue des Dames, Paris 17e', quartier: 'Batignolles', horodatage: recent() }),
  env,
});
verifier(
  'estimation : la page d’origine figure dans la notification',
  emailsEnvoyes().some((a) => /Rue des Dames, Paris 17e/.test(a.corps.htmlContent)),
  'notification interne'
);

/*
 * Le garde commun des fonctions /api : un POST portant l'Origin d'un autre
 * site est refusé avant même d'atteindre la fonction ; un POST de notre
 * propre site passe ; un POST sans en-tête Origin passe aussi, c'est le cas
 * des clients anciens, et le refuser casserait des envois légitimes.
 */
const garde = await import(new URL('../functions/api/_middleware.js', import.meta.url).href);

function requeteGarde(origine) {
  const entetes = { Accept: 'application/json' };
  if (origine) entetes.Origin = origine;
  return new Request('https://www.trudaines.com/api/contact', {
    method: 'POST', body: new FormData(), headers: entetes,
  });
}

let fonctionAtteinte = false;
const suivant = async () => {
  fonctionAtteinte = true;
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};

fonctionAtteinte = false;
const origineForgee = await garde.onRequest({ request: requeteGarde('https://site-pirate.test'), next: suivant });
verifier(
  'POST venu d’un autre site refusé avant la fonction',
  origineForgee.status === 403 && !fonctionAtteinte,
  `statut ${origineForgee.status}`
);

fonctionAtteinte = false;
const origineNulle = await garde.onRequest({ request: requeteGarde('null'), next: suivant });
verifier(
  'POST d’un cadre isolé (Origin: null) refusé',
  origineNulle.status === 403 && !fonctionAtteinte,
  `statut ${origineNulle.status}`
);

fonctionAtteinte = false;
const origineLegitime = await garde.onRequest({ request: requeteGarde('https://www.trudaines.com'), next: suivant });
verifier(
  'POST de notre propre site accepté, en-têtes posés',
  origineLegitime.status === 200 && fonctionAtteinte && origineLegitime.headers.get('Cache-Control') === 'no-store',
  `statut ${origineLegitime.status}`
);

fonctionAtteinte = false;
const sansOrigine = await garde.onRequest({ request: requeteGarde(null), next: suivant });
verifier(
  'POST sans en-tête Origin toléré',
  sansOrigine.status === 200 && fonctionAtteinte,
  `statut ${sansOrigine.status}`
);

const gardeSite = await import(new URL('../functions/_middleware.js', import.meta.url).href);

/* ------------------------------------- acquéreurs, WinWin et embasement ---- */

const alerte = await import(new URL('../functions/api/alerte.js', import.meta.url).href);
const recommandation = await import(new URL('../functions/api/recommandation.js', import.meta.url).href);
const brevoLib = await import(new URL('../functions/_lib/brevo.js', import.meta.url).href);
const contactsAppeles = () => appels.filter((a) => a.url.endsWith('/contacts'));
const emailsAppeles = () => appels.filter((a) => a.url.endsWith('/smtp/email'));

appels.length = 0;
await alerte.onRequestPost({
  data: HUMAIN,
  request: requete({
    prenom: 'Nora', email: 'nora@example.com', telephone: '06 11 22 33 44', secteur: 'Paris 17e', budget: '1200000',
    pieces: '4', delai: 'Dès que possible', financement: 'Accord de principe obtenu',
    vente_prealable: 'Oui, avec une estimation', consentement: 'oui', origine: 'Acheter', horodatage: recent(),
  }),
  env,
});
const inscriptionNora = contactsAppeles()[0]?.corps;
verifier(
  'acquéreur qui vend avant d’acheter : listes acheteurs et vendeurs, téléphone au format international',
  inscriptionNora && inscriptionNora.listIds.join() === '4,3' && inscriptionNora.attributes.SMS === '+33611223344' &&
    inscriptionNora.attributes.VENTE_PREALABLE === 'Oui, avec une estimation' && /estimation/.test(emailsAppeles()[0]?.corps.subject || ''),
  inscriptionNora ? JSON.stringify(inscriptionNora.listIds) : 'aucune inscription'
);

appels.length = 0;
await alerte.onRequestPost({
  data: HUMAIN,
  request: requete({ email: 'leo@example.com', secteur: 'Paris 18e', budget: '650 000', consentement: 'oui', formule: 'express', horodatage: recent() }),
  env,
});
const inscriptionLeo = contactsAppeles()[0]?.corps.attributes || {};
verifier(
  'alerte express : aucun champ vide envoyé, rien n’efface une recherche déjà enregistrée',
  inscriptionLeo.BUDGET_MAX === '650000' && !('PIECES_MIN' in inscriptionLeo) && !('PRENOM' in inscriptionLeo) && !('SMS' in inscriptionLeo),
  JSON.stringify(inscriptionLeo)
);

appels.length = 0;
const sansConsentement = await alerte.onRequestPost({
  data: HUMAIN,
  request: requete({ email: 'leo@example.com', secteur: 'Paris 18e', budget: '650000', formule: 'express', horodatage: recent() }),
  env,
});
verifier('alerte sans consentement refusée', sansConsentement.status === 400 && appels.length === 0, `statut ${sansConsentement.status}`);

appels.length = 0;
const secteurForge = await alerte.onRequestPost({
  data: HUMAIN,
  request: requete({ email: 'leo@example.com', secteur: '<b>Gagnez</b>', budget: '650000', consentement: 'oui', horodatage: recent() }),
  env,
});
verifier(
  'secteur hors liste remplacé dans l’objet de la notification',
  secteurForge.status === 200 && !/Gagnez/.test(emailsAppeles()[0]?.corps.subject || ''),
  emailsAppeles()[0]?.corps.subject
);

verifier(
  'numéros de téléphone au format attendu par Brevo',
  brevoLib.telephoneInternational('06 01 02 03 04') === '+33601020304' &&
    brevoLib.telephoneInternational('+33 6 01 02 03 04') === '+33601020304' &&
    brevoLib.telephoneInternational('0033601020304') === '+33601020304' &&
    ['+33 (0)6 01 02 03 04', '0033 (0)6 01 02 03 04'].every((n) => brevoLib.telephoneInternational(n) === '+33601020304') &&
    brevoLib.telephoneInternational('12345') === ''
);

/* Brevo refuse un attribut pas encore créé : le contact entre quand même, avec ses attributs connus. */
const fetchAvantRefus = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  const corps = options.body ? JSON.parse(options.body) : null;
  appels.push({ url: String(url), corps });
  if (String(url).endsWith('/contacts') && corps?.attributes && 'DELAI_ACHAT' in corps.attributes) {
    return new Response(JSON.stringify({ code: 'invalid_parameter', message: 'Attribute DELAI_ACHAT does not exist' }), { status: 400 });
  }
  return new Response(JSON.stringify({ messageId: 'test' }), { status: 201 });
};
appels.length = 0;
await alerte.onRequestPost({
  data: HUMAIN,
  request: requete({ prenom: 'Ana', email: 'ana@example.com', secteur: 'Paris 9e', budget: '900000', delai: 'Dans les six mois', consentement: 'oui', horodatage: recent() }),
  env,
});
globalThis.fetch = fetchAvantRefus;
const essaisAna = contactsAppeles().map((a) => a.corps.attributes);
verifier(
  'attribut inconnu de Brevo : nouvel essai qui garde secteur, budget et consentement',
  essaisAna.length === 2 && !('DELAI_ACHAT' in essaisAna[1]) && essaisAna[1].SECTEUR_RECHERCHE === 'Paris 9e' &&
    essaisAna[1].BUDGET_MAX === '900000' && essaisAna[1].OPT_IN === true,
  JSON.stringify(essaisAna[1] || {})
);

appels.length = 0;
await recommandation.onRequestPost({
  data: HUMAIN,
  request: requete({
    prenom: 'Paul', nom: 'Martin', email: 'paul@example.com', telephone: '0601020304', projet: 'Gestion locative',
    proche: 'Jeanne Durand 0699887766', consentement: 'oui', horodatage: recent(),
  }),
  env,
});
const notification = emailsAppeles()[0]?.corps.htmlContent || '';
const confirmation = emailsAppeles()[1]?.corps.htmlContent || '';
verifier(
  'WinWin : le proche n’entre dans aucune liste, ses coordonnées restent dans la notification',
  contactsAppeles().length === 1 && contactsAppeles()[0].corps.email === 'paul@example.com' &&
    !JSON.stringify(contactsAppeles()[0].corps).includes('0699887766') && notification.includes('0699887766') &&
    !confirmation.includes('0699887766'),
  `${contactsAppeles().length} inscription(s)`
);
verifier(
  'WinWin gestion : la confirmation parle de la première année',
  /première année/.test(confirmation),
);

/* Acquéreurs prioritaires : double opt-in vers la liste dédiée, avec son propre modèle, et rien sans arrondissement. */
const prioritaire = await import(new URL('../functions/api/acquereur-prioritaire.js', import.meta.url).href);
const { acquereurs: reglagesAcquereurs } = await import(new URL('../functions/_lib/acquereurs.js', import.meta.url).href);
appels.length = 0;
const fdPrioritaire = { prenom: 'Jérémy', nom: 'Essai', email: 'jeremy@example.com', budget: '1000000', surface: '80', pieces: '3', financement: 'Crédit', entree: '2027-03-01', consentement: 'oui', horodatage: recent() };
const reqPrioritaire = requete(fdPrioritaire);
const fdBrut = await reqPrioritaire.clone().formData();
const formulaireArr = new FormData();
for (const [k, v] of fdBrut) formulaireArr.append(k, v);
formulaireArr.append('arrondissements', '75018');
formulaireArr.append('arrondissements', '75009');
formulaireArr.append('arrondissements', '99999');
const repPrioritaire = await prioritaire.onRequestPost({
  data: HUMAIN,
  request: new Request('https://www.trudaines.com/api/test', { method: 'POST', body: formulaireArr, headers: { Accept: 'application/json' } }),
  env,
});
const doiPrioritaire = appels.filter((a) => a.url.endsWith('/contacts/doubleOptinConfirmation'))[0]?.corps;
verifier(
  'acquéreur prioritaire : confirmation Brevo vers la liste dédiée, sans inscription directe',
  repPrioritaire.status === 200 && doiPrioritaire?.templateId === reglagesAcquereurs.modeleConfirmation &&
    JSON.stringify(doiPrioritaire?.includeListIds) === JSON.stringify([reglagesAcquereurs.liste]) &&
    doiPrioritaire?.attributes?.ARRONDISSEMENTS === '75018,75009' && !appels.some((a) => a.url.endsWith('/contacts')),
  JSON.stringify(doiPrioritaire?.attributes || {})
);
appels.length = 0;
const sansArr = await prioritaire.onRequestPost({ data: HUMAIN, request: requete(fdPrioritaire), env });
verifier('acquéreur prioritaire : refus sans arrondissement', sansArr.status === 400 && appels.length === 0, `statut ${sansArr.status}`);

const partSite = Number(/parrainage\s*=\s*\{[\s\S]*?part:\s*([\d.]+)/.exec(readFileSync(new URL('../src/data/site.ts', import.meta.url), 'utf8'))?.[1]);
const partFonction = Number(/PART_WINWIN\s*=\s*([\d.]+)/.exec(readFileSync(new URL('../functions/api/recommandation.js', import.meta.url), 'utf8'))?.[1]);
verifier('part WinWin identique dans site.ts et dans la fonction', partSite > 0 && partSite === partFonction, `${partSite} et ${partFonction}`);


/* ------------------------------------------- journal des demandes et lien « appelé » ----
 *
 * Action 1 du 18 décembre 2026 : rappeler en moins d'une heure, et le mesurer. Les notifications
 * partent d'un expéditeur distinct (repli sur l'habituel si Brevo le refuse), chaque demande est
 * notée dans D1 quand la base est liée, et le lien signé n'écrit qu'en POST. La base est simulée
 * par node:sqlite (Node 22) ; sans lui, ces contrôles sont signalés et ignorés.
 */
{
  const estimationJ = await import(new URL('../functions/api/estimation.js', import.meta.url).href);
  const rappelJ = await import(new URL('../functions/api/rappel.js', import.meta.url).href);
  const demandesApi = await import(new URL('../functions/api/demandes/[[chemin]].js', import.meta.url).href);
  const demandesLib = await import(new URL('../functions/_lib/demandes.js', import.meta.url).href);
  const winwinLib = await import(new URL('../functions/_lib/winwin.js', import.meta.url).href);

  /* WinWin : prime d'invitation en euros, de 200 à 500 €, jamais 5 % des honoraires. */
  {
    const { chiffrer, primeInvitationDe } = winwinLib;
    const cas = [[300000, 1500, 200], [650000, 3250, 330], [900000, 4500, 450], [1000000, 5000, 500], [2600000, 9750, 500]];
    for (const [valeur, prime, invitation] of cas) {
      const m = chiffrer({ type: 'vente', valeur }, true);
      verifier(`WinWin, vente à ${valeur} € : prime et invitation`, m.prime === prime && m.prime_parrain === invitation, JSON.stringify(m));
    }
    verifier("WinWin : pas de prime d'invitation sans invitant", chiffrer({ type: 'vente', valeur: 900000 }, false).prime_parrain === null);
    verifier('WinWin : ancien montant recalculé, montant versé conservé',
      primeInvitationDe({ statut: 'nouveau', prime: 4500, prime_parrain: 1500 }) === 450
      && primeInvitationDe({ statut: 'prescripteur_paye', prime: 4500, prime_parrain: 1500 }) === 1500);
  }
  const smsEnvoyes = () => appels.filter((a) => a.url.endsWith('/transactionalSMS/send'));
  const courrielsEnvoyes = () => appels.filter((a) => a.url.endsWith('/smtp/email'));
  const contactEtape = {
    etape: 'contact', adresse: '12 avenue Trudaine, 75009 Paris', type: 'Appartement', prenom: 'Claire', nom: 'Martin',
    email: 'claire.martin@example.com', telephone: '06 01 02 03 04', secteur: 'paris-9', horodatage: String(Date.now() - 30000),
  };
  const complete = { ...cas[0][2], telephone: '06 01 02 03 04' };

  /* Expéditeur distinct pour les notifications, réponse vers le visiteur. */
  appels.length = 0;
  await estimationJ.onRequestPost({ data: HUMAIN, request: requete(complete), env });
  const notif = courrielsEnvoyes().find((a) => a.corps.to?.[0]?.email === env.NOTIFICATION_EMAIL);
  const confirmationVisiteur = courrielsEnvoyes().find((a) => a.corps.to?.[0]?.email === 'claire@example.com');
  verifier(
    'notification d’estimation expédiée par demandes@trudaines.com, réponse au visiteur ; confirmation visiteur inchangée',
    notif?.corps.sender.email === 'demandes@trudaines.com' && notif?.corps.sender.name === 'Trudaines Demandes' &&
      notif?.corps.replyTo?.email === 'claire@example.com' && confirmationVisiteur?.corps.sender.email === env.BREVO_SENDER_EMAIL,
    `${notif?.corps.sender.email} · ${confirmationVisiteur?.corps.sender.email}`
  );

  /* Brevo refuse l'expéditeur distinct : un second envoi part avec l'expéditeur habituel. */
  const fetchAvantExpediteur = globalThis.fetch;
  const erreurAvantExpediteur = console.error;
  console.error = () => {};
  globalThis.fetch = async (url, options = {}) => {
    const corps = options.body ? JSON.parse(options.body) : null;
    appels.push({ url: String(url), corps });
    if (String(url).endsWith('/smtp/email') && corps?.sender?.email === 'demandes@trudaines.com') {
      return new Response(JSON.stringify({ code: 'invalid_parameter', message: 'Sender is invalid / inactive' }), { status: 400 });
    }
    return new Response(JSON.stringify({ messageId: 'test' }), { status: 201 });
  };
  appels.length = 0;
  const repliRappel = await rappelJ.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Odile', telephone: '0601020304', moment: 'Le matin', horodatage: recent() }), env });
  globalThis.fetch = fetchAvantExpediteur;
  console.error = erreurAvantExpediteur;
  const essaisRappel = courrielsEnvoyes().map((a) => a.corps.sender.email);
  verifier(
    'expéditeur distinct refusé par Brevo : repli sur l’expéditeur habituel, réponse vers l’agence',
    repliRappel.status === 200 && essaisRappel.join() === `demandes@trudaines.com,${env.BREVO_SENDER_EMAIL}` &&
      courrielsEnvoyes()[1].corps.replyTo === undefined,
    essaisRappel.join(' puis ')
  );

  /* Sans base liée, ou base en panne : la demande passe, sans lien et sans erreur. */
  appels.length = 0;
  const sansJournal = await estimationJ.onRequestPost({ data: HUMAIN, request: requete(contactEtape), env });
  verifier(
    'journal absent : demande acceptée, SMS sans lien',
    sansJournal.status === 200 && smsEnvoyes().length === 1 && !smsEnvoyes()[0].corps.content.includes('/api/demandes/'),
    smsEnvoyes()[0]?.corps.content
  );
  const erreurAvantPanne = console.error;
  console.error = () => {};
  const basePanne = { prepare: () => { throw new Error('D1 indisponible'); }, batch: async () => { throw new Error('D1 indisponible'); } };
  appels.length = 0;
  const journalEnPanne = await rappelJ.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Odile', telephone: '0601020304', horodatage: recent() }), env: { ...env, WINWIN_DB: basePanne } });
  console.error = erreurAvantPanne;
  verifier('journal en panne : demande acceptée, email et SMS partis', journalEnPanne.status === 200 && courrielsEnvoyes().length >= 1 && smsEnvoyes().length === 1, `statut ${journalEnPanne.status}`);

  let DatabaseSync = null;
  const emettre = process.emitWarning;
  process.emitWarning = (alerte, ...reste) => (/SQLite/i.test(String(alerte)) ? undefined : emettre.call(process, alerte, ...reste));
  try { ({ DatabaseSync } = await import('node:sqlite')); } catch { DatabaseSync = null; }

  if (!DatabaseSync) {
    console.log('IGNORÉ journal D1 : node:sqlite absent de cette version de Node');
  } else {
    /* Double de D1 : même interface (prepare, bind, first, all, run, batch), écritures comptées. */
    const sqlite = new DatabaseSync(':memory:');
    const ecritures = [];
    const instruction = (sql, valeurs = []) => ({
      bind: (...v) => instruction(sql, v),
      first: async () => sqlite.prepare(sql).get(...valeurs) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...valeurs), meta: {} }),
      run: async () => {
        if (/^\s*(INSERT|UPDATE|DELETE)/i.test(sql)) ecritures.push(sql.trim().split(/\s+/)[0].toUpperCase());
        const r = sqlite.prepare(sql).run(...valeurs);
        return { success: true, meta: { changes: Number(r.changes) } };
      },
    });
    const d1 = { prepare: (sql) => instruction(sql), batch: async (liste) => { const r = []; for (const i of liste) r.push(await i.run()); return r; } };
    const envD1 = { ...env, WINWIN_DB: d1, DEMANDES_SECRET: 'secret-de-test' };
    const lignes = () => sqlite.prepare('SELECT * FROM demandes ORDER BY recue_le').all();

    appels.length = 0;
    await estimationJ.onRequestPost({ data: HUMAIN, request: requete(contactEtape), env: envD1 });
    const premiere = lignes();
    const smsContact = smsEnvoyes()[0]?.corps.content || '';
    const lienContact = /https:\/\/www\.trudaines\.com\/api\/demandes\/([a-z2-9]{12})\?s=([A-Za-z0-9_-]{16})/.exec(smsContact);
    const notifContact = courrielsEnvoyes()[0]?.corps.htmlContent || '';
    verifier(
      'étape contact : demande notée « commencée », lien signé dans le SMS (160 signes au plus) et dans l’email',
      premiere.length === 1 && premiere[0].etape === 'commencee' && premiere[0].telephone === '+33601020304' && premiere[0].commune === 'Paris 9e' &&
        lienContact && lienContact[1] === premiere[0].id && smsContact.length <= 160 && notifContact.includes(lienContact[0]),
      `${smsContact.length} signes · ${smsContact}`
    );

    appels.length = 0;
    await estimationJ.onRequestPost({ data: HUMAIN, request: requete(complete), env: envD1 });
    const apres = lignes();
    const smsComplet = smsEnvoyes()[0]?.corps.content || '';
    verifier(
      'demande complète du même téléphone dans les 24 heures : même ligne, passée à « complète »',
      apres.length === 1 && apres[0].id === premiere[0].id && apres[0].etape === 'complete' && apres[0].horizon === 'Moins de 3 mois' &&
        apres[0].recue_le === premiere[0].recue_le && smsComplet.includes(`/api/demandes/${apres[0].id}?s=`) && smsComplet.length <= 160,
      `${apres.length} ligne(s) · ${smsComplet.length} signes`
    );

    appels.length = 0;
    await rappelJ.onRequestPost({ data: HUMAIN, request: requete({ prenom: 'Odile', telephone: '06 11 22 33 44', moment: 'Le matin', adresse: '8 rue Lepic, 75018 Paris', horodatage: recent() }), env: envD1 });
    const rappelNote = lignes().find((l) => l.genre === 'rappel');
    verifier(
      'rappel : nouvelle ligne avec le moment souhaité, lien dans le SMS',
      rappelNote && rappelNote.moment === 'Le matin' && rappelNote.commune === 'Paris 18e' && (smsEnvoyes()[0]?.corps.content || '').includes(`/api/demandes/${rappelNote.id}?s=`),
      smsEnvoyes()[0]?.corps.content
    );

    /* Coordonnées renvoyées par le même téléphone (page rechargée) : pas de seconde ligne, la complète le reste. */
    appels.length = 0;
    await estimationJ.onRequestPost({ data: HUMAIN, request: requete(contactEtape), env: envD1 });
    const estimations = lignes().filter((l) => l.genre === 'estimation');
    verifier(
      'coordonnées renvoyées dans les 24 heures : même demande, toujours « complète », même lien',
      estimations.length === 1 && estimations[0].etape === 'complete' && (smsEnvoyes()[0]?.corps.content || '').includes(`/api/demandes/${estimations[0].id}?s=`),
      `${estimations.length} ligne(s) · ${estimations[0]?.etape}`
    );
    verifier(
      'SMS : caractères hors alphabet de base remplacés',
      demandesLib.texteSms('a`b [c] {d} e\\f ^~|') === "a'b (c) (d) e f"
    );

    const id = apres[0].id;
    const signature = await demandesLib.signer(envD1, id);
    const adresseDemande = (s, suite = '') => `https://www.trudaines.com/api/demandes/${id}?s=${encodeURIComponent(s)}${suite}`;
    const ouvrir = (adresse, options = {}) => demandesApi.onRequest({ request: new Request(adresse, options), env: envD1, params: { chemin: new URL(adresse).pathname.split('/').slice(3) } });
    const formulaireStatut = (statut, note = '') => { const fd = new FormData(); fd.append('statut', statut); fd.append('note', note); return fd; };

    const fausse = `${signature.slice(0, 15)}${signature[15] === 'A' ? 'B' : 'A'}`;
    const avantRefus = ecritures.length;
    const refusGet = await ouvrir(adresseDemande(fausse));
    const refusPost = await ouvrir(adresseDemande(fausse), { method: 'POST', body: formulaireStatut('appele') });
    const refusSans = await ouvrir(`https://www.trudaines.com/api/demandes/${id}`);
    verifier(
      'lien « appelé » : signature fausse ou absente refusée (403), rien d’écrit',
      refusGet.status === 403 && refusPost.status === 403 && refusSans.status === 403 && ecritures.length === avantRefus && !lignes().find((l) => l.id === id).appele_le,
      `${refusGet.status} · ${refusPost.status} · ${refusSans.status}`
    );

    const autreCle = await demandesLib.signer({ ...envD1, DEMANDES_SECRET: 'autre-secret' }, id);
    const autreRefus = await ouvrir(adresseDemande(autreCle));
    verifier('lien « appelé » : signature d’un autre secret refusée', autreRefus.status === 403, `statut ${autreRefus.status}`);

    const avantLecture = ecritures.length;
    const lecture = await ouvrir(adresseDemande(signature));
    const htmlLecture = await lecture.text();
    verifier(
      'lien « appelé » en GET : la demande s’affiche, en noindex, sans aucune écriture',
      lecture.status === 200 && /no-store/.test(lecture.headers.get('Cache-Control') || '') && htmlLecture.includes('Claire') && htmlLecture.includes('href="tel:+33601020304"') && htmlLecture.includes('noindex') &&
        htmlLecture.includes('method="post"') && ecritures.length === avantLecture && !lignes().find((l) => l.id === id).appele_le,
      `statut ${lecture.status}`
    );

    const appel = await ouvrir(adresseDemande(signature), { method: 'POST', body: formulaireStatut('appele', 'Rappeler jeudi') });
    const apresAppel = lignes().find((l) => l.id === id);
    verifier(
      'lien « appelé » en POST : premier contact horodaté, statut et note enregistrés, retour à la page',
      appel.status === 303 && apresAppel.statut === 'appele' && apresAppel.note === 'Rappeler jeudi' && Boolean(apresAppel.appele_le) &&
        (appel.headers.get('Location') || '').endsWith('&fait=1'),
      `statut ${appel.status} · ${apresAppel.appele_le}`
    );

    await new Promise((r) => setTimeout(r, 5));
    await ouvrir(adresseDemande(signature), { method: 'POST', body: formulaireStatut('rdv') });
    const apresRdv = lignes().find((l) => l.id === id);
    const inconnu = await ouvrir(adresseDemande(signature), { method: 'POST', body: formulaireStatut('vendu') });
    verifier(
      'second bouton : le statut change, l’heure du premier contact reste ; statut inconnu refusé',
      apresRdv.statut === 'rdv' && apresRdv.appele_le === apresAppel.appele_le && inconnu.status === 400,
      `${apresRdv.statut} · ${inconnu.status}`
    );

    /* Relevé : réservé aux administrateurs WinWin connectés. */
    const releveSans = await ouvrir('https://www.trudaines.com/api/demandes/releve');
    const jeton = 'a'.repeat(64);
    const comptes = await winwinLib.base(envD1);
    const maintenantIso = new Date().toISOString();
    await comptes.prepare("INSERT INTO users (id, email, code, cree_le) VALUES ('u1', 'samy.santamarina@trudaines.com', 'CODE1', ?)").bind(maintenantIso).run();
    await comptes.prepare("INSERT INTO users (id, email, code, cree_le) VALUES ('u2', 'prescripteur@example.com', 'CODE2', ?)").bind(maintenantIso).run();
    await comptes.prepare('INSERT INTO sessions (jeton, user_id, expire_le) VALUES (?, ?, ?)').bind(await winwinLib.empreinte(jeton), 'u1', Date.now() + 3600000).run();
    await comptes.prepare('INSERT INTO sessions (jeton, user_id, expire_le) VALUES (?, ?, ?)').bind(await winwinLib.empreinte('b'.repeat(64)), 'u2', Date.now() + 3600000).run();
    const releveTiers = await ouvrir('https://www.trudaines.com/api/demandes/releve', { headers: { Cookie: `ww=${'b'.repeat(64)}` } });
    const releveAdmin = await ouvrir('https://www.trudaines.com/api/demandes/releve', { headers: { Cookie: `ww=${jeton}` } });
    const htmlReleve = await releveAdmin.text();
    verifier(
      'relevé : refusé sans session et pour un prescripteur, ouvert à l’administrateur avec les demandes à rappeler',
      releveSans.status === 403 && releveTiers.status === 403 && releveAdmin.status === 200 && htmlReleve.includes('À rappeler (1)') &&
        htmlReleve.includes('Odile') && htmlReleve.includes('8 semaines') && /<td>2<\/td><td>1<\/td><td>\d+ min<\/td><td>1 sur 2 \(50 %\)<\/td><td>1<\/td>/.test(htmlReleve),
      `${releveSans.status} · ${releveTiers.status} · ${releveAdmin.status}`
    );

    /* Consultants WinWin : l'apporteur entré par un consultant est suivi par lui, son réseau seul lui est ouvert. */
    const winwin = await import(new URL('../functions/api/winwin/[[chemin]].js', import.meta.url).href);
    const envConsultant = { ...envD1, TURNSTILE_SECRET: 'secret-de-test' };
    const fetchSansControle = globalThis.fetch;
    globalThis.fetch = (url, options) => (String(url).includes('siteverify') ? Promise.resolve(new Response('{"success":true}')) : fetchSansControle(url, options));
    const appelWinwin = async (chemin, { corps, session } = {}) => {
      const r = await winwin.onRequest({
        request: new Request(`https://winwin.trudaines.com/api/winwin/${chemin}`, {
          method: corps ? 'POST' : 'GET', body: corps ? JSON.stringify(corps) : undefined,
          headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: `ww=${session}` } : {}) },
        }),
        env: envConsultant, params: { chemin: chemin.split('?')[0].split('/') },
      });
      return { statut: r.status, cookie: (/ww=([a-f0-9]{64})/.exec(r.headers.get('Set-Cookie') || '') || [])[1], ...(await r.json()) };
    };
    const inscrire = (prenom, parrain) => appelWinwin('inscription', { corps: { prenom, nom: 'Essai', telephone: '0601020304', email: `${prenom.toLowerCase()}@example.com`, cgu: true, parrain, turnstile: 'jeton' } });
    const presenter = (session, contact) => appelWinwin('recos', { session, corps: { type: 'vente', contact_prenom: contact, contact_telephone: '0605060708', valeur: 900000, accord: true } });
    const consultante = await inscrire('Camille');
    const refuse = await appelWinwin('admin/consultant', { session: consultante.cookie, corps: { id: consultante.user.id, actif: true } });
    await appelWinwin('admin/consultant', { session: jeton, corps: { id: consultante.user.id, actif: true } });
    const avantPreuve = await appelWinwin('admin/tableau', { session: consultante.cookie });
    verifier('WinWin : un consultant dont l’adresse n’est pas prouvée doit rouvrir son espace par email', avantPreuve.statut === 401, `${avantPreuve.statut}`);
    await winwinLib.confirmerAdresse(comptes, consultante.user.id);
    consultante.cookie = 'c'.repeat(64);
    await comptes.prepare('INSERT INTO sessions (jeton, user_id, expire_le) VALUES (?, ?, ?)').bind(await winwinLib.empreinte(consultante.cookie), consultante.user.id, Date.now() + 3600000).run();
    const invite = await inscrire('Denis', consultante.user.code);
    const invite2 = await inscrire('Elise', invite.user.code);
    const libre = await inscrire('Franck');
    verifier('WinWin : consultant nommé par Samy seul, retrouvé à travers deux invitations, Samy par défaut',
      refuse.statut === 403 && invite.conseiller?.prenom === 'Camille' && invite2.conseiller?.prenom === 'Camille' && libre.conseiller === null,
      `${refuse.statut} · ${invite.conseiller?.prenom} · ${invite2.conseiller?.prenom} · ${libre.conseiller}`);
    appels.length = 0;
    const recoSuivie = await presenter(invite.cookie, 'Gaspard');
    const alertes = JSON.stringify(appels);
    await presenter(invite2.cookie, 'Hugo');
    const recoLibre = await presenter(libre.cookie, 'Irene');
    const primes = Object.fromEntries(sqlite.prepare('SELECT contact_prenom, prime_parrain FROM recos').all().map((x) => [x.contact_prenom, x.prime_parrain]));
    verifier('WinWin : le consultant est prévenu en plus de Samy, sans commission d’invitation pour lui',
      alertes.includes('camille@example.com') && alertes.includes('Suivi par Camille') && primes.Gaspard === null && primes.Hugo === 450, JSON.stringify(primes));
    const vue = await appelWinwin('admin/tableau', { session: consultante.cookie });
    const vueSamy = await appelWinwin('admin/tableau', { session: jeton });
    const vueApporteur = await appelWinwin('admin/tableau', { session: libre.cookie });
    verifier('WinWin : un consultant ne voit que son réseau, sans journal ; un apporteur ne voit rien',
      vue.recos.map((x) => x.contact_prenom).sort().join() === 'Gaspard,Hugo' && vue.emails.length === 0 && !vue.users.some((u) => u.prenom === 'Franck') && vueSamy.recos.length === 3 && vueApporteur.statut === 403,
      `${vue.recos.length} · ${vueSamy.recos.length} · ${vueApporteur.statut}`);
    const avance = await appelWinwin(`admin/recos/${recoSuivie.id}`, { session: consultante.cookie, corps: { statut: 'contacte', prix: 5000000, taux: 9 } });
    const etranger = await appelWinwin(`admin/recos/${recoLibre.id}`, { session: consultante.cookie, corps: { statut: 'contacte' } });
    const versement = await appelWinwin(`admin/recos/${recoSuivie.id}`, { session: consultante.cookie, corps: { statut: 'prescripteur_paye' } });
    const suivi = sqlite.prepare('SELECT statut, prix, taux FROM recos WHERE id = ?').get(recoSuivie.id);
    verifier('WinWin : un consultant avance ses dossiers, sans toucher au prix, au versement ni aux dossiers des autres',
      avance.ok && etranger.statut === 403 && versement.statut === 403 && suivi.statut === 'contacte' && suivi.prix === null && suivi.taux === null, JSON.stringify(suivi));
    globalThis.fetch = fetchSansControle;
  }
  process.emitWarning = emettre;

  /* Le relevé s'ouvre aussi sur winwin.trudaines.com, où la session WinWin peut vivre. */
  fonctionAtteinte = false;
  const surWinwin = await gardeSite.onRequest({ request: new Request('https://winwin.trudaines.com/api/demandes/releve'), env: {}, next: suivant });
  verifier('relevé joignable depuis winwin.trudaines.com', surWinwin.status === 200 && fonctionAtteinte, `statut ${surWinwin.status}`);
  const { readFileSync } = await import('node:fs');
  const pageWinwin = readFileSync(new URL('../public/winwin/index.html', import.meta.url), 'utf8');
  const inviter = (chemin) => gardeSite.onRequest({ request: new Request(`https://winwin.trudaines.com${chemin}`), env: { ASSETS: { fetch: async () => new Response(pageWinwin, { headers: { etag: 'x' } }) } }, next: suivant });
  const nommee = await inviter('/pour/Zo%C3%A9?p=ABCD12');
  const htmlNomme = await nommee.text();
  const piegee = await inviter('/pour/%22%3E%3Cscript%3E');
  verifier('invitation WinWin au nom de la personne, balises refusées',
    nommee.status === 200 && htmlNomme.includes('content="Zoé, une invitation pour vous"') && !nommee.headers.get('etag') && piegee.status === 302, `${nommee.status} · ${piegee.status}`);

  const avecWww = await gardeSite.onRequest({ request: new Request('https://www.winwin.trudaines.com/pour/Claire?p=ABCD12'), env: {}, next: suivant });
  verifier('www.winwin mène à winwin, code et prénom gardés', avecWww.status === 301 && avecWww.headers.get('location') === 'https://winwin.trudaines.com/pour/Claire?p=ABCD12', avecWww.headers.get('location'));

  verifier(
    'SMS : accents retirés, lien jamais coupé, 160 signes',
    demandesLib.texteSms('Estimation commencée : Hélène, 12 m² '.repeat(8), 'https://www.trudaines.com/api/demandes/abcdefghjkmn?s=AAAAAAAAAAAAAAAA').length <= 160 &&
      demandesLib.texteSms('Hélène', 'https://x.test/l').endsWith('https://x.test/l') && demandesLib.texteSms('Hélène m²') === 'Helene m2'
  );
}

/*
 * Attaque des 28 et 29 décembre 2026 : inscriptions par email seul. Aucun contact ni alerte à l'agence
 * avant le clic de confirmation ; ouvrir le lien n'inscrit pas ; un lien modifié ou expiré est refusé ;
 * jeton Turnstile exigé, valable et neuf ; compteurs en base, communs à tous les centres Cloudflare.
 */
{
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  const d1 = {
    prepare(sql) {
      const requeteSql = (valeurs) => ({
        run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...valeurs).changes) } }),
        first: async () => sqlite.prepare(sql).get(...valeurs) ?? null,
      });
      return { ...requeteSql([]), bind: (...valeurs) => requeteSql(valeurs) };
    },
    batch: async (ordres) => { for (const o of ordres) await o.run(); },
  };
  const envBase = { ...env, WINWIN_DB: d1 };
  const lettre = await import(new URL('../functions/api/lettre.js', import.meta.url).href);
  const suivi = await import(new URL('../functions/api/suivi-rue.js', import.meta.url).href);
  const inscription = await import(new URL('../functions/api/inscription.js', import.meta.url).href);
  const courriels = () => appels.filter((a) => a.url.endsWith('/smtp/email')).map((a) => a.corps);
  const contacts = () => appels.filter((a) => a.url.endsWith('/contacts')).map((a) => a.corps);
  const lien = () => (/href="(https:\/\/www\.trudaines\.com\/api\/inscription\?j=[^"]+)"/.exec(courriels()[0]?.htmlContent || '') || [])[1] || '';
  const inscrire = (module, donnees) => module.onRequestPost({ data: HUMAIN, request: requete({ horodatage: recent(), ...donnees }), env: envBase });
  const confirmer = (url) => {
    const fd = new FormData();
    fd.append('j', new URL(url).searchParams.get('j'));
    return inscription.onRequestPost({ data: HUMAIN, request: new Request('https://www.trudaines.com/api/inscription', { method: 'POST', body: fd }), env: envBase });
  };

  for (const [nom, module, donnees, listeAttendue, objet] of [
    ['lettre, propriétaire', lettre, { email: 'anne@example.com', proprietaire: 'oui' }, 3, 'Lettre de Trudaines'],
    ['suivi de rue, visiteur', suivi, { email: 'zoe@example.com', rue: 'rue de l’Abbé Patureau', origine: '/prix-immobilier/rue-des-martyrs-18' }, 6, 'Suivi de rue'],
  ]) {
    appels.length = 0;
    const r = await inscrire(module, donnees);
    const adresse = lien();
    verifier(`${nom} : un seul email, à la personne, ni contact ni alerte`,
      r.status === 200 && courriels().length === 1 && courriels()[0].to[0].email === donnees.email && contacts().length === 0 && Boolean(adresse));

    appels.length = 0;
    const lu = await inscription.onRequestGet({ request: new Request(adresse), env: envBase });
    verifier(`${nom} : ouvrir le lien n'inscrit personne`, lu.status === 200 && appels.length === 0 && (await lu.text()).includes('Confirmer mon inscription'));

    const faux = await confirmer(adresse.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')));
    verifier(`${nom} : lien modifié refusé`, faux.status === 400 && appels.length === 0);

    {
      const fetchAvant = globalThis.fetch;
      const erreurAvant = console.error;
      console.error = () => {};
      globalThis.fetch = async () => { throw new Error('réseau coupé'); };
      const coupure = await confirmer(adresse);
      globalThis.fetch = fetchAvant;
      console.error = erreurAvant;
      verifier(`${nom} : Brevo injoignable au moment du clic, la personne peut recliquer`, coupure.status === 503);
      appels.length = 0;
    }
    const fait = await confirmer(adresse);
    verifier(`${nom} : le clic inscrit et prévient l'agence`,
      fait.status === 200 && contacts().length === 1 && contacts()[0].listIds.join() === String(listeAttendue) && contacts()[0].attributes.OPT_IN === true
      && courriels().length === 1 && courriels()[0].to[0].email === env.NOTIFICATION_EMAIL && courriels()[0].subject.startsWith(objet) && courriels()[0].subject.includes('confirmée'));

    appels.length = 0;
    const encore = await confirmer(adresse);
    verifier(`${nom} : un second clic ne prévient pas deux fois`, encore.status === 200 && appels.length === 0);

    const redemande = await inscrire(module, donnees);
    verifier(`${nom} : même demande le même jour, aucun second email`, redemande.status === 200 && appels.length === 0);
  }

  appels.length = 0;
  const inconnue = await inscrire(suivi, { email: 'victime@example.com', rue: 'rue Lepic', origine: '/prix-immobilier/votre-compte-est-suspendu-18' });
  const muet = appels.length;
  await inscrire(suivi, { email: 'victime@example.com', rue: 'Votre compte est suspendu, appelez le 08 99 00 00 00', origine: '/prix-immobilier/rue-lepic-18' });
  verifier('suivi de rue : le nom vient de notre liste, jamais du texte reçu', inconnue.status === 400 && muet === 0 && courriels().length === 1 && courriels()[0].subject === 'Confirmez le suivi des ventes rue Lepic' && !/suspendu/.test(courriels()[0].htmlContent), courriels()[0]?.subject);

  appels.length = 0;
  let dernier = null;
  for (let i = 0; i < 15; i++) dernier = await inscrire(lettre, { email: `victime${i}@example.com`, proprietaire: 'oui' });
  verifier('rafale de 15 inscriptions : dix emails par heure au plus, puis refus', courriels().length === 7 && dernier.status === 429 && contacts().length === 0, `${courriels().length} emails après les 3 précédents`);
  {
    const fetchAvant = globalThis.fetch;
    const erreurAvant = console.error;
    console.error = () => {};
    sqlite.exec('DELETE FROM inscriptions; DELETE FROM compteurs');
    globalThis.fetch = async () => new Response('panne', { status: 500 });
    const panne = await inscrire(lettre, { email: 'panne@example.com' });
    globalThis.fetch = fetchAvant;
    console.error = erreurAvant;
    appels.length = 0;
    const reprise = await inscrire(lettre, { email: 'panne@example.com' });
    verifier('Brevo en panne : échec annoncé, et la personne peut réessayer aussitôt', panne.status === 500 && reprise.status === 200 && courriels().length === 1);
  }
  verifier('base : aucune adresse en clair', !JSON.stringify(sqlite.prepare('SELECT * FROM inscriptions').all()).includes('@'));

  const maintenant = Date.now;
  appels.length = 0;
  sqlite.exec('DELETE FROM inscriptions');
  Date.now = () => maintenant() - 8 * 24 * 3600000;
  await lettre.onRequestPost({ data: HUMAIN, request: requete({ email: 'tard@example.com' }), env: envBase });
  Date.now = maintenant;
  const vieux = lien();
  appels.length = 0;
  const expire = await confirmer(vieux);
  verifier('lien de plus de sept jours refusé', expire.status === 410 && appels.length === 0, `statut ${expire.status}`);
}

/* ======================================================================== La garde du site, en entier ====
 *
 * Demande de Samy du 29 décembre 2026 : plus aucune porte ouverte. Chaque point d'entrée est éprouvé à
 * travers les deux gardes, comme en ligne, en jouant le robot. Règle vérifiée partout : sans preuve d'humain,
 * aucun email ne part vers l'extérieur et aucune liste ne reçoit personne.
 */
{
  const { readdirSync } = await import('node:fs');
  const { DatabaseSync } = await import('node:sqlite');
  const gardeLib = await import(new URL('../functions/_lib/garde.js', import.meta.url).href);
  const guideModule = await import(new URL('../functions/api/guide.js', import.meta.url).href);
  const winwinApi = await import(new URL('../functions/api/winwin/[[chemin]].js', import.meta.url).href);
  const demandesApi = await import(new URL('../functions/api/demandes/[[chemin]].js', import.meta.url).href);

  /* Double de D1 et du compteur local (Cache API) de Cloudflare. */
  const creerD1 = () => {
    const sqlite = new DatabaseSync(':memory:');
    const ordre = (sql, valeurs = []) => ({
      bind: (...v) => ordre(sql, v),
      first: async () => sqlite.prepare(sql).get(...valeurs) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...valeurs) }),
      run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...valeurs).changes) } }),
    });
    return { sqlite, prepare: (sql) => ordre(sql), batch: async (ordres) => { for (const o of ordres) await o.run(); } };
  };
  const cache = new Map();
  const cachesAvant = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: { match: async (k) => cache.get(k)?.clone(), put: async (k, r) => { cache.set(k, r); } } } });

  /* Cloudflare répond selon le jeton ; Brevo accepte tout et chaque appel est noté. */
  const fetchAvant = globalThis.fetch;
  const muets = ['warn', 'error'].map((n) => [n, console[n]]);
  for (const [n] of muets) console[n] = () => {};
  const envoisBrevo = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('siteverify')) {
      const jeton = options.body.get('response');
      return new Response(JSON.stringify(jeton === 'valable' ? { success: true }
        : { success: false, 'error-codes': [jeton === 'perime' ? 'timeout-or-duplicate' : 'invalid-input-response'] }));
    }
    if (/\/(?:guides|fiches)\//.test(String(url))) return new Response('pdf', { status: 200 });
    envoisBrevo.push({ url: String(url), corps: JSON.parse(options.body) });
    return new Response(JSON.stringify({ messageId: 'essai' }), { status: 201 });
  };

  let d1 = creerD1();
  let environnement = {};
  const neuf = (supplement = {}) => { d1 = creerD1(); cache.clear(); environnement = { ...env, WINWIN_DB: d1, TURNSTILE_SECRET: 'x', DEMANDES_SECRET: 'y', ...supplement }; };
  const versDehors = () => envoisBrevo.filter((a) => a.url.endsWith('/smtp/email') && !a.corps.to[0].email.endsWith('@trudaines.com'))
    .concat(envoisBrevo.filter((a) => a.url.endsWith('/doubleOptinConfirmation')));
  const versAgence = () => envoisBrevo.filter((a) => a.url.endsWith('/smtp/email') && a.corps.to[0].email.endsWith('@trudaines.com'));
  const enListe = () => envoisBrevo.filter((a) => a.url.endsWith('/contacts') && a.corps.listIds.length);
  const smsPartis = () => envoisBrevo.filter((a) => a.url.endsWith('/transactionalSMS/send'));

  let rang = 0;
  /** Traverse la garde du site, puis celle de /api, puis la fonction, dans l'ordre de Cloudflare. */
  async function traverser(chemin, fonction, { corps, jeton = '', ip, hote = 'www.trudaines.com', entetes = {}, methode = 'POST', params = {} } = {}) {
    let charge = corps;
    const tetes = { Accept: 'application/json', Origin: `https://${hote}`, 'CF-Connecting-IP': ip || `198.51.100.${++rang % 250}`, ...entetes };
    if (corps && !(corps instanceof FormData) && typeof corps === 'object') {
      if (chemin.startsWith('/api/winwin/')) {
        charge = JSON.stringify({ ...corps, ...(jeton ? { turnstile: jeton } : {}) });
        tetes['Content-Type'] = 'application/json';
      } else {
        charge = new FormData();
        for (const [cle, valeur] of Object.entries(corps)) for (const v of [].concat(valeur)) charge.append(cle, v);
        if (jeton) charge.append('cf-turnstile-response', jeton);
      }
    }
    const request = new Request(`https://${hote}${chemin}`, { method: methode, body: charge, headers: tetes });
    const taches = [];
    const contexte = { request, env: environnement, params, data: {}, waitUntil: (p) => taches.push(p) };
    contexte.next = () => garde.onRequest({ request, next: () => fonction(contexte) });
    const reponse = await gardeSite.onRequest(contexte);
    await Promise.all(taches);
    return reponse;
  }
  const module = async (nom) => (await import(new URL(`../functions/api/${nom}.js`, import.meta.url).href)).onRequestPost;

  const base = { prenom: 'Claire', nom: 'Martin', email: 'inconnue@example.com', telephone: '0601020304', consentement: 'oui', horodatage: recent() };
  const envois = {
    estimation: { ...cas[0][2], email: 'inconnue@example.com' },
    rappel: { ...base, moment: 'Le matin' },
    contact: { ...base, sujet: 'Vendre', message: 'Bonjour' },
    visite: { ...base, creneaux: 'Samedi', reference: 'T-2640' },
    'fiche-bien': { ...base, reference: 'T-2640' },
    guide: { ...base, guide: 'bien-vendre-paris-2026' },
    alerte: { ...base, secteur: 'Paris 9e', budget: '800000' },
    'acquereur-prioritaire': { ...base, budget: '900000', financement: 'Crédit', arrondissements: ['75018'] },
    candidature: { ...base, profil: 'Étudiant', secteurSouhaite: 'Paris 9e', message: 'Bonjour' },
    recommandation: { ...base, projet: 'Vente' },
    temoignage: { ...base, note: '5', texte: 'Très bien.' },
    lettre: { email: base.email, horodatage: recent() },
    'suivi-rue': { email: base.email, rue: 'rue Lepic', origine: '/prix-immobilier/rue-lepic-18', horodatage: recent() },
  };
  const JOIGNABLES = ['estimation', 'rappel', 'contact', 'visite'];

  /* Une fonction ajoutée sans essai fait échouer la vérification : c'est ainsi qu'une porte restait ouverte. */
  const presentes = readdirSync(new URL('../functions/api', import.meta.url)).filter((f) => !f.startsWith('_')).map((f) => f.replace(/\.js$/, '')).sort();
  const eprouvees = [...Object.keys(envois), 'inscription', 'winwin', 'demandes'].sort();
  verifier('toutes les portes de /api sont éprouvées', presentes.join() === eprouvees.join(), presentes.filter((p) => !eprouvees.includes(p)).join() || `${presentes.length} portes`);

  for (const [nom, donnees] of Object.entries(envois)) {
    const fonction = await module(nom);
    const joignable = JOIGNABLES.includes(nom);
    const bilan = [];
    for (const jeton of ['', 'perime', 'forge']) {
      neuf(); envoisBrevo.length = 0;
      const r = await traverser(`/api/${nom}`, fonction, { corps: donnees, jeton });
      const passe = joignable && jeton !== 'forge';
      const contacts = envoisBrevo.filter((a) => a.url.endsWith('/contacts'));
      bilan.push(r.status === (passe ? 200 : 403) && versDehors().length === 0 && enListe().length === 0
        && (passe ? versAgence().length === 1 && /Contrôle anti-robot/.test(versAgence()[0].corps.htmlContent) && contacts.every((c) => c.corps.updateEnabled === false && !('OPT_IN' in c.corps.attributes)) : envoisBrevo.length === 0));
    }
    verifier(`${nom} : sans jeton, jeton périmé, jeton forgé, ${joignable ? 'seule l’agence est prévenue' : 'tout est refusé'}`, bilan.every(Boolean), bilan.join());

    neuf(); envoisBrevo.length = 0;
    const technique = await traverser(`/api/${nom}`, fonction, { corps: donnees, jeton: 'valable', hote: 'trudaines-dpe.pages.dev' });
    const seul = technique.status === 403 && envoisBrevo.length === 0;
    neuf(); envoisBrevo.length = 0;
    const r = await traverser(`/api/${nom}`, fonction, { corps: donnees, jeton: 'valable' });
    verifier(`${nom} : jeton valable accepté, et seulement à l'adresse officielle`, seul && r.status === 200 && versDehors().length === 1, `${technique.status} · ${r.status} · ${versDehors().length} email(s) vers le visiteur`);
  }

  /* Cloudflare choisit la fonction sans distinguer les capitales : la garde lit l'adresse de la même façon. */
  for (const [nom, chemins] of [['lettre', ['/API/lettre', '/Api/Lettre', '/api/LETTRE/', '//api//lettre', '/%61pi/lettre']], ['alerte', ['/API/alerte']], ['rappel', ['/API/rappel']]]) {
    const statuts = [];
    for (const chemin of chemins) {
      neuf(); envoisBrevo.length = 0;
      let dernier = 0;
      for (let i = 0; i < 7; i++) dernier = (await traverser(chemin, await module(nom), { corps: envois[nom], ip: '203.0.113.9' })).status;
      statuts.push(`${dernier}/${versDehors().length}/${versAgence().length}`);
    }
    verifier(`${nom} : même garde quelle que soit l'écriture de l'adresse`, statuts.every((t) => t === (nom === 'rappel' ? '429/0/5' : '429/0/0')), statuts.join(' '));
  }
  neuf();
  verifier('envoi vers une adresse inconnue du site : refusé aussi', (await traverser('/n-importe-quoi', async () => new Response('atteint'), { corps: envois.contact })).status === 403);

  /* Une preuve d'humain lève les indices qui tombent aussi sur de vrais clients ; sans elle, ils écartent toujours. */
  const vrais = [];
  for (const champs of [{ prenom: 'Martin', nom: 'Martin' }, { prenom: '伟', nom: '李' }, { duree: '1200' }]) {
    for (const jeton of ['valable', '']) {
      neuf(); envoisBrevo.length = 0;
      await traverser('/api/contact', await module('contact'), { corps: { ...envois.contact, ...champs }, jeton });
      vrais.push(versAgence().length);
    }
  }
  verifier('« Martin Martin », nom en chinois, saisie rapide : transmis avec preuve d’humain, écartés sans', vrais.join() === '1,0,1,0,1,0', vrais.join());

  /* Secret effacé par mégarde dans Cloudflare : la porte se ferme. En local, rien n'est vérifié. */
  neuf({ TURNSTILE_SECRET: '' }); envoisBrevo.length = 0;
  const sansSecret = await traverser('/api/contact', await module('contact'), { corps: envois.contact, jeton: 'valable' });
  const lettreSansSecret = await traverser('/api/lettre', await module('lettre'), { corps: envois.lettre, jeton: 'valable' });
  verifier('secret anti-robot absent en ligne : aucun email vers l’extérieur', sansSecret.status === 200 && lettreSansSecret.status === 403 && versDehors().length === 0);
  verifier('secret absent : vérification ignorée seulement en local', (await gardeLib.verdictTurnstile({}, '', '', true)) === 'inactif' && (await gardeLib.verdictTurnstile({}, '', '')) === 'absent');

  /* Rafale de 60 envois, 60 adresses IP, sans jeton : cinq passent, vers l'agence seule. */
  neuf(); envoisBrevo.length = 0;
  let acceptes = 0;
  for (let i = 0; i < 60; i++) {
    const nom = JOIGNABLES[i % 4];
    const r = await traverser(`/api/${nom}`, await module(nom), { corps: { ...envois[nom], email: `victime${i}@example.com` } });
    if (r.status === 200) acceptes++;
  }
  verifier('rafale de 60 envois sans jeton : 8 transmis à l’agence, aucun email aux victimes', acceptes === 8 && versAgence().length === 8 && versDehors().length === 0 && smsPartis().length <= 5, `${acceptes} transmis, ${versDehors().length} victime`);

  /* La réserve des demandes sans preuve : ni vidée par des envois vides, ni partagée entre vendeurs et autres demandes. */
  neuf(); envoisBrevo.length = 0;
  const vides = [];
  for (let i = 0; i < 16; i++) vides.push((await traverser('/api/contact', await module('contact'), { corps: { x: '1' } })).status);
  for (let i = 0; i < 6; i++) await traverser('/api/contact', await module('contact'), { corps: { ...envois.contact, prenom: 'CharlestotNZ' } });
  for (let i = 0; i < 6; i++) await traverser('/api/visite', await module('visite'), { corps: envois.visite });
  const vendeur = await traverser('/api/rappel', await module('rappel'), { corps: envois.rappel });
  verifier('réserve vidée côté visites : un vendeur au contrôle bloqué passe encore', vides.every((v) => v === 400) && versAgence().length === 4 && vendeur.status === 200, `${versAgence().length} transmis`);

  /* Même avec des jetons valables : dix emails visiteurs par heure, vingt SMS par heure. */
  neuf(); envoisBrevo.length = 0;
  for (let i = 0; i < 40; i++) await traverser('/api/rappel', await module('rappel'), { corps: { ...envois.rappel, email: `victime${i}@example.com` }, jeton: 'valable' });
  verifier('40 rappels avec jeton : 10 emails et 20 SMS au plus par heure', versDehors().length === 10 && smsPartis().length === 20, `${versDehors().length} emails, ${smsPartis().length} SMS`);

  neuf();
  const statuts = [];
  for (let i = 0; i < 7; i++) statuts.push((await traverser('/api/contact', await module('contact'), { corps: envois.contact, jeton: 'valable', ip: `2a01:cb00:1:2::${i + 1}` })).status);
  verifier('même connexion, IPv6 changeante : septième envoi refusé', statuts.slice(0, 6).every((s) => s === 200) && statuts[6] === 429, statuts.join());

  neuf(); envoisBrevo.length = 0;
  const lourd = await traverser('/api/contact', await module('contact'), { corps: envois.contact, jeton: 'valable', entetes: { 'Content-Length': '900000' } });
  const etranger = await traverser('/api/contact', await module('contact'), { corps: '{"email":"a@b.fr"}', entetes: { 'Content-Type': 'application/json' } });
  verifier('envoi trop lourd ou d’un autre format refusé', lourd.status === 413 && etranger.status === 415 && envoisBrevo.length === 0, `${lourd.status} · ${etranger.status}`);

  /* Un humain malveillant : rien de libre dans un email signé par le domaine. */
  neuf(); envoisBrevo.length = 0;
  for (const [nom, champs] of [
    ['contact', { prenom: 'gagnez.com' }], ['rappel', { telephone: '0601020304 ou gagnez.com' }], ['temoignage', { prenom: 'Votre compte est bloque rappelez vite' }],
    ['recommandation', { prenom: 'gagnez.com' }], ['visite', { prenom: '08 99 00 00 00' }],
  ]) await traverser(`/api/${nom}`, await module(nom), { corps: { ...envois[nom], ...champs }, jeton: 'valable' });
  const lus = versDehors().map((a) => `${a.corps.subject} ${a.corps.htmlContent}`).join(' ');
  verifier('prénom ou téléphone détourné : jamais repris dans l’email au visiteur', versDehors().length === 5 && !/gagnez|compte est|08 99/i.test(lus) && lus.includes('Bonjour,'), `${versDehors().length} emails relus`);
  const inventes = [];
  for (const [nom, champs] of [['guide', { guide: 'votre-compte-est-suspendu' }], ['fiche-bien', { reference: 'gagnez-1000-euros' }], ['visite', { reference: 'appelez-le-0899' }]]) {
    inventes.push((await traverser(`/api/${nom}`, await module(nom), { corps: { ...envois[nom], ...champs }, jeton: 'valable' })).status);
  }
  verifier('guide ou référence inventés refusés', inventes.join() === '400,400,400', inventes.join());
  const publies = readdirSync(new URL('../src/content/guides', import.meta.url)).map((f) => f.replace(/\.md$/, '')).sort();
  verifier('guides publiés et guides servis : même liste', publies.join() === Object.keys(guideModule.TITRES).sort().join(), publies.join());
  verifier('une seule adresse par champ email', ['a@b.com,c@d.com', 'a@b.com;x', '<a@b.com>', 'a b@c.fr'].every((e) => !brevoLib.emailValide(e)) && ['claire@example.com', "o'brien@example.ie", 'élodie@exemple.fr'].every((e) => brevoLib.emailValide(e)));
  verifier('SMS non vérifié : de 8 h à 21 h, heure de Paris', !brevoLib.enJournee(new Date('2026-12-29T02:00:00Z')) && brevoLib.enJournee(new Date('2026-12-29T07:30:00Z')) && !brevoLib.enJournee(new Date('2026-12-29T20:30:00Z')) && brevoLib.enJournee(new Date('2026-07-01T06:30:00Z')));

  /* Plafond atteint : le visiteur l'apprend, et reçoit le lien du document. */
  neuf(); envoisBrevo.length = 0;
  for (let i = 0; i < 12; i++) await traverser('/api/acquereur-prioritaire', await module('acquereur-prioritaire'), { corps: { ...envois['acquereur-prioritaire'], email: `victime${i}@example.com` }, jeton: 'valable' });
  const confirmations = versDehors().length;
  const plein = {};
  for (const nom of ['guide', 'fiche-bien', 'acquereur-prioritaire', 'lettre']) {
    const rep = await traverser(`/api/${nom}`, await module(nom), { corps: envois[nom], jeton: 'valable' });
    plein[nom] = `${rep.status} ${(await rep.json()).message}`;
  }
  verifier('confirmations Brevo comptées dans le plafond de dix emails par heure', confirmations === 10 && versDehors().length === 10, `${confirmations} pour 12 demandes`);
  verifier('plafond atteint : jamais « envoyé », et le lien du document', /^503 .*guides\/bien-vendre-paris-2026\.pdf/.test(plein.guide) && /^503 .*fiches\/t-2640\.pdf/.test(plein['fiche-bien']) && plein['acquereur-prioritaire'].startsWith('503') && /^(?:429|500)/.test(plein.lettre), JSON.stringify(plein));

  /* Quota d'emails Brevo épuisé : les demandes sans SMS d'habitude en envoient un, un CV ou un avis perdus s'annoncent. */
  {
    const fetchPlein = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => (String(url).endsWith('/smtp/email') ? new Response('{"code":"not_enough_credits"}', { status: 402 }) : fetchPlein(url, options));
    neuf(); envoisBrevo.length = 0;
    const statuts = {};
    for (const nom of ['contact', 'visite', 'recommandation', 'candidature', 'temoignage']) statuts[nom] = (await traverser(`/api/${nom}`, await module(nom), { corps: envois[nom], jeton: 'valable' })).status;
    globalThis.fetch = fetchPlein;
    verifier('quota d’emails épuisé : contact, visite et recommandation arrivent par SMS', smsPartis().length === 3 && smsPartis().every((a) => /0601020304/.test(a.corps.content)), smsPartis()[0]?.corps.content);
    verifier('quota d’emails épuisé : candidat et témoin l’apprennent', statuts.candidature === 503 && statuts.temoignage === 503, JSON.stringify(statuts));
  }

  /* ---------------------------------------------------------------- WinWin */
  const ww = (chemin, options = {}) => traverser(`/api/winwin/${chemin}`, winwinApi.onRequest, { hote: 'winwin.trudaines.com', params: { chemin: chemin.split('/') }, ...options });
  const session = (r) => (/ww=([a-f0-9]{64})/.exec(r.headers.get('Set-Cookie') || '') || [])[1] || '';
  const avecSession = (jeton) => ({ entetes: { Cookie: `ww=${jeton}` } });
  const membre = { prenom: 'Paul', nom: 'Petit', telephone: '0601020304', email: 'inconnue@example.com', metier: 'Courtier', cgu: true, duree: 9000 };
  const proche = { type: 'vente', contact_prenom: 'Jeanne', contact_nom: 'Durand', contact_telephone: '0611223344', accord: true };
  const jetonRecu = () => (/#\/jeton\/([a-f0-9]{64})/.exec(versDehors().at(-1)?.corps.htmlContent || '') || [])[1] || '';

  neuf(); envoisBrevo.length = 0;
  const douteux = await ww('inscription', { corps: membre });
  const jetonDouteux = session(douteux);
  await ww('connexion', { corps: { email: membre.email } });
  const recoDouteuse = await ww('recos', { corps: proche, ...avecSession(jetonDouteux) });
  verifier('WinWin sans jeton : espace ouvert, agence prévenue, aucun email à l’adresse saisie, même en deux temps',
    douteux.status === 200 && jetonDouteux && recoDouteuse.status === 200 && versDehors().length === 0 && versAgence().length === 2 && /Contrôle anti-robot/.test(versAgence()[0].corps.htmlContent), `${versAgence().length} alertes, ${versDehors().length} email dehors`);
  const expressDouteux = await ww('express', { corps: { ...membre, ...proche, email: 'autre@example.com' } });
  verifier('WinWin express sans jeton : recommandation reçue, aucun email dehors', expressDouteux.status === 200 && versDehors().length === 0);
  verifier('WinWin : jeton forgé refusé', (await ww('inscription', { corps: { ...membre, email: 'x@example.com' }, jeton: 'forge' })).status === 403);
  verifier('WinWin : adresse technique refusée', (await ww('inscription', { corps: membre, jeton: 'valable', hote: 'trudaines-dpe.pages.dev' })).status === 403);

  neuf(); envoisBrevo.length = 0;
  const vrai = await ww('inscription', { corps: membre, jeton: 'valable' });
  verifier('WinWin avec jeton : bienvenue envoyée, alerte non signalée', vrai.status === 200 && versDehors().length === 1 && versAgence().length === 1 && !/Contrôle anti-robot/.test(versAgence()[0].corps.htmlContent));

  /* Compte ouvert par un tiers avec l'adresse d'un notaire : le premier lien ouvert par le notaire ferme la session du tiers. */
  const tiers = session(vrai);
  const avantLien = await ww('espace', { methode: 'GET', ...avecSession(tiers) });
  await ww('connexion', { corps: { email: membre.email }, jeton: 'valable' });
  const titulaire = session(await ww('jeton', { corps: { jeton: jetonRecu() } }));
  const apresLien = await ww('espace', { methode: 'GET', ...avecSession(tiers) });
  const duTitulaire = await ww('espace', { methode: 'GET', ...avecSession(titulaire) });
  verifier('WinWin : compte ouvert avec l’adresse d’un autre, la session du tiers tombe au premier lien', avantLien.status === 200 && titulaire && apresLien.status === 401 && duTitulaire.status === 200, `${avantLien.status} puis ${apresLien.status}`);
  await ww('connexion', { corps: { email: membre.email }, jeton: 'valable' });
  await ww('jeton', { corps: { jeton: jetonRecu() } });
  verifier('WinWin : un second lien n’éteint plus les appareils du titulaire', (await ww('espace', { methode: 'GET', ...avecSession(titulaire) })).status === 200);

  envoisBrevo.length = 0;
  for (let i = 0; i < 15; i++) await ww('connexion', { corps: { email: membre.email } });
  const subis = versDehors().length;
  await ww('connexion', { corps: { email: membre.email }, jeton: 'valable' });
  verifier('WinWin : 15 demandes de lien au nom d’un membre, deux emails au plus, et il reçoit encore les siens', subis === 2 && versDehors().length === 3, `${subis} subis, puis ${versDehors().length - subis} pour lui`);
  verifier('WinWin : adresse web dans un nom refusée', (await ww('inscription', { corps: { ...membre, prenom: 'gagnez.com', email: 'y@example.com' }, jeton: 'valable' })).status === 400
    && (await ww('express', { corps: { ...membre, ...proche, contact_prenom: 'gagnez.com', email: 'z@example.com' }, jeton: 'valable' })).status === 400);

  /* Compte sans aucune preuve : ses recommandations comptent dans la réserve du site. */
  neuf(); envoisBrevo.length = 0;
  const robot = session(await ww('inscription', { corps: { ...membre, email: 'robot@example.com' } }));
  let passees = 0;
  for (let i = 0; i < 20; i++) if ((await ww('recos', { corps: proche, ...avecSession(robot) })).status === 200) passees++;
  verifier('WinWin : compte sans preuve, 20 recommandations tentées, la réserve de 3 par heure s’applique', passees === 2 && versDehors().length === 0 && smsPartis().length <= 4, `${passees} passées après l'inscription`);

  /* Une seule preuve d'humain, l'adresse d'une victime : un email de bienvenue, puis plus rien. */
  neuf(); envoisBrevo.length = 0;
  const abus = session(await ww('inscription', { corps: membre, jeton: 'valable' }));
  let recues = 0;
  for (let i = 0; i < 12; i++) if ((await ww('recos', { corps: { ...proche, contact_prenom: 'Votre compte est bloqué', contact_nom: '' }, ...avecSession(abus) })).status === 200) recues++;
  for (let i = 0; i < 6; i++) await ww('connexion', { corps: { email: membre.email } });
  verifier('WinWin : un compte ouvert au nom d’une victime ne lui envoie qu’un email', versDehors().length === 1 && recues === 5 && !/bloqué/.test(versDehors()[0].corps.htmlContent) && !/Contrôle anti-robot/.test(versAgence()[1].corps.htmlContent), `${versDehors().length} email, ${recues} recommandations`);
  envoisBrevo.length = 0;
  await ww('express', { corps: { ...membre, ...proche, email: 'autre2@example.com', contact_prenom: 'Votre compte est bloqué' }, jeton: 'valable' });
  verifier('WinWin : phrase glissée à la place d’un prénom, jamais reprise vers l’extérieur', versDehors().length === 2 && !versDehors().some((a) => /bloqué/.test(a.corps.subject + a.corps.htmlContent)) && versDehors().some((a) => /votre contact/.test(a.corps.subject)), versDehors()[0]?.corps.subject);

  /* Compte ouvert d'avance au nom d'un notaire, qui recommande ensuite quelqu'un sans passer par un lien. */
  neuf(); envoisBrevo.length = 0;
  const pirate = session(await ww('inscription', { corps: { ...membre, email: 'notaire@example.com' }, jeton: 'valable' }));
  await ww('express', { corps: { ...membre, prenom: 'Anne', email: 'notaire@example.com', ...proche }, jeton: 'valable' });
  verifier('WinWin : qui a ouvert le compte d’un notaire ne lit pas ses contacts', (await ww('espace', { methode: 'GET', ...avecSession(pirate) })).status === 401);

  /* Membre d'avant la règle : une recommandation à son nom, sans preuve, ne le déconnecte pas. */
  neuf();
  await ww('moi', { methode: 'GET' });
  d1.sqlite.prepare("INSERT INTO users (id, email, prenom, nom, code, cree_le) VALUES ('ancien', 'ancien@example.com', 'Anne', 'Durand', 'ANCIEN1', '2026-12-10T09:00:00.000Z')").run();
  const jetonAncien = 'c'.repeat(64);
  d1.sqlite.prepare("INSERT INTO sessions (jeton, user_id, expire_le) VALUES (?, 'ancien', ?)").run([...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(jetonAncien)))].map((o) => o.toString(16).padStart(2, '0')).join(''), Date.now() + 86400000);
  await ww('express', { corps: { ...membre, ...proche, email: 'ancien@example.com' } });
  verifier('WinWin : un membre connu reste connecté', (await ww('espace', { methode: 'GET', ...avecSession(jetonAncien) })).status === 200);

  /* Parrain : prévenu si son adresse est prouvée, et jamais avec une phrase à la place d'un prénom. */
  envoisBrevo.length = 0;
  await ww('inscription', { corps: { ...membre, prenom: 'Votre compte est bloqué', nom: 'rappelez', email: 'f1@example.com', parrain: 'ANCIEN1' }, jeton: 'valable' });
  const mot = versDehors().find((a) => a.corps.to[0].email === 'ancien@example.com');
  const code = (await (await ww('inscription', { corps: { ...membre, email: 'victime@example.com' }, jeton: 'valable' })).json()).user.code;
  envoisBrevo.length = 0;
  await ww('inscription', { corps: { ...membre, email: 'f2@example.com', parrain: code }, jeton: 'valable' });
  verifier('WinWin : mot au parrain sans texte libre, et seulement à une adresse prouvée', /^Une personne vient de rejoindre/.test(mot?.corps.subject || '') && !/bloqué|rappelez/.test(mot.corps.htmlContent) && !versDehors().some((a) => a.corps.to[0].email === 'victime@example.com'), mot?.corps.subject);

  /* Le bouton de bienvenue ouvre l'espace et prouve l'adresse. */
  neuf(); envoisBrevo.length = 0;
  await ww('inscription', { corps: membre, jeton: 'valable' });
  const parBienvenue = session(await ww('jeton', { corps: { jeton: jetonRecu() } }));
  envoisBrevo.length = 0;
  await ww('recos', { corps: proche, ...avecSession(parBienvenue) });
  verifier('WinWin : le bouton de bienvenue confirme l’adresse, les accusés de réception partent', Boolean(parBienvenue) && versDehors().length === 1 && /Jeanne/.test(versDehors()[0].corps.subject), versDehors()[0]?.corps.subject);

  neuf(); envoisBrevo.length = 0;
  for (let i = 0; i < 12; i++) await ww('connexion', { corps: { email: 'samy.santamarina@trudaines.com' } });
  for (let i = 0; i < 8; i++) await ww('connexion', { corps: { email: 'samy.santamarina@trudaines.com' }, jeton: 'valable' });
  verifier('WinWin : 12 demandes sans preuve puis 8 avec, l’agence reçoit ses 8 liens', versAgence().length === 8, `${versAgence().length} liens`);
  neuf(); envoisBrevo.length = 0;
  await ww('connexion', { corps: { email: 'samy.santamarina@trudaines.com' }, jeton: 'valable' });
  const lienAgence = (/#\/jeton\/([a-f0-9]{64})/.exec(versAgence()[0]?.corps.htmlContent || '') || [])[1];
  const entree = await ww('jeton', { corps: { jeton: lienAgence } });
  const duree = Number(/Max-Age=(\d+)/.exec(entree.headers.get('Set-Cookie') || '')?.[1]);
  const agence = session(entree);
  const tableauOk = await ww('admin/tableau', { methode: 'GET', ...avecSession(agence) });
  d1.sqlite.prepare('UPDATE sessions SET expire_le = ?').run(Date.now() + 300 * 86400000);
  const ancienne = await ww('admin/tableau', { methode: 'GET', ...avecSession(agence) });
  verifier('WinWin, espace agence : session de trente jours, les anciennes sessions d’un an ne valent plus', duree === 30 * 86400 && tableauOk.status === 200 && ancienne.status === 401, `${duree / 86400} jours · ${tableauOk.status} · ${ancienne.status}`);

  /* Relevé : les envois bloqués sont comptés, sans aucune donnée personnelle. */
  neuf(); envoisBrevo.length = 0;
  for (let i = 0; i < 3; i++) await traverser('/api/lettre', await module('lettre'), { corps: envois.lettre });
  await traverser('/api/contact', await module('contact'), { corps: { ...envois.contact, message: 'voir https://exemple.test' }, jeton: 'valable' });
  const comptes = Object.fromEntries(await gardeLib.blocagesRecents(environnement));
  verifier('relevé : robots bloqués comptés par motif', comptes['Envoi sans preuve d’humain'] === 3 && comptes['Lien glissé dans un formulaire'] === 1 && !JSON.stringify(d1.sqlite.prepare('SELECT * FROM compteurs').all()).includes('@'), JSON.stringify(comptes));

  /* Chambres et salles de bain facultatives ; origine du rappel dite à l'agence, jamais recopiée du formulaire. */
  {
    neuf(); envoisBrevo.length = 0;
    const { chambres, sallesDeBain, ...sansChambres } = envois.estimation;
    const r = await traverser('/api/estimation', await module('estimation'), { corps: sansChambres, jeton: 'valable' });
    verifier('estimation sans chambres ni salles de bain : acceptée', r.status === 200 && versAgence().length === 1 && !/Chambres|Salles de bain/.test(versAgence()[0].corps.htmlContent), `statut ${r.status}`);
    const parcours = [];
    for (const valeur of ['estimation', '', 'texte inventé']) {
      neuf(); envoisBrevo.length = 0;
      await traverser('/api/rappel', await module('rappel'), { corps: { ...envois.rappel, parcours: valeur }, jeton: 'valable' });
      const html = versAgence()[0].corps.htmlContent;
      parcours.push(/A commencé une estimation en ligne/.test(html) && !/inventé/.test(html) ? 'dit' : /inventé/.test(html) ? 'recopié' : 'rien');
    }
    verifier('rappel demandé sous le champ email : l’agence le sait, sans texte libre', parcours.join() === 'dit,rien,rien', parcours.join());
  }

  /* ------------------------------------------------------------------ Contacts à vérifier ----
   *
   * Accord de Samy du 30 décembre 2026 : cinq contacts par jour, estimation et rappel réunis, dans deux cas seulement.
   * L'horloge est réglée : les heures de SMS, la limite d'une heure et le changement de jour ne dépendent pas de
   * l'heure à laquelle ces essais sont lancés.
   */
  {
    const VraieDate = Date;
    const regler = (iso) => {
      const fixe = VraieDate.parse(iso);
      globalThis.Date = class extends VraieDate { constructor(...a) { if (a.length) super(...a); else super(fixe); } static now() { return fixe; } };
    };
    const estimer = await module('estimation');
    const rappeler = await module('rappel');
    const complete = { ...envois.estimation, horodatage: '1' };
    const coordonnees = { ...complete, etape: 'contact' };
    const rappel = { ...envois.rappel, horodatage: '1' };
    const numero = (n) => `06 11 22 33 ${String(n).padStart(2, '0')}`;
    const envoyer = (corps, champs = {}, jeton = '') => traverser(corps === rappel ? '/api/rappel' : '/api/estimation', corps === rappel ? rappeler : estimer, { corps: { ...corps, ...champs }, jeton });
    const avecChamp = (corps, telephone, champs = {}) => envoyer(corps, { controle: 'Trudaines', telephone, ...champs }, 'valable');
    const lire = async (r) => `${r.status} ${(await r.clone().json()).message}`;
    const invite = (texte) => /^429 .*06 20 46 59 12/.test(texte) && !/Reçu|reçue|enregistrée/.test(texte);
    const alertes = () => versAgence().filter((a) => a.corps.subject.startsWith('Contacts à vérifier'));
    const transmis = () => versAgence().filter((a) => !alertes().includes(a));
    // Les deux tables n'existent qu'après une première écriture.
    const table = (nom, filtre = '1') => (d1.sqlite.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(nom) ? d1.sqlite.prepare(`SELECT * FROM ${nom} WHERE ${filtre}`).all() : []);
    const places = () => table('compteurs', "cle LIKE 'a-verifier:%'");
    const demandes = () => table('demandes');
    const depart = (iso = '2027-01-12T10:00:00Z', supplement) => { regler(iso); neuf(supplement); envoisBrevo.length = 0; };

    /* Cas du champ caché : l'agence seule, avec une mention. */
    for (const [nom, corps] of [['estimation', complete], ['coordonnées', coordonnees], ['rappel', rappel]]) {
      depart();
      const r = await avecChamp(corps, numero(1));
      const fiches = envoisBrevo.filter((a) => a.url.endsWith('/contacts'));
      verifier(`${nom} : champ caché rempli chez un visiteur vérifié, transmis à l'agence seule avec une mention`,
        r.status === 200 && transmis().length === 1 && transmis()[0].corps.subject.startsWith('À VÉRIFIER · ') && /champ caché du formulaire était rempli/.test(transmis()[0].corps.htmlContent)
          && versDehors().length === 0 && enListe().length === 0 && fiches.every((c) => c.corps.updateEnabled === false && !('OPT_IN' in c.corps.attributes))
          && smsPartis().length === 1 && smsPartis()[0].corps.content.startsWith('A verifier. ') && places().length === 1, `${r.status} · ${smsPartis()[0]?.corps.content}`);

      depart();
      const ecartes = [];
      for (const champs of [{ prenom: 'CharlestotNZ' }, { prenom: 'Вам', nom: 'перевод' }, { prenom: 'PRESTALGO', nom: 'PRESTALGO' }, { duree: '300' }]) ecartes.push(await lire(await avecChamp(corps, numero(1), champs)));
      const lien = await avecChamp(corps, numero(1), { nom: 'voir www.exemple.test' });
      verifier(`${nom} : champ caché rempli, les contrôles d'un envoi non vérifié s'appliquent, sans prendre de place`,
        ecartes.every(invite) && lien.status === 400 && envoisBrevo.length === 0 && places().length === 0, [...ecartes.map((e) => e.slice(0, 3)), lien.status].join());

      const refuses = [];
      for (const jeton of ['', 'perime', 'forge']) {
        depart();
        refuses.push(`${(await envoyer(corps, { controle: 'robot' }, jeton)).status}/${envoisBrevo.length}`);
      }
      verifier(`${nom} : champ caché rempli sans preuve d'humain, toujours refusé`, refuses.join() === '403/0,403/0,403/0', refuses.join());
    }

    /* Une fiche incomplète ne prend pas de place. */
    depart();
    const incomplets = [(await avecChamp(complete, '06 12 34')).status, (await avecChamp(coordonnees, '')).status, (await avecChamp(rappel, '12')).status, (await avecChamp(complete, numero(1), { email: 'claire@' })).status];
    verifier('contacts à vérifier : une demande incomplète ne prend pas de place', incomplets.every((s) => s === 400) && places().length === 0, incomplets.join());

    /* Le même numéro, écrit de plusieurs façons, sur les deux formulaires : un contact. */
    depart();
    const ecritures = [(await avecChamp(coordonnees, '06 11 22 33 01')).status, (await avecChamp(complete, '+33 6 11 22 33 01')).status, (await avecChamp(rappel, '+33 (0)6.11.22.33.01')).status, (await avecChamp(rappel, '0033611223301')).status];
    verifier('contacts à vérifier : le même numéro écrit de quatre façons compte une fois', ecritures.every((s) => s === 200) && places().length === 1 && transmis().length === 4, `${places().length} place`);
    const cinquieme = await lire(await avecChamp(rappel, '06 11 22 33 01'));
    verifier('contacts à vérifier : quatre envois au plus pour un même numéro, sans alerte', invite(cinquieme) && transmis().length === 4 && alertes().length === 0, cinquieme.slice(0, 3));

    /* Cinq contacts par jour, estimation et rappel réunis. */
    depart();
    const cinq = [];
    for (let i = 1; i <= 5; i++) cinq.push((await avecChamp(i % 2 ? coordonnees : rappel, numero(i))).status);
    const sixieme = await lire(await avecChamp(rappel, numero(6)));
    const septieme = await lire(await avecChamp(complete, numero(7)));
    const suiteConnue = await avecChamp(complete, '+33 6 11 22 33 01');
    verifier('contacts à vérifier : cinq par jour en tout, le sixième est invité à appeler', cinq.join() === '200,200,200,200,200' && invite(sixieme) && invite(septieme) && places().length === 5 && !demandes().some((d) => /11223306|11223307/.test(d.telephone)), sixieme);
    verifier('contacts à vérifier : un contact déjà compté termine sa demande', suiteConnue.status === 200 && transmis().length === 6);
    const alerte = JSON.stringify(alertes()[0]?.corps || '');
    verifier('contacts à vérifier : une seule alerte à Samy, sans donnée personnelle',
      alertes().length === 1 && alertes()[0].corps.to[0].email === env.NOTIFICATION_EMAIL && versDehors().length === 0 && !/Claire|Martin|0?6 ?11 ?22|inconnue@|Trudaine,/.test(alerte), alertes()[0]?.corps.subject);
    const compteurs = JSON.stringify(table('compteurs'));
    verifier('contacts à vérifier : ni numéro, ni nom, ni email dans les compteurs', !/6112233|11 22 33|Claire|Martin|@/.test(compteurs) && Object.fromEntries(await gardeLib.blocagesRecents(environnement))['Plafond des envois non vérifiés atteint'] === 2);

    /* Un visiteur vérifié et normal n'est jamais plafonné, même quand les cinq places sont prises. */
    const normaux = [];
    for (let i = 20; i < 32; i++) normaux.push((await envoyer(i % 2 ? complete : rappel, { telephone: numero(i) }, 'valable')).status);
    verifier('visiteurs vérifiés : douze demandes de plus le même jour, toutes transmises', normaux.every((s) => s === 200) && transmis().length === 18 && places().length === 5, `${transmis().length - 6} transmises`);

    regler('2027-01-12T11:59:00Z');
    await avecChamp(rappel, numero(8));
    const memeTranche = alertes().length;
    regler('2027-01-12T18:01:00Z');
    for (const n of [8, 9]) await avecChamp(rappel, numero(n));
    verifier('contacts à vérifier : une alerte au plus par tranche de six heures', memeTranche === 1 && alertes().length === 2, `${memeTranche} puis ${alertes().length}`);
    regler('2027-01-13T10:00:00Z');
    verifier('contacts à vérifier : les places reviennent le lendemain', (await avecChamp(rappel, numero(6))).status === 200);

    /* Vingt envois au même instant. */
    depart();
    const rafale = await Promise.all(Array.from({ length: 20 }, (_, i) => avecChamp(i % 2 ? complete : rappel, numero(i))));
    const recus = await Promise.all(rafale.map(lire));
    verifier('vingt contacts au même instant : cinq transmis, quinze invités à appeler, une alerte',
      recus.filter((r) => r.startsWith('200')).length === 5 && recus.filter(invite).length === 15 && transmis().length === 5 && places().length === 5 && alertes().length === 1, `${transmis().length} transmis, ${alertes().length} alerte`);
    depart();
    const doubles = await Promise.all(Array.from({ length: 20 }, () => avecChamp(rappel, numero(1))));
    verifier('vingt envois du même numéro au même instant : une place, quatre transmis', places().length === 1 && doubles.filter((r) => r.status === 200).length === 4 && transmis().length === 4 && alertes().length === 0);

    /* Base muette : le nombre ne peut plus être garanti, la porte reste fermée. Un visiteur vérifié passe comme avant. */
    const panne = { prepare: () => { throw new Error('D1 indisponible'); }, batch: async () => { throw new Error('D1 indisponible'); } };
    for (const [nom, base] of [['absente', undefined], ['en panne', panne]]) {
      depart('2027-01-12T10:00:00Z', { WINWIN_DB: base });
      const ferme = await lire(await avecChamp(complete, numero(1)));
      const rien = envoisBrevo.length;
      const normal = await envoyer(complete, { telephone: numero(2) }, 'valable');
      verifier(`base ${nom} : contact à vérifier invité à appeler, visiteur vérifié transmis`, invite(ferme) && rien === 0 && normal.status === 200 && transmis().length === 1 && versDehors().length === 1, `${ferme.slice(0, 3)} · ${normal.status}`);
    }

    /* Contrôle bloqué, réserve des vendeurs pleine entre les coordonnées et la demande complète. */
    depart();
    const premiers = [];
    for (let i = 1; i <= 5; i++) premiers.push((await envoyer(coordonnees, { telephone: numero(i) })).status);
    const nouveau = await envoyer(coordonnees, { telephone: numero(6) });
    const renvoi = await envoyer(coordonnees, { telephone: numero(1) });
    const inconnu = await envoyer(complete, { telephone: numero(6) });
    const parRappel = await envoyer(rappel, { telephone: numero(1) });
    const pieges = [(await envoyer(complete, { telephone: numero(1), controle: 'x' })).status, (await envoyer(complete, { telephone: numero(1) }, 'forge')).status, (await envoyer(complete, { telephone: numero(1), prenom: 'CharlestotNZ' })).status];
    verifier('réserve des vendeurs pleine : inconnu, coordonnées renvoyées, rappel, champ caché, jeton forgé et prénom de robot restent refusés',
      premiers.join() === '200,200,200,200,200' && [nouveau, renvoi, inconnu, parRappel].every((r) => r.status === 403) && pieges.join() === '403,403,403' && transmis().length === 5 && places().length === 0, pieges.join());
    envoisBrevo.length = 0;
    const suites = [];
    for (let i = 1; i <= 4; i++) suites.push((await envoyer(complete, { telephone: `+33 6 11 22 33 0${i}` })).status);
    verifier('réserve des vendeurs pleine : la demande complète d’un vendeur déjà connu arrive à l’agence seule, avec une mention',
      suites.join() === '200,200,200,200' && transmis().length === 4 && transmis().every((a) => a.corps.subject.startsWith('À VÉRIFIER · ') && /coordonnées avaient été acceptées dans l’heure/.test(a.corps.htmlContent))
        && smsPartis().every((s) => s.corps.content.startsWith('A verifier. ')) && versDehors().length === 0 && enListe().length === 0 && places().length === 4 && demandes().filter((d) => d.etape === 'complete').length === 4, suites.join());
    const rejouee = await envoyer(complete, { telephone: numero(1) });
    verifier('réserve des vendeurs pleine : la même demande complète ne se rejoue pas', rejouee.status === 403 && transmis().length === 4, String(rejouee.status));
    const melange = [(await avecChamp(rappel, numero(30))).status, await lire(await avecChamp(rappel, numero(31))), await lire(await envoyer(complete, { telephone: numero(5) }))];
    verifier('les deux cas partagent les cinq places du jour', melange[0] === 200 && invite(melange[1]) && invite(melange[2]) && places().length === 5 && alertes().length === 1, melange.map((m) => String(m).slice(0, 3)).join());

    depart();
    await envoyer(coordonnees, { telephone: numero(1) });
    regler('2027-01-12T11:02:00Z');
    for (let i = 2; i <= 6; i++) await envoyer(coordonnees, { telephone: numero(i) });
    const tardif = await envoyer(complete, { telephone: numero(1) });
    verifier('réserve des vendeurs pleine : des coordonnées de plus d’une heure ne suffisent plus', tardif.status === 403 && places().length === 0, String(tardif.status));

    /* Les réserves d'avant n'ont pas bougé. */
    const parHeure = {};
    for (const reserve of ['vendeurs', 'autres']) {
      depart();
      parHeure[reserve] = [];
      for (const heure of [10, 11, 12, 13, 14]) {
        regler(`2027-01-12T${heure}:00:00Z`);
        let admis = 0;
        for (let i = 0; i < 8; i++) if (await gardeLib.sansPreuveAdmis(environnement, reserve)) admis++;
        parHeure[reserve].push(admis);
      }
    }
    verifier('réserves inchangées : vendeurs 5 par heure et 15 par jour, autres 3 et 10', parHeure.vendeurs.join() === '5,5,5,0,0' && parHeure.autres.join() === '3,3,3,1,0', JSON.stringify(parHeure));

    /* Brevo refuse l'email et le SMS : le visiteur est invité à appeler. Une seule des deux voies suffit. */
    const fetchPlein = globalThis.fetch;
    const enPanne = (motif, reponse) => { globalThis.fetch = async (url, options = {}) => (motif.test(String(url)) ? reponse() : fetchPlein(url, options)); };
    const refusBrevo = () => new Response('panne', { status: 500 });
    const injoignable = () => { throw new TypeError('fetch failed'); };
    const bilan = {};
    for (const [nom, motif, reponse] of [
      ['refus', /\/(?:smtp\/email|transactionalSMS\/send)$/, refusBrevo], ['injoignable', /api\.brevo\.com/, injoignable],
      ['email seul', /\/smtp\/email$/, refusBrevo], ['email injoignable', /\/smtp\/email$/, injoignable], ['sms seul', /\/transactionalSMS\/send$/, refusBrevo],
    ]) {
      bilan[nom] = [];
      for (const corps of [coordonnees, complete, rappel]) {
        depart();
        enPanne(motif, reponse);
        const lu = await lire(await envoyer(corps, { telephone: numero(1) }, 'valable'));
        bilan[nom].push(/^503 .*06 20 46 59 12/.test(lu) && !/enregistrée|Reçu|reçue/.test(lu) ? 'appeler' : lu.slice(0, 3));
      }
    }
    globalThis.fetch = fetchPlein;
    verifier('Brevo en panne, email et SMS : le visiteur est invité à appeler', bilan.refus.join() === 'appeler,appeler,appeler' && bilan.injoignable.join() === 'appeler,appeler,appeler', JSON.stringify(bilan));
    verifier('Brevo en panne à moitié : la demande arrive par l’autre voie', ['email seul', 'email injoignable', 'sms seul'].every((n) => bilan[n].join() === '200,200,200'));

    /* Le visiteur réessaie : la table garde une ligne par demande. */
    const lignesApres = [];
    for (const suite of [[coordonnees, complete, complete, complete], [complete, complete], [rappel, rappel, rappel]]) {
      depart();
      enPanne(/api\.brevo\.com/, injoignable);
      for (const corps of suite.slice(0, -1)) await envoyer(corps, { telephone: numero(1) }, 'valable');
      globalThis.fetch = fetchPlein;
      const dernier = await envoyer(suite.at(-1), { telephone: '+33 6 11 22 33 01' }, 'valable');
      lignesApres.push(`${dernier.status}/${demandes().length}/${demandes()[0].etape}`);
    }
    verifier('Brevo en panne puis nouvel essai : aucune ligne en double', lignesApres.every((l) => l === '200/1/complete'), lignesApres.join(' '));
    d1.sqlite.prepare("UPDATE demandes SET appele_le = '2027-01-12T10:05:00.000Z', statut = 'appele'").run();
    await envoyer(rappel, { telephone: numero(1) }, 'valable');
    await envoyer(complete, { telephone: numero(1) }, 'valable');
    await envoyer(complete, { telephone: numero(1), adresse: '3 rue Rodier, 75009 Paris' }, 'valable');
    verifier('rappel redemandé après l’appel, ou second bien : une nouvelle ligne', demandes().length === 4 && demandes().filter((d) => d.statut === 'nouvelle').length === 3, `${demandes().length} lignes`);

    /* Une demande complète par coordonnées acceptées, même si vingt arrivent ensemble : les SMS des vendeurs vérifiés restent. */
    depart();
    for (let i = 1; i <= 5; i++) await envoyer(coordonnees, { telephone: numero(i) });
    const ensemble = await Promise.all(Array.from({ length: 20 }, (_, i) => envoyer(complete, { telephone: numero(1 + (i % 5)) })));
    const sonneries = smsPartis().length;
    await envoyer(rappel, { telephone: numero(40) }, 'valable');
    verifier('réserve des vendeurs pleine : vingt demandes complètes au même instant, une par vendeur connu, et le SMS du vendeur vérifié suivant part',
      ensemble.filter((r) => r.status === 200).length === 5 && transmis().length === 11 && sonneries === 10 && smsPartis().length === 11, `${sonneries} SMS, puis ${smsPartis().length}`);

    /* Le jour est celui de Paris : ni à minuit UTC, ni à l'heure d'été, les places ne reviennent avant l'heure. */
    const jours = [];
    for (const [avant, apres, lendemain] of [['2027-01-12T23:10:00Z', '2027-01-13T22:50:00Z', '2027-01-13T23:10:00Z'], ['2027-07-12T22:10:00Z', '2027-07-13T21:50:00Z', '2027-07-13T22:10:00Z']]) {
      depart(avant);
      for (let i = 1; i <= 5; i++) await avecChamp(rappel, numero(i));
      regler(apres);
      jours.push((await avecChamp(rappel, numero(6))).status);
      regler(lendemain);
      jours.push((await avecChamp(rappel, numero(6))).status);
    }
    verifier('contacts à vérifier : cinq par jour de Paris, hiver comme été', jours.join() === '429,200,429,200', jours.join());

    /* Noter un appel ne rajeunit pas les coordonnées ; les redonner, si. */
    depart('2027-01-12T09:00:00Z');
    await envoyer(coordonnees, { telephone: numero(1) });
    regler('2027-01-12T14:00:00Z');
    for (let i = 2; i <= 5; i++) await envoyer(coordonnees, { telephone: numero(i) });
    const lienAppel = new URL(await (await import(new URL('../functions/_lib/demandes.js', import.meta.url).href)).lienDemande(environnement, demandes().find((d) => d.telephone.endsWith('01')).id));
    const note = await traverser(lienAppel.pathname + lienAppel.search, demandesApi.onRequest, { corps: { statut: 'message' }, params: { chemin: [lienAppel.pathname.split('/').at(-1)] } });
    await envoyer(coordonnees, { telephone: numero(6) });
    const apresAppel = await envoyer(complete, { telephone: numero(1) });
    regler('2027-01-12T15:05:00Z');
    for (const n of [1, 7, 8, 9, 10]) await envoyer(coordonnees, { telephone: numero(n) });
    const redonnees = await envoyer(complete, { telephone: numero(1) });
    verifier('réserve des vendeurs pleine : noter l’appel ne rajeunit pas des coordonnées de cinq heures, les redonner si',
      note.status === 303 && demandes().find((d) => d.telephone.endsWith('01')).statut === 'message' && apresAppel.status === 403 && redonnees.status === 200, `${apresAppel.status} puis ${redonnees.status}`);

    /* Un numéro que personne ne peut composer ne prend pas de place, et le visiteur peut le corriger. */
    depart();
    const impossibles = [];
    for (const faux of ['000000000', '0000000000', '111111111', '87868869324', '06 11 22 33 4', '06 12 34 56 78']) {
      for (const corps of [rappel, coordonnees]) impossibles.push(await lire(await avecChamp(corps, faux)));
    }
    const corrige = await avecChamp(coordonnees, '06 11 22 33 44');
    verifier('contacts à vérifier : un numéro impossible à composer ne prend pas de place, corrigé il passe',
      impossibles.every((i) => /^400 .*numéro de téléphone semble incomplet.*06 20 46 59 12/.test(i)) && corrige.status === 200 && places().length === 1 && transmis().length === 1, `${impossibles.length} refusés`);

    /* Le numéro d'un vendeur vérifié, envoyé par quelqu'un d'autre sans preuve : sa ligne reste intacte. */
    for (const [nom, corps] of [['rappel', rappel], ['estimation', complete]]) {
      depart();
      await envoyer(corps, { prenom: 'Odile', email: 'odile@example.com', telephone: numero(1) }, 'valable');
      await envoyer(corps, { prenom: 'Autre', email: 'autre@example.com', telephone: numero(1) });
      const gardee = demandes().find((d) => d.prenom === 'Odile');
      verifier(`${nom} : la ligne d'un vendeur vérifié n'est pas réécrite par un envoi au même numéro sous un autre prénom`, demandes().length === 2 && gardee?.email === 'odile@example.com', `${demandes().length} lignes`);
    }

    /* Second bien du même vendeur dans la journée : ses nouvelles coordonnées attendent leur demande complète. */
    depart('2027-01-12T09:00:00Z');
    await envoyer(coordonnees, { telephone: numero(1) });
    await envoyer(complete, { telephone: numero(1) });
    regler('2027-01-12T14:00:00Z');
    const autreBien = { telephone: numero(1), adresse: '3 rue Rodier, 75009 Paris' };
    await envoyer(coordonnees, autreBien);
    for (let i = 2; i <= 5; i++) await envoyer(coordonnees, { telephone: numero(i) });
    const second = [(await envoyer(complete, autreBien)).status, (await envoyer(complete, autreBien)).status];
    const sesLignes = demandes().filter((d) => d.telephone.endsWith('01'));
    verifier('réserve des vendeurs pleine : la demande complète d’un second bien arrive, une fois', second.join() === '200,403' && places().length === 1 && sesLignes.length === 2 && sesLignes.every((d) => d.etape === 'complete'), second.join());

    /* Contrôle bloqué et Brevo en panne un instant : le nouvel essai passe, une fois, sans ligne en double ni heure prolongée. */
    for (const [nom, dejaPleine] of [['pleine avant', true], ['pleine après', false]]) {
      depart();
      await envoyer(coordonnees, { telephone: numero(1) });
      const remplir = async () => { for (let i = 2; i <= 5; i++) await envoyer(coordonnees, { telephone: numero(i) }); };
      if (dejaPleine) await remplir();
      enPanne(/api\.brevo\.com/, injoignable);
      regler('2027-01-12T10:50:00Z');
      const essais = [await lire(await envoyer(complete, { telephone: numero(1) }))];
      globalThis.fetch = fetchPlein;
      if (!dejaPleine) await remplir();
      envoisBrevo.length = 0;
      const memoire = demandes().find((d) => d.telephone.endsWith('01'));
      for (let i = 0; i < 2; i++) essais.push(await lire(await envoyer(complete, { telephone: numero(1) })));
      verifier(`contrôle bloqué, Brevo en panne puis rétabli, réserve ${nom} : le nouvel essai arrive une fois, à vérifier`,
        /^503 .*06 20 46 59 12/.test(essais[0]) && essais[1].startsWith('200') && essais[2].startsWith('403') && transmis().length === 1 && transmis()[0].corps.subject.startsWith('À VÉRIFIER · ') && versDehors().length === 0
          && memoire.etape === 'commencee' && memoire.maj_le === '2027-01-12T10:00:00.000Z' && demandes().filter((d) => d.telephone.endsWith('01')).length === 1, essais.map((e) => e.slice(0, 3)).join());
    }

    /* Alerte refusée par Brevo : elle repart au contact suivant, et reste unique. */
    depart();
    for (let i = 1; i <= 5; i++) await avecChamp(rappel, numero(i));
    enPanne(/\/smtp\/email$/, refusBrevo);
    await avecChamp(rappel, numero(6));
    globalThis.fetch = fetchPlein;
    const perdue = alertes().length;
    for (const n of [7, 8]) await avecChamp(rappel, numero(n));
    verifier('contacts à vérifier : une alerte que Brevo refuse repart au contact suivant, une seule fois', perdue === 0 && alertes().length === 1, `${perdue} puis ${alertes().length}`);

    /* Un visiteur vérifié dont l'envoi est écarté le sait ; rien de plus n'est transmis. L'outil de recette garde sa réponse. */
    const ecartes = [];
    for (const [nom, corps, champs] of [['estimation', complete, { prenom: 'AnneSO' }], ['estimation', coordonnees, { prenom: 'AnneSO' }], ['rappel', rappel, { prenom: 'AnneSO' }], ['contact', envois.contact, { controle: 'Trudaines' }], ['visite', envois.visite, { controle: 'Trudaines' }]]) {
      depart();
      const lu = await lire(await traverser(`/api/${nom}`, await module(nom), { corps: { ...corps, horodatage: '1', ...champs }, jeton: 'valable' }));
      ecartes.push(invite(lu) && envoisBrevo.length === 0 && places().length === 0);
    }
    depart();
    const recette = await lire(await envoyer(rappel, { societe: 'robot' }, 'valable'));
    verifier('visiteur vérifié dont l’envoi est écarté : invité à appeler, rien de transmis', ecartes.every(Boolean) && recette === '200 Reçu' && envoisBrevo.length === 0, ecartes.join());

    /* Contact et visite : même franchise quand Brevo est en panne, et une seule des deux voies suffit. */
    const autres = [];
    for (const nom of ['contact', 'visite']) {
      for (const [motif, reponse] of [[/\/(?:smtp\/email|transactionalSMS\/send)$/, refusBrevo], [/api\.brevo\.com/, injoignable], [/\/smtp\/email$/, injoignable]]) {
        depart();
        enPanne(motif, reponse);
        const lu = await lire(await traverser(`/api/${nom}`, await module(nom), { corps: { ...envois[nom], horodatage: '1' }, jeton: 'valable' }));
        globalThis.fetch = fetchPlein;
        autres.push(/^503 .*06 20 46 59 12/.test(lu) ? 'appeler' : lu.slice(0, 3));
      }
    }
    verifier('contact et visite, Brevo en panne : le visiteur est invité à appeler, sauf si le SMS est parti', autres.join() === 'appeler,appeler,200,appeler,appeler,200', autres.join());

    /* Aucun compteur ne se lit ni ne s'augmente par une simple adresse. */
    const portes = [];
    for (const nom of ['estimation', 'rappel']) portes.push(Object.keys(await import(new URL(`../functions/api/${nom}.js`, import.meta.url).href)).join());
    verifier('estimation et rappel : un envoi seulement, aucune lecture', portes.join(' ') === 'onRequestPost onRequestPost', portes.join(' '));

    globalThis.Date = VraieDate;
  }

  const signe = await traverser('/api/demandes/abcdefghjkmn?s=AAAAAAAAAAAAAAAA', demandesApi.onRequest, { corps: { statut: 'appele' }, params: { chemin: ['abcdefghjkmn'] } });
  verifier('lien signé : la garde laisse passer, la signature décide', signe.status === 403 && /Lien non valide/.test(await signe.text()));

  globalThis.fetch = fetchAvant;
  for (const [n, f] of muets) console[n] = f;
  if (cachesAvant) Object.defineProperty(globalThis, 'caches', cachesAvant); else delete globalThis.caches;
}

/* Connecteur : un envoi démesuré ou un lot sans fin est refusé, une question normale passe. */
{
  const { onRequest } = await import(new URL('../functions/mcp.js', import.meta.url).href);
  const poser = (corps) => onRequest({ request: new Request('https://www.trudaines.com/mcp', { method: 'POST', body: corps }), env: {} });
  const ping = { jsonrpc: '2.0', id: 1, method: 'ping' };
  const [normale, lot, enorme, lotCourt] = [await poser(JSON.stringify(ping)), await poser(JSON.stringify(Array(21).fill(ping))), await poser(`"${'a'.repeat(70000)}"`), await poser(JSON.stringify([ping, ping]))];
  verifier('connecteur : question normale 200, lot de 21 et envoi de 70 Ko refusés', normale.status === 200 && lotCourt.status === 200 && lot.status === 413 && enorme.status === 413, [normale, lotCourt, lot, enorme].map((r) => r.status).join());
}

/* ============================================================ Le formulaire d'estimation dans le navigateur ====
 *
 * Les scripts de la page sont joués sur un document réduit au nécessaire : balises, attributs, événements qui
 * remontent. La validation et le clavier du vrai navigateur ne sont pas simulés : à revoir sur un téléphone.
 */
{
  const vm = await import('node:vm');
  const tiret = (nom) => `data-${nom.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
  class Balise {
    constructor(nom, attributs = {}, enfants = []) {
      Object.assign(this, { tagName: nom.toUpperCase(), attributs: { ...attributs }, enfants, ecouteurs: {}, style: {}, textContent: '', value: attributs.value || '', defaultValue: attributs.value || '', hidden: 'hidden' in attributs, disabled: false });
      for (const e of enfants) e.parent = this;
      this.dataset = new Proxy({}, {
        get: (_, cle) => this.attributs[tiret(cle)], set: (_, cle, v) => { this.attributs[tiret(cle)] = String(v); return true; }, has: (_, cle) => tiret(cle) in this.attributs,
      });
      this.elements = new Proxy({}, { get: (_, cle) => this.querySelectorAll(`[name="${String(cle)}"]`)[0] });
    }
    get action() { return this.attributs.action; }
    getAttribute(nom) { return this.attributs[nom] ?? null; }
    setAttribute(nom, valeur) { this.attributs[nom] = String(valeur); }
    hasAttribute(nom) { return nom in this.attributs; }
    matches(selecteur) {
      return selecteur.split(',').some((s) => {
        const [, nom, reste] = /^\s*([a-z]*)(.*?)\s*$/.exec(s);
        return (!nom || this.tagName === nom.toUpperCase()) && [...reste.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]|\.([\w-]+)|:checked/g)].every(([tout, attribut, valeur, classe]) =>
          (tout === ':checked' ? 'checked' in this.attributs : classe ? (this.attributs.class || '').split(' ').includes(classe) : attribut in this.attributs && (valeur === undefined || this.attributs[attribut] === valeur)));
      });
    }
    querySelectorAll(selecteur) { return this.enfants.flatMap((e) => [...(e.matches(selecteur) ? [e] : []), ...e.querySelectorAll(selecteur)]); }
    querySelector(selecteur) { return this.querySelectorAll(selecteur)[0] ?? null; }
    closest(selecteur) { return this.matches(selecteur) ? this : this.parent?.closest(selecteur) ?? null; }
    addEventListener(type, f) { (this.ecouteurs[type] ||= []).push(f); }
    emettre(type, champs = {}) {
      const e = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...champs };
      for (let b = this; b; b = b.parent) for (const f of b.ecouteurs[type] || []) f(e);
      return e;
    }
    click() { this.emettre('click'); }
    blur() { this.quitte = true; }
    focus() { page.actif = this; }
    scrollIntoView() {}
    checkValidity() { return !('required' in this.attributs) || this.disabled || this.value !== ''; }
    reportValidity() { this.signale = true; return false; }
  }
  const page = { actif: null };
  const b = (nom, attributs, ...enfants) => new Balise(nom, attributs, enfants);
  const champ = (nom, attributs = {}) => b('input', { name: nom, ...attributs });
  const source = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');

  /** Le bloc d'estimation, réduit aux champs que les scripts lisent. `reseau` répond aux appels de la page. */
  function monter(adresse = '', reseau = async () => new Response(null, { status: 204 })) {
    const enLigne = b('form', { action: '/api/estimation', 'data-trudaines': '', 'data-fourchette': '', 'data-voie-formulaire': 'en-ligne' },
      b('fieldset', { 'data-etape': '' }, champ('adresse', { required: '', value: adresse }), champ('type', { type: 'radio', checked: '', value: 'Appartement', 'data-categorie': 'appartement' }), b('button', { type: 'button', 'data-suivant': '' })),
      b('fieldset', { 'data-etape': '', 'data-envoi-contact': '' }, b('p', { 'data-apercu-ventes': '', hidden: '' }), champ('prenom', { required: '' }), champ('telephone', { required: '' }), champ('email', { required: '' }),
        b('button', { type: 'button', 'data-vers-rappel': '' }), b('button', { type: 'button', 'data-precedent': '' }), b('button', { type: 'button', 'data-suivant': '' })),
      b('fieldset', { 'data-etape': '' }, champ('proprietaire', { type: 'radio', required: '' }), b('button', { type: 'submit' }), b('textarea', { name: 'message' })), b('p', { 'data-erreur': '', hidden: '' }));
    const rappel = b('form', { action: '/api/rappel', 'data-trudaines': '', 'data-voie-formulaire': 'rappel', hidden: '' },
      champ('parcours'), champ('prenom', { required: '' }), champ('telephone', { required: '' }), champ('adresse'), b('button', { type: 'submit' }));
    const onglets = ['en-ligne', 'rappel'].map((voie) => b('button', { 'data-voie': voie, 'aria-pressed': String(voie === 'en-ligne') }));
    const bloc = b('div', { 'data-choix-estimation': '' }, ...onglets, enLigne, rappel);
    const document = b('document', {}, bloc);
    const appelsPage = [];
    const mesures = [];
    const fenetre = { addEventListener() {}, location: { search: '' }, fetch: true, trudainesEvent: (nom) => mesures.push(nom) };
    const contexte = { window: fenetre, document, setTimeout: (f) => setTimeout(f, 0), clearTimeout, URLSearchParams, FormData: class { set() {} }, fetch: (url, options) => { appelsPage.push([String(url), options || {}]); return reseau(String(url)); } };
    for (const nom of ['formulaires', 'choix-estimation', 'fourchette-formulaire']) vm.runInNewContext(source(`public/js/${nom}.js`), contexte);
    document.emettre('DOMContentLoaded');
    return { enLigne, rappel, onglets, etapes: enLigne.querySelectorAll('[data-etape]'), appelsPage, mesures };
  }
  const visible = (p) => p.etapes.findIndex((e) => !e.hidden) + 1;
  const entree = (cible) => cible.emettre('keypress', { key: 'Enter' }).defaultPrevented;

  {
    const p = monter();
    const adresse = p.enLigne.elements.adresse;
    const bloquee = entree(adresse);
    const reste = visible(p) === 1 && adresse.signale;
    adresse.value = '12 rue Lepic, 75018 Paris';
    const franchie = entree(adresse);
    verifier('Entrée après l’adresse : comme « Continuer », et l’envoi final ne part pas', bloquee && reste && franchie && adresse.quitte && visible(p) === 2, `étape ${visible(p)}`);
    for (const [nom, valeur] of [['prenom', 'Claire'], ['telephone', '06 01 02 03 04'], ['email', 'claire@example.com']]) p.enLigne.elements[nom].value = valeur;
    const suite = entree(p.enLigne.elements.email);
    verifier('Entrée dans le texte libre ou à la dernière étape : comportement du navigateur gardé', suite && visible(p) === 3 && !entree(p.enLigne.elements.message) && !entree(p.enLigne.elements.proprietaire), `étape ${visible(p)}`);
  }
  {
    const p = monter('Rue Lepic, 75018 Paris');
    p.etapes[0].querySelector('[data-suivant]').click();
    p.enLigne.elements.prenom.value = 'Claire';
    p.enLigne.querySelector('[data-vers-rappel]').click();
    const lu = () => ['adresse', 'prenom', 'telephone', 'parcours'].map((nom) => p.rappel.elements[nom].value).join('|');
    verifier('« Samy vous rappelle » : la voie du rappel s’ouvre avec l’adresse et le prénom, curseur sur le téléphone',
      p.enLigne.hidden && !p.rappel.hidden && lu() === 'Rue Lepic, 75018 Paris|Claire||estimation' && page.actif === p.rappel.elements.telephone && p.onglets.map((o) => o.getAttribute('aria-pressed')).join() === 'false,true', lu());
    p.rappel.elements.adresse.value = '3 rue Lepic, 75018 Paris';
    p.onglets[0].click();
    p.enLigne.elements.telephone.value = '06 01 02 03 04';
    p.onglets[1].click();
    verifier('retour puis onglet « Être rappelé » : le téléphone suit, l’adresse corrigée à la main reste', lu() === '3 rue Lepic, 75018 Paris|Claire|06 01 02 03 04|estimation', lu());
    verifier('voie du rappel : aucune estimation demandée ni envoyée', p.appelsPage.every(([url]) => !url.startsWith('/api/')));
    const direct = monter('Rue Lepic, 75018 Paris');
    direct.onglets[1].click();
    verifier('onglet « Être rappelé » sans rien saisir : la rue de la page n’est pas donnée pour l’adresse du bien', direct.rappel.elements.adresse.value === '', direct.rappel.elements.adresse.value);
  }
  {
    /* Coordonnées non transmises : le visiteur le lit dès l'écran suivant. Elles repartent une fois, et le message tombe si elles arrivent. */
    const suivre = async (...reponses) => {
      const p = monter('12 rue Lepic, 75018 Paris', async (url) => (url === '/api/estimation' ? new Response(JSON.stringify({ ok: reponses[0] === 200, message: `message ${reponses[0]}` }), { status: reponses.shift() }) : new Response(null, { status: 204 })));
      const zone = p.enLigne.querySelector('[data-erreur]');
      const lus = [];
      p.etapes[0].querySelector('[data-suivant]').click();
      for (const [nom, valeur] of [['prenom', 'Claire'], ['telephone', '06 11 22 33 01'], ['email', 'claire@example.com']]) p.enLigne.elements[nom].value = valeur;
      for (let i = 0; i < 2; i++) {
        p.etapes[1].querySelector('[data-suivant]').click();
        await new Promise((r) => setTimeout(r, 30));
        lus.push(zone.hidden ? '-' : zone.textContent.replace('message ', ''));
        p.etapes[1].querySelector('[data-precedent]').click();
      }
      return `${lus.join('/')} ×${p.mesures.filter((m) => m === 'estimation_contact').length}`;
    };
    const vus = [await suivre(200), await suivre(429, 429), await suivre(503, 200), await suivre(400, 200), await suivre(403, 200), await suivre(403, 403)];
    verifier('coordonnées non transmises : dit dès l’écran suivant, effacé si elles arrivent, vendeur compté une fois', vus.join(' ') === '-/- ×1 429/429 ×1 503/- ×1 400/- ×1 -/- ×1 -/403 ×1', vus.join(' '));
  }
  {
    const rue = JSON.parse(source('src/data/rues.json')).rues.find((r) => r.slug === 'rue-lepic-18');
    const donnees = { periode: 'janvier 2024 à juin 2026', voies: { 'rue-lepic-18': { n: rue.nom, v: rue.ventes, m: rue.mediane } }, arrondissements: { 75018: { n: 'Paris 18e', v: 100, m: 1 } } };
    const servir = (lieu) => async (url) => new Response(JSON.stringify(url.includes('/search') ? { features: lieu ? [{ properties: { score: 0.9, street: 'Rue Lepic', postcode: '75018' } }] : [] } : donnees));
    const lire = async (lieu) => {
      const p = monter('Rue Lepic, 75018 Paris', servir(lieu));
      p.etapes[0].querySelector('[data-suivant]').click();
      const zone = p.enLigne.querySelector('[data-apercu-ventes]');
      const attente = !zone.hidden && /^Recherche des ventes/.test(zone.textContent);
      await new Promise((r) => setTimeout(r, 50));
      return { attente, cachee: zone.hidden, texte: zone.innerHTML || '', etape: visible(p) };
    };
    const connue = await lire(true);
    const inconnue = await lire(false);
    const composant = source('src/components/FormulaireEstimation.astro');
    const [ecran, preuve, prenom] = ['data-envoi-contact class', 'data-apercu-ventes hidden', 'name="prenom"'].map((t) => composant.indexOf(t));
    verifier('preuve des ventes de la rue affichée en tête de l’écran des coordonnées, avant ses champs',
      connue.etape === 2 && connue.attente && !connue.cachee && connue.texte.includes(`${rue.ventes}\u00a0ventes`) && ecran > 0 && ecran < preuve && preuve < prenom, connue.texte.replace(/<[^>]+>/g, ''));
    verifier('adresse non retrouvée : aucune affirmation affichée', inconnue.attente && inconnue.cachee);
    verifier('formulaire : chambres et salles de bain facultatives, adresse de la rue posée d’avance',
      !/name="(?:chambres|sallesDeBain)"[^>]*required/.test(composant) && /value=\{adresse \|\| undefined\}/.test(composant) && /adresse=\{adresseRue\}[\s\S]*adresse=\{adresseRue\}/.test(source('src/pages/prix-immobilier/[rue].astro')));
    const vus = ['src/components/FormulaireEstimation.astro', 'src/components/ModuleEstimation.astro', 'src/components/EntreeEstimation.astro', 'src/components/BlocCta.astro', 'src/pages/prix-immobilier/[rue].astro', 'public/js/fourchette-formulaire.js'];
    verifier('promesses exactes : ni « une minute », ni avis de valeur gratuit sans condition', vus.every((f) => !/d'une minute|en une minute|Sans frais\s+et\s+sans engagement|Gratuit et sans engagement|, gratuitement/.test(source(f))));
  }
}

console.log(echecs ? `${echecs} échec(s)` : 'Tous les formulaires répondent correctement.');
process.exit(echecs ? 1 : 0);

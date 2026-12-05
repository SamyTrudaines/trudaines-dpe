/**
 * Test de l'application Trudaines WinWin sans appel réseau réel ni base distante.
 * La base D1 est remplacée par SQLite en mémoire (node:sqlite), Brevo par un faux fetch,
 * le compteur de la Cache API par une table en mémoire.
 * Vérifie le barème, l'inscription sans mot de passe, les liens de connexion, le cloisonnement
 * entre prescripteurs, le back-office et les textes.
 * Lancer : npm run test-winwin
 */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/* ------------------------------------------------------------ Faux services */

const appels = [];
globalThis.fetch = async (url, options = {}) => {
  appels.push({ url: String(url), corps: options.body ? JSON.parse(options.body) : null });
  return new Response(JSON.stringify({ messageId: 'test' }), { status: 201 });
};
const emails = () => appels.filter((a) => a.url.endsWith('/smtp/email')).map((a) => a.corps);
const sms = () => appels.filter((a) => a.url.endsWith('/transactionalSMS/send')).map((a) => a.corps);

const cache = new Map();
globalThis.caches = {
  default: {
    match: async (cle) => (cache.has(cle) ? new Response(cache.get(cle)) : undefined),
    put: async (cle, reponse) => { cache.set(cle, await reponse.text()); },
  },
};

/** Le strict nécessaire de l'interface D1, posé sur SQLite en mémoire. */
function fausseD1() {
  const sqlite = new DatabaseSync(':memory:');
  const requete = (sql, valeurs = []) => ({
    bind: (...v) => requete(sql, v),
    first: async () => sqlite.prepare(sql).all(...valeurs)[0] ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...valeurs).map((ligne) => ({ ...ligne })) }),
    run: async () => { sqlite.prepare(sql).all(...valeurs); return { success: true }; },
  });
  return {
    sqlite,
    prepare: (sql) => requete(sql),
    batch: async (requetes) => { for (const r of requetes) await r.run(); return []; },
  };
}

const db = fausseD1();
const env = { WINWIN_DB: db, BREVO_API_KEY: 'test', BREVO_SENDER_EMAIL: 'contact@trudaines.com', NOTIFICATION_EMAIL: 'samy.santamarina@trudaines.com' };
const lire = (sql, ...v) => db.sqlite.prepare(sql).all(...v);

const api = await import(new URL('../functions/api/winwin/[[chemin]].js', import.meta.url).href);
const lib = await import(new URL('../functions/_lib/winwin.js', import.meta.url).href);

let ip = 0;
async function appel(chemin, corps, { cookie, memeIp, type = 'application/json' } = {}) {
  if (!memeIp) ip += 1;
  const entetes = { 'CF-Connecting-IP': `203.0.113.${ip}` };
  if (corps) entetes['Content-Type'] = type;
  if (cookie) entetes.Cookie = cookie;
  const reponse = await api.onRequest({
    request: new Request(`https://winwin.trudaines.com/api/winwin/${chemin}`, { method: corps ? 'POST' : 'GET', headers: entetes, body: corps ? JSON.stringify(corps) : undefined }),
    env,
    params: { chemin: chemin.split('?')[0].split('/') },
  });
  const pose = reponse.headers.get('Set-Cookie') || '';
  return { statut: reponse.status, pose, cookie: (/^(ww=[a-f0-9]{64})/.exec(pose) || [])[1] || '', ...(await reponse.json()) };
}

let echecs = 0;
function verifier(nom, condition, detail = '') {
  if (!condition) echecs += 1;
  console.log(`${condition ? 'ok   ' : 'ÉCHEC'} ${nom}${condition || !detail ? '' : ` : ${detail}`}`);
}

const reco = (ajouts = {}) => ({ type: 'vente', contact_prenom: 'Jeanne', contact_nom: 'Durand', contact_telephone: '06 99 88 77 66', lieu: 'rue des Martyrs, Paris 9e', valeur: 1000000, accord: true, ...ajouts });
const moi = (ajouts = {}) => ({ prenom: 'Paul', nom: 'Martin', telephone: '06 01 02 03 04', email: 'paul@example.com', metier: 'Courtier', cgu: true, duree: 60000, ...ajouts });

/* ------------------------------------------------------------ Barème */

const siteTs = readFileSync(new URL('../src/data/site.ts', import.meta.url), 'utf8');
const pourcent = (texte) => Math.round(Number(texte.replace(',', '.')) * 100) / 10000;
const exclusifs = [...siteTs.matchAll(/exclusif: '(\d+(?:,\d+)?) % TTC du prix de vente'/g)].map((m) => pourcent(m[1]));
const plafondsVente = [...siteTs.matchAll(/tranche: "?'?(?:Jusqu'à|De [\d\s  ]+€ à) ([\d\s  ]+) €"?'?, taux: '\d+ % TTC du prix de vente'/g)].map((m) => Number(m[1].replace(/\D/g, '')));
verifier(
  'barème de vente identique à src/data/site.ts (mandat exclusif)',
  exclusifs.length === 3 && JSON.stringify(lib.BAREME.vente.map(([, taux]) => taux)) === JSON.stringify(exclusifs) &&
    JSON.stringify(lib.BAREME.vente.map(([plafond]) => plafond).filter(Boolean)) === JSON.stringify(plafondsVente),
  `${JSON.stringify(lib.BAREME.vente)} contre ${JSON.stringify(exclusifs)} et ${JSON.stringify(plafondsVente)}`,
);
const minimumSite = Number((/minimum: '([\d\s  ]+) € TTC/.exec(siteTs) || [])[1]?.replace(/\D/g, ''));
verifier('minimum de vente identique à site.ts', minimumSite > 0 && lib.BAREME.minimumVente === minimumSite, `${lib.BAREME.minimumVente} et ${minimumSite}`);
const tauxAchat = [...siteTs.matchAll(/taux: "(\d+(?:,\d+)?) % TTC du prix d'achat"/g)].map((m) => pourcent(m[1]));
verifier(
  'barème du mandat de recherche identique à site.ts',
  tauxAchat.length === 5 && JSON.stringify(lib.BAREME.achat.map(([, taux]) => taux).filter((t) => t !== null)) === JSON.stringify(tauxAchat),
  JSON.stringify(tauxAchat),
);
const partSite = Number(/parrainage\s*=\s*\{[\s\S]*?part:\s*([\d.]+)/.exec(siteTs)?.[1]);
verifier('part du prescripteur identique à site.ts', partSite > 0 && partSite === lib.PART_PRESCRIPTEUR, `${partSite} et ${lib.PART_PRESCRIPTEUR}`);

const million = lib.chiffrer({ type: 'vente', valeur: 1000000 }, true);
verifier('vente à 1 000 000 € : 33 333 € HT, prime 5 000 €, prime de cercle 1 667 €', million.honoraires_ht === 33333 && million.prime === 5000 && million.prime_parrain === 1667, JSON.stringify(million));
verifier('vente modeste : le minimum d\'honoraires s\'applique', lib.chiffrer({ type: 'vente', valeur: 100000 }, false).prime === 1200);
verifier('prix réel et taux du mandat priment sur l\'estimation', lib.chiffrer({ type: 'vente', valeur: 1000000, prix: 900000, taux: 4.5 }, false).honoraires_ht === 33750);
verifier('sans parrain, aucune prime de cercle', lib.chiffrer({ type: 'vente', valeur: 800000 }, false).prime_parrain === null);
verifier('gestion : 10 % TTC de douze loyers', lib.chiffrer({ type: 'gestion', loyer: 2000 }, false).honoraires_ht === 2000);
verifier('achat au-delà du barème : prime à préciser', lib.chiffrer({ type: 'achat', valeur: 3000000 }, false).prime === null);
verifier('sans valeur : prime à préciser', lib.chiffrer({ type: 'vente' }, false).prime === null);

/* ------------------------------------------------------------ Saisie */

verifier(
  'liens et balises refusés dans les champs',
  lib.texte('voir https://exemple.com') === null && lib.texte('www.exemple.com') === null && lib.texte('exemple.ru/x') === null &&
    lib.texte('<b>gras</b>') === null && lib.texte('Jean-Paul') === 'Jean-Paul' && lib.texte('Appeler après 18 h. Vente prévue au printemps.', 800) !== null,
);
verifier('téléphone plausible : de 8 à 15 chiffres', lib.telephonePlausible('06 99 88 77 66') && lib.telephonePlausible('+44 20 7946 0958') && !lib.telephonePlausible('abc') && !lib.telephonePlausible('0612'));

/* ------------------------------------------------------------ Parcours public */

const depart = await appel('moi');
verifier('configuration publique sans session', depart.statut === 200 && depart.user === null && depart.config.part === lib.PART_PRESCRIPTEUR);

const formulaireClassique = await appel('express', { ...reco(), ...moi() }, { type: 'application/x-www-form-urlencoded' });
verifier('envoi hors JSON refusé (415)', formulaireClassique.statut === 415);

appels.length = 0;
const robot = await appel('express', { ...reco(), ...moi({ duree: 400 }) });
const piege = await appel('express', { ...reco(), ...moi({ controle: 'x' }) });
verifier('robot (saisie trop rapide ou champ piège) : rien créé, rien envoyé', robot.ok && piege.ok && !robot.pose && lire('SELECT COUNT(*) AS n FROM users')[0].n === 0 && appels.length === 0);

const refusAttendus = [
  ['téléphone du contact incomplet', { ...reco({ contact_telephone: '0612' }), ...moi() }, /téléphone de votre contact/],
  ['accord du contact manquant', { ...reco({ accord: false }), ...moi() }, /d'accord pour être appelé/],
  ['lien dans le commentaire', { ...reco({ commentaire: 'voir https://exemple.com' }), ...moi() }, /liens/],
  ['email du prescripteur invalide', { ...reco(), ...moi({ email: 'paul@exemple' }) }, /adresse email/],
  ['téléphone du prescripteur invalide', { ...reco(), ...moi({ telephone: '12345' }) }, /numéro de téléphone/],
  ['conditions non acceptées', { ...reco(), ...moi({ cgu: false }) }, /conditions du programme/],
  ['nom manquant', { ...reco(), ...moi({ nom: '' }) }, /compléter/],
];
for (const [nom, corps, attendu] of refusAttendus) {
  const r = await appel('express', corps);
  verifier(`refus expliqué : ${nom}`, r.statut === 400 && attendu.test(r.message) && !r.pose, `${r.statut} ${r.message}`);
}
verifier('aucun compte ni recommandation après les refus', lire('SELECT COUNT(*) AS n FROM users')[0].n === 0 && lire('SELECT COUNT(*) AS n FROM recos')[0].n === 0);

appels.length = 0;
const paul = await appel('express', { ...reco(), ...moi() });
verifier(
  'recommandation sans compte : espace ouvert, session en cookie HttpOnly, Secure, SameSite',
  paul.statut === 200 && paul.user?.email === 'paul@example.com' && paul.enregistree === true && paul.prime === 5000 &&
    /HttpOnly/.test(paul.pose) && /Secure/.test(paul.pose) && /SameSite=Lax/.test(paul.pose) && Boolean(paul.cookie),
  JSON.stringify(paul),
);
verifier('la réponse ne livre ni identifiant de parrain ni notes', paul.user && !('parrain_id' in paul.user) && !('origine' in paul.user));
const jetonCookie = paul.cookie.slice(3);
verifier('la session est rangée sous forme d\'empreinte, jamais en clair', lire('SELECT jeton FROM sessions').every((s) => s.jeton !== jetonCookie) && lire('SELECT COUNT(*) AS n FROM sessions')[0].n === 1);
const genres = () => lire('SELECT genre, destinataire, etat FROM emails ORDER BY id');
verifier(
  'emails de l\'inscription : bienvenue, alerte agence, alerte recommandation, accusé de réception, et un SMS',
  JSON.stringify(genres().map((e) => e.genre)) === JSON.stringify(['nouvelle recommandation', 'accusé de réception', 'bienvenue', 'nouvel inscrit']) && sms().length === 1,
  JSON.stringify(genres()),
);
const bienvenue = emails().find((e) => e.subject === 'Bienvenue dans Trudaines WinWin');
verifier('bienvenue : exemple calculé sur le barème, lien personnel, positionnement complet', bienvenue && /5 000 €/.test(bienvenue.htmlContent) && /\?p=[A-Z2-9]{7}/.test(bienvenue.htmlContent) && /indépendante, innovante et premium/.test(bienvenue.htmlContent));
verifier('les alertes de l\'agence ne partent pas de sa propre adresse', emails().filter((e) => e.to[0].email === env.NOTIFICATION_EMAIL).every((e) => e.sender.email === 'winwin@trudaines.com'));
verifier('aucun email n\'est adressé à la personne recommandée', emails().every((e) => ['paul@example.com', env.NOTIFICATION_EMAIL].includes(e.to[0].email)));

/* Invitation : le code de Paul rattache Léa à son cercle. */
const codePaul = paul.user.code;
const parrainPublic = await appel(`parrain?code=${codePaul}`);
verifier('invitation : seul le prénom du parrain est public', parrainPublic.prenom === 'Paul' && Object.keys(parrainPublic).filter((c) => !['ok', 'prenom', 'statut', 'pose', 'cookie'].includes(c)).length === 0);
appels.length = 0;
const lea = await appel('inscription', moi({ prenom: 'Léa', nom: 'Roux', email: 'Lea@Example.com', telephone: '+33 6 11 22 33 44', metier: 'Gardien', parrain: codePaul.toLowerCase() }));
verifier('inscription par invitation : email normalisé, cercle rattaché, parrain prévenu', lea.user?.email === 'lea@example.com' && lire('SELECT parrain_id FROM users WHERE email = ?', 'lea@example.com')[0].parrain_id === paul.user.id &&
  emails().some((e) => e.to[0].email === 'paul@example.com' && /grâce à vous/.test(e.subject)));
const recoLea = await appel('recos', reco({ contact_prenom: 'Marc', contact_nom: 'Petit', valeur: 800000 }), { cookie: lea.cookie });
verifier('recommandation depuis l\'espace', recoLea.ok && recoLea.prime > 0 && lire('SELECT prime_parrain FROM recos WHERE id = ?', recoLea.id)[0].prime_parrain > 0);
const recoSansAccord = await appel('recos', reco({ accord: false }), { cookie: lea.cookie });
verifier('recommandation depuis l\'espace : accord du contact exigé', recoSansAccord.statut === 400);

/* ------------------------------------------------------------ Cloisonnement */

const espacePaul = await appel('espace', null, { cookie: paul.cookie });
const espaceLea = await appel('espace', null, { cookie: lea.cookie });
verifier(
  'chaque prescripteur ne voit que ses recommandations',
  espacePaul.recos.length === 1 && espacePaul.recos[0].contact_prenom === 'Jeanne' && espaceLea.recos.length === 1 && espaceLea.recos[0].contact_prenom === 'Marc',
);
verifier('l\'espace ne livre ni téléphone du contact, ni notes internes, ni honoraires', espacePaul.recos.every((r) => !('contact_telephone' in r) && !('notes' in r) && !('honoraires_ht' in r) && !('user_id' in r)));
verifier('le parrain ne voit de son cercle que le prénom, la date et le nombre de recommandations', JSON.stringify(Object.keys(espacePaul.filleuls[0]).sort()) === JSON.stringify(['cree_le', 'prenom', 'recos']));
const sansSession = await appel('espace');
const fauxCookie = await appel('espace', null, { cookie: `ww=${'a'.repeat(64)}` });
verifier('sans session ou avec un cookie inventé : 401', sansSession.statut === 401 && fauxCookie.statut === 401);
const adminRefuse = await appel('admin/tableau', null, { cookie: paul.cookie });
const majRefusee = await appel(`admin/recos/${recoLea.id}`, { statut: 'perdu' }, { cookie: paul.cookie });
const importRefuse = await appel('admin/import', { users: [] }, { cookie: paul.cookie });
verifier('back-office fermé aux prescripteurs (403), dossier inchangé', adminRefuse.statut === 403 && majRefusee.statut === 403 && importRefuse.statut === 403 && lire('SELECT statut FROM recos WHERE id = ?', recoLea.id)[0].statut === 'nouveau');
const adminSansSession = await appel('admin/tableau');
verifier('back-office sans session : 401', adminSansSession.statut === 401);

/* ------------------------------------------------------------ Liens de connexion */

appels.length = 0;
const inconnu = await appel('connexion', { email: 'personne@example.com' });
verifier('connexion, adresse inconnue : même réponse, aucun email', inconnu.ok && inconnu.statut === 200 && emails().length === 0);

const dejaInscrit = await appel('express', { ...reco({ contact_prenom: 'Anne' }), ...moi({ prenom: 'Intrus' }) });
verifier('adresse déjà inscrite : aucune session ouverte sur simple saisie de l\'email, un lien part', dejaInscrit.ok && dejaInscrit.lien === true && !dejaInscrit.pose && emails().some((e) => /lien de connexion/.test(e.subject)));
verifier('le compte existant garde son identité', lire('SELECT prenom FROM users WHERE email = ?', 'paul@example.com')[0].prenom === 'Paul');

const lienDe = (courriel) => (/#\/jeton\/([a-f0-9]{64})/.exec(courriel?.htmlContent || '') || [])[1];
appels.length = 0;
await appel('connexion', { email: 'paul@example.com' });
const jeton = lienDe(emails()[0]);
verifier('lien de connexion : jeton de 64 caractères, rangé sous forme d\'empreinte', Boolean(jeton) && lire('SELECT jeton FROM liens').every((l) => l.jeton !== jeton));
verifier('le lien mène à l\'application, jamais ailleurs', /href="https:\/\/winwin\.trudaines\.com\/#\/jeton\//.test(emails()[0].htmlContent));
const echange = await appel('jeton', { jeton });
const rejoue = await appel('jeton', { jeton });
verifier('le lien ouvre la session une fois, puis ne sert plus (410)', echange.ok && Boolean(echange.cookie) && rejoue.statut === 410 && !rejoue.pose);
const malforme = await appel('jeton', { jeton: 'abc' });
const invente = await appel('jeton', { jeton: 'b'.repeat(64) });
verifier('jeton mal formé (400) ou inventé (410)', malforme.statut === 400 && invente.statut === 410);

appels.length = 0;
await appel('connexion', { email: 'lea@example.com' });
const jetonLea = lienDe(emails()[0]);
db.sqlite.prepare('UPDATE liens SET expire_le = ? WHERE utilise = 0').run(Date.now() - 1000);
const expire = await appel('jeton', { jeton: jetonLea });
verifier('lien expiré refusé (410)', expire.statut === 410 && !expire.pose);

appels.length = 0;
for (let i = 0; i < 6; i += 1) await appel('connexion', { email: 'lea@example.com' });
verifier('au plus trois liens par compte et par quart d\'heure, quelle que soit l\'adresse IP', emails().length === 2, `${emails().length} email(s) après un premier lien`);

let dernier;
for (let i = 0; i < 10; i += 1) dernier = await appel('connexion', { email: 'personne@example.com' }, { memeIp: i > 0 });
verifier('connexion : limite par adresse IP (429)', dernier.statut === 429);

const sortie = await appel('deconnexion', {}, { cookie: echange.cookie });
const apresSortie = await appel('espace', null, { cookie: echange.cookie });
verifier('déconnexion : session supprimée côté serveur', sortie.ok && /Max-Age=0/.test(sortie.pose) && apresSortie.statut === 401);

/* ------------------------------------------------------------ Back-office */

cache.clear();
appels.length = 0;
await appel('connexion', { email: 'samy.santamarina@trudaines.com' });
const lienAdmin = emails()[0];
verifier('le lien de l\'agence ne part pas de sa propre adresse', lienAdmin && lienAdmin.sender.email === 'winwin@trudaines.com');
const admin = await appel('jeton', { jeton: lienDe(lienAdmin) });
const identiteAdmin = await appel('moi', null, { cookie: admin.cookie });
verifier('l\'agence entre par un lien reçu par email, jamais par une inscription', identiteAdmin.user?.role === 'admin');
const usurpation = await appel('inscription', moi({ email: 'samysantamarina@trudaines.com', prenom: 'Faux' }));
verifier('inscription avec une adresse de l\'agence : aucune session', usurpation.ok && !usurpation.pose && !usurpation.user);

const tableau = await appel('admin/tableau', null, { cookie: admin.cookie });
verifier('tableau du back-office : dossiers et prescripteurs', tableau.ok && tableau.recos.length === 3 && tableau.users.some((u) => u.email === 'lea@example.com'));

const dateFausse = await appel(`admin/recos/${recoLea.id}`, { date_rdv: 'demain matin' }, { cookie: admin.cookie });
verifier('date de rendez-vous illisible : refus expliqué, pas d\'erreur 500', dateFausse.statut === 400);

appels.length = 0;
const etape = await appel(`admin/recos/${recoLea.id}`, { statut: 'contacte' }, { cookie: admin.cookie });
verifier('changement d\'étape : le prescripteur est prévenu, lui seul', etape.ok && emails().length === 1 && emails()[0].to[0].email === 'lea@example.com' && /Marc Petit/.test(emails()[0].subject));
appels.length = 0;
await appel(`admin/recos/${recoLea.id}`, { notes: 'À rappeler jeudi', prevenir: true }, { cookie: admin.cookie });
verifier('note interne : aucun email, jamais visible du prescripteur', emails().length === 0 && !JSON.stringify(await appel('espace', null, { cookie: lea.cookie })).includes('rappeler jeudi'));
appels.length = 0;
const acte = await appel(`admin/recos/${recoLea.id}`, { statut: 'acte_signe', prix: '820 000', taux: '4' }, { cookie: admin.cookie });
verifier(
  'acte signé : prime figée sur le prix réel, prime de cercle annoncée au parrain',
  acte.ok && acte.honoraires_ht === 27333 && acte.prime === 4100 && acte.prime_parrain === 1367 &&
    emails().some((e) => e.to[0].email === 'paul@example.com' && /1 367 €/.test(e.htmlContent)) && emails().some((e) => e.to[0].email === 'lea@example.com' && /4 100 €/.test(e.htmlContent)),
  JSON.stringify(acte),
);
const cerclePaul = await appel('espace', null, { cookie: paul.cookie });
verifier('le parrain voit sa prime de cercle, pas le dossier de son filleul', cerclePaul.cercle.enCours === 1367 && cerclePaul.recos.every((r) => r.contact_prenom !== 'Marc'));
const dossierInconnu = await appel('admin/recos/00000000-0000-0000-0000-000000000000', { statut: 'perdu' }, { cookie: admin.cookie });
verifier('dossier inconnu : 404', dossierInconnu.statut === 404);

/* ------------------------------------------------------------ Textes */

const sources = ['../public/winwin/app.js', '../public/winwin/index.html', '../public/winwin/manifest.webmanifest', '../functions/api/winwin/[[chemin]].js', '../functions/_lib/winwin.js']
  .map((chemin) => [chemin, readFileSync(new URL(chemin, import.meta.url), 'utf8')]);
verifier('aucun tiret cadratin ni demi-cadratin dans l\'application', sources.every(([, t]) => !/[–—]/.test(t)), sources.filter(([, t]) => /[–—]/.test(t)).map(([c]) => c).join(', '));
verifier(
  '« indépendante » ne va jamais sans « innovante et premium »',
  sources.every(([, t]) => (t.match(/indépendante/g) || []).length === (t.match(/indépendante, innovante et premium/g) || []).length),
);
const page = sources.find(([c]) => c.endsWith('index.html'))[1];
verifier('page d\'entrée : aucun pourcentage dans le titre ni la description, hors index des moteurs', !/<title>[^<]*%/.test(page) && !/name="description" content="[^"]*%/.test(page) && /noindex/.test(page));
verifier('page d\'entrée : politique de sécurité sans script ni style en ligne', /script-src 'self'/.test(page) && !/unsafe-inline/.test(page));
const manifeste = JSON.parse(sources.find(([c]) => c.endsWith('manifest.webmanifest'))[1]);
verifier('manifeste : nom, affichage autonome, icônes 192 et 512, icône adaptable', manifeste.name && manifeste.display === 'standalone' && ['192x192', '512x512'].every((t) => manifeste.icons.some((i) => i.sizes === t)) && manifeste.icons.some((i) => i.purpose === 'maskable'));
verifier('emails envoyés pendant le test : aucun tiret cadratin', lire('SELECT sujet FROM emails').every((e) => !/[–—]/.test(e.sujet)));

console.log(echecs ? `${echecs} échec(s)` : 'WinWin répond correctement.');
process.exit(echecs ? 1 : 0);

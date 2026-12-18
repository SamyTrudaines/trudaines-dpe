/**
 * Lien « appelé » et relevé des demandes de vendeurs.
 *
 * Pourquoi : rappeler en moins d'une heure, et le mesurer. Chaque SMS et email d'une demande
 * (estimation, rappel) porte un lien signé vers /api/demandes/<id>?s=<signature> : la page montre
 * la demande, le numéro à toucher pour appeler, et quatre boutons qui horodatent le premier contact.
 * Une page ouverte n'écrit rien : les aperçus de liens des messageries visitent les adresses en GET,
 * seul un envoi POST du formulaire enregistre. /api/demandes/releve, réservé aux administrateurs
 * WinWin, donne par semaine le délai médian, la part rappelée en moins d'une heure et les rendez-vous.
 * Pages en noindex, hors plan du site (robots.txt écarte déjà /api/).
 */
import { echapper, borner } from '../../_lib/brevo.js';
import {
  journal, STATUTS, libelleStatut, signatureValide, lienDemande, identifiantValide,
  delaiMinutes, delaiLisible, dateLisible, UNE_HEURE,
} from '../../_lib/demandes.js';
import { base, utilisateurCourant } from '../../_lib/winwin.js';

/* ---------------------------------------------------------------- Gabarit */

const STYLE = `
@font-face{font-family:"Trudaines Titre";font-style:italic;font-weight:400;font-display:swap;src:url("/fonts/libre-baskerville-latin-400-italic.woff2") format("woff2")}
@font-face{font-family:"Montserrat";font-weight:400;font-display:swap;src:url("/fonts/montserrat-latin-400-normal.woff2") format("woff2")}
@font-face{font-family:"Montserrat";font-weight:600;font-display:swap;src:url("/fonts/montserrat-latin-600-normal.woff2") format("woff2")}
:root{--encre:#1d1d1b;--or:#f8b365;--or-fonce:#e2933a;--ardoise:#5f6268;--trait:#e3e3e0;--papier:#f7f6f3}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--encre);font-family:"Montserrat","Helvetica Neue",Arial,sans-serif;font-size:18px;line-height:1.6}
main{max-width:46rem;margin:0 auto;padding:32px 16px 64px}
.surtitre{margin:0 0 8px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:var(--ardoise)}
h1{margin:0 0 24px;font-family:"Trudaines Titre","Libre Baskerville",Georgia,serif;font-style:italic;font-weight:400;font-size:30px;line-height:1.25}
h2{margin:40px 0 12px;font-family:"Trudaines Titre","Libre Baskerville",Georgia,serif;font-style:italic;font-weight:400;font-size:22px}
p{margin:0 0 12px}
a{color:var(--encre)}
.appel{display:block;margin:8px 0 24px;padding:16px 20px;background:var(--encre);color:#fff;text-decoration:none;font-weight:600;font-size:20px}
dl{margin:0 0 24px;border-top:1px solid var(--trait)}
dl div{display:flex;gap:16px;padding:10px 0;border-bottom:1px solid var(--trait)}
dt{flex:0 0 11rem;color:var(--ardoise);font-size:15px}
dd{margin:0}
.etat{padding:12px 0;border-left:3px solid var(--or-fonce);padding-left:12px;margin:0 0 24px}
.boutons{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0}
button{font:inherit;font-weight:600;padding:14px 12px;border:1px solid var(--encre);background:#fff;color:var(--encre);border-radius:0;cursor:pointer;text-align:left}
button.premier{background:var(--encre);color:#fff}
label{display:block;font-size:15px;color:var(--ardoise);margin:16px 0 4px}
textarea{width:100%;min-height:6rem;font:inherit;font-size:16px;padding:10px;border:1px solid var(--trait);border-radius:0}
.fait{padding:10px 12px;background:var(--papier);border-left:3px solid var(--or-fonce)}
table{width:100%;border-collapse:collapse;font-size:15px;margin:0 0 16px}
th,td{text-align:left;padding:8px 8px 8px 0;border-bottom:1px solid var(--trait);vertical-align:top}
th{color:var(--ardoise);font-weight:400}
.discret{color:var(--ardoise);font-size:15px}
@media (max-width:520px){dl div{flex-direction:column;gap:0}dt{flex:none}.boutons{grid-template-columns:1fr}.large{display:block;overflow-x:auto}}
`;

function page(titre, corps, statut = 200) {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${echapper(titre)} · Trudaines</title>
<style>${STYLE}</style></head><body><main>${corps}</main></body></html>`;
  return new Response(html, {
    status: statut,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Données personnelles et lien signé : jamais en cache, jamais transmis en référent.
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

const message = (titre, texte, statut) =>
  page(titre, `<p class="surtitre">Trudaines · Demandes</p><h1>${echapper(titre)}</h1><p>${texte}</p>`, statut);

/** « +33601020304 » s'affiche « 06 01 02 03 04 » ; un autre numéro reste tel quel. */
function telephoneLisible(tel) {
  const t = String(tel || '');
  if (/^\+33\d{9}$/.test(t)) return `0${t.slice(3)}`.replace(/(\d{2})(?=\d)/g, '$1 ');
  return t;
}

const GENRES = { 'estimation:commencee': 'Estimation commencée', 'estimation:complete': 'Estimation complète', 'rappel:complete': 'Rappel demandé' };
const genreLisible = (d) => GENRES[`${d.genre}:${d.etape}`] || d.genre;

/* ---------------------------------------------------------------- Une demande */

async function fiche(env, id, signature, fait) {
  const db = await journal(env);
  if (!db) return message('Journal indisponible', 'La base des demandes n’est pas reliée à cet environnement.', 503);
  const d = await db.prepare('SELECT * FROM demandes WHERE id = ?').bind(id).first();
  if (!d) return message('Demande introuvable', 'Cette demande n’existe pas ou plus.', 404);

  const maintenant = new Date().toISOString();
  const depuis = delaiLisible(delaiMinutes(d.recue_le, maintenant));
  const lignes = [
    ['Adresse', d.adresse],
    ['Arrondissement ou commune', d.commune],
    ['Projet de vente', d.horizon],
    ['Propriétaire', d.proprietaire],
    ['Moment souhaité', d.moment],
  ].filter(([, v]) => v).map(([l, v]) => `<div><dt>${echapper(l)}</dt><dd>${echapper(v)}</dd></div>`).join('');
  const email = d.email ? `<div><dt>Email</dt><dd><a href="mailto:${echapper(d.email)}">${echapper(d.email)}</a></dd></div>` : '';

  const etat = d.appele_le
    ? `<p class="etat"><strong>${echapper(libelleStatut(d.statut))}</strong><br>Premier contact ${echapper(dateLisible(d.appele_le))}, ${echapper(delaiLisible(delaiMinutes(d.recue_le, d.appele_le)))} après la demande.</p>`
    : `<p class="etat"><strong>À rappeler</strong><br>Demande reçue il y a ${echapper(depuis)}.</p>`;

  const action = `/api/demandes/${id}?s=${encodeURIComponent(signature)}`;
  const boutons = STATUTS.map(([valeur, libelle], i) =>
    `<button type="submit" name="statut" value="${valeur}"${i === 0 ? ' class="premier"' : ''}>${echapper(libelle)}</button>`).join('');

  return page(`Demande de ${d.prenom || 'vendeur'}`, `
<p class="surtitre">Trudaines · ${echapper(genreLisible(d))}</p>
<h1>${echapper(d.prenom || 'Demande')}</h1>
<p>Reçue ${echapper(dateLisible(d.recue_le))}.</p>
${d.telephone ? `<a class="appel" href="tel:${echapper(d.telephone)}">Appeler le ${echapper(telephoneLisible(d.telephone))}</a>` : ''}
${fait ? '<p class="fait">Enregistré.</p>' : ''}
${etat}
<dl>${lignes}${email}</dl>
<form method="post" action="${echapper(action)}">
  <p>Après l’appel, un seul geste :</p>
  <div class="boutons">${boutons}</div>
  <label for="note">Note (facultative)</label>
  <textarea id="note" name="note" maxlength="1000">${echapper(d.note)}</textarea>
</form>
<p class="discret">Le premier bouton touché date le premier contact. Les suivants changent seulement le statut et la note.</p>`);
}

async function enregistrer(request, env, id, signature) {
  const db = await journal(env);
  if (!db) return message('Journal indisponible', 'La base des demandes n’est pas reliée à cet environnement.', 503);
  const donnees = await request.formData().catch(() => null);
  const statut = String(donnees?.get('statut') || '');
  if (!STATUTS.some(([v]) => v === statut)) return message('Choix inconnu', 'Revenez à la demande et touchez un des quatre boutons.', 400);
  const note = borner(String(donnees?.get('note') || ''), 1000);
  const maintenant = new Date().toISOString();
  const resultat = await db.prepare(
    'UPDATE demandes SET statut = ?, note = ?, appele_le = COALESCE(appele_le, ?), maj_le = ? WHERE id = ?'
  ).bind(statut, note, maintenant, maintenant, id).run();
  if (resultat?.meta && resultat.meta.changes === 0) return message('Demande introuvable', 'Cette demande n’existe pas ou plus.', 404);
  return new Response(null, { status: 303, headers: { Location: `/api/demandes/${id}?s=${encodeURIComponent(signature)}&fait=1`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

/* ---------------------------------------------------------------- Relevé */

const SEMAINES = 8;

/** Lundi (date de Paris, AAAA-MM-JJ) de la semaine d'un instant. */
function lundiParis(instant) {
  const parties = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  const jour = new Date(Date.UTC(Number(parties.year), Number(parties.month) - 1, Number(parties.day)));
  jour.setUTCDate(jour.getUTCDate() - ((jour.getUTCDay() + 6) % 7));
  return jour.toISOString().slice(0, 10);
}

const jourLisible = (aaaammjj) => new Date(`${aaaammjj}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function mediane(valeurs) {
  if (!valeurs.length) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(tri.length / 2);
  return tri.length % 2 ? tri[m] : Math.round((tri[m - 1] + tri[m]) / 2);
}

function mesurer(demandes) {
  const delais = demandes.filter((d) => d.appele_le).map((d) => delaiMinutes(d.recue_le, d.appele_le)).filter((m) => m !== null);
  const enMoinsDUneHeure = delais.filter((m) => m * 60000 <= UNE_HEURE).length;
  return {
    total: demandes.length,
    rappelees: delais.length,
    mediane: mediane(delais),
    uneHeure: enMoinsDUneHeure,
    rdv: demandes.filter((d) => d.statut === 'rdv').length,
  };
}

const part = (n, total) => (total ? `${n} sur ${total} (${Math.round((100 * n) / total)} %)` : '');

function ligneMesure(libelle, m) {
  return `<tr><td>${echapper(libelle)}</td><td>${m.total}</td><td>${m.rappelees}</td><td>${m.mediane === null ? '' : echapper(delaiLisible(m.mediane))}</td><td>${part(m.uneHeure, m.total)}</td><td>${m.rdv}</td></tr>`;
}

async function releve(request, env) {
  const comptes = await base(env);
  const db = await journal(env);
  if (!comptes || !db) return message('Journal indisponible', 'La base des demandes n’est pas reliée à cet environnement.', 503);
  const user = await utilisateurCourant(request, env, comptes);
  if (!user || user.role !== 'admin') {
    return message('Accès réservé', 'Ce relevé est réservé à l’agence. Connectez-vous d’abord à <a href="/winwin/">Trudaines WinWin</a> avec votre adresse d’administrateur, puis rouvrez cette page.', 403);
  }

  const maintenant = Date.now();
  const lundis = [lundiParis(maintenant)];
  for (let i = 1; i < SEMAINES; i++) {
    const d = new Date(`${lundis[0]}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 7 * i);
    lundis.push(d.toISOString().slice(0, 10));
  }
  const debut = new Date(Date.parse(`${lundis[SEMAINES - 1]}T00:00:00Z`) - 2 * UNE_HEURE).toISOString();
  const { results = [] } = await db.prepare('SELECT * FROM demandes WHERE recue_le >= ? ORDER BY recue_le DESC').bind(debut).all();
  const demandes = results.filter((d) => lundis.includes(lundiParis(d.recue_le)));

  const liens = new Map(await Promise.all(demandes.map(async (d) => [d.id, await lienDemande(env, d.id)])));
  const iso = new Date(maintenant).toISOString();

  const attente = demandes.filter((d) => !d.appele_le);
  const lignesAttente = attente.map((d) => `<tr>
    <td><a href="${echapper(liens.get(d.id) || '#')}">${echapper(d.prenom || 'Sans prénom')}</a><br><span class="discret">${echapper(genreLisible(d))}</span></td>
    <td>${d.telephone ? `<a href="tel:${echapper(d.telephone)}">${echapper(telephoneLisible(d.telephone))}</a>` : ''}</td>
    <td>${echapper(d.adresse || d.commune)}</td>
    <td>il y a ${echapper(delaiLisible(delaiMinutes(d.recue_le, iso)))}</td></tr>`).join('');

  const parSemaine = lundis.map((lundi) => ligneMesure(`Semaine du ${jourLisible(lundi)}`, mesurer(demandes.filter((d) => lundiParis(d.recue_le) === lundi)))).join('');
  const total = ligneMesure(`${SEMAINES} semaines`, mesurer(demandes));

  const toutes = demandes.map((d) => `<tr>
    <td>${echapper(dateLisible(d.recue_le))}</td>
    <td><a href="${echapper(liens.get(d.id) || '#')}">${echapper(d.prenom || 'Sans prénom')}</a></td>
    <td>${echapper(genreLisible(d))}</td><td>${echapper(d.commune)}</td>
    <td>${echapper(d.appele_le ? libelleStatut(d.statut) : 'À rappeler')}</td>
    <td>${d.appele_le ? echapper(delaiLisible(delaiMinutes(d.recue_le, d.appele_le))) : ''}</td></tr>`).join('');

  return page('Relevé des demandes', `
<p class="surtitre">Trudaines · Relevé des demandes</p>
<h1>Rappeler en moins d’une heure</h1>
<p>Demandes d’estimation et de rappel des ${SEMAINES} dernières semaines.</p>
<p>Le délai court de la demande au premier bouton touché sur sa page.</p>
<h2>À rappeler (${attente.length})</h2>
${attente.length ? `<div class="large"><table><thead><tr><th>Prénom</th><th>Téléphone</th><th>Adresse</th><th>Reçue</th></tr></thead><tbody>${lignesAttente}</tbody></table></div>` : '<p>Aucune demande en attente.</p>'}
<h2>Par semaine</h2>
<div class="large"><table><thead><tr><th>Semaine</th><th>Demandes</th><th>Rappelées</th><th>Délai médian</th><th>En moins d’une heure</th><th>Rendez-vous</th></tr></thead>
<tbody>${parSemaine}</tbody><tfoot>${total}</tfoot></table></div>
<h2>Toutes les demandes</h2>
${toutes ? `<div class="large"><table><thead><tr><th>Reçue</th><th>Prénom</th><th>Demande</th><th>Lieu</th><th>Statut</th><th>Délai</th></tr></thead><tbody>${toutes}</tbody></table></div>` : '<p>Aucune demande sur la période.</p>'}`);
}

/* ---------------------------------------------------------------- Aiguillage */

export async function onRequest({ request, env, params }) {
  try {
    const chemin = (Array.isArray(params.chemin) ? params.chemin : [params.chemin]).filter(Boolean).join('/');
    const methode = request.method;

    if (chemin === 'releve') {
      if (methode !== 'GET' && methode !== 'HEAD') return message('Méthode refusée', 'Ce relevé se consulte seulement.', 405);
      return await releve(request, env);
    }

    if (!identifiantValide(chemin)) return message('Demande introuvable', 'Cette adresse ne correspond à aucune demande.', 404);
    // Signature vérifiée avant toute lecture de la base : un lien deviné ou modifié ne montre rien.
    const signature = String(new URL(request.url).searchParams.get('s') || '');
    if (!(await signatureValide(env, chemin, signature))) return message('Lien non valide', 'Ce lien de demande n’est pas valide. Ouvrez celui du SMS ou de l’email.', 403);

    if (methode === 'GET' || methode === 'HEAD') return await fiche(env, chemin, signature, new URL(request.url).searchParams.get('fait') === '1');
    if (methode === 'POST') return await enregistrer(request, env, chemin, signature);
    return message('Méthode refusée', 'Action non prise en charge.', 405);
  } catch (erreur) {
    console.error('api/demandes', String(erreur && erreur.message ? erreur.message : erreur).slice(0, 200));
    return message('Erreur', 'Une erreur est survenue. Réessayez dans un instant.', 500);
  }
}

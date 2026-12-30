/**
 * Toute page introuvable renvoie à l'accueil, en 301.
 *
 * Choix de Samy (11 octobre 2026) : une ancienne adresse de trudaines.com ou
 * un lien cassé mène à l'accueil, qui porte le téléphone, l'adresse électronique
 * et le lien vers /contact. Les anciennes adresses connues gardent leur
 * redirection précise dans public/_redirects, appliquée avant ce filet.
 *
 * Un fichier introuvable (image, script, flux, PDF) garde sa 404 : renvoyer une
 * page HTML à la place d'une image ne servirait personne. Seules les requêtes
 * GET et HEAD sont concernées ; les formulaires gardent leurs réponses.
 *
 * Exception, en 410 (supprimée pour de bon) : les fiches de l'ancien site dont
 * le bien n'existe plus et qui n'ont pas de redirection précise. Search
 * Console lisait leur renvoi vers /acheter ou l'accueil comme une « soft 404 » ;
 * le 410 les fait sortir de l'index sans toucher aux redirections précises.
 */
const FICHIER = /\.(?:avif|webp|jpe?g|png|gif|svg|ico|css|js|mjs|map|json|xml|txt|pdf|mp3|mp4|woff2?|ttf)$/i;

const supprimee = () =>
  new Response('Cette page n\'existe plus.', {
    status: 410,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });

/** Fiche de l'ancien site : /vente/<ville>/<type>/<numéro-titre>. */
const ANCIENNE_FICHE = /^\/vente\/[^/]+\/[^/]+\/[^/]+\/?$/;

import { suspect } from './_lib/brevo.js';
import { coordonneesRecues } from './_lib/demandes.js';
import { compter, estHumain, noterBlocage, reseau, sansPreuveAdmis, verdictTurnstile } from './_lib/garde.js';

const HOTE_WINWIN = 'winwin.trudaines.com';
/** Tapée par habitude : elle mène à la même page, sans perdre le code ni le prénom d'une invitation. */
const HOTE_WINWIN_WWW = `www.${HOTE_WINWIN}`;

/** Seules adresses qui acceptent un envoi : celles que le public connaît, jamais une adresse technique. */
const HOTES_OFFICIELS = new Set(['www.trudaines.com', HOTE_WINWIN]);
const estLocal = (hote) => /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(hote);

/** Un CV de 4 Mo et une note vocale de 6 Mo tiennent dans 11 Mo ; tout autre envoi, dans 256 Ko. */
const TAILLE_CANDIDATURE = 11 * 1024 * 1024;
const TAILLE_COURANTE = 256 * 1024;

/*
 * Formulaires : au plus 6 envois par adresse IP et par quart d'heure. Un visiteur réel en
 * fait un ou deux ; les rafales de robots (une centaine en une seconde, nuits du 12 et du
 * 13 novembre 2026) s'arrêtent là, avant tout appel à Brevo.
 */
const ENVOIS_PAR_IP = 6;
const FENETRE_SECONDES = 900;

const refus = (message, statut) =>
  new Response(JSON.stringify({ ok: false, message }), {
    status: statut,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/*
 * Preuve d'humain, exigée partout par défaut (functions/_lib/garde.js). Deux familles d'exceptions,
 * et pas une de plus sans test :
 *
 * SIGNEES : la page est ouverte depuis un lien signé reçu par email ou par SMS, qui vaut preuve.
 *
 * TOLEREES : un vendeur ou un acquéreur dont le navigateur bloque le contrôle doit pouvoir nous joindre.
 * Du 17 au 21 novembre 2026, un contrôle mal réglé avait fait refuser toutes les demandes. Sa demande
 * arrive donc à l'agence, signalée « contrôle non passé », mais aucun email ne part vers l'adresse
 * saisie et aucune liste ne la reçoit. Leur nombre est plafonné pour tout le site.
 *
 * Réserve des vendeurs pleine entre les coordonnées et la demande complète d'un même vendeur : la seconde est confiée
 * aux contacts à vérifier (functions/_lib/demandes.js), cinq par jour au plus.
 */
const SIGNEES = /^\/api\/(?:demandes\/[^/]+|inscription)$/;
const TOLEREES = new Map([['/api/estimation', 'vendeurs'], ['/api/rappel', 'vendeurs'], ['/api/contact', 'autres'], ['/api/visite', 'autres']]);

const NOUS_APPELER = 'ou de nous appeler au 06 20 46 59 12.';

/*
 * Aucun lien ni code dans un formulaire : ni adresse web, ni balise, ni script. Un prospect, un
 * concurrent ou un robot ne peut pas faire transiter un lien par le site (appât relayé, nuits
 * des 12 et 13 novembre 2026), ni glisser du code dans les emails de l'agence. Seul le champ
 * LinkedIn des candidatures accepte une adresse, et seulement vers linkedin.com.
 * Le visiteur voit pourquoi son envoi est refusé et peut le corriger.
 */
const LIEN = /(?:https?:\/\/|ftp:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|ru|su|io|ly|me|link|site|top|xyz|info|biz|click|online|shop|app|dev|co|cc|tk)\/)/i;
const CODE = /<\s*\/?\s*[a-z!][^>]*>|javascript\s*:|data\s*:\s*text\/html|\[\/?(?:url|link|a)\b/i;
const CHAMPS_LIBRES = new Set(['cf-turnstile-response', 'origine', 'contexte']);
const LINKEDIN = /^\s*(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s<>"']*\s*$/i;

function contenuInterdit(donnees) {
  for (const [champ, valeur] of donnees.entries()) {
    if (typeof valeur !== 'string' || CHAMPS_LIBRES.has(champ)) continue;
    if (CODE.test(valeur)) return 'code';
    if (champ === 'linkedin') {
      if (valeur.trim() && !LINKEDIN.test(valeur)) return 'lien';
      continue;
    }
    if (LIEN.test(valeur)) return 'lien';
  }
  return null;
}

async function controler(context, chemin) {
  const { request, env } = context;
  const adresse = new URL(request.url);
  const local = estLocal(adresse.hostname);
  if (!local && !HOTES_OFFICIELS.has(adresse.hostname)) return refus('Ce formulaire répond uniquement sur www.trudaines.com.', 403);

  const taille = Number(request.headers.get('content-length')) || 0;
  if (taille > (chemin === '/api/candidature' ? TAILLE_CANDIDATURE : TAILLE_COURANTE)) {
    return refus(`Votre envoi est trop lourd. Merci de l'alléger, ${NOUS_APPELER}`, 413);
  }

  // L'application WinWin envoie du JSON : elle applique la même garde, action par action.
  if (chemin.startsWith('/api/winwin/')) return null;

  const signee = SIGNEES.test(chemin);
  const ip = request.headers.get('CF-Connecting-IP') || 'inconnue';
  /*
   * Lien « appelé » des demandes : Samy note dix appels d'affilée depuis son téléphone. Ses envois ne
   * comptent pas dans la limite de six ; chacun exige la signature du lien, vérifiée avant la base.
   */
  if (!signee && (await compter(`formulaire-${reseau(ip)}`, FENETRE_SECONDES)) > ENVOIS_PAR_IP) {
    context.waitUntil?.(noterBlocage(env, 'rythme'));
    return refus("Trop d'envois depuis votre connexion. Merci de réessayer dans un quart d'heure ou de nous appeler.", 429);
  }

  const donnees = await request.clone().formData().catch(() => null);
  if (!donnees) return refus('Format non accepté.', 415);
  const interdit = contenuInterdit(donnees);
  if (interdit) {
    context.waitUntil?.(noterBlocage(env, interdit));
    return refus(
      interdit === 'lien'
        ? `Pour votre sécurité, les liens ne sont pas acceptés dans nos formulaires. Merci de les retirer, ${NOUS_APPELER}`
        : `Votre message contient des caractères non acceptés. Merci de le reformuler, ${NOUS_APPELER}`,
      400,
    );
  }
  if (signee) return null;

  const jeton = String(donnees.get('cf-turnstile-response') || '');
  const verdict = await verdictTurnstile(env, jeton, ip === 'inconnue' ? '' : ip, local);
  context.data.humain = estHumain(verdict);
  if (context.data.humain) return null;

  // Un envoi vide ou signé d'un robot ne prend la place de personne dans la réserve.
  const tolere = verdict !== 'faux' && TOLEREES.has(chemin) && !suspect(donnees);
  const rappelable = String(donnees.get('prenom') || '').trim() && String(donnees.get('telephone') || '').replace(/\D/g, '').length >= 9;
  if (tolere && !rappelable) return refus('Merci de compléter tous les champs obligatoires, dont votre téléphone.', 400);
  if (tolere && (await sansPreuveAdmis(env, TOLEREES.get(chemin)))) {
    console.warn(`Demande sans preuve d'humain (${verdict}) transmise à l'agence seule : ${chemin}`);
    return null;
  }
  if (tolere && chemin === '/api/estimation' && donnees.get('etape') !== 'contact' && (await coordonneesRecues(env, donnees.get('telephone')))) {
    context.data.aVerifier = true;
    return null;
  }
  console.warn(`Envoi refusé, preuve d'humain : ${verdict}, ${chemin}`);
  // scripts/sentinelle.mjs frappe chaque matin aux portes : son refus n'est pas une attaque.
  if (donnees.get('societe') !== 'sentinelle') context.waitUntil?.(noterBlocage(env, verdict === 'faux' ? 'jeton-faux' : tolere ? 'plafond' : 'jeton'));
  return refus(`La vérification anti-robot n'a pas abouti. Merci de réessayer dans quelques secondes, ${NOUS_APPELER}`, 403);
}

/** Adresse lue comme Cloudflare la lit pour choisir une fonction : sans distinguer les capitales. */
function cheminLu(chemin) {
  let lu = chemin;
  try { lu = decodeURIComponent(chemin); } catch { /* adresse mal codée : gardée telle quelle */ }
  return lu.toLowerCase().replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1');
}

/* Invitation au nom d'une personne (/pour/Claire) : WhatsApp montre « Claire, une invitation pour vous ». */
const PRENOM_INVITE = /^\p{L}[\p{L}' -]{0,23}$/u;
async function invitationNommee(context, chemin) {
  let prenom = '';
  try { prenom = decodeURIComponent(chemin.slice('/pour/'.length)); } catch { /* Adresse abîmée. */ }
  if (!PRENOM_INVITE.test(prenom)) return Response.redirect(`https://${HOTE_WINWIN}/`, 302);
  const page = await context.env.ASSETS.fetch(new Request(new URL('/winwin/', context.request.url)));
  const titre = `${prenom.charAt(0).toUpperCase()}${prenom.slice(1)}, une invitation pour vous`;
  const html = (await page.text()).replace(/(<meta property="og:title" content=")[^"]*/, (_, debut) => debut + titre);
  const entetes = new Headers(page.headers);
  for (const nom of ['etag', 'content-length', 'last-modified']) entetes.delete(nom);
  entetes.set('Cache-Control', 'no-cache');
  return new Response(html, { status: page.status, headers: entetes });
}

export async function onRequest(context) {
  const { method, url } = context.request;
  const { hostname, pathname: chemin, search } = new URL(url);
  if (hostname === HOTE_WINWIN_WWW) return Response.redirect(`https://${HOTE_WINWIN}${chemin}${search}`, 301);
  /*
   * winwin.trudaines.com n'ouvre que l'application des prescripteurs : sa racine sert /winwin/,
   * toute autre page renvoie au site, pour qu'il n'existe jamais deux adresses du même contenu.
   */
  // Le relevé des demandes (/api/demandes/releve) lit la session WinWin : il s'ouvre aussi sur cet hôte.
  if (hostname === HOTE_WINWIN && !chemin.startsWith('/api/winwin/') && !chemin.startsWith('/api/demandes/')) {
    if (chemin === '/') return context.env.ASSETS.fetch(new Request(new URL('/winwin/', url), context.request));
    if (chemin.startsWith('/pour/')) return invitationNommee(context, chemin);
    return Response.redirect(`https://www.trudaines.com${chemin}`, 302);
  }
  // Tout ce qui n'est pas une lecture passe par la garde, quelle que soit l'adresse. Le connecteur /mcp ne fait que lire.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && cheminLu(chemin) !== '/mcp') {
    context.data = context.data || {};
    const reponseGarde = await controler(context, cheminLu(chemin));
    if (reponseGarde) return reponseGarde;
  }
  const reponse = await context.next();
  if (ANCIENNE_FICHE.test(chemin) && reponse.status === 301) {
    const cible = new URL(reponse.headers.get('location') ?? '/', url).pathname;
    if (cible === '/acheter' || cible === '/') return supprimee();
  }
  if (reponse.status !== 404 || (method !== 'GET' && method !== 'HEAD')) return reponse;
  const adresse = new URL(url);
  /*
   * /.well-known/ : adresses lues par des machines, jamais par un visiteur. Les assistants
   * (Claude, ChatGPT) y cherchent si le connecteur /mcp demande une connexion ; une
   * redirection vers l'accueil leur ferait croire que oui et bloquerait l'ajout.
   */
  if (FICHIER.test(adresse.pathname) || adresse.pathname.startsWith('/api/') || adresse.pathname.startsWith('/.well-known/')) return reponse;
  return Response.redirect(`${adresse.origin}/`, 301);
}

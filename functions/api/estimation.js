import {
  reponse, champsManquants, emailValide, envoyerEmail, embaser, optIn, envoyerSmsAgence,
  liste, gabaritNotification, gabaritClient, telephoneInternational, expediteurNotifications, saluer,
} from '../_lib/brevo.js';
import {
  noterDemande, lienDemande, texteSms, communeDepuis, telephoneAccepte, trierVendeur, refuserAuDela, prendreSuite, rendreSuite, nonParvenue,
} from '../_lib/demandes.js';
import { nomDeRue } from '../_lib/rues.js';

/*
 * Coordonnées exigées pour la demande complète (choix de Samy du 9 décembre 2026) : un email
 * valable, pas une adresse jetable, et un numéro complet (telephoneAccepte). Sans eux, pas
 * d'estimation : la fourchette ne s'affiche qu'après un envoi accepté.
 */
const JETABLES = /(^|\.)(yopmail\.(com|fr|net)|mailinator\.com|jetable\.org|trashmail\.(com|fr)|guerrillamail\.com|10minutemail\.com|tempmail\.\w+|temp-mail\.org|test\.(com|fr))$/i;

function emailAccepte(email) {
  return emailValide(email) && !JETABLES.test(email.split('@')[1] || '');
}

/* « 3 » et « 7 » deviennent « 3e étage, immeuble de 7 étages » ; 0 est le rez-de-chaussée. */
function etageLisible(etage, etages) {
  if (!etage) return '';
  const n = Number(etage);
  const libelle = !Number.isFinite(n) ? etage : n === 0 ? 'Rez-de-chaussée' : n === 1 ? '1er étage' : `${n}e étage`;
  const total = Number(etages);
  if (!etages || !Number.isFinite(total)) return libelle;
  return `${libelle}, immeuble de ${total} étage${total > 1 ? 's' : ''}${total >= 9 ? ' (grande hauteur, souvent après 1950)' : ''}`;
}

/*
 * Tri des demandes d'après l'étape « Ce bien et vous ». Un projet de vente compte même sans
 * la case propriétaire : un enfant ou un héritier vend souvent pour un parent (rue Bayen, octobre 2026),
 * le libellé le signale pour que l'appel commence par la question. Pas de projet, une vente déjà
 * faite ou une location : quelqu'un qui vérifie un prix, sans promesse d'appel dans sa confirmation.
 */
/* Vend dans les trois mois : à rappeler en premier. Le libellé ouvre l'objet de l'email et le SMS. */
const VENTE_PRESSEE = ['Vente commencée', 'Dès que possible', 'Moins de 3 mois'];
const SANS_VENTE = ['Pas de projet', 'Vient de vendre', 'Mise en location'];

function priorite(proprietaire, horizon) {
  const nonProprietaire = proprietaire === 'Non' ? ', NON PROPRIÉTAIRE' : '';
  if (VENTE_PRESSEE.includes(horizon)) return { libelle: `VENDEUR PRESSÉ, 3 MOIS${nonProprietaire}`, vendeur: true, presse: true };
  if (horizon === '3 à 6 mois') return { libelle: `VENDEUR 3 À 6 MOIS${nonProprietaire}`, vendeur: true };
  if (horizon === 'Plus de 6 mois') return { libelle: `VENDEUR PLUS DE 6 MOIS${nonProprietaire}`, vendeur: true };
  if (horizon === 'Mise en location') return { libelle: 'CURIOSITÉ, LOCATION', vendeur: false };
  if (SANS_VENTE.includes(horizon)) return { libelle: 'CURIOSITÉ', vendeur: false };
  // Horizon absent ou ancien libellé : traité en vendeur, l'appel tranchera.
  return { libelle: 'À QUALIFIER', vendeur: true };
}

/*
 * Coordonnées reçues à la deuxième étape du formulaire (data-envoi-contact) : l'agence est prévenue
 * aussitôt, par SMS et par email, même si le visiteur s'arrête avant la fin. Choix de Samy du
 * 26 novembre 2026, après trois semaines sans demande : un contact pris tôt vaut mieux qu'une
 * estimation complète qui n'arrive jamais. Ni confirmation au visiteur, ni inscription Brevo à ce
 * stade : elles partent avec la demande complète.
 */
async function contactRecu(request, env, donnees, tri) {
  const valeur = (champ) => String(donnees.get(champ) || '').trim();
  // Email facultatif (choix de Samy du 26 novembre 2026) : le téléphone suffit pour rappeler.
  const manquants = champsManquants(donnees, ['adresse', 'prenom', 'telephone']);
  const emailSaisi = valeur('email');
  if (manquants.length || valeur('telephone').replace(/\D/g, '').length < 9 || (emailSaisi && !emailValide(emailSaisi))) {
    return reponse(request, { ok: false, message: 'Merci de compléter vos coordonnées.' }, 400);
  }
  const auDela = await refuserAuDela(request, env, tri, valeur('telephone'));
  if (auDela) return auDela;
  const nomComplet = [valeur('prenom'), valeur('nom')].filter(Boolean).join(' ');
  const lignes = [
    ['Adresse', valeur('adresse')],
    ['Type de bien', valeur('type') || 'Appartement'],
    ['Nom', nomComplet],
    ['Email', valeur('email') || 'Non donné'],
    ['Téléphone', valeur('telephone')],
    ['Secteur', valeur('secteur')],
    ['Quartier', valeur('quartier')],
    ['Page d’origine', valeur('origine')],
    ['Accord pour être recontacté', valeur('accordRappel') === 'oui' ? 'Oui' : 'Non'],
    ['Lettre des prix (2 fois par an)', valeur('consentement') === 'oui' ? 'Oui' : 'Non'],
    tri.mention,
  ];
  // Journal et lien « appelé » : sans base liée, la demande part comme avant, sans lien.
  const id = await noterDemande(env, {
    genre: 'estimation', etape: 'commencee', prenom: valeur('prenom'), telephone: valeur('telephone'), email: emailSaisi,
    adresse: valeur('adresse'), commune: communeDepuis(valeur('adresse'), valeur('secteur')),
  });
  const lien = await lienDemande(env, id);
  const ecrit = await envoyerEmail(env, {
    sujet: `${tri.objet}ESTIMATION COMMENCÉE · ${valeur('adresse')} · ${nomComplet} · ${valeur('telephone')}`,
    html: gabaritNotification('Estimation commencée : coordonnées reçues. Le détail du bien suit s’il termine.', lignes, lien ? { texte: 'Noter l’appel', url: lien } : undefined),
    repondreA: valeur('email') || undefined,
    expediteur: expediteurNotifications(env),
  }).catch(() => null);
  const sonne = await envoyerSmsAgence(env, texteSms(`${tri.sms}Estimation commencée : ${nomComplet} ${valeur('telephone')}, ${valeur('adresse')}`, lien), tri.humain);
  // Ni email ni SMS : le navigateur renvoie ces coordonnées à l'étape suivante.
  if (!ecrit && !sonne) return nonParvenue(request);
  return reponse(request, { ok: true, message: 'Coordonnées reçues' });
}

export async function onRequestPost({ request, env, data }) {
  try {
    const donnees = await request.formData();
    const tri = trierVendeur(request, donnees, data);
    if (tri.refus) return tri.refus;
    if (String(donnees.get('etape') || '') === 'contact') return await contactRecu(request, env, donnees, tri);
    const { humain } = tri;

    // Étage et ascenseur n'existent que pour un appartement : le formulaire les retire pour une maison.
    const type = String(donnees.get('type') || 'Appartement').trim();
    /*
     * Depuis le 9 décembre 2026 (choix de Samy), la demande complète exige email, téléphone valables et
     * l'accord de rappel. Une demande qui en manque est refusée : pas de fourchette affichée. Ses
     * coordonnées partielles ont déjà pu arriver à l'agence par l'étape « contact ». Chambres et salles de
     * bain sont facultatives depuis le 30 décembre 2026 : elles n'entrent pas dans la fourchette.
     */
    const requis = ['adresse', 'surface', 'pieces', 'prenom', 'telephone', 'email'];
    if (['Appartement', 'Duplex', 'Loft ou atelier'].includes(type)) requis.push('etage', 'ascenseur');
    const manquants = champsManquants(donnees, requis);
    const emailSaisi = String(donnees.get('email') || '').trim();
    if (manquants.length) {
      return reponse(request, { ok: false, message: 'Merci de compléter tous les champs obligatoires, dont votre email et votre téléphone.' }, 400);
    }
    if (!emailAccepte(emailSaisi)) {
      return reponse(request, { ok: false, message: 'Votre adresse email semble incorrecte. Vérifiez-la : l’estimation y est envoyée.' }, 400);
    }
    if (!telephoneAccepte(String(donnees.get('telephone') || ''))) {
      return reponse(request, { ok: false, message: 'Votre numéro de téléphone semble incomplet. Vérifiez-le pour recevoir l’estimation.' }, 400);
    }
    if (String(donnees.get('accordRappel') || '') !== 'oui') {
      return reponse(request, { ok: false, message: 'Merci de cocher la case qui nous permet de vous recontacter au sujet de votre estimation.' }, 400);
    }

    const auDela = await refuserAuDela(request, env, tri, donnees.get('telephone'));
    if (auDela) return auDela;

    const valeur = (champ) => String(donnees.get(champ) || '').trim();
    const prenom = valeur('prenom');
    // Le nom n'est plus demandé par le formulaire : il ne reste que s'il arrive d'un ancien envoi.
    const nomComplet = [prenom, valeur('nom')].filter(Boolean).join(' ');
    const email = valeur('email');

    const lignes = [
      ['Adresse', valeur('adresse')],
      ['Type de bien', valeur('type') || 'Appartement'],
      ['Surface', `${valeur('surface')} m²`],
      ['Pièces', valeur('pieces')],
      ['Chambres', valeur('chambres')],
      ['Terrain', valeur('terrain') ? `${valeur('terrain')} m²` : ''],
      ['Salles de bain', valeur('sallesDeBain')],
      ['État', valeur('etat')],
      ['DPE', valeur('dpe')],
      ['Extérieur', ['Balcon', 'Terrasse'].includes(valeur('exterieur')) ? `${valeur('exterieur')}${valeur('surfaceExterieure') ? ` de ${valeur('surfaceExterieure')} m²` : ''}` : valeur('exterieur')],
      ['Atouts', donnees.getAll('atouts').map((a) => String(a).trim()).filter(Boolean).join(', ')],
      ['Étage', etageLisible(valeur('etage'), valeur('etages'))],
      ['Ascenseur', valeur('ascenseur')],
      ['Propriétaire', valeur('proprietaire')],
      ['Le bien est', valeur('usage')],
      ['Projet de vente', valeur('horizon')],
      // Fourchette affichée après l'envoi, le cas échéant : savoir
      // ce que le propriétaire a eu sous les yeux change la première phrase de l'appel.
      ['Fourchette vue sur le site', valeur('fourchette') || 'Non calculée'],
      ['Secteur', valeur('secteur')],
      ['Quartier', valeur('quartier')],
      // Page quartier ou rue d'où part la demande : dit à l'agence ce que le visiteur lisait.
      ['Page d’origine', valeur('origine')],
      ['Nom', nomComplet],
      ['Email', email || 'Non donné'],
      ['Téléphone', valeur('telephone')],
      ['Message', valeur('message')],
      ['Accord pour être recontacté', valeur('accordRappel') === 'oui' ? 'Oui' : 'Non'],
      ['Lettre des prix (2 fois par an)', valeur('consentement') === 'oui' ? 'Oui' : 'Non'],
      tri.mention,
    ];

    const { libelle, vendeur, presse } = priorite(valeur('proprietaire'), valeur('horizon'));

    // Contrôle non passé : les coordonnées acceptées sont réservées, et rendues si rien ne part, pour un nouvel essai.
    if (!humain) tri.ligne ||= await prendreSuite(env, valeur('telephone'));

    // Même ligne que l'étape « contact » du même téléphone dans les 24 heures, sinon une nouvelle.
    const id = await noterDemande(env, {
      genre: 'estimation', etape: 'complete', prenom, telephone: valeur('telephone'), email,
      adresse: valeur('adresse'), commune: communeDepuis(valeur('adresse'), valeur('secteur')),
      horizon: valeur('horizon'), proprietaire: valeur('proprietaire'), ligne: tri.ligne?.id,
    });
    const lien = await lienDemande(env, id);

    const ecrit = await envoyerEmail(env, {
      sujet: `${tri.objet}${libelle} · Estimation · ${valeur('adresse')} · ${valeur('fourchette') || valeur('horizon') || 'horizon non précisé'}`,
      html: gabaritNotification(`Nouvelle demande d’estimation : ${libelle}`, lignes, lien ? { texte: 'Noter l’appel', url: lien } : undefined),
      repondreA: email || undefined,
      expediteur: expediteurNotifications(env),
    }).catch(() => null);

    /*
     * Un SMS pour chaque demande, vendeur ou non. Du 3 au 26 novembre 2026, seul un projet de vente
     * en déclenchait un. Or deux des quatre demandes d'octobre disaient « pas de projet » et valaient
     * un appel. Le libellé en tête du SMS dit déjà la priorité. Depuis le 18 décembre 2026, le SMS
     * tient en 160 signes avec le lien « appelé » : le détail du bien est dans l'email et sur la page du lien.
     */
    const sonne = await envoyerSmsAgence(env, texteSms(`${tri.sms}${libelle} : ${nomComplet} ${valeur('telephone')}, ${valeur('adresse')}, ${valeur('surface')} m2, ${valeur('pieces')} p.${vendeur ? '' : ' A qualifier.'}`, lien), humain);

    await embaser(env, {
      email: email || undefined,
      attributs: {
        PRENOM: prenom,
        NOM: valeur('nom'),
        SMS: telephoneInternational(valeur('telephone')),
        ADRESSE_BIEN: valeur('adresse'),
        TYPE_BIEN: valeur('type'),
        SURFACE: valeur('surface'),
        PIECES: valeur('pieces'),
        HORIZON_VENTE: valeur('horizon'),
        SECTEUR: valeur('secteur'),
        ORIGINE: 'Formulaire estimation',
        ...optIn(donnees),
      },
      listes: liste(env, 'vendeurs'),
    }, humain);

    // Ni email ni SMS à l'agence : « demande enregistrée » serait faux.
    if (!ecrit && !sonne) {
      await rendreSuite(env, tri);
      return nonParvenue(request);
    }

    /*
     * La fourchette vue à l'écran, redonnée dans l'email du vendeur : seulement si elle a la
     * forme exacte qu'écrit le site (« 380 000 € à 440 000 € (rue) »), jamais un texte libre.
     */
    const vue = /^([\d\s]+ €) à ([\d\s]+ €) \((rue|arrondissement|commune)\)$/.exec(valeur('fourchette').replace(/[\u00a0\u202f]/g, ' '));
    const phraseFourchette = vue
      ? `Votre fourchette, calculée sur les ventes signées ${vue[3] === 'rue' ? 'de votre rue' : vue[3] === 'commune' ? 'de votre commune' : 'de votre arrondissement'} et ajustée selon l'étage, l'ascenseur, la taille, l'état et l'extérieur : ${vue[1]} à ${vue[2]}. Elle ne voit ni le plan, ni la vue, ni la copropriété : c'est ce que la visite précise.`
      : '';

    /*
     * Confirmation selon le projet. Le vendeur est rappelé sous 24 heures ouvrées et son avis de
     * valeur est offert. Qui vérifie un prix reçoit la page de sa rue et le guide ; l'avis de valeur
     * écrit lui coûte 300 € TTC, déduits des honoraires si la vente nous est confiée ensuite.
     */
    const base = env.SITE_URL || new URL(request.url).origin;
    // Identifiant de la rue posé par le formulaire quand l'adresse tombe sur une voie mesurée.
    const rue = (await nomDeRue(request, env, valeur('rue'))) ? valeur('rue') : '';
    const pagePrix = rue ? `${base}/prix-immobilier/${rue}` : `${base}/prix-immobilier`;

    const paragraphes = vendeur
      ? [
        presse
          ? 'Votre demande d’estimation vient de nous parvenir. Votre vente est proche : je vous rappelle dès que possible, au plus tard sous 24 heures ouvrées, pour convenir de la visite.'
          : 'Votre demande d’estimation vient de nous parvenir. Je vous rappelle sous 24 heures ouvrées pour convenir d’un rendez-vous de visite.',
        phraseFourchette,
        'La visite dure environ quarante-cinq minutes. Vous recevez ensuite un avis de valeur écrit, qui cite ses comparables et assume une fourchette de prix. Il vous est offert si vous vendez dans les trois mois, et il vous appartient, même si vous décidez de ne pas vendre.',
        'Si votre projet est urgent, appelez-moi directement au 06 20 46 59 12.',
      ]
      : [
        'Votre demande d’estimation vient de nous parvenir. Merci.',
        phraseFourchette,
        rue
          ? `Les ventes signées de votre rue et leur prix au mètre carré sont réunis sur cette page : ${pagePrix}`
          : `Les prix des ventes signées, rue par rue, sont réunis sur cette page : ${pagePrix}`,
        `Notre guide « Bien vendre à Paris en 2026 » explique ce qui fait le prix d’un appartement et comment se déroule une vente : ${base}/guides/bien-vendre-paris-2026.pdf`,
        'Si vous souhaitez un avis de valeur écrit, établi après visite, sans projet de vente, il est facturé 300 € TTC, intégralement déduits de nos honoraires si vous nous confiez ensuite la vente. Si vous vendez dans les trois mois, il est offert : répondez simplement à cet email ou appelez-moi au 06 20 46 59 12.',
      ];

    let confirmation = null;
    if (email) {
      confirmation = await envoyerEmail(env, {
        destinataire: email,
        sujet: 'Votre demande d’estimation est bien reçue',
        html: gabaritClient(saluer(prenom), paragraphes),
        humain,
      }).catch(() => null);
    }

    return reponse(request, { ok: true, message: 'Demande enregistrée', complements: { email: Boolean(confirmation) } });
  } catch (erreur) {
    console.error('api/estimation', erreur);
    return reponse(
      request,
      { ok: false, message: 'L’envoi a échoué. Appelez-nous au 06 20 46 59 12, nous traiterons votre demande directement.' },
      500
    );
  }
}

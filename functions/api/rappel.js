import {
  reponse, champsManquants, emailValide, envoyerEmail, embaser, optIn, envoyerSmsAgence,
  liste, gabaritNotification, gabaritClient, telephoneInternational, telephoneLisible, borner, expediteurNotifications,
  saluer,
} from '../_lib/brevo.js';
import { noterDemande, lienDemande, texteSms, communeDepuis, trierVendeur, refuserAuDela, nonParvenue } from '../_lib/demandes.js';

/**
 * Demande de rappel par Samy, l'autre voie du formulaire d'estimation.
 *
 * Le moins de champs possible : prénom et téléphone, l'adresse et l'email sont
 * facultatifs. L'agence est prévenue par email et par SMS ; la demande est aussi
 * enregistrée dans Brevo, par l'email s'il est donné, sinon par le téléphone.
 * Demander à être rappelé suffit : aucune case à cocher, et donc aucune
 * inscription aux envois d'information (OPT_IN reste faux).
 */
/* Projet de vente, facultatif : les libellés du formulaire d'estimation, pour un seul relevé. */
const HORIZONS = ['Moins de 3 mois', '3 à 6 mois', 'Plus de 6 mois'];
const MOMENTS = ['Dès que possible', 'Le matin', 'À midi', 'En fin de journée', 'Le samedi'];

export async function onRequestPost({ request, env, data }) {
  try {
    const donnees = await request.formData();
    const tri = trierVendeur(request, donnees, data);
    if (tri.refus) return tri.refus;
    const { humain } = tri;

    const valeur = (champ) => borner(String(donnees.get(champ) || '').trim(), 200);
    const telephone = valeur('telephone');
    const email = valeur('email');
    const manquants = champsManquants(donnees, ['prenom', 'telephone']);
    if (
      manquants.length || telephone.replace(/\D/g, '').length < 9 || (email && !emailValide(email))
    ) {
      return reponse(request, { ok: false, message: 'Merci d’indiquer votre prénom et un numéro de téléphone valide.' }, 400);
    }
    const auDela = await refuserAuDela(request, env, tri, telephone);
    if (auDela) return auDela;

    const prenom = valeur('prenom');
    const moment = MOMENTS.includes(valeur('moment')) ? valeur('moment') : 'Dès que possible';
    const adresse = valeur('adresse');
    const horizon = HORIZONS.includes(valeur('horizon')) ? valeur('horizon') : '';
    const presse = horizon === 'Moins de 3 mois';

    // Journal et lien « appelé » : sans base liée, la demande part comme avant, sans lien.
    const id = await noterDemande(env, {
      genre: 'rappel', etape: 'complete', prenom, telephone, email, adresse,
      commune: communeDepuis(adresse, valeur('secteur')), moment, horizon,
    });
    const lien = await lienDemande(env, id);

    const ecrit = await envoyerEmail(env, {
      sujet: `${tri.objet}${presse ? 'VENDEUR PRESSÉ, 3 MOIS · ' : ''}Rappel demandé · ${prenom} · ${telephone} · ${moment}`,
      html: gabaritNotification('Un propriétaire demande à être rappelé', [
        ['Prénom', prenom],
        ['Téléphone', telephone],
        ['Moment souhaité', moment],
        ['Projet de vente', horizon],
        ['Adresse du bien', adresse],
        ['Email', email],
        ['Secteur', valeur('secteur')],
        ['Page d’origine', valeur('origine')],
        // Venu de « Samy vous rappelle », sous le champ email de l'estimation.
        ['Parcours', valeur('parcours') === 'estimation' ? 'A commencé une estimation en ligne, puis a préféré être rappelé.' : ''],
        tri.mention,
      ], lien ? { texte: 'Noter l’appel', url: lien } : undefined),
      repondreA: email || undefined,
      expediteur: expediteurNotifications(env),
    }).catch(() => null);

    const sonne = await envoyerSmsAgence(env, texteSms(`${tri.sms}${presse ? 'VENDEUR PRESSÉ, 3 MOIS : ' : ''}Rappel demandé : ${prenom} ${telephone}, ${moment.toLowerCase()}${adresse ? `, ${adresse}` : ''}`, lien), humain);

    await embaser(env, {
      email: email || undefined,
      attributs: {
        PRENOM: prenom,
        SMS: telephoneInternational(telephone),
        ADRESSE_BIEN: adresse,
        SECTEUR: valeur('secteur'),
        ORIGINE: 'Demande de rappel',
        ...optIn(donnees),
      },
      listes: liste(env, 'vendeurs'),
    }, humain);

    // Ni email ni SMS à l'agence : promettre un rappel serait faux.
    if (!ecrit && !sonne) return nonParvenue(request);

    if (email) {
      await envoyerEmail(env, {
        destinataire: email,
        sujet: 'Votre demande de rappel est bien reçue',
        humain,
        html: gabaritClient(saluer(prenom), [
          // Le numéro est relu et réécrit : « 06… ou gagnez sur… » n'y passerait pas.
          `Votre demande est bien arrivée. Je vous rappelle${telephoneLisible(telephone) ? ` au ${telephoneLisible(telephone)}` : ''}, ${moment.toLowerCase()}, en jours ouvrés.`,
          'Si c’est urgent, vous pouvez aussi m’appeler directement au 06 20 46 59 12.',
        ]),
      }).catch(() => null);
    }

    return reponse(request, { ok: true, message: 'Demande de rappel enregistrée' });
  } catch (erreur) {
    console.error('api/rappel', erreur);
    return reponse(request, { ok: false, message: 'L’envoi a échoué. Appelez-moi au 06 20 46 59 12.' }, 500);
  }
}

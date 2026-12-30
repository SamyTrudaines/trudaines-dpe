import {
  reponse, suspect, champsManquants, emailValide, envoyerEmail, embaser, optIn, envoyerSmsAgence,
  liste, gabaritNotification, gabaritClient, telephoneInternational, ligneControle, saluer,
} from '../_lib/brevo.js';
import { texteSms, inviterAAppeler, nonParvenue } from '../_lib/demandes.js';

export async function onRequestPost({ request, env, data }) {
  const humain = data?.humain === true;
  try {
    const donnees = await request.formData();
    // Champ caché rempli chez un visiteur vérifié : rien n'est transmis, et il est invité à appeler.
    if (suspect(donnees, humain)) return humain && String(donnees.get('controle') || '').trim() ? inviterAAppeler(request) : reponse(request, { ok: true, message: 'Reçu' });

    const manquants = champsManquants(donnees, ['prenom', 'nom', 'email', 'telephone', 'sujet', 'message']);
    if (manquants.length || !emailValide(donnees.get('email'))) {
      return reponse(request, { ok: false, message: 'Merci de compléter tous les champs obligatoires.' }, 400);
    }

    const valeur = (champ) => String(donnees.get(champ) || '').trim();
    const email = valeur('email');
    const sujet = valeur('sujet');
    const listeCible = ['Vendre', 'Estimer'].includes(sujet)
      ? 'vendeurs'
      : ['Acheter'].includes(sujet)
        ? 'acheteurs'
        : sujet === 'Rejoindre'
          ? 'candidats'
          : 'vendeurs';

    const notifiee = await envoyerEmail(env, {
      sujet: `Contact · ${sujet} · ${valeur('prenom')} ${valeur('nom')}`,
      html: gabaritNotification('Nouveau message depuis le site', [
        ['Sujet', sujet],
        ['Nom', `${valeur('prenom')} ${valeur('nom')}`],
        ['Email', email],
        ['Téléphone', valeur('telephone')],
        ['Message', valeur('message')],
        ligneControle(humain),
      ]),
      repondreA: email,
    }).catch(() => null);
    // Quota d'emails épuisé : la demande arrive par SMS plutôt que de se perdre.
    const sonne = !notifiee && await envoyerSmsAgence(env, texteSms(`Message du site : ${valeur('prenom')} ${valeur('nom')} ${valeur('telephone')}, ${sujet}. L'email n'est pas parti.`), humain);

    await embaser(env, {
      email,
      attributs: {
        PRENOM: valeur('prenom'),
        NOM: valeur('nom'),
        SMS: telephoneInternational(valeur('telephone')),
        SUJET: sujet,
        ORIGINE: 'Formulaire contact',
        ...optIn(donnees),
      },
      listes: liste(env, listeCible),
    }, humain);

    // Ni email ni SMS à l'agence : annoncer un envoi serait faux.
    if (!notifiee && !sonne) return nonParvenue(request);

    await envoyerEmail(env, {
      destinataire: email,
      sujet: 'Votre message est bien arrivé',
      humain,
      html: gabaritClient(saluer(valeur('prenom')), [
        'Votre message vient de m’arriver. Je vous réponds sous 24 heures ouvrées.',
        'Si le sujet est urgent, appelez-moi au 06 20 46 59 12.',
      ]),
    }).catch(() => null);

    return reponse(request, { ok: true, message: 'Message envoyé' });
  } catch (erreur) {
    console.error('api/contact', erreur);
    return reponse(request, { ok: false, message: 'L’envoi a échoué. Appelez-nous au 06 20 46 59 12.' }, 500);
  }
}

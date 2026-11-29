import {
  reponse, suspect, emailValide, envoyerEmail, demanderConfirmation, confirmationLettre, liste, gabaritNotification, borner,
} from '../_lib/brevo.js';

/**
 * Suivi des prix d'une rue, posé sur les pages /prix-immobilier/<rue>.
 *
 * Un seul champ, l'email : le visiteur venu lire le prix de sa rue reçoit les
 * ventes signées à chaque parution de la base (avril, octobre). S'il coche
 * « propriétaire dans cette rue », c'est un vendeur de demain : la notification
 * le dit, et le contact entre dans la liste des vendeurs. Double opt-in (modèle
 * confirmationLettre) : n'importe qui peut saisir n'importe quelle adresse, le
 * contact n'entre donc dans la liste, avec OPT_IN vrai, qu'au clic de confirmation.
 */
export async function onRequestPost({ request, env }) {
  try {
    const donnees = await request.formData();
    if (suspect(donnees)) return reponse(request, { ok: true, message: 'Reçu' });

    const valeur = (champ) => borner(String(donnees.get(champ) || '').trim(), 200);
    const email = valeur('email');
    const rue = valeur('rue');
    if (!emailValide(email) || !rue) {
      return reponse(request, { ok: false, message: 'Merci d’indiquer une adresse email valide.' }, 400);
    }
    const proprietaire = valeur('proprietaire') === 'oui';

    let confirmation = 'envoyée';
    try {
      await demanderConfirmation(env, {
        email,
        ...confirmationLettre,
        listes: liste(env, proprietaire ? 'vendeurs' : 'telechargements'),
        attributs: {
          ORIGINE: 'Suivi de rue',
          ADRESSE_BIEN: rue,
          OPT_IN: true,
          DATE_OPTIN: new Date().toISOString().slice(0, 10),
        },
      });
    } catch (erreur) {
      console.error('api/suivi-rue : demande de confirmation échouée', erreur);
      confirmation = 'échouée';
    }

    await envoyerEmail(env, {
      sujet: `Suivi de rue · ${rue}${proprietaire ? ' · propriétaire' : ''}`,
      html: gabaritNotification(proprietaire ? 'Un propriétaire suit les prix de sa rue' : 'Un visiteur suit les prix d’une rue', [
        ['Email', email],
        ['Rue', rue],
        ['Propriétaire dans la rue', proprietaire ? 'Oui' : 'Non précisé'],
        ['Page d’origine', valeur('origine')],
        ['Inscription', confirmation === 'envoyée'
          ? 'En attente du clic de confirmation (double opt-in)'
          : 'L’email de confirmation n’a pas pu partir : voir les journaux de la fonction'],
      ]),
      repondreA: email,
    });

    return reponse(request, { ok: true, message: 'Suivi enregistré', complements: confirmation === 'envoyée' ? { doi: true } : {} });
  } catch (erreur) {
    console.error('api/suivi-rue', erreur);
    return reponse(request, { ok: false, message: 'L’envoi a échoué. Réessayez dans un instant.' }, 500);
  }
}

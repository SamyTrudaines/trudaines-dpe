import {
  reponse, suspect, emailValide, envoyerEmail, demanderConfirmation, confirmationLettre, liste, gabaritNotification, borner,
} from '../_lib/brevo.js';

/**
 * Lettre de Trudaines, posée dans le pied de page de toutes les pages.
 *
 * Un seul champ, l'email, et une case « propriétaire à Paris ». Le visiteur
 * reçoit au plus une lettre par mois : les ventes signées dans les quartiers
 * de l'agence. La case signale un vendeur de demain : la notification le dit,
 * et le contact entre dans la liste des vendeurs, sinon dans celle des
 * téléchargements. Double opt-in (modèle confirmationLettre) : le contact
 * n'entre dans la liste, avec OPT_IN vrai, qu'au clic de confirmation.
 */
export async function onRequestPost({ request, env }) {
  try {
    const donnees = await request.formData();
    if (suspect(donnees)) return reponse(request, { ok: true, message: 'Reçu' });

    const valeur = (champ) => borner(String(donnees.get(champ) || '').trim(), 200);
    const email = valeur('email');
    if (!emailValide(email)) {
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
          ORIGINE: 'Lettre de Trudaines',
          OPT_IN: true,
          DATE_OPTIN: new Date().toISOString().slice(0, 10),
        },
      });
    } catch (erreur) {
      console.error('api/lettre : demande de confirmation échouée', erreur);
      confirmation = 'échouée';
    }

    await envoyerEmail(env, {
      sujet: `Lettre de Trudaines · inscription${proprietaire ? ' · propriétaire' : ''}`,
      html: gabaritNotification(proprietaire ? 'Un propriétaire s’inscrit à la lettre' : 'Une inscription à la lettre', [
        ['Email', email],
        ['Propriétaire à Paris', proprietaire ? 'Oui' : 'Non précisé'],
        ['Page d’origine', valeur('origine')],
        ['Inscription', confirmation === 'envoyée'
          ? 'En attente du clic de confirmation (double opt-in)'
          : 'L’email de confirmation n’a pas pu partir : voir les journaux de la fonction'],
      ]),
      repondreA: email,
    });

    return reponse(request, { ok: true, message: 'Inscription enregistrée', complements: confirmation === 'envoyée' ? { doi: true } : {} });
  } catch (erreur) {
    console.error('api/lettre', erreur);
    return reponse(request, { ok: false, message: 'L’envoi a échoué. Réessayez dans un instant.' }, 500);
  }
}

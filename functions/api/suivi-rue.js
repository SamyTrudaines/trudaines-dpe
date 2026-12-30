import { reponse, suspect, emailValide, envoyerEmail, gabaritClient, borner } from '../_lib/brevo.js';
import { autoriserEnvoi, envoyerConfirmation } from '../_lib/inscription.js';
import { nomDeRue } from '../_lib/rues.js';

/**
 * Suivi des prix d'une rue, posé sur les pages /prix-immobilier/<rue>.
 *
 * Un seul champ, l'email : le visiteur venu lire le prix de sa rue reçoit les ventes signées à chaque
 * parution de la base (avril, octobre). S'il coche « propriétaire dans cette rue », c'est un vendeur de
 * demain. Comme pour la lettre, rien n'est enregistré avant la confirmation (functions/api/inscription.js).
 */

export async function onRequestPost({ request, env, data }) {
  const humain = data?.humain === true;
  try {
    const donnees = await request.formData();
    if (suspect(donnees, humain)) return reponse(request, { ok: true, message: 'Reçu' });

    const valeur = (champ) => borner(String(donnees.get(champ) || '').trim(), 200);
    const email = valeur('email');
    // Le nom de la rue vient de notre liste, d'après la page d'où part la demande.
    const rue = await nomDeRue(request, env, (/^\/prix-immobilier\/([^/?#]+)\/?$/.exec(valeur('origine')) || [])[1]);
    if (!rue) {
      return reponse(request, { ok: false, message: 'Cette rue n’est pas suivie. Merci de recharger la page, ou de nous appeler au 06 20 46 59 12.' }, 400);
    }
    if (!emailValide(email)) {
      return reponse(request, { ok: false, message: 'Merci d’indiquer une adresse email valide.' }, 400);
    }
    const demande = { genre: 'rue', email, rue, proprietaire: valeur('proprietaire') === 'oui' };

    const feu = await autoriserEnvoi(env, demande);
    if (feu === 'plafond') {
      return reponse(request, { ok: false, message: 'Trop d’inscriptions en ce moment. Merci de réessayer dans une heure.' }, 429);
    }
    if (feu === 'oui') {
      await envoyerConfirmation(env, demande, (url) => envoyerEmail(env, {
        destinataire: email,
        humain,
        sujet: `Confirmez le suivi des ventes ${rue}`,
        html: gabaritClient('Un clic pour confirmer', [
          `Vous recevrez les ventes d’appartements signées ${rue} à chaque parution de la base des valeurs foncières, en avril et en octobre.`,
          'Vous n’avez rien demandé ? Ne faites rien : votre adresse n’est pas enregistrée et vous ne recevrez plus de message.',
        ], { texte: 'Confirmer mon inscription', url }),
      }));
    }
    return reponse(request, { ok: true, message: 'Email de confirmation envoyé' });
  } catch (erreur) {
    console.error('api/suivi-rue', erreur);
    return reponse(request, { ok: false, message: 'L’envoi a échoué. Réessayez dans un instant.' }, 500);
  }
}

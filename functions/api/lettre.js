import { reponse, suspect, emailValide, envoyerEmail, gabaritClient, borner } from '../_lib/brevo.js';
import { autoriserEnvoi, envoyerConfirmation } from '../_lib/inscription.js';

/**
 * Lettre de Trudaines, posée dans le pied de page de toutes les pages.
 *
 * Un seul champ, l'email, et une case « propriétaire à Paris ». Rien n'est enregistré ici : la
 * personne reçoit un email et confirme (functions/api/inscription.js). C'est là que le contact entre
 * dans Brevo, liste des vendeurs pour un propriétaire, sinon téléchargements, et que Samy est prévenu.
 */
export async function onRequestPost({ request, env, data }) {
  const humain = data?.humain === true;
  try {
    const donnees = await request.formData();
    if (suspect(donnees, humain)) return reponse(request, { ok: true, message: 'Reçu' });

    const valeur = (champ) => borner(String(donnees.get(champ) || '').trim(), 200);
    const email = valeur('email');
    if (!emailValide(email)) {
      return reponse(request, { ok: false, message: 'Merci d’indiquer une adresse email valide.' }, 400);
    }
    const demande = { genre: 'lettre', email, proprietaire: valeur('proprietaire') === 'oui' };

    const feu = await autoriserEnvoi(env, demande);
    if (feu === 'plafond') {
      return reponse(request, { ok: false, message: 'Trop d’inscriptions en ce moment. Merci de réessayer dans une heure.' }, 429);
    }
    if (feu === 'oui') {
      await envoyerConfirmation(env, demande, (url) => envoyerEmail(env, {
        destinataire: email,
        humain,
        sujet: 'Confirmez votre inscription à la lettre de Trudaines',
        html: gabaritClient('Un clic pour confirmer', [
          'Vous recevrez la lettre de Trudaines, une fois par mois au plus : les ventes signées dans nos quartiers, et ce qu’elles disent du marché.',
          'Vous n’avez rien demandé ? Ne faites rien : votre adresse n’est pas enregistrée et vous ne recevrez plus de message.',
        ], { texte: 'Confirmer mon inscription', url }),
      }));
    }
    return reponse(request, { ok: true, message: 'Email de confirmation envoyé' });
  } catch (erreur) {
    console.error('api/lettre', erreur);
    return reponse(request, { ok: false, message: 'L’envoi a échoué. Réessayez dans un instant.' }, 500);
  }
}

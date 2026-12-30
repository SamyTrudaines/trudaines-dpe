/**
 * Confirmation d'une inscription par email (lettre, suivi de rue) : page ouverte depuis l'email.
 * Ouvrir le lien n'inscrit personne, les antivirus et les aperçus de messagerie visitent les adresses :
 * seul le bouton de la page, en POST, enregistre le contact et prévient l'agence.
 */
import { echapper, enregistrerContact, envoyerEmail, gabaritNotification, liste } from '../_lib/brevo.js';
import { annulerConfirmation, lireConfirmation, noterConfirmation } from '../_lib/inscription.js';
import { page } from '../_lib/page.js';

const ecran = (titre, corps, statut) =>
  page(titre, `<p class="surtitre">Trudaines Immobilier</p><h1>${echapper(titre)}</h1>${corps}`, statut);

function refus(erreur) {
  return ecran(
    erreur === 'expire' ? 'Ce lien a expiré' : 'Ce lien n’est pas valable',
    '<p>Inscrivez-vous de nouveau depuis <a href="https://www.trudaines.com/">trudaines.com</a>, ou appelez-nous au 06 20 46 59 12.</p>',
    erreur === 'expire' ? 410 : 400,
  );
}

const objet = (d) => (d.genre === 'rue' ? `les ventes signées ${d.rue}, en avril et en octobre` : 'la lettre de Trudaines, une fois par mois au plus');

export async function onRequestGet({ request, env }) {
  const jeton = new URL(request.url).searchParams.get('j') || '';
  const d = await lireConfirmation(env, jeton);
  if (d.erreur) return refus(d.erreur);
  return ecran('Confirmez votre inscription', `
<p>Vous recevrez ${echapper(objet(d))}, à l’adresse ${echapper(d.email)}.</p>
<form method="post" action="/api/inscription">
  <input type="hidden" name="j" value="${echapper(jeton)}">
  <button type="submit" class="premier">Confirmer mon inscription</button>
</form>
<p class="discret" style="margin-top:24px">Vous n’avez rien demandé ? Fermez cette page : votre adresse n’est pas enregistrée.</p>`);
}

export async function onRequestPost({ request, env }) {
  const donnees = await request.formData().catch(() => null);
  const d = await lireConfirmation(env, donnees && donnees.get('j'));
  if (d.erreur) return refus(d.erreur);

  if (await noterConfirmation(env, d)) {
    const rue = d.genre === 'rue';
    const contact = {
      email: d.email,
      attributs: {
        ORIGINE: rue ? 'Suivi de rue' : 'Lettre de Trudaines',
        ...(rue ? { ADRESSE_BIEN: d.rue } : {}),
        OPT_IN: true,
        DATE_OPTIN: new Date().toISOString().slice(0, 10),
      },
      listes: liste(env, d.proprietaire ? 'vendeurs' : 'telechargements'),
    };
    try {
      await enregistrerContact(env, contact);
    } catch (erreur) {
      console.error('api/inscription : contact non enregistré', erreur);
      await annulerConfirmation(env, d);
      return ecran('Un instant', '<p>L’inscription n’a pas abouti. Revenez à cette page dans quelques minutes et confirmez de nouveau.</p>', 503);
    }
    await envoyerEmail(env, {
      sujet: `${rue ? `Suivi de rue · ${d.rue}` : 'Lettre de Trudaines · inscription'} · confirmée${d.proprietaire ? ' · propriétaire' : ''}`,
      html: gabaritNotification(
        rue
          ? (d.proprietaire ? 'Un propriétaire suit les prix de sa rue' : 'Un visiteur suit les prix d’une rue')
          : (d.proprietaire ? 'Un propriétaire s’inscrit à la lettre' : 'Une inscription à la lettre'),
        [
          ['Email', d.email],
          ['Rue', d.rue],
          [rue ? 'Propriétaire dans la rue' : 'Propriétaire à Paris', d.proprietaire ? 'Oui' : 'Non précisé'],
          ['Adresse vérifiée', 'Oui, inscription confirmée depuis sa boîte'],
        ],
      ),
      repondreA: d.email,
    }).catch((erreur) => console.error('api/inscription : notification non partie', erreur));
  }
  return ecran('C’est confirmé', `
<p>Vous recevrez ${echapper(objet(d))}. Un lien de désinscription figure dans chaque envoi.</p>
<p>Pour connaître la valeur de votre appartement sans attendre, <a href="https://www.trudaines.com/estimation">l’estimation en ligne</a> prend deux à trois minutes.</p>`);
}

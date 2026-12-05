/**
 * Surcharges d'une page /prix-immobilier/<slug> : titre, description et appel vers l'estimation
 * propres à une rue, quand Search Console montre que le gabarit commun ne se clique pas.
 * Une rue absente de ce fichier garde le gabarit commun. Aucun chiffre écrit à la main :
 * la médiane et le nombre de ventes viennent de rues.json, passés par la page.
 *
 * Titre : 60 caractères au plus. Description : 155 au plus (contrôlés à la construction).
 */
export type SurchargeRue = { titre: string; description: string; appel: string };
type Chiffres = { mediane: string; ventes: number };

export const surchargesRues: Record<string, (c: Chiffres) => SurchargeRue> = {
  /*
   * Décembre 2026 : « avenue trudaine » fait 88 impressions en sept jours, position 8,5, sans un clic.
   * Le titre parle d'abord d'estimation, puis du prix au m², à celui qui possède un appartement sur l'avenue.
   */
  'avenue-trudaine-09': ({ mediane, ventes }) => ({
    titre: `Avenue Trudaine : estimation et prix au m², ${mediane}`,
    description: `Estimation d'un appartement avenue Trudaine, Paris 9e : ${mediane} le m² en médiane sur ${ventes} ventes signées. Avis de valeur écrit sous 24 heures.`,
    appel: "Vous êtes propriétaire avenue Trudaine ? La médiane ne dit pas le prix de votre appartement : l'étage, le balcon, la vue sur l'avenue ou sur cour le déplacent nettement. Estimation en ligne en moins d'une minute, ou avis de valeur écrit remis sous 24 heures après la visite, offert si vous envisagez de vendre.",
  }),
};

for (const [slug, surcharge] of Object.entries(surchargesRues)) {
  /* Mesure sur un cas large : médiane à six chiffres près, trois chiffres de ventes. */
  const { titre, description } = surcharge({ mediane: '15 000 €', ventes: 999 });
  if (titre.length > 60) throw new Error(`[surcharges-rues] ${slug} : titre de ${titre.length} caractères, 60 au plus`);
  if (description.length > 155) throw new Error(`[surcharges-rues] ${slug} : description de ${description.length} caractères, 155 au plus`);
}

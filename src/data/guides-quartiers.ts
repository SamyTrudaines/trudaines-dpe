import { rues, periode, typologieCoherente, libellePieces } from '../lib/rues';
import { distance, zones } from '../lib/quartiers';
import { agencesLocales } from './agences-locales';
import { nombre, prix } from '../lib/format';
import { honoraires, site } from './site';
import type { CleLieu } from './lieux';

/**
 * La vie d'un quartier : histoire, rues, écoles, transports, logements, travaux.
 *
 * Fichier facultatif. Un quartier absent d'ici garde sa page telle quelle ; un quartier
 * présent reçoit un sommaire et ces rubriques, rendues par VieQuartier.astro. Son titre
 * Google se lit à un seul endroit, le champ titreSeo de src/content/quartiers/<id>.md.
 *
 * Règles
 * - Chaque fait vient d'une source publique, citée en bas de sa rubrique avec sa date.
 * - Aucun prix tapé à la main : ils sont tous calculés depuis rues.json.
 * - Aucun classement d'école, aucun jugement sur les habitants, aucun secteur scolaire promis.
 * - Une ligne datée porte `retirerApres` : elle disparaît de la première construction qui suit.
 */
export type Lien = { href: string; libelle: string };
export type Source = { nom: string; url: string; date?: string };
export type LigneGuide = {
  nom: string;
  lien?: string;
  /** Une valeur courte, en gras, au-dessus du texte : un prix calculé, une distance. */
  valeur?: string;
  texte: string;
  /** AAAA-MM-JJ, dernier jour où la ligne est vraie. */
  retirerApres?: string;
};
export type RubriqueGuide = {
  id: string;
  /** Libellé dans le sommaire. */
  sommaire: string;
  titre: string;
  intro?: string[];
  paragraphes?: string[];
  lignes?: LigneGuide[];
  liens?: Lien[];
  /** Appel au vendeur, vers le formulaire d'estimation de la page. */
  appelVendeur?: string;
  /** Appel discret à l'acheteur, vers l'alerte de la page. */
  appelAcheteur?: string;
  sources: Source[];
  /** Phrase ajoutée après la liste des sources. */
  noteSources?: string;
};
export type GuideQuartier = {
  h1: string;
  surtitre: string;
  /** Ce que la page contient, avant le nombre de rues. */
  annonce: string;
  /** « dans le quartier Trudaine » */
  dans: string;
  /** « Trudaine », après « le quartier ». */
  nom: string;
  /** Le nom complet tel que la page l'écrit partout ; le champ nom de la fiche, lui, sert de clé aux biens. */
  nomAffiche: string;
  autresNoms: string[];
  /** Début de la réponse courte, sans prix : la page ajoute la médiane. */
  situation: string;
  titreAlerte: string;
  titreAvis: string;
  /** Lien ajouté sur /quartiers et sur les pages de rues citées ici. */
  lienEntrant: Lien;
  ruesLiees: string[];
  /** Exemple montré dans le champ « Trouvez votre rue ». */
  exempleRue: string;
  /** Nom actuel d'une voie que la base foncière garde sous l'ancien, par slug : il se cherche aussi. */
  nomsActuels: Record<string, string>;
  /** Sous la liste des prix : quelles rues sont comptées, et sous quel nom. */
  noteRues: string;
  /** Écart mesuré sur une rue connue, cité dans la question sur la médiane. */
  exempleEcart: string;
  /** Phrase chiffrée au-dessus du formulaire d'estimation. */
  donneeEstimation: string;
  /** Variantes de la première photographie du quartier, 600 et 900 px de large, cadre 4/5. */
  photo: { avif: string; webp: string; tailles: string };
  distances: string;
  consulteLe: string;
  rubriques: RubriqueGuide[];
  vendre: RubriqueGuide & { suite: string[]; appel: string };
  questions: { question: string; reponse: string }[];
  /** Repères ajoutés aux données structurées de la page (src/data/lieux.ts), en plus de ceux du périmètre. */
  lieux: CleLieu[];
  /** Identifiants de src/content/avis : des avis qui nomment l'arrondissement ou le quartier. */
  avis: string[];
};

/** Lignes encore vraies le jour de la construction. */
export function lignesActuelles(r: RubriqueGuide, jour = new Date()): LigneGuide[] {
  const aujourdhui = jour.toISOString().slice(0, 10);
  return (r.lignes ?? []).filter((l) => !l.retirerApres || l.retirerApres >= aujourdhui);
}

/* --------------------------------------------------------------- calculs */

function voie(slug: string) {
  const r = rues.find((x) => x.slug === slug);
  if (!r) throw new Error(`[guides-quartiers] rue absente de rues.json : ${slug}`);
  return r;
}
/** « 11 910 € le m², 40 ventes ». La rubrique dit que c'est une médiane ; sous quinze ventes, « seulement » dit que c'est peu. */
const prixDeVoie = (slug: string) => {
  const r = voie(slug);
  return `${prix(r.mediane)} le m², ${r.ventes} ventes${r.ventes < 15 ? ' seulement' : ''}`;
};
const lienVoie = (slug: string) => `/prix-immobilier/${voie(slug).slug}`;

/**
 * Les ventes d'une taille dans une seule rue : une médiane de ventes, lisible telle quelle.
 * Celle du tableau par taille est une médiane de médianes de rue : ne jamais écrire avec elle
 * « les quatre pièces se sont vendus tant », la médiane des ventes est différente.
 */
const tailleDeVoie = (slug: string, pieces: number) => {
  const t = voie(slug).typologies.find((x) => x.pieces === pieces);
  if (!t || !typologieCoherente(t)) throw new Error(`[guides-quartiers] ${slug} : aucune mesure pour ${libellePieces(pieces)}`);
  return t;
};
const avenue = voie('avenue-trudaine-09');
const grandsAvenue = tailleDeVoie('avenue-trudaine-09', 4);
const petitsAvenue = tailleDeVoie('avenue-trudaine-09', 1);
const grandsMaubeuge = tailleDeVoie('rue-de-maubeuge-09', 4);
const zoneTrudaine = zones['trudaine-maubeuge'];
const tarifAvis = honoraires.avisDeValeur[0].taux.split(',')[0];
/* Même repère et même arrondi que /agence-immobiliere-trudaine : les deux pages donnent la même distance. */
const repereTrudaine = agencesLocales.find((l) => l.slug === 'trudaine')!.repere;
const metresDuBureau = Math.round(distance({ lon: site.adresse.longitude, lat: site.adresse.latitude }, repereTrudaine) / 10) * 10;

/* --------------------------------------------------------------- sources */

const VOIES: Source = { nom: 'Ville de Paris, noms des voies', url: 'https://opendata.paris.fr/explore/dataset/denominations-emprises-voies-actuelles/' };
const SQUARE: Source = { nom: "Ville de Paris, square d'Anvers", url: 'https://www.paris.fr/lieux/square-d-anvers-jean-claude-carriere-2468' };
const RESPIRE: Source = { nom: 'Ville de Paris, Paris Respire', url: 'https://www.paris.fr/pages/paris-respire-2122', date: '14 décembre 2026' };
const IGN: Source = { nom: 'IGN, itinéraires à pied', url: 'https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-itineraire/' };
const DVF: Source = { nom: 'DGFiP, ventes DVF', url: 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres/', date: '12 octobre 2026' };
const CONSEIL: Source = { nom: 'conseil de quartier Anvers-Montholon', url: 'https://cdn.paris.fr/paris/2026/06/19/cr-2026-06-18-reunion-bureau-cq-am-ZScW.pdf', date: '18 juin 2026' };
const JOURNAL: Source = { nom: 'journal de la mairie du 9e', url: 'https://cdn.paris.fr/paris/2026/06/02/a35886c7ae0200fd61d9f6d447d9c2f2.pdf', date: '2 juin 2026' };
const AIA: Source = { nom: "AIA Life Designers, architecte de la rénovation du lycée", url: 'https://aialifedesigners.fr/wp-content/uploads/2026/04/PARIS_Cite-Mixte-Regionale-Jacques-Decour.pdf', date: 'avril 2026' };

/* --------------------------------------------------------------- guides */

export const guidesQuartiers: Record<string, GuideQuartier> = {
  'trudaine-maubeuge': {
    h1: "Le quartier Trudaine, autour de l'avenue Trudaine",
    surtitre: 'Paris 9e · Trudaine-Maubeuge',
    annonce: 'Histoire, écoles, métro, marchés, travaux',
    dans: 'dans le quartier Trudaine',
    nom: 'Trudaine',
    nomAffiche: 'Trudaine-Maubeuge',
    autresNoms: ['Quartier Trudaine', 'Trudaine-Maubeuge'],
    situation:
      "Le quartier Trudaine se trouve dans le nord du 9e arrondissement de Paris, autour de l'avenue Trudaine et du square d'Anvers, au sud de la butte Montmartre. La station de métro la plus proche de l'avenue est Anvers, sur la ligne 2.",
    titreAlerte: "Vous cherchez un appartement près de l'avenue Trudaine ?",
    titreAvis: 'Des clients du 9e',
    lienEntrant: { href: '/quartiers/trudaine-maubeuge', libelle: "Le quartier Trudaine : l'avenue, les écoles, le métro, les prix" },
    ruesLiees: ['avenue-trudaine-09'],
    exempleRue: avenue.nom,
    nomsActuels: { 'rue-de-la-tour-d-auvergne-09': "Rue Louise-Émilie-de-La-Tour-d'Auvergne" },
    noteRues: `Nous comptons les rues dont le milieu est à moins de ${zoneTrudaine.rayon} mètres du centre du quartier, jusqu'à la rue de Montholon. Rue et boulevard Marguerite-de-Rochechouart : seules les ventes inscrites sous ce nom sont comptées ici, pas celles restées sous l'ancien. La rue de la Tour d'Auvergne figure sous son ancien nom : c'est aujourd'hui la rue Louise-Émilie-de-La-Tour-d'Auvergne.`,
    exempleEcart: `Avenue Trudaine, par exemple, huit ventes sur dix se sont faites entre ${nombre(avenue.d1)} et ${prix(avenue.d9)} le m², sur ${avenue.ventes} ventes de ${periode}.`,
    donneeEstimation: `Avenue Trudaine, de ${periode}, la médiane est de ${prix(petitsAvenue.mediane)} le m² pour un studio ou une pièce (${petitsAvenue.ventes} ventes) et de ${prix(grandsAvenue.mediane)} pour un quatre pièces et plus (${grandsAvenue.ventes} ventes).`,
    photo: {
      avif: '/images/quartiers/trudaine-maubeuge-square-anvers-600.avif 600w, /images/quartiers/trudaine-maubeuge-square-anvers.avif 900w',
      webp: '/images/quartiers/trudaine-maubeuge-square-anvers-600.webp 600w, /images/quartiers/trudaine-maubeuge-square-anvers.webp 900w',
      tailles: '(min-width: 1024px) 33rem, 92vw',
    },
    distances:
      "Sur cette page, les distances sont à pied, depuis le milieu de l'avenue Trudaine, d'après le calcul d'itinéraire de l'IGN. L'avenue mesure 450 mètres : d'un bout à l'autre, le trajet peut changer de 225 mètres environ.",
    consulteLe: '30 décembre 2026',

    rubriques: [
      {
        id: 'histoire',
        sommaire: 'Histoire',
        titre: "L'histoire : des abattoirs à l'avenue plantée",
        paragraphes: [
          "L'avenue porte le nom de Charles Trudaine (1660-1721), prévôt des marchands de Paris de 1716 à 1720. Sa création est approuvée en 1821. En 1833, une ordonnance royale fixe sa largeur : près de 30 mètres.",
          "Avant le lycée et le square, le côté nord était occupé par les abattoirs de Montmartre, démolis en 1867 selon la Ville de Paris. Les rues Cretet, Jean-Baptiste-Say et Gérando ont été ouvertes sur leurs terrains. La cité scolaire Jacques-Decour y a été construite de 1867 à 1876. Le square d'Anvers date de 1877.",
          "Depuis 2021, il s'appelle square d'Anvers - Jean-Claude Carrière, du nom de l'écrivain et scénariste, qui habitait le quartier.",
          "Des rues ont aussi changé de nom officiel. En 2019, la rue et le boulevard de Rochechouart sont devenus rue et boulevard Marguerite-de-Rochechouart, et la rue de La Tour-d'Auvergne est devenue rue Louise-Émilie-de-La-Tour-d'Auvergne. En 2024, la rue Rodier est devenue rue Claude-Rodier. Un acte de vente plus ancien porte donc l'ancien nom.",
        ],
        sources: [
          VOIES,
          { nom: 'Lazare, Dictionnaire des rues de Paris', url: 'https://fr.wikisource.org/wiki/Dictionnaire_administratif_et_historique_des_rues_de_Paris_et_de_ses_monuments/Trudaine_(avenue)', date: '1844' },
          SQUARE,
          AIA,
          { nom: 'PSS-archi', url: 'https://www.pss-archi.eu/immeubles/FR-75056-66178.html' },
        ],
      },
      {
        id: 'rue-par-rue',
        sommaire: 'Rue par rue',
        titre: 'Le quartier, rue par rue',
        intro: [
          `Ce que l'on trouve dans quelques rues, et la médiane de leurs ventes de ${periode}. Le nom de la rue mène au détail.`,
        ],
        liens: [{ href: '#rues', libelle: 'Le prix de toutes les rues du quartier' }],
        appelVendeur: 'Votre rue est ici ? Voyez où se place votre appartement.',
        lignes: [
          {
            nom: 'Avenue Trudaine',
            lien: lienVoie('avenue-trudaine-09'),
            valeur: prixDeVoie('avenue-trudaine-09'),
            texte: "450 mètres de long et 84 platanes. Secteur fermé aux voitures le dimanche de 14 h à 18 h.",
          },
          {
            nom: "Place d'Anvers",
            lien: lienVoie('place-d-anvers-09'),
            valeur: prixDeVoie('place-d-anvers-09'),
            texte: "Le long du square. Le marché s'y installe le vendredi.",
          },
          {
            nom: 'Rue Turgot',
            lien: lienVoie('rue-turgot-09'),
            valeur: prixDeVoie('rue-turgot-09'),
            texte: "École élémentaire publique au 15, crèche municipale au 13.",
          },
          {
            nom: 'Rue Condorcet',
            lien: lienVoie('rue-condorcet-09'),
            valeur: prixDeVoie('rue-condorcet-09'),
            texte: "Ouverte dans les années 1860. Au 68, la maison construite par l'architecte Viollet-le-Duc, qui y a vécu de 1862 à 1879.",
          },
          {
            nom: 'Rue de Maubeuge',
            lien: lienVoie('rue-de-maubeuge-09'),
            valeur: prixDeVoie('rue-de-maubeuge-09'),
            texte: `${grandsMaubeuge.ventes} de ces ${voie('rue-de-maubeuge-09').ventes} ventes sont des quatre pièces et plus, de ${grandsMaubeuge.surface} m² en médiane.`,
          },
          {
            nom: 'Rue Bochart-de-Saron',
            lien: lienVoie('rue-bochart-de-saron-09'),
            valeur: prixDeVoie('rue-bochart-de-saron-09'),
            texte: 'Ouverte en partie sur les terrains des anciens abattoirs. Piscine Georges-Drigny au 18.',
          },
          {
            nom: 'Rue Claude-Rodier',
            lien: lienVoie('rue-claude-rodier-09'),
            valeur: prixDeVoie('rue-claude-rodier-09'),
            texte: "La rue Rodier, rebaptisée en 2024. École maternelle publique au 30.",
          },
          {
            nom: 'Rue Marguerite-de-Rochechouart',
            lien: lienVoie('rue-marguerite-de-rochechouart-09'),
            valeur: prixDeVoie('rue-marguerite-de-rochechouart-09'),
            texte: "La rue de Rochechouart, rebaptisée en 2019. Au 24, bibliothèque, piscine et gymnase. Au 17, le conservatoire. À l'angle de la rue Pétrelle, la cité Napoléon, logements ouvriers inaugurés en 1851.",
          },
          {
            nom: voie('rue-de-la-tour-d-auvergne-09').nom,
            lien: lienVoie('rue-de-la-tour-d-auvergne-09'),
            valeur: prixDeVoie('rue-de-la-tour-d-auvergne-09'),
            texte: "Aujourd'hui rue Louise-Émilie-de-La-Tour-d'Auvergne, depuis 2019. Georges Bizet y est né en 1838, au 26. École élémentaire au 45, crèche municipale au 18.",
          },
        ],
        sources: [
          VOIES,
          { nom: 'Ville de Paris, arbres', url: 'https://opendata.paris.fr/explore/dataset/les-arbres/' },
          RESPIRE,
          { nom: 'base Mérimée, 68 rue Condorcet', url: 'https://pop.culture.gouv.fr/notice/merimee/PA00088947' },
          { nom: 'base Mérimée, cité Napoléon', url: 'https://pop.culture.gouv.fr/notice/merimee/PA75090003' },
          { nom: 'Fondation Napoléon', url: 'https://www.napoleon.org/enseignants/documents/napoleon-iii-et-la-question-du-logement/' },
          { nom: 'Ville de Paris, centre Valeyre', url: 'https://www.paris.fr/lieux/centre-paris-anim-paul-valeyre-1127' },
          { nom: 'conservatoire', url: 'https://www.paris.fr/lieux/conservatoire-municipal-nadia-et-lili-boulanger-1604' },
          { nom: 'plaques commémoratives', url: 'https://opendata.paris.fr/explore/dataset/plaques_commemoratives/' },
          { nom: 'piscine Drigny', url: 'https://www.paris.fr/lieux/piscine-georges-drigny-2920' },
          DVF,
        ],
      },
      {
        id: 'quotidien',
        sommaire: 'Square, marchés, sorties',
        titre: 'Le quotidien : square, marchés, sorties',
        intro: [
          "Le square d'Anvers couvre environ 4 600 m². On y trouve une aire de jeux, un terrain de basket, un terrain de football, des tables de ping-pong, un terrain de pétanque et un kiosque à musique.",
          "La Ville l'a rénové début 2026 : allées refaites, partie centrale replantée, brumisation, espace canin à l'essai.",
        ],
        lignes: [
          { nom: "Marché d'Anvers", valeur: 'Le vendredi de 10 h à 20 h', texte: "Place d'Anvers et avenue Trudaine, le long du square." },
          { nom: 'Marché Barbès', valeur: 'Le mercredi de 7 h à 13 h 30, le samedi de 7 h à 14 h 30', texte: 'Boulevard de la Chapelle, à environ 880 mètres.' },
          {
            nom: 'Rue des Martyrs',
            lien: '/quartiers/martyrs-lorette',
            texte: "Côté 9e, le plan local d'urbanisme protège les commerces artisanaux de rez-de-chaussée : ils ne peuvent pas changer de type d'activité. Rue sans voitures le samedi et le dimanche de 10 h à 18 h.",
          },
          { nom: 'Piscines', texte: "Georges-Drigny, 18 rue Bochart-de-Saron, à environ 160 mètres. Paul-Valeyre, 24 rue Marguerite-de-Rochechouart, à environ 550 mètres. Chacune a un bassin de 25 mètres." },
          { nom: 'Autres jardins', texte: 'Le square Louise-Michel, au pied du Sacré-Cœur, à environ 520 mètres. Le square Montholon, à environ 700 mètres.' },
          { nom: 'Travaux au square Montholon', valeur: "Jusqu'en mars 2027", texte: 'Une partie du square est fermée au public.', retirerApres: '2027-03-31' },
          { nom: 'Sorties', texte: "La Cigale, Le Trianon et l'Élysée Montmartre, boulevard Marguerite-de-Rochechouart (ancien boulevard de Rochechouart), côté 18e. Le cinéma Le Louxor, inauguré en 1921, à environ 600 mètres. Le musée de la Vie romantique, rue Chaptal." },
        ],
        sources: [
          SQUARE,
          { nom: "marché d'Anvers", url: 'https://www.paris.fr/lieux/marche-anvers-5471' },
          { nom: 'marché Barbès', url: 'https://www.paris.fr/lieux/marche-barbes-5519' },
          { nom: 'protection des commerces au PLU', url: 'https://opendata.paris.fr/explore/dataset/plub_protcom/', date: '20 novembre 2024' },
          RESPIRE,
          { nom: 'piscine Drigny', url: 'https://www.paris.fr/lieux/piscine-georges-drigny-2920' },
          { nom: 'piscine Valeyre', url: 'https://www.paris.fr/lieux/piscine-paul-valeyre-2921' },
          { nom: 'square Louise-Michel', url: 'https://www.paris.fr/lieux/square-louise-michel-1762' },
          { nom: 'square Montholon', url: 'https://www.paris.fr/lieux/square-montholon-2469' },
          { nom: 'La Cigale', url: 'https://www.lacigale.fr/' },
          { nom: 'Le Trianon', url: 'https://www.letrianon.fr/' },
          { nom: 'Élysée Montmartre', url: 'https://www.elyseemontmartre.com/' },
          { nom: 'Le Louxor', url: 'https://www.paris.fr/lieux/le-louxor-20348' },
          { nom: 'musée de la Vie romantique', url: 'https://www.paris.fr/lieux/musee-de-la-vie-romantique-hotel-scheffer-renan-1524' },
          IGN,
        ],
      },
      {
        id: 'ecoles',
        sommaire: 'Écoles et crèches',
        titre: 'Écoles, collèges, lycées et crèches',
        intro: ["L'école et le collège publics de secteur dépendent de votre adresse exacte. Vérifiez-les avec l'outil officiel de la Ville."],
        liens: [{ href: 'https://experience.arcgis.com/experience/5b6803bc7f634620a85da29dd8a113fe/', libelle: 'La carte des secteurs scolaires de Paris' }],
        lignes: [
          {
            nom: 'Cité scolaire Jacques-Decour',
            valeur: '12 avenue Trudaine',
            texte: "Collège et lycée publics. Les bâtiments sont en travaux : renseignez-vous auprès de l'établissement sur les classes accueillies.",
          },
          {
            nom: 'Jacques-Decour, année 2026-2027',
            texte: "Côté collège, le conseil de quartier annonçait que seules les classes de 3e seraient accueillies avenue Trudaine.",
            retirerApres: '2027-07-31',
          },
          { nom: 'Écoles maternelles publiques', texte: '68 rue Marguerite-de-Rochechouart, à environ 320 mètres. 30 rue Claude-Rodier, à 390 mètres.' },
          { nom: 'Écoles élémentaires publiques', texte: "15 rue Turgot, à environ 250 mètres. 45 rue Louise-Émilie-de-La-Tour-d'Auvergne, à 340 mètres. 21 rue Milton, à 490 mètres." },
          { nom: 'Autres collèges et lycées publics', texte: "Lycée Edgar-Quinet, 63 rue des Martyrs, à environ 290 mètres. Collège Paul-Gauguin, 35 rue Milton, à 390 mètres. Lycée Jules-Siegfried, dans le 10e, à 670 mètres. Collège Yvonne-Le-Tac, dans le 18e, à 690 mètres. Collège et lycée Lamartine, à 710 mètres." },
          { nom: 'Privé sous contrat', texte: 'École Notre-Dame-de-Lorette, 8 ter rue Choron, à environ 600 mètres. Collège et lycée Rocroy Saint-Vincent-de-Paul, 106 rue du Faubourg-Poissonnière, à 680 mètres. École Saint-Vincent-de-Paul, 6 rue de Rocroy, à 790 mètres.' },
          { nom: 'Crèches municipales', texte: "13 rue Turgot, à environ 270 mètres : la mairie a annoncé sa rénovation complète, sans date. 69 bis rue de Dunkerque, à 360 mètres. 18 rue Louise-Émilie-de-La-Tour-d'Auvergne, à 390 mètres." },
        ],
        sources: [
          { nom: "ministère de l'Éducation nationale, annuaire", url: 'https://data.education.gouv.fr/explore/dataset/fr-en-annuaire-education/', date: '23 décembre 2026' },
          { nom: 'Ville de Paris, inscriptions et secteurs', url: 'https://www.paris.fr/pages/vie-scolaire-2048', date: '23 septembre 2026' },
          CONSEIL,
          { nom: 'mairie du 9e, crèches', url: 'https://mairie09.paris.fr/pages/creches-et-haltes-garderies-dans-le-9e-8314', date: '17 juillet 2026' },
          JOURNAL,
          IGN,
        ],
      },
      {
        id: 'metro',
        sommaire: 'Métro et gares',
        titre: 'Métro, bus et gares à pied',
        intro: [
          "Trudaine est un arrêt du bus 85, pas une station de métro. Les bus 40 et 54 et six stations Vélib' sont aussi à moins de 250 mètres du milieu de l'avenue, à vol d'oiseau.",
        ],
        lignes: [
          { nom: 'Anvers', valeur: '4 à 6 minutes', texte: 'Ligne 2, à environ 320 mètres.' },
          { nom: 'Pigalle', valeur: '6 à 8 minutes', texte: 'Lignes 2 et 12, à environ 500 mètres.' },
          { nom: 'Barbès-Rochechouart', valeur: '7 à 9 minutes', texte: 'Lignes 2 et 4, à environ 550 mètres.' },
          { nom: 'Cadet et Poissonnière', valeur: '10 à 14 minutes', texte: 'Ligne 7, à environ 770 et 830 mètres.' },
          { nom: 'Gare du Nord', valeur: '11 à 15 minutes', texte: 'Trains, RER B et D, lignes 4 et 5, à environ 900 mètres.' },
          { nom: "Gares de l'Est et Saint-Lazare", valeur: '18 à 25 minutes', texte: 'À environ 1,4 et 1,5 kilomètre.' },
        ],
        sources: [
          { nom: 'Île-de-France Mobilités, accès aux stations', url: 'https://data.iledefrance-mobilites.fr/explore/dataset/acces/' },
          { nom: 'arrêts et lignes', url: 'https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/' },
          { nom: "Vélib', stations", url: 'https://opendata.paris.fr/explore/dataset/velib-emplacement-des-stations/' },
          IGN,
        ],
      },
      {
        id: 'immeubles',
        sommaire: 'Immeubles et habitants',
        titre: 'Les immeubles, les logements, les habitants',
        intro: [
          "Un quartier d'immeubles anciens et de petites surfaces, où les grands appartements sont peu nombreux.",
          "Chiffres du quartier administratif Rochechouart, recensement de 2023. Ce périmètre n'est pas exactement celui des rues suivies pour les prix.",
        ],
        liens: [
          { href: '/panorama/appartement-familial-4-5-pieces-trudaine-martyrs-montmartre', libelle: "Ce qui fait le prix d'un quatre ou cinq pièces ici" },
          { href: '/panorama/vendre-appartement-haussmannien-moulures-parquet-cheminee', libelle: 'Vendre un appartement avec moulures, parquet, cheminée' },
        ],
        lignes: [
          { nom: 'Époque', valeur: "Sept résidences principales sur dix dans un bâtiment d'avant 1919", texte: "Sur l'avenue Trudaine, 33 des 36 immeubles comptant des logements et dont l'année est connue datent d'avant 1915." },
          { nom: 'Taille', valeur: 'Quatre pièces : 13 %, cinq pièces ou plus : 10 %', texte: 'Une pièce : 24 % des résidences principales. Deux pièces : 30 %. Trois pièces : 23 %. Une sur cinq fait 80 m² ou plus (21 %).' },
          { nom: 'Habitants', valeur: 'Environ 21 500 en 2023', texte: '17 % ont moins de 20 ans, 13 % ont 65 ans ou plus. 41 % des résidences principales sont occupées par leur propriétaire, contre 40 % dans tout le 9e. 38 % des ménages habitent leur logement depuis dix ans ou plus.' },
        ],
        sources: [
          { nom: 'INSEE, population 2023', url: 'https://www.insee.fr/fr/statistiques/9054332?sommaire=9054352', date: '15 octobre 2026' },
          { nom: 'INSEE, logement 2023', url: 'https://www.insee.fr/fr/statistiques/9061333?sommaire=9061358', date: '15 octobre 2026' },
          { nom: "BDNB, immeubles de l'avenue", url: 'https://www.data.gouv.fr/dataservices/api-bdnb-open' },
        ],
      },
      {
        id: 'travaux',
        sommaire: 'Travaux et projets',
        titre: 'Les travaux et les projets',
        intro: ["Un acheteur les verra en visitant. Autant les connaître avant lui."],
        lignes: [
          {
            nom: "Éclairage de l'avenue",
            valeur: "Jusqu'au 30 mars 2027",
            texte: "La Ville rénove les câbles et l'éclairage public avenue Trudaine, rue de Dunkerque et rue Marguerite-de-Rochechouart. On ne peut pas y stationner pendant les travaux, le passage à pied reste ouvert.",
            retirerApres: '2027-03-30',
          },
          {
            nom: 'Cité scolaire Jacques-Decour',
            valeur: 'Fin prévue à la rentrée 2032',
            texte: "Rénovation complète, environ 120 millions d'euros financés par la Région et la Ville. En juin 2026, le chantier touchait la chapelle, le théâtre et la façade côté avenue. Selon la mairie du 9e, le lycée est rénové de 2026 à 2029, puis le collège jusqu'en 2031. La chapelle et le théâtre doivent ensuite s'ouvrir aux habitants.",
          },
          {
            nom: 'Avenue Trudaine et rue Turgot',
            valeur: 'Projet annoncé, sans date officielle',
            texte: 'La mairie du 9e veut créer une esplanade végétalisée devant la cité scolaire et une aire piétonne rue Turgot.',
          },
          {
            nom: 'Rues de Chantilly, Pétrelle et Lentonnet',
            valeur: 'Projet maintenu, sans date',
            texte: 'La mairie du 9e veut les planter et y donner la priorité aux piétons. En juin 2026, les crédits étaient gelés.',
          },
        ],
        sources: [
          { nom: 'Ville de Paris, lettre aux riverains', url: 'https://cdn.paris.fr/paris/2026/07/09/lar-avenue-trudaine-spv-06wk.pdf', date: 'juillet 2026' },
          { nom: 'Région Île-de-France, travaux des lycées', url: 'https://www.iledefrance.fr/morienter-etudier-me-former/lyceen/le-plan-durgence-des-lycees-dile-de-france-2017-2030/les-travaux-dans-les-lycees-paris-75' },
          AIA,
          CONSEIL,
          JOURNAL,
        ],
      },
    ],

    vendre: {
      id: 'vendre-ici',
      sommaire: 'Vendre ici',
      titre: 'Vendre ici : ce que le quartier apporte à votre appartement',
      intro: ["Voici les faits du quartier qui comptent pour un acheteur, avec leur preuve."],
      liens: [
        { href: lienVoie('avenue-trudaine-09'), libelle: "Les ventes de l'avenue Trudaine, et le regard de l'agence" },
        { href: '/agence-immobiliere-trudaine', libelle: "Notre agence et l'avenue Trudaine" },
      ],
      lignes: [
        {
          nom: "Sur l'avenue Trudaine",
          valeur: `${avenue.ventes} ventes, dont ${grandsAvenue.ventes} quatre pièces et plus`,
          texte: `De ${periode}. Pour ces grands appartements, ${grandsAvenue.surface} m² et ${prix(grandsAvenue.prix)} en médiane. Toutes tailles réunies, huit ventes sur dix se sont faites entre ${nombre(avenue.d1)} et ${prix(avenue.d9)} le m². Où se place le vôtre ?`,
        },
        {
          nom: 'Peu de grands appartements',
          texte: 'Quatre pièces : 13 % des résidences principales du quartier Rochechouart. Cinq pièces ou plus : 10 %.',
        },
        {
          nom: 'Les écoles à pied',
          texte: "École élémentaire publique à environ 250 mètres du milieu de l'avenue, école maternelle à 320, lycée Edgar-Quinet à 290, collège Paul-Gauguin à 390. L'école et le collège de secteur dépendent de l'adresse : la carte de la Ville le dit.",
        },
        {
          nom: 'Le métro et la gare du Nord',
          texte: "Comptez 4 à 6 minutes à pied jusqu'à la station Anvers, 11 à 15 minutes jusqu'à la gare du Nord et ses RER B et D.",
        },
        {
          nom: 'Le square et le marché',
          texte: "Le square d'Anvers a été rénové début 2026. Le marché s'installe le vendredi. L'avenue se ferme aux voitures le dimanche après-midi.",
        },
        {
          nom: 'Des travaux datés',
          texte: "La fin de la rénovation de la cité scolaire est prévue à la rentrée 2032. Mieux vaut que l'acheteur le sache dès la première visite.",
        },
      ],
      suite: [
        `Trudaines, agence immobilière indépendante et premium, tient son nom de l'avenue. Son bureau, ${site.adresse.rue}, en est à ${metresDuBureau} mètres à vol d'oiseau.`,
        "Nous fixons le prix avec vous, par écrit, d'après les ventes signées de votre rue. Nous vendons en mandat exclusif : un seul prix affiché, un seul interlocuteur, un compte rendu écrit après chaque visite.",
        "Notre vente rue Turgot : un quatre-pièces de 89 m² au quatrième étage sans ascenseur, à rénover, vendu 900 000 € en mandat exclusif, soit environ 10 110 € le m². La médiane d'une rue, elle, ne dit rien de l'étage ni des travaux.",
      ],
      appel: `Vous vendez ici ? Après la visite, vous recevez un avis de valeur écrit sous 24 heures. Il est offert si vous vendez dans les trois mois, ${tarifAvis} sinon.`,
      appelAcheteur: 'Vous cherchez plutôt à acheter dans le quartier ?',
      sources: [DVF, { nom: 'INSEE, logement 2023', url: 'https://www.insee.fr/fr/statistiques/9061333?sommaire=9061358', date: '15 octobre 2026' }],
      noteSources: 'Écoles, métro, square et travaux : sources plus haut, sous chaque rubrique.',
    },

    questions: [
      {
        question: "Où se trouve l'avenue Trudaine à Paris ?",
        reponse:
          "Dans le nord du 9e arrondissement, au sud de la butte Montmartre. Elle longe le square d'Anvers et la cité scolaire Jacques-Decour. Elle mesure 450 mètres de long sur près de 30 mètres de large, et la Ville de Paris y compte 84 platanes.",
      },
      {
        question: "Quelle station de métro dessert l'avenue Trudaine ?",
        reponse:
          "Anvers, sur la ligne 2, à environ 320 mètres à pied du milieu de l'avenue, soit 4 à 6 minutes. Pigalle (lignes 2 et 12) est à environ 500 mètres, Barbès-Rochechouart (lignes 2 et 4) à 550 mètres. Trudaine est un arrêt du bus 85, pas une station de métro.",
      },
      {
        question: "D'où vient le nom de l'avenue Trudaine ?",
        reponse:
          "De Charles Trudaine (1660-1721), conseiller d'État et prévôt des marchands de Paris de 1716 à 1720. La création de l'avenue a été approuvée en 1821, et sa largeur fixée par une ordonnance royale de 1833.",
      },
      {
        question: 'Quelles écoles y a-t-il dans le quartier Trudaine ?',
        reponse:
          "Les écoles élémentaires publiques les plus proches de l'avenue sont au 15 rue Turgot, au 45 rue Louise-Émilie-de-La-Tour-d'Auvergne et au 21 rue Milton. Les maternelles sont au 68 rue Marguerite-de-Rochechouart et au 30 rue Claude-Rodier. La cité scolaire Jacques-Decour, collège et lycée publics, est au 12 avenue Trudaine ; ses bâtiments sont en travaux. L'école de secteur dépend de l'adresse exacte : elle se vérifie sur la carte officielle de la Ville de Paris.",
      },
    ],
    lieux: ['lycee-jacques-decour', 'square-d-anvers', 'cite-napoleon', 'station-anvers', 'square-montholon'],
    avis: ['delphine-g', 'pierre-emmanuel-e'],
  },
};

/** Le guide en texte, pour /llms-full.txt : mêmes phrases que la page, sources comprises. */
export function guideEnTexte(g: GuideQuartier): string {
  const rubrique = (r: RubriqueGuide, suite: string[] = []) =>
    [
      '',
      `### ${r.titre}`,
      ...(r.intro ?? []),
      ...(r.paragraphes ?? []),
      ...lignesActuelles(r).map((l) => `- ${l.nom} : ${l.valeur ? `${l.valeur}. ` : ''}${l.texte}`),
      ...suite,
      `Sources consultées le ${g.consulteLe} : ${r.sources.map((s) => `${s.nom}${s.date ? ` (${s.date})` : ''}, ${s.url}`).join(' ; ')}`,
    ].join('\n');
  return [
    g.situation,
    g.distances,
    ...g.rubriques.map((r) => rubrique(r)),
    rubrique(g.vendre, g.vendre.suite),
    '',
    '### Questions fréquentes',
    ...g.questions.map((q) => `- ${q.question} ${q.reponse}`),
  ].join('\n');
}

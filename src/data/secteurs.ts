/**
 * Secteurs couverts par l'agence.
 * Ajouter un secteur ici crée automatiquement sa page /estimation/<slug>.
 */
import { arrondissements, periode } from '../lib/rues';
import { prix, nombre } from '../lib/format';

export type QuestionFaq = { question: string; reponse: string };

/**
 * Prix au mètre carré d'un arrondissement, calculé depuis rues.json à chaque build :
 * la réponse suit la base DVF, elle n'est jamais recopiée à la main.
 */
function reponsePrix(code: string, suite: string): string {
  const a = arrondissements[code];
  return `Le prix médian ressort à ${prix(a.mediane)} le mètre carré sur ${nombre(a.ventes)} ventes d'appartements enregistrées devant notaire de ${periode} (source DGFiP), avec un premier décile à ${prix(a.d1)} et un neuvième à ${prix(a.d9)}. ${suite}`;
}

/** Étendue du premier au neuvième décile, pour les listes de secteurs. */
export function fourchetteSecteur(code: string): string {
  const a = arrondissements[code];
  return `${nombre(a.d1)} à ${prix(a.d9)} le m², du premier au neuvième décile des ventes d'appartements de ${periode}`;
}

export type Secteur = {
  slug: string;
  arrondissement: string;
  nom: string;
  nomLong: string;
  titre: string;
  description: string;
  titreAgence: string;
  descriptionAgence: string;
  hrefAgence: string;
  intro: string;
  introAgence: string;
  quartiers: string[];
  prixMoyen: string;
  fourchette: string;
  faq: QuestionFaq[];
  /** Titre de recherche avec le prix médian au m² de l'arrondissement, calculé depuis rues.json. */
  titrePrix?: boolean;
  /**
   * Quartiers administratifs racontés un par un sur la page (code Ville de Paris, clé de rues.json) :
   * le texte dit où l'on est, tous les prix sont lus dans rues.json.
   */
  recitQuartiers?: { code: string; situation: string; voies: string[] }[];
  /** Rues dont le prix au m² fait l'objet d'une question, d'après les pages que Search Console montre déjà. */
  ruesQuestions?: string[];
};

export const secteurs: Secteur[] = [
  {
    slug: 'paris-9',
    arrondissement: '75009',
    nom: 'Paris 9e',
    nomLong: '9e arrondissement de Paris',
    /* Le prix dans le titre : sur « estimation appartement paris 9 », Google classe surtout des pages de prix au m² (22/12/2026). */
    titre: `Estimation appartement Paris 9 : ${prix(Math.round(arrondissements['75009'].mediane / 10) * 10)} le m² | Trudaines`,
    description:
      "Estimation immobilière gratuite à Paris 9e : visite, ventes signées de votre rue, avis de valeur écrit sous 24 heures.",
    titreAgence: 'Agence immobilière premium Paris 9e, Trudaine | Trudaines',
    descriptionAgence:
      "Agence immobilière indépendante et premium du 9e nord : Trudaine, Rochechouart, Condorcet, Martyrs. Appartements familiaux et biens à rénover, accompagnement personnalisé clé en main.",
    hrefAgence: '/agence-immobiliere-paris-9',
    intro:
      "Le 9e nord se lit rue par rue. Un deux-pièces sur Trudaine ne se vend pas au prix d'un deux-pièces équivalent situé à deux cents mètres, sur Rochechouart. Notre estimation croise les ventes réellement signées dans votre rue, les biens actuellement en concurrence et ce que la visite nous apprend de votre appartement.",
    introAgence:
      "Trudaines est une agence immobilière indépendante et premium. Nous vendons les appartements de caractère du 9e nord, de l'avenue Trudaine à la rue des Martyrs, avec un seul interlocuteur, le fondateur, de l'avis de valeur écrit sous 24 heures jusqu'à la signature. Ce périmètre réduit est un choix : il nous permet de connaître les immeubles, les syndics, les acheteurs en recherche active et les niveaux de prix qui passent aujourd'hui.",
    quartiers: ['trudaine-maubeuge', 'martyrs-lorette', 'clichy-trinite'],
    ruesQuestions: ['avenue-trudaine-09', 'rue-des-martyrs-09', 'rue-de-maubeuge-09', 'rue-condorcet-09'],
    prixMoyen: '10 900 € le m², prix médian',
    fourchette:
      "7 700 à 14 100 € le m², du premier au neuvième décile des ventes d'appartements de janvier à décembre 2025",
    faq: [
      {
        question: "Comment estimez-vous un appartement dans le 9e arrondissement ?",
        reponse:
          "Nous partons des ventes signées les douze derniers mois dans votre quartier, extraites de la base des valeurs foncières publiée par l'administration fiscale, puis nous les confrontons aux biens en concurrence aujourd'hui. La visite ajoute ce qu'aucune donnée ne contient : la lumière réelle, la vue, le bruit, l'état des parties communes, la qualité du plan. Vous recevez un avis de valeur écrit qui explique chaque ajustement.",
      },
      {
        question: "Estimez-vous tout type de bien immobilier dans le 9e ?",
        reponse:
          "Oui : appartement, duplex, atelier, hôtel particulier ou immeuble, de Trudaine-Maubeuge à Saint-Georges et de Lorette-Martyrs à Clichy-Trinité. La fourchette en ligne est calculée pour les appartements, parce que ce sont eux que les ventes signées mesurent rue par rue. Pour les autres biens, l'estimation se fait sur place, avec un avis de valeur écrit sous 24 heures.",
      },
      {
        question: "Le marché a corrigé, vais-je vendre sous le prix ?",
        reponse:
          "C'est la crainte la plus fréquente et elle est légitime. Notre réponse tient en une méthode : nous ne vous annonçons jamais un prix flatteur pour obtenir le mandat. Vous recevez une fourchette argumentée, un prix de mise en marché et un calendrier de décision. Si au bout de trois semaines le volume de visites ne suit pas, nous en tirons les conséquences ensemble, chiffres sous les yeux.",
      },
      {
        question: "Combien de temps faut-il pour vendre dans le 9e nord ?",
        reponse:
          "Le délai dépend surtout du prix de départ. Un bien positionné juste dès le premier jour concentre ses visites sur les deux premières semaines, période où l'attention des acheteurs est maximale. Un bien surévalué s'use et finit par se vendre plus bas, plus tard. Nous donnons à chaque mandat une estimation de délai et nous la suivons par écrit.",
      },
      {
        question: "Mon DPE est en F ou en G, qu'est-ce que cela change ?",
        reponse:
          "La vente reste possible ; le prix et le profil des acheteurs changent. Nous lisons le diagnostic avec vous, nous identifions les postes qui pèsent le plus et nous faisons chiffrer les travaux par des entreprises que nous connaissons. Avec un devis dans le dossier, l'acheteur négocie sur un chiffre réel.",
      },
      {
        question: "Puis-je vendre sans que l'immeuble et mes voisins le sachent ?",
        reponse:
          "Oui. Nous pratiquons la vente confidentielle : aucune diffusion sur les portails, pas de panneau, présentation du bien aux seuls acheteurs qualifiés de notre fichier, sur rendez-vous. La contrepartie est un délai souvent plus long. Nous en parlons dès le premier rendez-vous pour choisir en connaissance de cause.",
      },
      {
        question: "Que se passe-t-il après l'estimation, suis-je engagé ?",
        reponse:
          "Non. L'estimation en ligne est gratuite, l'avis de valeur écrit est offert si vous vendez dans les trois mois, et aucun des deux ne vous engage. Vous gardez le document, même si vous décidez de vendre plus tard ou avec quelqu'un d'autre. Nous ne faisons jamais signer un mandat le jour d'une première visite d'estimation.",
      },
    ],
  },
  {
    slug: 'paris-18',
    arrondissement: '75018',
    nom: 'Paris 18e',
    nomLong: '18e arrondissement de Paris',
    titre: 'Estimation appartement Paris 18, estimation immobilière gratuite | Trudaines',
    description:
      "Estimation immobilière gratuite à Paris 18e et Montmartre : visite, ventes de votre rue, avis de valeur écrit sous 24 h.",
    titreAgence: 'Agence immobilière premium Paris 18e, Montmartre | Trudaines',
    descriptionAgence:
      "Agence immobilière indépendante et premium au pied de la Butte, 2 rue Livingstone : appartements familiaux et de caractère à Montmartre, Abbesses, Lamarck.",
    hrefAgence: '/agence-immobiliere-paris-18',
    intro:
      "Dans le 18e, le prix du mètre carré va du simple au double d'une vente à l'autre. Entre un immeuble de l'avenue Junot et un immeuble des années soixante situé deux rues plus loin, la différence se compte en milliers d'euros au mètre carré. Une moyenne d'arrondissement y renseigne mal : notre estimation part de votre rue, de votre immeuble et de votre étage.",
    introAgence:
      "Trudaines est une agence immobilière indépendante et premium. Nous vendons des appartements familiaux et de caractère dans le 18e, depuis notre bureau du 2 rue Livingstone, au pied de la Butte. Un seul interlocuteur, Samy Santamarina, de l'avis de valeur écrit, remis sous 24 heures après la visite, à la signature chez le notaire. Nous couvrons Montmartre, les Abbesses, Lamarck-Caulaincourt et le sud de l'arrondissement.",
    quartiers: ['montmartre'],
    /*
     * Novembre 2026 : la page était 31e sur les recherches « estimation Paris 18 », derrière sa propre
     * page Jules-Joffrin (6e), et Google ne l'avait pas relue depuis le 4 octobre. Prix médian dans le
     * titre, comme pour le 17e, et prix des rues de Montmartre que Search Console montre déjà.
     */
    titrePrix: true,
    /*
     * 29 décembre 2026 : la page ne parlait que de Montmartre et de ses abords, alors que la Goutte-d'Or
     * et La Chapelle pèsent près d'une vente sur cinq. Voies choisies parmi les plus vendues dont le centre
     * tombe dans le quartier, hors voies de limite (rue Marx Dormoy, rue de la Chapelle).
     */
    recitQuartiers: [
      { code: '7511801', situation: "L'ouest du 18e, du boulevard de Clichy aux portes de Montmartre et de Saint-Ouen.", voies: ['rue-caulaincourt-18', 'rue-damremont-18', 'rue-vauvenargues-18'] },
      { code: '7511802', situation: "Le centre du 18e, du pied du Sacré-Cœur à la porte de Clignancourt, avec la mairie et Jules-Joffrin.", voies: ['rue-d-orsel-18', 'rue-du-mont-cenis-18', 'boulevard-ornano-18'] },
      { code: '7511803', situation: "Du boulevard Barbès à la rue Marx Dormoy, autour de Château Rouge.", voies: ['rue-myrha-18', 'rue-doudeauville-18', 'rue-stephenson-18'] },
      { code: '7511804', situation: "L'est du 18e, de la rue Marx Dormoy à la rue d'Aubervilliers.", voies: ['rue-de-torcy-18', 'rue-pajol-18', 'rue-boucry-18'] },
    ],
    ruesQuestions: ['avenue-junot-18', 'rue-lepic-18', 'rue-caulaincourt-18', 'rue-custine-18', 'rue-du-ruisseau-18'],
    prixMoyen: '8 900 € le m², prix médian',
    fourchette:
      "6 200 à 12 300 € le m², du premier au neuvième décile des ventes d'appartements de janvier à décembre 2025",
    faq: [
      {
        question: "Pourquoi les estimations en ligne varient-elles autant dans le 18e ?",
        reponse:
          "Parce qu'elles raisonnent par moyenne d'arrondissement ou de quartier administratif, alors que le 18e change de valeur tous les deux cents mètres. Un algorithme qui ignore l'étage, la vue, l'exposition et l'état de l'immeuble produit une fourchette large, donc inutilisable pour décider d'un prix de mise en marché.",
      },
      {
        question: "Vendre à Montmartre demande-t-il une approche particulière ?",
        reponse:
          "Oui, sur deux points. L'acheteur d'abord : une partie des candidats vient d'autres arrondissements ou de province et achète un lieu de vie autant qu'un logement, la présentation pèse donc lourd. Le bâti ensuite : immeubles anciens, escaliers, absence fréquente d'ascenseur, contraintes de copropriété. Nous préparons ces sujets avant la première visite plutôt que de les subir pendant.",
      },
      {
        question: "Mon bien est en étage élevé sans ascenseur, est-ce bloquant ?",
        reponse:
          "La vente se fait, avec un prix et un ciblage adaptés. Au-delà du quatrième étage sans ascenseur, la demande se resserre sur des profils précis. Nous ajustons la décote, nous orientons la communication vers ces acheteurs et nous mettons en avant ce qui compense : la lumière, la vue, le calme.",
      },
      {
        question: "Les travaux de copropriété votés freinent-ils la vente ?",
        reponse:
          "Ils se négocient. Ce que l'acheteur découvre tard lui sert d'argument pour baisser le prix. Nous réunissons les procès-verbaux d'assemblée et le montant appelé avant la mise en vente, puis nous annonçons la répartition des appels de fonds dès l'annonce.",
      },
      {
        question: "Combien de visites faut-il pour vendre un bien dans le 18e ?",
        reponse:
          "Nous suivons ce chiffre mandat par mandat et nous vous le communiquons chaque semaine. Le chiffre utile est le rapport entre visites et offres. Beaucoup de visites sans offre signifie presque toujours un écart entre le prix affiché et ce que le bien offre réellement.",
      },
      {
        question: "Comment se passe une estimation immobilière à Paris 18 ?",
        reponse:
          "En deux temps, et l'un n'oblige pas à l'autre. En ligne d'abord : votre adresse, la surface, l'étage, l'état et vos coordonnées suffisent pour recevoir une fourchette calculée sur les ventes signées de votre rue et des rues voisines. Puis, si vous envisagez de vendre, une visite de quarante-cinq minutes et un avis de valeur écrit sous 24 heures, qui cite les ventes comparables. L'avis de valeur est offert si vous vendez dans les trois mois.",
      },
      {
        question: "Estimez-vous une maison ou un autre bien immobilier à Paris 18 ?",
        reponse:
          "Oui : appartement, duplex, atelier d'artiste, maison de ville, hôtel particulier ou immeuble. La fourchette en ligne est calculée pour les appartements, parce que ce sont eux que les ventes signées mesurent rue par rue. Pour une maison, un atelier ou un immeuble, l'estimation se fait sur place, de Jules-Joffrin aux Abbesses et de Lamarck à la Goutte-d'Or.",
      },
      {
        question: "Travaillez-vous aussi le nord du 18e ?",
        reponse:
          "Nous intervenons sur l'ensemble de l'arrondissement. Notre connaissance la plus fine porte sur Montmartre et le sud du 18e. Si votre bien se situe hors de ce périmètre, nous vous le disons au premier rendez-vous et nous vous expliquons ce que cela change dans notre façon de travailler.",
      },
    ],
  },
  {
    slug: 'paris-10',
    arrondissement: '75010',
    nom: 'Paris 10e',
    nomLong: '10e arrondissement de Paris',
    titre: 'Estimation immobilière gratuite Paris 10e | Trudaines',
    description:
      "Estimation immobilière gratuite à Paris 10e, Lariboisière Rocroy : visite, ventes de votre rue, avis de valeur sous 24 h.",
    titreAgence: 'Agence immobilière Paris 10e | Lariboisière Rocroy - Trudaines',
    descriptionAgence:
      "Agence immobilière du 10e nord, Lariboisière Rocroy : avis de valeur sous 24 h, compte rendu chaque semaine.",
    hrefAgence: '/agence-immobiliere-paris-10',
    intro:
      "Le nord du 10e touche le 9e à la rue du Faubourg Poissonnière et le 18e au boulevard de la Chapelle. Les acheteurs y arrivent souvent après avoir cherché dans le 9e, avec le même budget et une exigence différente sur le volume. Estimer ici demande de savoir ce qui se vend juste à côté.",
    introAgence:
      "Lariboisière Rocroy fait partie de notre périmètre naturel : même bassin d'acheteurs que le 9e nord, mêmes typologies d'immeubles, et une demande qui se déplace d'un arrondissement à l'autre au gré des budgets.",
    quartiers: ['lariboisiere-rocroy'],
    prixMoyen: '9 400 € le m², prix médian',
    fourchette:
      "6 700 à 12 200 € le m², du premier au neuvième décile des ventes d'appartements de janvier à décembre 2025",
    faq: [
      {
        question: "Quels sont les prix pratiqués dans le nord du 10e ?",
        reponse:
          "Les niveaux varient fortement entre les rues proches de la gare du Nord et le secteur Rocroy, plus résidentiel. Nous publions sur cette page une fourchette par quartier, mise à jour à partir des ventes signées. Pour votre bien, seul un avis de valeur écrit après visite a une valeur de décision.",
      },
      {
        question: "Vendre pour racheter dans le même secteur, dans quel ordre ?",
        reponse:
          "Dans la grande majorité des cas, vendre d'abord protège mieux : vous négociez votre achat en position de force, sans prêt relais ni condition suspensive de vente. Nous construisons le calendrier avec vous dès le mandat, y compris la date de libération des lieux, souvent un argument de négociation sous-estimé.",
      },
      {
        question: "Le bruit et la proximité des gares font-ils baisser le prix ?",
        reponse:
          "Ils segmentent la demande plus qu'ils ne cassent le prix. Un appartement sur cour dans une rue passante se vend correctement. Un appartement sur rue au deuxième étage face à un axe demande un positionnement plus prudent et une communication honnête, qui évite les visites inutiles et les offres basses.",
      },
      {
        question: "Faut-il faire des travaux avant de mettre en vente ?",
        reponse:
          "Rarement des travaux lourds. Ce qui se rentabilise presque toujours : la remise en état des points visibles, l'électricité aux normes quand le contrôle l'exige, le désencombrement et la mise en lumière. Nous chiffrons ce qui vaut la peine et nous vous disons clairement ce qui n'en vaut pas.",
      },
      {
        question: "Comment sont sélectionnés les acheteurs qui visitent ?",
        reponse:
          "Nous vérifions le financement avant la visite : apport, accord de principe bancaire, situation professionnelle, projet. Cela réduit le nombre de visites et augmente le taux d'offre. Vous recevez un compte rendu écrit après chaque visite.",
      },
      {
        question: "Puis-je confier mon bien si je ne vis plus à Paris ?",
        reponse:
          "Oui, une partie de nos vendeurs habite en province ou à l'étranger. Nous gérons les diagnostics, l'accès, les visites et la relation avec le notaire, avec un point hebdomadaire par visioconférence ou par téléphone selon ce qui vous arrange.",
      },
    ],
  },
  {
    slug: 'paris-17',
    arrondissement: '75017',
    nom: 'Paris 17e',
    nomLong: '17e arrondissement de Paris',
    titre: 'Estimation appartement Paris 17, estimation immobilière gratuite | Trudaines',
    description:
      "Estimation immobilière gratuite à Paris 17e : Batignolles, Legendre-Lévis, Épinettes. Avis de valeur écrit sous 24 heures.",
    titreAgence: 'Agence immobilière Paris 17e, Batignolles | Trudaines',
    descriptionAgence:
      "Agence immobilière pour vendre aux Batignolles, rue Legendre, Cardinet et Épinettes. Prix par rue, ventes signées.",
    hrefAgence: '/agence-immobiliere-paris-17',
    intro:
      "Le 17e se lit en trois marchés qui n'ont presque rien en commun. Les Batignolles et leur square, où la demande familiale est constante. Les Épinettes et Brochant, plus abordables, portés par le prolongement du tramway et par Clichy Batignolles. Et la plaine Monceau, qui relève d'un autre budget. Estimer ici suppose de savoir dans lequel des trois se trouve votre rue.",
    introAgence:
      "Le 17e nord prolonge naturellement notre terrain : même bassin d'acheteurs que le 9e et le 18e ouest, mêmes immeubles de rapport de la fin du XIXe, et des vendeurs qui arbitrent souvent entre les deux rives de la place de Clichy.",
    quartiers: ['batignolles', 'epinettes'],
    titrePrix: true,
    ruesQuestions: ['rue-dulong-17', 'rue-des-dames-17', 'rue-pouchet-17', 'rue-cardinet-17', 'rue-jacquemont-17'],
    prixMoyen: '10 130 € le m², prix médian',
    fourchette:
      "7 375 à 13 246 € le m², du premier au neuvième décile des ventes d'appartements de janvier 2024 à décembre 2025",
    faq: [
      {
        question: "Estimez-vous tout type de bien immobilier dans le 17e ?",
        reponse:
          "Oui : appartement, duplex, atelier, maison de ville, hôtel particulier ou immeuble, des Batignolles aux Épinettes et de Cardinet à la place de Clichy. La fourchette en ligne est calculée pour les appartements, parce que ce sont eux que les ventes signées mesurent rue par rue. Pour les autres biens, l'estimation se fait sur place, avec un avis de valeur écrit sous 24 heures.",
      },
      {
        question: "Quel est le prix au mètre carré dans le 17e arrondissement ?",
        reponse:
          reponsePrix('75017', "L'écart entre ces deux bornes mesure ce qu'une moyenne d'arrondissement ne dit pas : l'adresse, l'étage, l'ascenseur, l'état du bien et celui de la copropriété. Nous publions le détail rue par rue."),
      },
      {
        question: "Les Batignolles se vendent-elles plus cher que les Épinettes ?",
        reponse:
          "Oui, et l'écart est mesurable. Le secteur du square des Batignolles et de la rue des Dames soutient des niveaux nettement supérieurs à ceux des Épinettes et de Brochant, à quelques centaines de mètres. La frontière économique ne suit pas la limite administrative : elle passe grosso modo par l'avenue de Clichy.",
      },
      {
        question: "Le nouveau quartier Clichy Batignolles a-t-il fait monter les prix ?",
        reponse:
          "Il a surtout changé la demande. L'arrivée du tribunal, du parc Martin Luther King et des bureaux a amené des acheteurs qui ne regardaient pas le 17e nord auparavant. L'effet sur les prix de l'ancien est réel mais très localisé, et il faut le vérifier rue par rue plutôt que de l'appliquer à l'arrondissement entier.",
      },
      {
        question: "Faut-il un agent immobilier du 17e pour vendre dans le 17e ?",
        reponse:
          "Il faut surtout quelqu'un qui connaisse le bassin d'acheteurs, qui déborde largement l'arrondissement : beaucoup d'acquéreurs des Batignolles ont d'abord cherché dans le 9e ou le 18e ouest. Nous travaillons ces trois marchés ensemble, ce qui permet de présenter un bien du 17e à des acheteurs qui n'y pensaient pas encore.",
      },
      {
        question: "Vendez-vous aussi des maisons dans le 17e ?",
        reponse:
          "Le 17e compte quelques maisons de ville, notamment dans le secteur des Épinettes et autour de la cité des Fleurs. Elles constituent un marché à part, avec peu de références comparables : l'avis de valeur s'appuie alors sur un travail d'ajustement plus fin, que nous documentons ligne par ligne.",
      },
      {
        question: "Combien de temps faut-il pour vendre un appartement dans le 17e ?",
        reponse:
          "Le délai dépend d'abord du prix de mise en marché. Un bien positionné juste trouve son acquéreur en quelques semaines ; un bien surévalué s'use et finit par se vendre en dessous de sa valeur. Nous écrivons dès le mandat le prix de départ, la date de la première revue et le palier suivant.",
      },
    ],
  },
  {
    slug: 'paris-7',
    arrondissement: '75007',
    nom: 'Paris 7e',
    nomLong: '7e arrondissement de Paris',
    titre: 'Estimation immobilière gratuite Paris 7e | Trudaines',
    description:
      "Estimation gratuite à Paris 7e : Saint-Germain, Invalides, Gros-Caillou. Avis de valeur écrit sous 24 heures.",
    titreAgence: 'Agence immobilière Paris 7e | Vente et estimation - Trudaines',
    descriptionAgence:
      "Agence immobilière Paris 7e : faubourg Saint-Germain, Invalides, Gros-Caillou, École militaire. Avis de valeur sous 24 h.",
    hrefAgence: '/agence-immobiliere-paris-7',
    intro:
      "Le 7e est l'arrondissement le plus cher de nos secteurs, et celui où l'écart entre deux adresses est le plus large. Un étage noble sur une rue du faubourg Saint-Germain, un appartement sur cour près de l'École militaire, un pied-à-terre en étage élevé sans ascenseur : trois marchés, trois acheteurs. Notre estimation part des ventes signées de votre rue.",
    introAgence:
      "Nous vendons dans le 7e pour des propriétaires qui attendent deux choses : un prix argumenté par écrit, et une commercialisation discrète. Peu de visites, des acheteurs qualifiés, un interlocuteur unique du premier rendez-vous à l'acte.",
    quartiers: [],
    prixMoyen: '13 978 € le m², prix médian',
    fourchette:
      "10 172 à 21 143 € le m², du premier au neuvième décile des ventes d'appartements de janvier 2024 à décembre 2025",
    faq: [
      {
        question: 'Quel est le prix au mètre carré dans le 7e arrondissement ?',
        reponse:
          reponsePrix('75007', "Entre ces deux bornes, c'est l'adresse, l'étage, la vue, l'état et la copropriété qui font le prix. Nous publions le détail rue par rue."),
      },
      {
        question: 'Comment vendre discrètement dans le 7e ?',
        reponse:
          "Par une vente confidentielle : pas de panneau, une diffusion choisie ou aucune, des visites réservées aux acquéreurs dont le financement est vérifié. La contrepartie est un délai souvent plus long. Nous en parlons au premier rendez-vous pour décider ensemble.",
      },
      {
        question: 'Les acheteurs étrangers sont-ils nombreux dans le 7e ?',
        reponse:
          "Ils comptent dans la demande, notamment pour les pied-à-terre. Nos annonces sont traduites en anglais, allemand, espagnol, italien, portugais, chinois et arabe, et la visite peut se faire à distance avec un compte rendu écrit. Un acheteur étranger reste un acheteur comme un autre : nous vérifions son financement avant la visite.",
      },
      {
        question: "Que se passe-t-il après l'estimation, suis-je engagé ?",
        reponse:
          "Non. L'avis de valeur écrit ne vous engage à rien, et il est offert si vous vendez dans les trois mois. Vous le gardez, même si vous vendez plus tard ou avec une autre agence.",
      },
    ],
  },
  {
    slug: 'paris-16',
    arrondissement: '75016',
    nom: 'Paris 16e',
    nomLong: '16e arrondissement de Paris',
    titre: 'Estimation immobilière gratuite Paris 16e | Trudaines',
    description:
      "Estimation gratuite à Paris 16e : Passy, Auteuil, Muette, Trocadéro. Avis de valeur écrit sous 24 heures.",
    titreAgence: 'Agence immobilière Paris 16e | Vente et estimation - Trudaines',
    descriptionAgence:
      "Agence immobilière dans le 16e : Passy, Auteuil, Muette, Trocadéro, Chaillot. Prix par rue, avis de valeur sous 24 h.",
    hrefAgence: '/agence-immobiliere-paris-16',
    intro:
      "Le 16e n'est pas un marché, c'en est plusieurs. Le nord, autour de l'Étoile, du Trocadéro et de l'avenue Foch, ne se vend pas comme Passy ou la Muette, et Auteuil a ses propres acheteurs, souvent des familles qui veulent la Seine, les écoles et le bois. Notre estimation part des ventes signées de votre rue.",
    introAgence:
      "Nous vendons dans le 16e, de Passy à Auteuil, pour des propriétaires qui veulent un prix défendu par écrit et des visites réservées aux acheteurs qualifiés. Un seul interlocuteur, de l'estimation à la signature chez le notaire.",
    quartiers: [],
    prixMoyen: '10 918 € le m², prix médian',
    fourchette:
      "8 010 à 15 313 € le m², du premier au neuvième décile des ventes d'appartements de janvier 2024 à décembre 2025",
    faq: [
      {
        question: 'Quel est le prix au mètre carré dans le 16e arrondissement ?',
        reponse:
          reponsePrix('75016', "L'écart dit tout de l'arrondissement : la rue, l'étage, la vue et l'immeuble font le prix. Nous publions le détail rue par rue."),
      },
      {
        question: 'Comment se vend un grand appartement familial dans le 16e ?',
        reponse:
          "Avec un prix juste dès le premier jour et un dossier complet avant la première visite : diagnostics, procès-verbaux d'assemblée générale, travaux votés, charges. Les acheteurs de grandes surfaces comparent beaucoup et financent souvent avec une vente préalable : nous vérifions leur calendrier avant de les recevoir.",
      },
      {
        question: 'Vendre un appartement sous le prix médian, est-ce un échec ?',
        reponse:
          "Non. La médiane d'un arrondissement mélange toutes les adresses et tous les états. Un bien à rénover, au rez-de-chaussée ou sans ascenseur se vend en dessous, un dernier étage avec vue au-dessus. Ce qui compte est le prix de votre rue et de votre immeuble, et c'est celui que nous écrivons.",
      },
      {
        question: "Que se passe-t-il après l'estimation, suis-je engagé ?",
        reponse:
          "Non. L'avis de valeur écrit ne vous engage à rien, et il est offert si vous vendez dans les trois mois. Vous le gardez, même si vous vendez plus tard ou avec une autre agence.",
      },
    ],
  },
];

export const getSecteur = (slug: string) => secteurs.find((s) => s.slug === slug);

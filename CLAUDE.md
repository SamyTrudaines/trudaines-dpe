# trudaines.com

Site de Trudaines Immobilier (Samy Santamarina, Paris 7e, 9e, 10e, 16e, 17e, 18e). Astro 7 statique,
Tailwind 4, Cloudflare Pages (projet `trudaines-dpe`), formulaires en Pages Functions
(`functions/api/*.js`, Brevo dans `functions/_lib/brevo.js`).

## Règles de travail
- Fusionner une pull request uniquement quand Samy écrit « fusionne ».
- La bascule du domaine (`.mise-en-ligne/ordre.json` en mode `appliquer`) uniquement sur son
  ordre explicite du moment. Le mode `audit` ne fait que lire.
- Ne jamais demander un jeton, une clé ou un mot de passe dans la conversation : ils vivent dans
  les secrets GitHub et les variables Cloudflare.
- Brevo : les listes RENT 600, RENT LEADS STAND CONF QR CODE et LISTE CHAUDE FABIAN sont des
  participants à un salon, pas des clients. Ne jamais les utiliser ni les mélanger aux listes du site.
- Aucun chiffre inventé. Les prix viennent des ventes DVF (`src/data/rues.json`, produit par
  `scripts/prix-rues.py`) ; les références ne montrent jamais de prix.
- Textes en français, sobres, orientés bénéfice client. Trudaines est une agence : jamais « cabinet ». Jamais de tiret cadratin ni demi-cadratin,
  ni dans les textes ni dans les commentaires. Pas d'emoji.
- Design : jetons et classes de `src/styles/global.css` (encre, orange de la marque, filets fins,
  titres Libre Baskerville italique, Montserrat). Fond blanc, pas de cartes à ombre ni de boutons arrondis.
  Tout est calé à gauche sur le bord du conteneur, une phrase par ligne dans les chapôs, textes lisibles pour 50 à 70 ans.
  Titres courts et explicites, jamais de phrase-titre énigmatique.
- Tailles de texte (Samy, 29 décembre 2026 : l'accueil en comptait dix-neuf) : six marches, déclarées dans `:root` de
  `global.css` (`--taille-1`, `--taille-2`, `--taille-3`, `--taille-chapo`, 1rem pour le texte, `--taille-legende`), et 0.75rem
  pour les seuls cartouches posés sur une photo. Ne jamais écrire une autre taille sur l'accueil.
- Accueil (Samy, 29 décembre 2026) : aucun arrondissement affiché d'emblée, un proche qui recommande l'agence croirait qu'elle
  ne vend pas ailleurs ; les pages par arrondissement restent dans le volet replié de « Notre territoire ». Deux phrases à garder
  telles quelles : « Vente d'appartements familiaux ou de caractère en exclusivité. » et « Avis de valeur écrit présenté sous
  24 heures après la découverte du bien. » Jamais « de préférence en mandat exclusif ». L'aperçu d'un lien partagé suit la même
  règle (`titrePartage`) ; le titre lu par Google garde Paris 9e, 18e et Montmartre.
- Vignettes de la vitrine : toujours une seule ligne, prix à la même hauteur, défilement vers la droite au-delà de la largeur.
- Vitesse : rien d'extérieur ne passe avant l'affichage d'une page. Google part une fois la page affichée (`public/js/analytics.js`),
  le contrôle anti-robot à l'approche d'un formulaire (`public/js/turnstile.js`), et la page suivante est demandée quand la souris
  s'arrête sur un lien (`public/anticipation.json`, en-tête `Speculation-Rules` de `public/_headers`).
- Samy surveille sa consommation : travailler sobrement, peu de captures d'écran.
- Rien d'irréversible sans son accord explicite, après une explication en mots simples (Samy, 29 décembre 2026) : ni version du
  site, ni contact, ni donnée supprimés. Proposer d'abord la voie qui s'annule d'un clic. Aucun outil de suppression dans le dépôt.
- Outils web (choix de Samy, 29 décembre 2026) :
  - Chercher une information, lire ou vérifier une page publique : recherche web et lecture de page intégrées.
  - Page publique où il faut cliquer, remplir, faire défiler ou voir le rendu : navigateur intégré de l'application Claude
    (profil séparé de son Chrome).
  - Site où Samy est déjà connecté (SeLoger, La Boîte Immo, Brevo, Cloudflare, Search Console...) : Claude in Chrome, dans son Chrome.
  - TinyFish : uniquement pour le scraping, extraire en nombre des données de plusieurs pages (annonces, tableaux). Jamais pour
    naviguer, chercher ou lire une page. Si aucun navigateur n'est disponible dans la session, le dire à Samy, sans se rabattre
    sur TinyFish.
- La barre d'en-tête reste visible à tout niveau de défilement : ne jamais la masquer.
- Tout parcours clé (estimer, appeler, voir un bien, demander une visite) tient en deux clics au plus.
- Stabilité d'indexation, déterminante pour Samy : une adresse publiée ne change jamais sans redirection 301 ; pas de
  refonte globale du gabarit, des classes ou de la structure HTML sans mesure qui la justifie ; les ajouts se font page
  par page. Aucune règle de Google ne porte sur le choix d'un cadre CSS (Tailwind, Bootstrap) ni sur le nom des classes :
  ne jamais renommer ou brouiller des classes « pour Google », cela n'apporte rien et casse le suivi.
- Le titre de l'accueil est « L'immobilier au-delà des murs. » ; sa fin, « au-delà des murs. », est le
  marqueur que la recette de mise en ligne cherche sur la page (`scripts/mise-en-ligne/config.mjs`).

## Stratégie commerciale de Samy
- Plus des trois quarts du chiffre d'affaires vient de la recommandation, dans tout Paris. Samy travaille beaucoup
  dans les 3e, 6e, 7e, 8e, 11e, 12e, 14e, 15e, 19e et 20e, en plus de sa zone. Le site ne doit jamais donner l'impression
  que Trudaines refuse ces clients : un client recommandé tape « Trudaines » et vérifie références, avis et parcours
  WinWin (/recommander), pas une page de quartier.
- Le SEO et le GEO restent concentrés sur les 9e, 10e, 17e et 18e (objectifs ci-dessous). Aucune page de quartier ni
  d'annonce indexée pour un mandat hors de cette zone : cela dilue le signal local sans rien rapporter.
- Métiers : vente, gestion, chasse. La gestion est l'axe à développer (revenu récurrent, accès aux ventes futures),
  sous réserve de la mention « Gestion immobilière » sur la carte professionnelle et d'une garantie financière gestion,
  absentes à ce jour (`site.legal`). La chasse est réservée aux clients recommandés.
- Honoraires de location et de mise en location : un mois de loyer hors charges à la charge du bailleur, un mois à la
  charge du locataire, sans frais d'entremise en plus. En bail loi de 1989, la part du locataire reste plafonnée par
  la loi (Paris : 12 € TTC/m² pour visite, dossier et bail, 3 € TTC/m² pour l'état des lieux).

## Objectifs de Samy (priorité absolue)
- Top 3 sur Google, les réponses IA de Google, ChatGPT, Claude et Gemini, en « estimation immobilière » et
  « estimation appartement » pour : Paris 18, Paris 9, Paris 17, Montmartre, Trudaine-Maubeuge, Lorette-Martyrs,
  Clichy-Trinité, Batignolles-Cardinet, Saint-Georges, rue des Martyrs (et Abbesses, Lamarck, Jules-Joffrin).
  Pages : /estimation/<secteur> et /estimation/<secteur>/<quartier> ; titre en « estimation appartement », h1 en
  « estimation immobilière ». Positions suivies dans la feuille Search Console ; on travaille une page à la fois.
- Pages de rue et de quartier : champ adresse en tête (`EntreeEstimation`) qui remplit le formulaire de la page.
- Formulaire d'estimation, inspiré de MeilleursAgents : moins d'une minute sur téléphone, une question par écran,
  le contact demandé dès la deuxième étape (choix de Samy du 26 novembre 2026), jamais de prix sans contact. Six étapes, choix en pastilles (`.choix`) plutôt qu'en menus : 1 adresse et
  type en six cases illustrées (`PictoBien` : appartement, maison, duplex, loft ou atelier, hôtel particulier, immeuble
  ou local ; duplex et loft comptent comme appartement, hôtel particulier comme maison) ; 2 prénom, nom, téléphone, email facultatif
  (choix de Samy du 26 novembre 2026 ; consentement facultatif, réservé à l'information sur les prix), envoyés aussitôt à l'agence (`data-envoi-contact`,
  `etape=contact` : email « ESTIMATION COMMENCÉE » et SMS, même si le visiteur s'arrête ensuite) ; 3 surface, pièces, chambres, salles de bain, avec l'aperçu du nombre de
  ventes signées de la rue (jamais le prix) ; 4 état (neuf, rénové, très bon, correct, à rénover), extérieur (aucun, balcon, terrasse et sa surface) et atouts facultatifs ;
  5 étage et étages de l'immeuble en compteurs − / + liés (0 = rez-de-chaussée), ascenseur (étape sautée hors appartement) ;
  6 « Ce bien et vous » : propriétaire, usage, projet de vente (choix repris de MeilleursAgents), précision facultative, puis l'envoi complet. Chaque demande, commencée ou complète, envoie un SMS. La fourchette DVF part de la médiane de la rue rapprochée de celle
  des rues à moins de 400 m (poids v / (v + 10), constante mesurée sur les ventes ; voisinage `c` de
  `/estimation-rues.json`), avec la dispersion et l'écart par taille du voisinage ; elle est placée entre
  les déciles par l'étage (dernier étage déduit de la hauteur de l'immeuble), l'ascenseur selon l'étage, la typologie,
  l'état et les atouts, balcon ou terrasse comptés au tiers de leur surface sans dépasser 10 % de la surface habitable (`public/js/fourchette-formulaire.js`), n'apparaît qu'après l'envoi, pour un appartement seulement,
  et revient dans l'email du vendeur. Aucune page ne montre une fourchette sans contact : le calculateur libre a été retiré.
  L'adresse saisie en tête de page (`EntreeEstimation`) ou sur l'accueil (`/estimation?adresse=`) fait passer
  directement à l'étape 2, celle des coordonnées. Événements GA4 `estimation_etape1` à `5`, `estimation_contact`, `estimation_apercu`, `estimation_envoyee`.
- Deux voies dans chaque bloc d'estimation : « Estimer en ligne » ou « Être rappelé » (`functions/api/rappel.js`,
  prénom et téléphone seulement). Estimation et rappel préviennent Samy par email et par SMS Brevo
  (`envoyerSmsAgence`, variable `NOTIFICATION_SMS`, expéditeur `BREVO_SMS_EXPEDITEUR`, 11 caractères au plus).
- La réception des demandes dans la boîte Gmail de Samy est déterminante : toute modification d'une fonction
  de formulaire se vérifie par `npm run test-formulaires`, et chaque demande reste aussi enregistrée dans Brevo.
- Rappeler en moins d'une heure, et le mesurer (action du 18 décembre 2026) : les emails à l'agence d'une estimation
  (commencée ou complète) et d'un rappel partent de `NOTIFICATION_EXPEDITEUR` (défaut demandes@trudaines.com, « Trudaines
  Demandes ») pour que Gmail les signale, repli sur l'expéditeur habituel si Brevo le refuse (`expediteurNotifications`,
  `functions/_lib/brevo.js`). Chaque demande est notée dans la table `demandes` de la base D1 `WINWIN_DB`
  (`functions/_lib/demandes.js`, créée seule ; sans base, la demande passe sans journal) ; une estimation complète reprend
  la ligne « commencée » du même téléphone dans les 24 heures, et des coordonnées renvoyées (page rechargée) aussi ; un second bien a sa
  propre ligne. `maj_le` date le dernier envoi du visiteur, jamais le clic « appelé ». SMS (160 signes, sans accents) et emails portent le lien signé
  `/api/demandes/<id>?s=<HMAC>` (secret `DEMANDES_SECRET`, à défaut dérivé de la clé Brevo) : la page montre la demande, le
  numéro à toucher et quatre boutons (Appelé, Rendez-vous pris, Message laissé, Pas vendeur) qui datent le premier contact.
  Rien ne s'écrit en GET (les aperçus de liens visitent les adresses). Relevé par semaine sur `/api/demandes/releve`
  (administrateurs WinWin connectés) : délai médian, part rappelée en moins d'une heure, rendez-vous, demandes à rappeler.

## Repères
- trudaines.com est en ligne depuis le 3 octobre 2026 (recette réussie) : www sur Cloudflare Pages,
  racine redirigée en 301 par Gandi, production Cloudflare sur la branche main. La clé Brevo des
  secrets GitHub est aussi celle des formulaires dans Cloudflare : ne pas la révoquer sans la remplacer.
- Coordonnées, navigation, réglages : `src/data/site.ts`.
- DVF : ventes de janvier 2024 à juin 2026 (parution data.gouv.fr du 12 octobre 2026), six arrondissements. Prix par
  quartier administratif (`quartiersAdministratifs` de rues.json, polygones Ville de Paris dans `scripts/data/`) affichés
  sur /estimation/<secteur>. Tendances des Notaires du Grand Paris dans `src/data/notaires.json`, recopiées de leurs
  publications avec l'URL : à mettre à jour à chaque note trimestrielle, jamais recalculées.
- Rues : `src/data/rues.json`, `src/data/rues-geo.json` (`scripts/geocoder-rues.mjs`),
  rattachement aux quartiers dans `src/lib/quartiers.ts`. Le nom affiché est le nom officiel de la Base Adresse
  Nationale (champ `nom` de rues-geo.json) quand il ne diffère du nom foncier que par les accents, traits d'union ou
  initiales ; le slug ne change jamais. Une typologie de rue n'est affichée que si sa surface et son prix médians
  se répondent (`typologieCoherente`).
- Mise en ligne outillée : `scripts/mise-en-ligne/`, workflow `.github/workflows/mise-en-ligne.yml`,
  procédure dans `DEPLOIEMENT.md`.
- Barème et Trudaines WinWin : `honoraires` et `parrainage` dans `src/data/site.ts` (vente, choix de Samy du 6 décembre 2026 :
  exclusif 4 % TTC jusqu'à 1 500 000 €, 3 % au-delà, mandat simple un point de plus, minimum 8 000 € HT ; gestion 10 % TTC
  au maximum, 8 % en moyenne ; prime WinWin 15 %
  des honoraires HT, gestion sur la première année). `src/lib/bareme.ts` lit ces textes en nombres pour le
  simulateur de /recommander (`public/js/winwin.js`), l'accueil et llms.txt : ne jamais y recopier un taux.
- Pages « agence immobilière » d'un lieu (Montmartre, Saint-Georges, Trudaine) : données et textes dans
  `src/data/agences-locales.ts`, gabarit `src/pages/agence-immobiliere-[lieu].astro`, faits communs (en bref,
  questions) dans `src/lib/agence.ts`. Repères géocodés par la Base Adresse Nationale, prix tirés de rues.json.
- Pages agence courtes (31 décembre 2026) : Paris 9e, Paris 18e et Saint-Georges (option `courte` de `agences-locales.ts`) ne portent que
  ce qui est propre au lieu, avec `enBrefDuLieu`, un formulaire et deux à quatre questions. Montmartre et Trudaine gardent l'ancien format
  et servent de témoins pour la mesure. Les bureaux du 34 rue Laffitte s'affichent sur les pages du 9e, jamais dans les données structurées.
- Vendeur à trois mois au plus : « VENDEUR PRESSÉ, 3 MOIS » en tête de l'email et du SMS, colonne « Vente sous 3 mois » du relevé.
- Acquéreurs : alerte complète `FormulaireAlerte` (/acheter#alerte) et alerte express `AlerteExpress`
  (fiches, références, quartiers ; plus sur l'accueil depuis novembre 2026), une seule fonction `functions/api/alerte.js`. Attributs Brevo
  `DELAI_ACHAT`, `FINANCEMENT`, `VENTE_PREALABLE` à créer : tant qu'ils manquent, le contact entre sans eux.
- Photo d'accueil : original dans `assets/photos/square-anvers-trudaine.jpg` (7360 px), variantes AVIF et WebP
  par `scripts/photo-ouverture.mjs`, jamais agrandies ; largeurs dans `OUVERTURE` (`src/lib/images.ts`).
- Fiche d'un bien : galerie en tête (`GalerieBien`), demande de visite dans une carte collante à côté des photos,
  barre mobile « Visiter ». Les photos actuelles portent un filigrane incrusté : à remplacer par les originaux.
- Visite en vidéo d'un bien : champ `video` de la fiche, `VideoBien`, fichier H.264 de 720 px dans `public/videos` (moins de 10 Mo,
  métadonnées retirées), image d'attente dans `public/images/videos`. Servie par morceaux par `functions/videos/[fichier].js`,
  sans quoi l'iPhone ne la lit pas : ne jamais exclure `/videos/*` de `public/_routes.json`. Relire les sous-titres avant
  publication : ni nom, ni adresse exacte.
- Notes de travail en bas des fiches (commentaires HTML) : retirées des pages par `scripts/retirer-notes.mjs` après `astro build`, mais
  le dépôt est public : jamais de nom, d'adresse exacte ni de numéro de DPE (il mène à l'adresse). Bien occupé : dire « vendu loué » dans
  `mention`, et écarter ou recadrer les photos montrant les effets personnels des locataires.
- `/llms.txt` (`src/lib/llms.ts`) et `/llms-full.txt` (même texte suivi des pages en entier) se construisent
  depuis les données et les collections : ne rien y recopier à la main.
- Citation par les moteurs génératifs : procédure dans `GEO.md`, questions suivies dans `GEO-QUESTIONS.md`,
  mentions tierces, avis et réglages des tableaux de bord dans `GEO-HORS-SITE.md`. Toute page éditoriale porte
  une réponse courte en tête (variable `reponseCourte` des pages calculées : accueil, quartiers, honoraires ; champ
  `essentiel` du frontmatter pour les articles et les situations) et une foire aux questions visible (champ `faq`),
  déclarée en FAQPage seulement quand elle est affichée. Le plan du site porte la date de mise à jour des articles et des
  situations (frontmatter `dateMaj`), jamais la date du build.
- Guide « Bien vendre à Paris » : PDF à l'italienne composé par Chromium, texte et mise en page dans
  `scripts/guide-bien-vendre.mjs` (`npm run guide`), chiffres DVF dans `src/data/marche-paris.json`
  (`scripts/marche-paris.py`). Le PDF est versionné : Cloudflare ne le régénère pas.

- Estimation par quartier : `/estimation/<secteur>/<quartier>` (Épinettes, Cardinet, Batignolles, Bonne-Nouvelle, Saint-Martin,
  Saint-Georges, Trudaine-Maubeuge, Lorette-Martyrs, Pigalle, Clichy-Trinité, Montmartre, Abbesses, Lamarck, Jules-Joffrin, Legendre-Lévis ;
  Abbesses, Lamarck, Pigalle, Saint-Martin et Legendre-Lévis : 400 à 450 m autour de leurs rues repères, sans limite administrative), textes dans `src/data/estimations-quartiers.ts`, prix calculés depuis rues.json. Choisis d'après les
  requêtes que Search Console attribue déjà au site.
  Mesure commune dans `src/lib/estimation-quartier.ts` : médiane pondérée interpolée des médianes de voie
  (`medianePonderee`, `src/lib/rues.ts`), prix par taille (`typologiesDesRues`). Les pages `/quartiers/<id>`, le tableau
  des prix par quartier, les blocs agence et llms.txt lisent `chiffresZone` : le prix et la fourchette du frontmatter des
  quartiers ne servent plus que de repli.
- Estimation en ligne pour tout Paris et les Hauts-de-Seine (choix de Samy du 8 décembre 2026) : `scripts/estimation-etendue.py`
  produit `public/donnees/estimation-75.json` et `estimation-92.json` (mêmes règles que rues.json, voies nommées et situées par la
  Base Adresse Nationale via le géocodeur de l'IGN data.geopf.fr), chargés par le formulaire seulement quand l'adresse tombe hors des six
  arrondissements de /estimation-rues.json. Aucune page n'en est tirée. Fourchette « (commune) » dans les Hauts-de-Seine. Le formulaire
  géocode par api-adresse.data.gouv.fr, et par data.geopf.fr si elle ne répond pas.
- Prix par taille (studio, 2, 3, 4 pièces et plus) : `typologies` des arrondissements et des quartiers administratifs
  dans rues.json (`scripts/prix-rues.py`, groupes d'au moins dix ventes), tableau `PrixParTaille` sur les pages
  d'estimation, agence et quartier. Le calcul de fourchette en ligne s'en sert quand la rue manque de ventes.
- Quartiers administratifs racontés un par un sur /estimation/paris-18 (29 décembre 2026) : champ `recitQuartiers` de
  `src/data/secteurs.ts` (situation et trois rues repères), prix lus dans rues.json. À étendre aux autres arrondissements
  seulement si Search Console montre un effet : la rubrique /estimation a reculé pendant la mise à jour de Google du 2 au
  18 décembre 2026 (21e à 31e à requêtes identiques), pas les pages de rues.
- Suivi des requêtes visées : bloc « Requêtes visées » (colonnes AB à AF) de l'onglet `synthese` de la feuille
  Search Console, formules sur l'onglet `donnees`.

- Suivi de rue (`SuiviRue`, `functions/api/suivi-rue.js`, sur /prix-immobilier/<slug>) et lettre du pied de page
  (`functions/api/lettre.js`) : email seul, inscription confirmée par un clic dans l'email reçu (`functions/_lib/inscription.js`,
  page `functions/api/inscription.js`, table `inscriptions` de `WINWIN_DB`, empreintes seulement). Avant ce clic : aucun contact
  dans Brevo, aucun email à Samy. Case « propriétaire » : liste vendeurs, sinon téléchargements. Un formulaire d'un seul champ
  ne doit jamais inscrire sans confirmation (attaque des 28 et 29 décembre 2026 : 42 inconnus inscrits par un robot).
- Avis Google : `site.avis.google` (nombre et note de la fiche, relevés à la main : 100 avis, 4,99 en décembre 2026) est le seul
  nombre d'avis affiché partout, /avis et guide PDF compris ; note affichée arrondie (5 sur 5), note exacte dans les données
  structurées (choix de Samy des 6 et 7 décembre 2026) ; « nos avis », jamais « les avis ». Carrousel : champ `vedette` des
  avis (1 en premier) pour les avis de vendeurs les plus parlants, puis les plus récents. Horaires : `site.horaires`
  (19 h 30 en semaine), la fiche Google doit dire la même chose.
- Robots des formulaires : `suspect()` écarte aussi tout prénom d'un mot collé à deux majuscules (« CharlestotNZ »,
  « DanieltedGM »), sans email ni inscription dans Brevo.
- Défenses des formulaires (attaques des nuits du 12 et 13 novembre 2026) : 6 envois par IP et par quart d'heure
  (`functions/_middleware.js`, compteur Cache API), aucun lien ni code dans aucun champ (refus 400 expliqué au visiteur ; seul le champ `linkedin` des candidatures accepte linkedin.com), aucun email à un visiteur s'il contient un lien étranger au site ou un
  alphabet non latin, 10 emails visiteurs par heure au plus (`envoyerEmail`, choix de Samy : le relever seulement si de vrais clients l'atteignent). Une notification agence refusée par Brevo
  (quota) ne fait plus échouer la demande : SMS et contact partent quand même.
- Portes fermées par défaut (demande de Samy du 29 décembre 2026, « plus aucune faille ») : tout envoi vers `/api/` exige une
  preuve d'humain, c'est-à-dire un jeton Turnstile valable et neuf (`functions/_middleware.js`, `functions/_lib/garde.js`).
  Deux exceptions seulement, listées dans le filtre : les liens signés, et les portes des vendeurs et acquéreurs (`estimation`,
  `rappel`, `contact`, `visite`, WinWin), où une demande sans preuve arrive à l'agence signalée « contrôle anti-robot non
  passé », dans deux réserves séparées pour tout le site : vendeurs 5 par heure et 15 par jour, autres 3 et 10. Contacts à
  vérifier (accord de Samy du 30 décembre 2026) : une réserve de plus, 5 contacts par jour (de Paris) pour tout le site, estimation
  et rappel réunis ; un contact est un numéro de téléphone que l'on peut composer, compté une fois, quatre envois au plus. Elle sert
  dans deux cas seulement : visiteur vérifié dont le champ caché s'est rempli (les autres contrôles des envois non vérifiés
  s'appliquent), et demande complète d'un vendeur au contrôle bloqué, quand la réserve des vendeurs est pleine et que ses coordonnées
  ont été acceptées dans l'heure (une seule par coordonnées acceptées, rendue si rien n'est parti). L'agence seule les reçoit
  (« À vérifier », SMS « A verifier. »). Au-delà, le visiteur est invité à appeler et Samy reçoit au plus un email d'alerte par
  tranche de six heures ; sans base, la réserve reste fermée. Si ni l'email ni le SMS à l'agence ne partent (contact et visite
  compris), le visiteur est aussi invité à appeler, jamais « enregistrée » ; à l'étape des coordonnées, il le lit dès l'écran
  suivant. Règle absolue : sans `humain: true`, `envoyerEmail`, `courrier` et
  `embaser` n'envoient rien à l'extérieur et n'inscrivent dans aucune liste. Aucun champ libre dans un email au visiteur :
  `saluer()` pour le prénom (deux mots au plus), `referenceValide()`, `nomDeRue()` (notre liste de rues, `functions/_lib/rues.js`),
  liste fermée des guides (`TITRES` de `guide.js`). Un email non parti ne s'annonce jamais « envoyé ». Toute fonction ajoutée
  dans `functions/api` doit entrer dans la batterie « La garde du site » de `scripts/test-formulaires.mjs`, qui joue le robot :
  sinon le test échoue. Ne jamais assouplir une porte sans l'accord de Samy.
- Sentinelle (`scripts/sentinelle.mjs`, chaque matin) : portes fermées aux robots, contrôle affiché chez un visiteur ; en échec,
  GitHub prévient Samy.
  Robots bloqués, par motif, sur le relevé `/api/demandes/releve`. Pare-feu Cloudflare et réglages : `DEPLOIEMENT.md`, « Sécurité ».
- Le dépôt est public : ne jamais écrire dans un commit, une pull request ou un fichier une faiblesse encore ouverte.
  La dire à Samy dans la conversation.
- Vie d'un quartier (histoire, rues, écoles, métro, logements, travaux, vendre ici) : `src/data/guides-quartiers.ts`, facultatif,
  Trudaine-Maubeuge en premier (30 décembre 2026). Rendu par `VieQuartier` et `ReperesQuartier` sur /quartiers/<id>, repris dans
  /llms-full.txt ; un quartier sans guide garde sa page telle quelle. Chaque fait porte sa source et sa date, chaque prix se calcule
  depuis rues.json, une ligne datée porte `retirerApres` et disparaît de la construction suivante. Titre Google : champ `titreSeo` de
  la fiche `src/content/quartiers/<id>.md`, 65 signes au plus. La médiane par taille d'un quartier est une médiane de médianes de
  rue : ne jamais l'écrire comme la médiane des ventes.
- Regard de l'agence sur une rue : `src/data/regards-rues.ts`, affiché sur /prix-immobilier/<slug> sous « Ce que ces
  chiffres disent », sans aucun chiffre (les prix de la page viennent de rues.json).
- Avis de valeur : écrit, remis sous 24 heures après la visite (choix de Samy du 26 novembre 2026, jamais « 48 h ») ; offert si le propriétaire vend
  dans les trois mois ; sinon (rachat de soulte, donation, succession, partage) 300 € TTC, déduits des honoraires si la vente est finalement
  confiée (choix de Samy du 6 décembre 2026). Le site sert les ventes à court terme : ne jamais présenter l'agence comme un fournisseur d'estimations.

- Flux des portails : `/feeds/kyero.xml` (Kyero v3 : fr, en, de, es, it, pt ; le schéma refuse zh et ar),
  `/feeds/trovit.xml` (français) et `/feeds/trovit-<langue>.xml` (en, de, es, it, pt, zh, ar), construits par
  `src/lib/flux.ts` et `src/lib/flux-trovit.ts` depuis les biens à vendre publiés ; photos JPEG 1600 px tirées au
  build (`/feeds/photos/<bien>/<n>.jpg`). Traductions dans le champ `traductions` de chaque bien, adresse
  approximative par le champ `rue`. `npm run verifier-flux` valide contre `scripts/schemas/`.

- Aperçus des liens et icônes (audit du 14 décembre 2026) : image par défaut `public/images/og-trudaines-accueil.jpg`
  (photo de l'accueil, logo centré pour rester entier en recadrage carré), logo Google `images/logo-trudaines-carre.png`,
  favicon.ico, apple-touch-icon, icônes 192 et 512 et site.webmanifest, tous produits par `scripts/icones.mjs` (versionnés).
  Toute photo .webp d'aperçu est annoncée en « .partage.jpg », tirée après `astro build` par `scripts/images-partage.mjs`
  (WhatsApp et LinkedIn n'affichent pas le WebP).

- Liens courts suivis : `/l/<canal>` dans `public/_redirects` (signature, google, linkedin, instagram, panneau, flyer,
  winwin...), redirection 302 avec paramètres utm vers la page cible ; GA4 `G-VP03SDNLJG` dans `site.ga4`.

- Pages introuvables : `functions/_middleware.js` renvoie toute page HTML en 404 vers l'accueil (301), choix de Samy ;
  les fichiers (images, flux, PDF) gardent leur 404. Les anciennes adresses connues ont leur cible précise dans
  `public/_redirects`. `public/_routes.json` évite d'appeler la fonction pour les fichiers statiques.

- Robots : `src/pages/robots.txt.ts` nomme les moteurs et les assistants et porte les Content Signals (search, ai-input,
  ai-train à yes). Les DNS sont chez Gandi : aucun réglage Cloudflare AI Crawl Control ne s'applique tant que la zone
  n'y est pas ; s'il y passe un jour, Training jamais sur Block (DEPLOIEMENT.md, section 5). L'audit de mise en ligne
  sonde Googlebot, Bingbot, Applebot, GPTBot, OAI-SearchBot, ClaudeBot et PerplexityBot sur le plan du site.
- Search Console : relevé quotidien par `.github/workflows/search-console.yml` (`scripts/search-console.mjs`) vers
  une feuille Google privée de Samy, jamais dans le dépôt, qui est public. Aucune clé de compte de service : GitHub
  s'identifie par Workload Identity Federation (projet Google Cloud trudaines-511314, pool `github`, fournisseur
  `depot` limité à ce dépôt et à main). Ne jamais créer de clé JSON pour `releve-search-console`.
  Onglets : `donnees` (relevé quotidien), `historique` (seize mois par jour), `sitemaps`, `inspection` (ce que Googlebot a
  lu sur les pages clés et les quatre portes du domaine), `synthese` (formules QUERY, séparateur `;` car la feuille est en
  français). Si Googlebot ne peut plus lire une page clé, le relevé échoue et GitHub prévient Samy.

- Application Trudaines WinWin (prescripteurs : courtiers, notaires, diagnostiqueurs, anciens clients, gardiens, commerçants) :
  page et scripts statiques dans `public/winwin/` (aucune page Astro, hors plan du site, `noindex`), points d'entrée dans
  `functions/api/winwin/[[chemin]].js`, barème, base et emails dans `functions/_lib/winwin.js`. Données dans la base D1
  `trudaines-winwin` (juridiction Union européenne), liée au projet Pages sous le nom `WINWIN_DB` en production et en aperçu ;
  les tables se créent seules au premier appel ; la même base porte le journal `demandes` des vendeurs. Connexion sans mot de passe : session ouverte à l'inscription, lien par email
  ensuite, consommé par un POST. Administrateurs : variable `WINWIN_ADMINS` (par défaut les deux adresses de Samy). Prime du
  prescripteur 15 % des honoraires HT, prime d'invitation de 200 à 500 € pour celui qui l'a
  invité, un dixième de la prime de la personne invitée dans ces bornes, toujours affichée en euros, jamais en pourcentage (choix de Samy, 22 décembre 2026). Les
  alertes à l'agence partent de `winwin@trudaines.com` : expédiées depuis l'adresse de Samy, Gmail les range en « envoyés »
  et ne les signale pas. `functions/_middleware.js` exempte `/api/winwin/` de la limite de six envois (l'application a les
  siennes), ainsi que `/api/demandes/` (liens signés de Samy), et sert `/winwin/` à la racine de `winwin.trudaines.com`, toute
  autre page de cet hôte renvoyant au site, sauf `/api/demandes/` (le relevé lit la session WinWin de cet hôte).
  Design propre à l'application (choix de Samy, 23 décembre 2026) : fond blanc, orange du logo (#f8b365) décliné en abricot, encre
  brune, aucun aplat noir et aucun vert, titres en Bodoni Moda. Chaque personne présentée est une fenêtre (`fenetre`, `facade` dans
  `public/winwin/app.js`) dont les volets s'ouvrent avec l'affaire. Les messages prêts (`messagePret`) disent toujours que
  l'agence remercie l'apporteur, et partent de la main de la personne, jamais seuls.
  Textes réduits au plus court (Samy, 23 décembre 2026) : on y dit « Trudaines », jamais « Trudaines Immobilier », « commission », jamais
  « prime ». Consultants (stagiaires, collaborateurs) : colonne `role` = `consultant`, posée par Samy dans Agence > Apporteurs. Le
  consultant d'un apporteur est le premier en remontant la chaîne des invitations (`consultantDe`), Samy sinon : son prénom
  s'affiche, il reçoit l'alerte en plus de Samy, ne voit que son réseau et ne touche ni aux prix, ni aux étapes à partir de l'acte,
  ni à la commission d'invitation.
  Invitation au nom de la personne : `winwin.trudaines.com/pour/<prénom>` (aperçu WhatsApp par `invitationNommee`, `functions/_middleware.js`),
  image `public/winwin/invitation.jpg`.
  Montants à quatre chiffres sans espace (1500 €), au-delà avec (10 000 €).
  Le jeu (Samy, 30 décembre 2026, « un peu comme sur Wise ») : chaque personne présentée ouvre une fenêtre, trois fenêtres ouvrent un étage,
  cinq étages un immeuble (`immeuble`, `avancee`, `jeuDesVolets` dans `app.js`). Toute personne présentée compte, même si son projet s'arrête.
  Ni confettis, ni badges, ni classement entre apporteurs ; aucun cadeau annoncé que Samy n'ait décidé.
  `www.winwin.trudaines.com` renvoie en 301 vers `winwin.trudaines.com` ; elle s'ouvre par le mode `adresse` de `scripts/mise-en-ligne`.
  Sécurité : inscription, recommandation express et lien de connexion passent par la même garde que les formulaires. Deux preuves
  par compte (table `preuves`) : « humain », et « adresse » quand le titulaire a ouvert un lien reçu dans sa boîte. Sans la seconde,
  rien ne part vers cette adresse, sauf réponse immédiate à une preuve d'humain ; le premier lien ouvert ferme les sessions d'avant.
  Session d'un an pour un prescripteur, de trente jours pour l'agence. Liens de connexion comptés par membre.
  Essai local : `npx wrangler pages dev public --d1 WINWIN_DB=winwin-local`.

- Veille des légataires universels (`scripts/legataires.mjs`, lundi) : avis légaux de Paris vers
  l'onglet `legataires` de la feuille privée, puis lettres signées au notaire et aux ayants droit (`scripts/legataires-envoi.mjs`, mardi),
  transmises au lien d'automatisation Merci Facteur (secrets GitHub `MERCIFACTEUR_URL` et `MERCIFACTEUR_CLE`, 1,48 € HT la lettre).
  Sans ces secrets, Samy reçoit seulement le PDF. La colonne statut fait foi : marquée « en cours » avant
  l'envoi, une lettre « envoyée », « en cours » ou « à vérifier » ne repart jamais ; tout texte libre écarte l'avis. Aucun nom
  ni adresse dans le dépôt ni dans les journaux, publics. Un particulier s'écrit par courrier, jamais par email.
  Ton (Samy, 30 décembre 2026) : ultra diplomate, court, à la place de celui qui lit. Aux proches : condoléances, aucun tarif, aucune
  relance, et pas avant deux mois après le décès. Première salve : tout Paris, avis parus depuis le 20 décembre 2026 (`SALVE`) ;
  les avis plus anciens ne partent pas sans son accord.

## Vérifications avant chaque envoi
`npm run build`, `npm run check`, `npm run verifier`, `npm run test-formulaires`,
`npm run test-mise-en-ligne`, `npm run verifier-mobile`, `npm run verifier-flux`.

## Distribution de flyers DPE (routine du jeudi, consignes de Samy du 11 décembre 2026)
Ces consignes priment sur le texte de la routine « Immeubles DPE » quand ils diffèrent.
- Toutes les étiquettes, de A à G : ne jamais réduire la liste aux F et G, ni la plafonner à 100 immeubles.
  Le pire DPE et le nombre de DPE servent seulement à la note du registre, jamais à trier ou couper la liste.
- Toujours livrer un fichier : CSV (séparateur `;`, UTF-8 avec BOM pour Excel) nommé
  `immeubles-dpe-semaine-<jour>-<mois>-<année>.csv`, colonnes Arrondissement, Adresse, Code postal, Ville, Fait (oui/non),
  trié par arrondissement puis par nom de rue (sans « Rue », « de », « des »...) puis par numéro, pour suivre un trajet.
  Le joindre au mail envoyé à Samy, et ne jamais le verser au dépôt, qui est public.
- Le mail garde la liste complète dans le corps, groupée par arrondissement, sans étiquette.
- Registre : onglet « Untitled » de la feuille « Trudaines prospection », source « DPE immeuble », une ligne par immeuble
  retenu ; on écarte ceux notés depuis moins de 8 semaines.
- Tout fichier produit pour Samy est donné deux fois : en pièce jointe et par un lien (page publiée).
- Porte-à-porte : partir de l'agence (2 rue Livingstone), une page à ouvrir sur le téléphone avec l'heure de passage, l'étage et
  la porte déclarés à l'ADEME (`complement_adresse_logement`), la valeur estimée (surface du DPE fois la médiane DVF de la rue
  dans rues.json) et les honoraires du barème exclusif, un lien d'itinéraire à pied et un lien de façade par arrêt.
  L'indice de vente reste un repère qualitatif (G fort, F moyen, autres faibles, immeubles d'au moins cinq DPE dans la semaine
  rétrogradés), jamais présenté comme une probabilité chiffrée.

# Mise en ligne de trudaines.com

**Le site est en ligne depuis le 3 octobre 2026.** Une modification se publie en
fusionnant une pull request sur `main` : Cloudflare Pages reconstruit le site seul.
Les sections 1 à 4 ne servent qu'à le réinstaller (nouveau compte, nouveau projet) :
créer le projet Cloudflare, brancher Brevo, vérifier, basculer le DNS chez Gandi.
Comptez une heure, en gardant le site actuel en ligne jusqu'à la dernière étape.
Les sections 5 et suivantes servent au quotidien.

---

## 1. Créer le projet Cloudflare Pages

1. Connectez-vous sur **dash.cloudflare.com**, menu **Workers & Pages**, bouton
   **Create**, onglet **Pages**, puis **Connect to Git**.
2. Autorisez GitHub et choisissez le dépôt **SamyTrudaines/trudaines-dpe**.
3. Réglages de construction :
   - Framework preset : **Astro**
   - Build command : `npm run build`
   - Build output directory : `dist`
   - Root directory : laisser vide
4. Variable de construction à ajouter dès maintenant : `NODE_VERSION` = `22`.
5. **Save and Deploy**. Une adresse de prévisualisation du type
   `trudaines-dpe.pages.dev` est créée. Le site y est entièrement consultable.

---

## 2. Renseigner les variables

Dans le projet Pages, **Settings**, puis **Variables and Secrets**. Ajoutez-les
pour l'environnement **Production** et pour **Preview**. `.env.example` reprend la
même liste de noms. Seuls les noms sont écrits dans ce dépôt, qui est public :
jamais une clé ni un secret.

| Variable | Valeur | Type |
| --- | --- | --- |
| `BREVO_API_KEY` | Clé API Brevo (SMTP & API, v3) | Secret |
| `BREVO_SENDER_EMAIL` | `samy.santamarina@trudaines.com` | Texte |
| `BREVO_SENDER_NOM` | `Trudaines Immobilier` | Texte |
| `NOTIFICATION_EMAIL` | `samy.santamarina@trudaines.com` | Texte |
| `BREVO_LISTE_VENDEURS` | Identifiant numérique de la liste | Texte |
| `BREVO_LISTE_ACHETEURS` | Identifiant numérique de la liste | Texte |
| `BREVO_LISTE_CANDIDATS` | Identifiant numérique de la liste | Texte |
| `BREVO_LISTE_TELECHARGEMENTS` | Identifiant numérique de la liste | Texte |
| `BREVO_DOI_MODELE` | Identifiant numérique du modèle de confirmation (double opt-in) | Texte |
| `BREVO_DOI_REDIRECTION` | `https://www.trudaines.com/merci-abonnement` | Texte |
| `SITE_URL` | `https://www.trudaines.com` | Texte |
| `TURNSTILE_SECRET` | Clé secrète du contrôle anti-robot Turnstile | Secret |
| `PUBLIC_TURNSTILE_SITEKEY` | Clé publique du même contrôle, jamais l'une sans l'autre | Texte |
| `NOTIFICATION_EXPEDITEUR` | Expéditeur des emails de demandes à l'agence, à valider dans Brevo, facultatif | Texte |
| `NOTIFICATION_SMS` | Numéro qui reçoit les SMS de demandes, facultatif | Texte |
| `BREVO_SMS_EXPEDITEUR` | Nom d'expéditeur des SMS, 11 caractères au plus, facultatif | Texte |
| `DEMANDES_SECRET` | Secret qui signe les liens du journal des demandes, facultatif | Secret |
| `WINWIN_ADMINS` | Adresses des administrateurs de WinWin, séparées par des virgules, facultatif | Texte |
| `WINWIN_EXPEDITEUR` | Expéditeur des alertes WinWin à l'agence, à valider dans Brevo, facultatif | Texte |
| `PUBLIC_GA4_ID` | Identifiant GA4 qui remplacerait celui du site, facultatif | Texte |
| `PUBLIC_BING_VALIDATION` | Code donné par Bing Webmaster Tools (balise `msvalidate.01`), facultatif | Texte |

Une variable facultative absente laisse la valeur par défaut écrite dans le code.

À ces variables s'ajoute une liaison, **Settings**, **Bindings**, **D1 database** :
le nom `WINWIN_DB` vers la base `trudaines-winwin` (juridiction Union européenne),
en production et en aperçu. Elle porte WinWin, le journal des demandes, les
inscriptions à confirmer et les compteurs. Les tables se créent seules.

`PUBLIC_GA4_ID` est facultative : l'identifiant GA4 du site est écrit dans
`src/data/site.ts`, clé `ga4`. La variable ne sert qu'à le remplacer. Sans aucun
identifiant, ni mesure d'audience, ni bandeau des cookies : aucun traceur n'étant
posé, il n'y a aucun consentement à demander.

Pour ouvrir la prise de rendez-vous en ligne, renseignez `reservationEstimation`
dans `src/data/site.ts` avec l'adresse https de la page de réservation de
l'agenda de l'agence. Le bouton « Choisir un créneau » s'affiche alors à côté des
formulaires d'estimation (pages quartier, rue, estimation et contact). Laissé
vide, rien ne s'affiche. Cette réservation ne concerne que la visite
d'estimation : les visites de biens restent une demande par formulaire.

### Double opt-in des livres blancs

Le formulaire de livre blanc envoie toujours le guide tout de suite. Sa case
« Prévenez-moi à chaque nouvelle édition » est facultative. Avec `BREVO_DOI_MODELE`
et `BREVO_DOI_REDIRECTION` renseignées toutes les deux, cocher la case lance le
double opt-in : Brevo envoie un email de confirmation, et le contact n'entre dans
la liste `BREVO_LISTE_TELECHARGEMENTS` qu'au clic sur son lien. Si l'une des deux
variables manque, le parcours d'avant reste en place : inscription directe à la
liste, sans confirmation.

1. Dans Brevo, **Campagnes**, **Modèles**, créer un modèle de **confirmation
   d'inscription (double opt-in)**. Il doit contenir le lien `{{ params.DOIurl }}`.
   Noter son identifiant numérique : c'est `BREVO_DOI_MODELE`.
2. Renseigner `BREVO_DOI_REDIRECTION` avec l'adresse de la page de remerciement
   `/merci-abonnement`, que Brevo ouvre après le clic de confirmation.
3. Seule la liste `BREVO_LISTE_TELECHARGEMENTS` est visée par la demande. Les listes
   de salon du compte ne sont jamais utilisées par le site.

### Préparer Brevo

La mise en ligne outillée (section 4) crée d'elle-même les quatre listes et les
attributs qui manquent. À la main, sur un compte neuf :

1. Dans Brevo, **Contacts** puis **Listes** : créez quatre listes,
   *Vendeurs*, *Acheteurs*, *Candidats*, *Téléchargements*. Notez leur
   identifiant numérique, visible dans l'adresse de la page de chaque liste.
2. **Contacts** puis **Attributs** : créez les attributs texte suivants pour que
   les fiches soient lisibles dans Brevo.

   `PRENOM`, `NOM`, `ADRESSE_BIEN`, `TYPE_BIEN`, `SURFACE`, `PIECES`,
   `HORIZON_VENTE`, `SECTEUR`, `ORIGINE`, `BIEN_REFERENCE`, `SECTEUR_RECHERCHE`,
   `PIECES_MIN`, `BUDGET_MAX`, `SURFACE_MIN`, `SUJET`, `GUIDE`, `PROFIL`,
   `SECTEUR_SOUHAITE`, puis, pour l'alerte acquéreur qualifiée (octobre 2026),
   `DELAI_ACHAT`, `FINANCEMENT` et `VENTE_PREALABLE`. Un attribut manquant ne
   bloque rien : le contact entre avec les attributs déjà créés. La liste, les
   attributs et le modèle des acquéreurs prioritaires se créent par
   `scripts/acquereurs/brevo-preparer.mjs` (workflow **Acquéreurs, préparation Brevo**).

3. **Senders, Domains, Dedicated IPs** : vérifiez le domaine `trudaines.com`
   (enregistrements DKIM et Brevo code fournis par Brevo, à ajouter chez Gandi).
   Sans cette vérification, les emails partent mais arrivent souvent en
   indésirables.

---

## 3. Recette avant bascule

Sur l'adresse `.pages.dev`, vérifiez dans l'ordre :

1. `npm run build` puis `npm run verifier` en local : zéro erreur.
2. Formulaire d'estimation : l'email de notification arrive, le contact apparaît
   dans la liste Vendeurs de Brevo, l'accusé de réception arrive au prospect.
3. Demande de visite sur une fiche de bien : email reçu, contact en liste
   Acheteurs.
4. Dossier du bien : le PDF arrive en pièce jointe.
5. Guide : le PDF arrive, contact en liste Téléchargements.
6. Alerte acquéreur et formulaire de contact : email reçu.
7. Candidature : le CV arrive en pièce jointe.
8. Données structurées : testez l'accueil, une fiche de bien et une page
   estimation sur **search.google.com/test/rich-results**.
9. Lighthouse en mode mobile sur l'accueil, une fiche de bien et une page
    estimation. Les mesures relevées sur la construction locale sont de
    100 sur les quatre scores, avec un LCP de 1,4 à 1,5 seconde et un CLS de 0.
    Les outils d'audit ne sont pas installés par défaut pour ne pas alourdir le
    déploiement, ils s'ajoutent le temps de la recette :
    `npm i -D lighthouse chrome-launcher`, puis se retirent avec
    `npm uninstall lighthouse chrome-launcher`. Garder `playwright-core`, dont
    `npm run verifier-mobile` se sert.

---

## 4. Basculer le domaine, automatiquement

La bascule est outillée : `scripts/mise-en-ligne/` l'exécute depuis GitHub
Actions (workflow **Mise en ligne**), piloté par `.mise-en-ligne/ordre.json`.

### Architecture retenue

- Les DNS restent chez Gandi : la messagerie du domaine n'est pas touchée.
  MX, SPF et DKIM existants sont intouchables par construction, et les tests
  `npm run test-mise-en-ligne` le vérifient à chaque exécution.
- `www.trudaines.com` devient un CNAME vers `trudaines-dpe.pages.dev`, déclaré
  au préalable dans Cloudflare Pages, qui émet le certificat.
- La racine `trudaines.com` est redirigée en 301 vers `https://www.trudaines.com`
  par la redirection web de Gandi. Cloudflare Pages n'accepte un domaine
  racine que si toute la zone est hébergée chez Cloudflare : un ALIAS vers
  `pages.dev` depuis Gandi ne fonctionnerait pas.
- Brevo reçoit ses listes, ses attributs et l'authentification DKIM du
  domaine d'envoi ; Cloudflare reçoit les variables des formulaires, la clé
  Brevo en secret, puis reconstruit la production avant la bascule.

### Accès, une seule fois

Trois secrets du dépôt GitHub, **Settings**, **Secrets and variables**,
**Actions** : `BREVO_API_KEY`, `CLOUDFLARE_API_TOKEN` (droit Cloudflare Pages,
Modifier) et `GANDI_PAT` (configuration technique du domaine). Dans Brevo,
**Sécurité**, **IP autorisées** : désactiver le blocage, sans quoi Brevo
refuse les serveurs de Cloudflare, dont l'adresse change en permanence.
Donner aux jetons Cloudflare et Gandi une expiration courte et les révoquer après
la mise en ligne. `BREVO_API_KEY` reste : c'est aussi la clé des formulaires. Un
dernier secret, `SERVICEPOSTAL_API_KEY`, ne sert qu'à l'envoi postal des courriers
aux légataires (`scripts/legataires-envoi.mjs`).

### Déroulé

1. `mode: audit` : lecture seule, plan détaillé, aucune écriture.
2. `mode: appliquer` avec `confirmation: METTRE EN LIGNE trudaines.com` :
   Brevo, variables et reconstruction Cloudflare, déclaration du domaine,
   DNS Gandi, redirection de la racine, puis recette de production avec un
   envoi réel de formulaire vers la boîte de l'agence.
3. `mode: recette` : contrôle de production à la demande.
4. `mode: retablir` : remet `www` et la racine dans leur état d'avant bascule,
   à partir de la ligne `SAUVEGARDE_RETABLISSEMENT` du journal d'application,
   recopiée dans le champ `sauvegarde` de l'ordre.

---

## 5. Forcer une seule adresse canonique

Tant que les DNS restent chez Gandi, la redirection web de Gandi assure la
racine et Cloudflare Pages passe `www` en https de lui-même : rien à faire.
Les réglages ci-dessous ne valent qu'après un éventuel transfert de la zone
chez Cloudflare. Si ce transfert a lieu, ouvrir aussitôt **Security** puis
**AI Crawl Control** : laisser Search, Agent et Training sur Allow, ou au pire
Training sur Disallow, jamais sur Block. Depuis le 15 septembre 2026, un robot
mixte (Googlebot, Bingbot, Applebot) est traité selon la règle la plus stricte :
Training sur Block bloque Googlebot au niveau du réseau, sans trace dans les
journaux (blog Cloudflare, 1er juillet et 15 septembre 2026). L'audit de mise
en ligne sonde ces agents sur le plan du site. Le fichier `public/_redirects` gère les redirections de
chemins. La canonicalisation du domaine se règle alors dans Cloudflare :

1. Tableau de bord Cloudflare, sélectionnez le domaine `trudaines.com`.
2. **Rules** puis **Redirect Rules**, **Create rule**.
3. Nom : `Canonique www et https`.
4. Condition personnalisée : `Hostname` **equals** `trudaines.com`.
5. Action : **Dynamic redirect**, expression
   `concat("https://www.trudaines.com", http.request.uri.path)`,
   statut **301**, **Preserve query string** activé.
6. Enregistrez et déployez.
7. Dans **SSL/TLS**, onglet **Edge Certificates**, activez **Always Use HTTPS**.

---

## 6. Redirections de l'ancien site

Elles sont en place dans `public/_redirects`, avec leur explication : anciennes
annonces, ancien blog, anciennes pages fixes, liens courts `/l/`. Pour en ajouter
une, une ligne sous la mention **À COMPLÉTER**, en 301 ; une adresse déjà prise par
un motif (`/vente/*`, `/nos-actualites/:slug`...) se place avant lui, les règles
étant lues dans l'ordre. `npm run build` puis `npm run verifier` signalent toute
redirection qui mène à une page inexistante.

---

## 7. Après la mise en ligne

- **Google Search Console** : ajoutez la propriété `https://www.trudaines.com`,
  envoyez `https://www.trudaines.com/sitemap-index.xml`, puis demandez
  l'indexation des pages estimation et agence.
- **Google Business Profile** : vérifiez que l'adresse du 2 rue Livingstone et
  les horaires correspondent exactement à ceux du site, mot pour mot.
- **Fréquentation, sans cookie** : dans Cloudflare, **Workers & Pages**, projet
  `trudaines-dpe`, onglet **Metrics**, activez **Web Analytics**. La mesure est
  insérée au déploiement suivant ; la politique de sécurité du contenu
  l'autorise déjà. Elle compte toutes les visites, bandeau accepté ou non.
- **Analytics** : vérifiez la remontée des événements `estimation_etape1`,
  `estimation_contact`, `estimation_envoyee`, `rappel_envoye`, `visite_demandee`, `fiche_telechargee`,
  `guide_telecharge`, `alerte_creee`, `cv_envoye`, `clic_telephone`,
  `clic_whatsapp`.
- Avant de résilier l'ancien back office, lui demander les photographies
  d'origine sans filigrane : voir la dernière section de `README.md`.

---

## Sécurité

### Ce que fait le code

- Tout envoi vers `/api/` passe par `functions/_middleware.js`, puis `functions/_lib/garde.js` : adresse officielle
  seulement, taille et format, six envois par connexion et par quart d'heure, ni lien ni code, preuve d'humain
  (Turnstile). Fermé par défaut : une fonction nouvelle est protégée sans rien écrire, et
  `npm run test-formulaires` échoue tant qu'elle n'a pas d'essai.
- Sans preuve d'humain, aucun email ne part vers l'extérieur et aucune liste Brevo ne reçoit personne.
- Compteurs communs à tout le site dans la base D1 (`compteurs`) : emails visiteurs, SMS, demandes non vérifiées.
- `scripts/sentinelle.mjs`, chaque matin : portes fermées aux robots, contrôle visible chez les visiteurs.

### Réglages chez Cloudflare Pages

- **Settings, General, Enable access policy** : réserve les versions d'essai et les anciennes versions au compte de
  l'agence. Rien n'est supprimé, cela se désactive d'un clic, et le site public n'est pas concerné.
- **Turnstile** : le contrôle doit nommer `trudaines.com`, qui couvre `www` et `winwin`.
- **Notifications** : échec de déploiement Pages.

### Pare-feu Cloudflare, après transfert des serveurs de noms

Le pare-feu (WAF) de Cloudflare protège un domaine dont les serveurs de noms sont chez lui. Ceux de
`trudaines.com` sont chez Gandi. Transfert sur ordre explicite de Samy seulement, un matin de semaine :

1. Cloudflare, **Add a site**, `trudaines.com`, offre gratuite. Relever chez Gandi la liste complète des
   enregistrements et la comparer ligne à ligne : MX de Google, SPF, DKIM (`google`, `gm1` à `gm3`, `brevo1`,
   `brevo2`), DMARC, codes de vérification, `www`, `winwin`. Un MX oublié, et le courrier s'arrête.
2. Règle de redirection de la racine vers `https://www.trudaines.com`, qui remplace celle de Gandi.
3. Changer les serveurs de noms chez Gandi. Vérifier le courrier dans les deux sens, les formulaires, WinWin.
4. Règles : *Free Managed Ruleset* (actif d'office), une limite de débit sur les POST de `/api/` (l'offre
   gratuite en permet une), une vérification imposée aux POST de `/api/` venus d'hébergeurs.
5. **Bot Fight Mode reste éteint** : sur l'offre gratuite il ne connaît pas d'exception, et bloquerait le
   connecteur `/mcp` et les assistants. **AI Crawl Control** : Training jamais sur Block (section 5).

---

## Images servies par un tiers

Aucune. Les photographies des biens repris de l'ancien site sont dans
`public/images/biens/` et aucune page n'appelle plus le serveur d'images de
l'ancien back office. Une fois ce back office résilié, retirer les domaines
`trudaines.staticlbi.com` et `trudaines.la-boite-immo.com` de la directive
`img-src`, dans `astro.config.mjs`. Avant de résilier : dernière section de
`README.md`.

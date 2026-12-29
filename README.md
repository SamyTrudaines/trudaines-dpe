# Site trudaines.com

Site de l'agence Trudaines Immobilier (MIGA SASU), en ligne depuis le 3 octobre
2026. Pages statiques, contenus en fichiers texte, formulaires traités par
Cloudflare et Brevo. Aucun abonnement supplémentaire n'est nécessaire.

---

## Ce qu'il faut savoir en deux minutes

- Le contenu se modifie en le demandant à Claude : il prépare la page, vous
  écrivez « fusionne », et elle est en ligne deux à trois minutes plus tard.
- Les demandes reçues arrivent **par email** sur samy.santamarina@trudaines.com
  et **dans Brevo**, dans la liste correspondant au type de demande. Une
  estimation ou une demande de rappel envoie en plus un **SMS**.
- Les prix au m² ne se saisissent jamais à la main : ils sont calculés sur les
  ventes signées (voir plus bas).

---

## Comment faire les gestes du quotidien

Tout se demande à Claude, dans une conversation reliée à ce dépôt : publier un
article, ajouter un bien, le marquer vendu, corriger une page. Rien n'est en
ligne avant votre « fusionne ».

- Un article : un fichier dans `src/content/articles`.
- Un bien : un fichier dans `src/content/biens`, les photographies dans
  `public/images/biens`. Champ `statut` : `sous-offre` pendant la négociation,
  `vendu` après la signature. Une vente confidentielle porte `offMarket`.
- Les pages **Mentions légales** et **Politique de confidentialité** :
  `src/content/pages`.
- Remettre une référence en vente : repasser `archive` et `offMarket` à `false`,
  avec une classe énergie, une classe climat et des dépenses annuelles d'énergie
  à jour. `npm run verifier` refuse une annonce diffusée sans ces mentions,
  obligatoires, et les diagnostics des anciens mandats sont à refaire.
- Un avis client : un fichier dans `src/content/avis`, texte recopié sans
  retouche, avec sa plateforme et son ancienneté. Jamais un avis qui n'a pas été
  laissé par un client réel. Le nombre et la note affichés sont ceux de la fiche
  Google, dans `src/data/site.ts`, clé `avis.google`.
- Une retombée presse : un fichier dans `src/content/presse`.
- Les **honoraires** se modifient dans le fichier `src/data/site.ts`.
- Les textes des pages Vendre, Estimation, L'agence et Samy Santamarina sont
  dans le code, dans `src/pages/`. Demandez la modification, elle prend quelques
  minutes.

### Où lire les demandes reçues

| Type de demande | Email reçu | Liste Brevo |
| --- | --- | --- |
| Estimation commencée | ESTIMATION COMMENCÉE · adresse · nom · téléphone | Aucune à ce stade |
| Estimation complète | Priorité · Estimation · adresse · fourchette ou horizon | Vendeurs |
| Demande de rappel | Rappel demandé · prénom · téléphone · moment | Vendeurs |
| Demande de visite | Visite demandée · référence | Acheteurs |
| Dossier d'un bien téléchargé | Dossier téléchargé · référence | Acheteurs |
| Alerte acquéreur | Alerte acquéreur · secteur · budget | Acheteurs, et Vendeurs si le bien à vendre est à estimer |
| Acquéreur prioritaire | Acquéreur prioritaire · nom · budget | Acquéreurs prioritaires, après confirmation par email |
| Guide téléchargé | Guide téléchargé · titre | Téléchargements |
| Suivi d'une rue | Suivi de rue · rue · confirmée | Vendeurs si propriétaire, sinon Téléchargements, après confirmation par email |
| Lettre du pied de page | Lettre de Trudaines · inscription · confirmée | Vendeurs si propriétaire, sinon Téléchargements, après confirmation par email |
| Recommandation sur `/recommander` | Recommandation WinWin · projet · de la part de | Vendeurs |
| Application WinWin | Recommandation WinWin · projet · contact, ou Nouveau prescripteur WinWin | Aucune, tout est dans la base de l'application |
| Message de contact | Contact · sujet · nom | Vendeurs, Acheteurs ou Candidats selon le sujet |
| Témoignage client | Témoignage · note · prénom | Aucune, rien n'est publié sans relecture |
| Candidature | Candidature · nom · profil, CV en pièce jointe | Candidats |

Une demande arrivée sans preuve d'humain (contrôle anti-robot bloqué par le
navigateur) porte la mention « Contrôle anti-robot : non passé » et n'entre dans
aucune liste. Les estimations et les rappels sont aussi notés dans le journal des
demandes, dont le relevé se lit sur `/api/demandes/releve`.

Dans Brevo, les fiches contact portent l'attribut `ORIGINE` qui indique le
formulaire d'origine, et les attributs utiles au suivi (adresse du bien, surface,
horizon de vente, budget).

---

## Ce que contient le site

908 pages au 30 décembre 2026 (compte de `npm run build`), plus l'application
WinWin.

- Accueil, `/vendre` et ses 13 situations de vente (`/vendre/succession`,
  `/vendre/divorce`...), `/acheter`, `/references`, `/avis`.
- `/estimation`, une page pour chacun des 6 arrondissements (7e, 9e, 10e, 16e,
  17e, 18e) et 15 pages de quartier (`/estimation/paris-9/saint-georges`...).
- 9 pages d'agence : une par arrondissement, plus Montmartre, Saint-Georges et
  Trudaine (`/agence-immobiliere-montmartre`...), et une page en anglais.
- 7 pages de quartier sous `/quartiers/`.
- 758 pages de rue sous `/prix-immobilier/`, la plus grande part du site.
- 49 articles sous `/panorama/`.
- 19 fiches de biens sous `/bien/`, dont 14 références de mandats passés. Une
  annonce porte sa demande de visite et son dossier PDF.
- `/chasse`, `/gestion-locative`, `/mandat-exclusif`, `/recommander`,
  `/partenaires`, `/trudaines`, `/samy-santamarina`, `/presse`, `/honoraires`,
  `/choisir-son-agence-immobiliere-paris`, `/nous-rejoindre`, `/guides`,
  `/connecteur-ia`, `/acquereurs-prioritaires`, `/contact`, `/mentions-legales`,
  `/politique-de-confidentialite`.
- Hors des pages Astro : l'application `/winwin/`, servie aussi sur
  winwin.trudaines.com, les flux des portails (`/feeds/`) et le connecteur des
  assistants (`/mcp`).

---

## Pour la partie technique

### Installer et lancer en local

```bash
npm ci
npm run dev        # http://localhost:4321
npm run build      # génère les PDF puis construit le site dans dist/
npm run verifier   # recette automatique du site construit
```

### Organisation des fichiers

```
src/content/     contenus éditables (biens, quartiers, situations, articles, presse, avis, guides, pages)
src/pages/       une page du site par fichier
src/components/  blocs réutilisés (formulaires, cartes, fil d'Ariane)
src/data/        coordonnées, honoraires, secteurs, prix calculés (rues.json)
functions/       formulaires, garde anti-robot, application WinWin et connecteur /mcp, côté Cloudflare
public/          images, polices, _redirects, _headers, application WinWin
scripts/         PDF, prix, photographies, recettes, veilles et envois lancés par GitHub Actions
```

### Scripts fournis

| Commande | Effet |
| --- | --- |
| `npm run build` | Génère les PDF puis construit le site |
| `npm run fiches` | Régénère uniquement les PDF des biens et des guides |
| `npm run guide` | Recompose le guide « Bien vendre à Paris » (PDF versionné, demande Chromium) |
| `npm run check` | Contrôle les types, zéro erreur attendue |
| `npm run verifier` | Vérifie liens, images, balises SEO, données structurées, redirections |
| `npm run test-formulaires` | Teste les treize formulaires, le journal des demandes, WinWin et la garde anti-robot, sans appel réseau réel |
| `npm run test-mise-en-ligne` | Teste les garde-fous de la mise en ligne |
| `npm run verifier-flux` | Valide les flux des portails contre leurs schémas |
| `npm run verifier-connecteur` | Interroge le connecteur `/mcp` sur les données construites |
| `npm run verifier-mobile` | Ouvre vingt pages à 360, 390, 768, 1024 et 1440 px : débordements (erreur), textes sous 12 px et cibles tactiles sous 40 px (avertissements). Demande `npm run build` d'abord ; chemin du navigateur dans `CHROMIUM_PATH` |
| `npm run avis-google` | Reprend les avis de la fiche Google dans `src/content/avis` |
| `node scripts/typographie-articles.mjs` | Pose les espaces insécables dans les nombres des articles, à lancer après chaque nouvel article |
| `node scripts/variantes-photos.mjs` | Écrit la version 800 px des photographies, servie aux cartes |
| `python3 scripts/prix-rues.py` | Recalcule les prix par rue, quartier administratif et arrondissement (`src/data/rues.json`) |
| `python3 scripts/prix-dvf.py` | Lit le fichier des valeurs foncières ; les autres scripts de prix reprennent sa sélection des ventes |

### D'où viennent les prix au m² publiés

Les prix affichés sur les pages de rue, de quartier, d'agence et d'estimation
sortent du fichier des **demandes de valeurs foncières**, publié par la direction
générale des finances publiques sur data.gouv.fr. Aucun chiffre n'est saisi à la
main.

Chiffres en ligne actuellement : **ventes de janvier 2024 à juin 2026, parution
du 12 octobre 2026**. Appartements uniquement, ventes hors multilots, médiane et
fourchette du premier au neuvième décile. Une rue est publiée à partir de huit
ventes.

| Arrondissement | Ventes | 1er décile | Médiane | 9e décile |
| --- | --- | --- | --- | --- |
| Paris 7e | 2 118 | 10 153 | 14 004 | 21 166 |
| Paris 9e | 2 591 | 7 672 | 10 779 | 14 038 |
| Paris 10e | 3 351 | 6 817 | 9 333 | 12 188 |
| Paris 16e | 5 606 | 8 010 | 10 930 | 15 289 |
| Paris 17e | 5 845 | 7 403 | 10 143 | 13 249 |
| Paris 18e | 6 857 | 6 143 | 8 857 | 12 273 |

Le prix d'un quartier est la médiane des médianes de ses rues, pondérée par les
ventes (`src/lib/estimation-quartier.ts`). Les chiffres du jour, quartier par
quartier, se lisent sur `/llms.txt`.

Une réserve à connaître avant de citer ces chiffres devant un client : le fichier
mesure la surface réelle bâtie, qui peut s'écarter de quelques mètres carrés de la
surface Carrez.

Le fichier est republié deux fois par an, en avril et en octobre, avec environ six
mois de décalage. Le recalcul est automatique : `.github/workflows/prix-rues.yml`
passe le 15 avril et le 15 octobre, régénère `src/data/rues.json` et
`src/data/rues-geo.json`, puis ouvre une pull request si les chiffres ont bougé.
Trois scripts restent à relancer à la main dans la foulée :
`scripts/estimation-etendue.py` (estimation en ligne hors des six
arrondissements), `scripts/ventes-coeur.py` (ventes de 500 000 à 1 500 000 € du 9e
et du 18e) et `scripts/marche-paris.py` (chiffres du guide et de la page /trudaines ;
relancer ensuite `npm run guide`).

### Déploiement

Tout est décrit dans **DEPLOIEMENT.md** : création du projet Cloudflare Pages,
variables d'environnement, listes Brevo et bascule du
DNS chez Gandi.

---

## Avant de résilier l'ancien back office

L'ancien serveur d'images, `trudaines.staticlbi.com`, ne donne au public que des
copies de 2 048 px avec filigrane des biens repris, listés dans
`import/photos-source.json`. **Avant toute résiliation, demander les originaux
sans filigrane** au back office ou au photographe.

- Aucune page du site n'appelle ce serveur : les photographies des biens sont déjà
  dans `public/images/biens`, avec le filigrane de l'ancien site.
- Les adresses du carnet commencent par `https://www.trudaines.com/`, qui désigne
  aujourd'hui le nouveau site et ne les sert plus. Remplacer ce début par
  `https://trudaines.staticlbi.com/original/` : une photographie de chaque bien,
  essayée ainsi le 30 décembre 2026, a répondu.
- Les photographies déjà gardées ici dépassent souvent 2 048 px : inutile de
  télécharger à nouveau les copies publiques.

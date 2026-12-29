import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { readdirSync, readFileSync } from "node:fs";
import matter from "gray-matter";

/*
 * Date de dernière modification des pages éditoriales, pour le plan du site.
 * Elle est lue dans le frontmatter (dateMaj, sinon date) : une page sans date
 * n'en reçoit pas, plutôt que la date du build, qui ferait croire aux moteurs
 * que tout le site change à chaque déploiement.
 */
function datesDeContenu() {
  const dates = new Map();
  const lire = (dossier, prefixe, champs) => {
    for (const fichier of readdirSync(`./src/content/${dossier}`)) {
      if (!fichier.endsWith(".md")) continue;
      const { data } = matter(readFileSync(`./src/content/${dossier}/${fichier}`, "utf8"));
      if (data.brouillon) continue;
      const valeur = champs.map((c) => data[c]).find(Boolean);
      if (valeur) dates.set(`${prefixe}/${fichier.replace(/\.md$/, "")}`, new Date(valeur));
    }
  };
  lire("articles", "/panorama", ["dateMaj", "date"]);
  lire("situations", "/vendre", ["dateMaj"]);
  /* Pages vendeurs calculées : date notée à la main, changée seulement quand le fond de la page change. */
  const vendeurs = JSON.parse(readFileSync("./src/data/dates-pages-vendeurs.json", "utf8"));
  for (const [page, jour] of Object.entries(vendeurs)) dates.set(page, new Date(jour));
  return dates;
}
const dates = datesDeContenu();

export default defineConfig({
  site: "https://www.trudaines.com",
  trailingSlash: "never",
  // Feuille de style écrite dans chaque page : une requête bloquante de moins avant le premier affichage.
  build: { format: "file", inlineStylesheets: "always" },
  integrations: [
    sitemap({
      filter: (page) => !page.includes("/merci") && !page.includes("/acquereurs-prioritaires"),
      serialize: (item) => {
        const chemin = new URL(item.url).pathname.replace(/\/$/, "");
        const date = dates.get(chemin);
        return date ? { ...item, lastmod: date.toISOString() } : item;
      },
    }),
  ],
  vite: { plugins: [tailwindcss()] },

  /*
   * Politique de sécurité du contenu calculée à la construction : Astro relève
   * l'empreinte de chaque script et de chaque style qu'il produit et les
   * autorise nommément. Aucun « unsafe-inline » sur les scripts, donc une
   * balise script injectée ne s'exécute pas, même si elle atteint le HTML.
   * Les en-têtes de public/_headers restent en place, les deux se cumulent.
   */
  security: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        /*
         * challenges.cloudflare.com : Turnstile, le contrôle anti-robot des formulaires. Son script,
         * son cadre et ses appels doivent être autorisés ici. Du 17 au 21 novembre 2026, ils ne
         * l'étaient pas : le contrôle ne se chargeait chez aucun visiteur et le serveur refusait
         * toutes les demandes faute de jeton.
         */
        "frame-src https://challenges.cloudflare.com",
        // frame-ancestors est ignoré dans un meta http-equiv : c'est l'en-tête
        // X-Frame-Options de public/_headers qui interdit la mise en cadre.
        "form-action 'self'",
        "manifest-src 'self'",
        "font-src 'self'",
        "img-src 'self' data: https://trudaines.staticlbi.com https://trudaines.la-boite-immo.com https://www.google-analytics.com",
        // cloudflareinsights.com : Cloudflare Web Analytics, mesure sans cookie que
        // Cloudflare Pages insère d'elle même dès qu'elle est activée sur le projet.
        "connect-src 'self' https://api-adresse.data.gouv.fr https://data.geopf.fr https://www.google-analytics.com https://region1.google-analytics.com https://cloudflareinsights.com https://challenges.cloudflare.com",
        'upgrade-insecure-requests',
      ],
      styleDirective: { resources: ["'self'", "'unsafe-inline'"] },
      scriptDirective: { resources: ["'self'", 'https://www.googletagmanager.com', 'https://static.cloudflareinsights.com', 'https://challenges.cloudflare.com'] },
    },
  },
});

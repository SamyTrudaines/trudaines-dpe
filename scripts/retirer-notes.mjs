/**
 * Retire des pages construites les commentaires HTML : les notes de travail écrites en bas des fichiers de
 * contenu (sources, dates de mandat, données à compléter) n'ont pas à se lire dans le code source public.
 * Les scripts et les styles restent intacts, leur empreinte figure dans la politique de sécurité.
 */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
let pages = 0;
(function parcourir(dossier) {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) parcourir(chemin);
    else if (nom.endsWith('.html')) {
      const avant = readFileSync(chemin, 'utf8');
      const apres = avant.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, (bloc, balise) => (balise ? bloc : ''));
      if (apres !== avant) {
        writeFileSync(chemin, apres);
        pages++;
      }
    }
  }
})(dist);
console.log(`Notes internes retirées de ${pages} pages`);

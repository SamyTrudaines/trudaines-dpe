/**
 * Images d'aperçu des liens en JPEG. Seo.astro annonce toute photo .webp sous le nom « .partage.jpg » :
 * WhatsApp et LinkedIn n'affichent pas le WebP. Ce script, lancé après astro build, tire chacune de ces
 * images du WebP déjà copié dans dist, 1200 px de large au plus, sans déformation.
 */
import sharp from 'sharp';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const voulues = new Set();
(function parcourir(dossier) {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) parcourir(chemin);
    else if (nom.endsWith('.html')) {
      for (const m of readFileSync(chemin, 'utf8').matchAll(/content="https:\/\/www\.trudaines\.com(\/[^"]+\.partage\.jpg)"/g)) voulues.add(decodeURIComponent(m[1]));
    }
  }
})(dist);

let faites = 0;
for (const chemin of voulues) {
  const source = join(dist, chemin.replace(/\.partage\.jpg$/, '.webp'));
  if (!existsSync(source)) throw new Error(`image d'aperçu sans source : ${chemin}`);
  await sharp(source).resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toFile(join(dist, chemin));
  faites++;
}
console.log(`${faites} images d'aperçu en JPEG`);

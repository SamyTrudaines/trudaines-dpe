/**
 * Logo Trudaines en PNG, tracé depuis le vectoriel de la charte (src/data/logo.ts).
 *
 * Trois fichiers, pour les endroits où le SVG ne passe pas :
 *   - public/images/mail/logo-trudaines-complet.png : logo avec IMMOBILIER, pour les emails
 *     (les messageries n'affichent pas le SVG) ;
 *   - scripts/data/logo-trudaines-complet.png et logo-trudaines-mot.png : pour les PDF.
 * Fond transparent, texte noir de la charte, AI en orange de la marque.
 *
 * Lancer : node scripts/logo-png.mjs
 */
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { logo } from '../src/data/logo.ts';

const ENCRE = '#1d1d1b';
const ORANGE = '#f8b365';

const svg = (cadre, sous) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cadre}">` +
  `<path fill="${ENCRE}" fill-rule="evenodd" d="${logo.mot}"/>` +
  `<path fill="${ORANGE}" fill-rule="evenodd" d="${logo.ai}"/>` +
  (sous ? `<path fill="${ENCRE}" fill-rule="evenodd" d="${logo.sous}"/>` : '') +
  `</svg>`;

async function produire(chemin, cadre, sous, largeur) {
  await sharp(Buffer.from(svg(cadre, sous)), { density: 300 })
    .resize({ width: largeur })
    .png({ compressionLevel: 9 })
    .toFile(chemin);
  console.log(chemin);
}

mkdirSync('scripts/data', { recursive: true });
await produire('public/images/mail/logo-trudaines-complet.png', logo.cadreTout, true, 640);
await produire('scripts/data/logo-trudaines-complet.png', logo.cadreTout, true, 1600);
await produire('scripts/data/logo-trudaines-mot.png', logo.cadreMot, false, 1600);

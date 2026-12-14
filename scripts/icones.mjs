/**
 * Icônes et logos des aperçus, tirés des fichiers de la charte (public/favicon.svg et le logo vectoriel
 * rendu par scripts/logo-png.mjs). Aucune déformation : chaque image garde ses proportions, centrée sur
 * un fond uni. Sorties versionnées dans public/ : relancer après un changement de logo.
 *   favicon.ico (48 px, PNG), favicon-96.png, apple-touch-icon.png (180), icone-192.png, icone-512.png
 *   images/logo-trudaines-carre.png (512 x 512, logo de l'agence pour Google)
 *   images/og-trudaines-accueil.jpg (1200 x 630, aperçu des liens : photo de l'accueil et logo)
 */
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const racine = join(import.meta.dirname, '..');
const pub = (f) => join(racine, 'public', f);
const favicon = readFileSync(pub('favicon.svg'));

for (const [taille, sortie] of [[96, 'favicon-96.png'], [180, 'apple-touch-icon.png'], [192, 'icone-192.png'], [512, 'icone-512.png']]) {
  writeFileSync(pub(sortie), await sharp(favicon, { density: 600 }).resize(taille, taille).png().toBuffer());
}
/* favicon.ico : vrai conteneur ICO, une image PNG de 48 px (format admis par l'ICO depuis Windows Vista). */
const png48 = await sharp(favicon, { density: 600 }).resize(48, 48).png().toBuffer();
const entete = Buffer.alloc(22);
entete.writeUInt16LE(0, 0); entete.writeUInt16LE(1, 2); entete.writeUInt16LE(1, 4);
entete.writeUInt8(48, 6); entete.writeUInt8(48, 7); entete.writeUInt8(0, 8); entete.writeUInt8(0, 9);
entete.writeUInt16LE(1, 10); entete.writeUInt16LE(32, 12); entete.writeUInt32LE(png48.length, 14); entete.writeUInt32LE(22, 18);
writeFileSync(pub('favicon.ico'), Buffer.concat([entete, png48]));

const logo = pub('images/mail/logo-trudaines-complet.png');
const logoCarre = await sharp(logo).resize({ width: 400 }).png().toBuffer();
const mCarre = await sharp(logoCarre).metadata();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#ffffff' } })
  .composite([{ input: logoCarre, left: 56, top: Math.round((512 - mCarre.height) / 2) }])
  .png()
  .toFile(pub('images/logo-trudaines-carre.png'));

/* Aperçu des liens : logo centré sur le bandeau, pour rester entier quand une messagerie recadre en carré. */
const logoBande = await sharp(logo).resize({ width: 400 }).png().toBuffer();
const mBande = await sharp(logoBande).metadata();
const hauteurBande = mBande.height + 56;
const bande = await sharp({ create: { width: 1200, height: hauteurBande, channels: 4, background: '#ffffff' } })
  .composite([{ input: logoBande, left: Math.round((1200 - mBande.width) / 2), top: 28 }])
  .png()
  .toBuffer();
await sharp(join(racine, 'assets/photos/square-anvers-trudaine.jpg'))
  .resize(1200, 630, { fit: 'cover', position: 'attention' })
  .composite([{ input: bande, left: 0, top: 630 - hauteurBande }])
  .jpeg({ quality: 78, mozjpeg: true })
  .toFile(pub('images/og-trudaines-accueil.jpg'));
console.log('icônes et aperçu régénérés');

/**
 * Anciennes versions du site, gardées une par une par Cloudflare Pages.
 *
 * Chaque envoi vers GitHub en crée une, avec sa propre adresse. Deux servent : la version en ligne, et la
 * dernière préparée pour relecture. Les autres sont retirées ; leur code reste dans GitHub.
 *
 * MODE=compter (par défaut) : lit et compte. MODE=retirer : retire. Voir .github/workflows/anciennes-versions.yml.
 */
import { client, pause } from './mise-en-ligne/http.mjs';
import { COMPTE_CLOUDFLARE, PROJET_PAGES } from './mise-en-ligne/config.mjs';

const RELECTURE_JOURS = 14;
const DUREE_MAX = 25 * 60000;

/** Versions à garder : celle en ligne, celle qui se construit pour la remplacer, la plus récente de chaque branche en relecture. */
export function aRetirer(versions, enLigne, maintenant = Date.now()) {
  const garder = new Set([enLigne]);
  const depuis = Date.parse(versions.find((v) => v.id === enLigne).created_on);
  const vues = new Set();
  for (const v of [...versions].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))) {
    const branche = v.deployment_trigger?.metadata?.branch || '';
    if (v.environment === 'production' && Date.parse(v.created_on) > depuis) garder.add(v.id);
    if (v.environment !== 'production' && branche && !vues.has(branche)) {
      vues.add(branche);
      if (maintenant - Date.parse(v.created_on) < RELECTURE_JOURS * 86400000) garder.add(v.id);
    }
  }
  return versions.filter((v) => !garder.has(v.id));
}

async function principal() {
  const jeton = process.env.CLOUDFLARE_API_TOKEN;
  if (!jeton) throw new Error('CLOUDFLARE_API_TOKEN absente');
  const appel = client('Cloudflare', 'https://api.cloudflare.com/client/v4', { Authorization: `Bearer ${jeton}` });
  const projet = `/accounts/${COMPTE_CLOUDFLARE}/pages/projects/${PROJET_PAGES}`;

  const enLigne = (await appel('GET', projet)).donnees?.result?.canonical_deployment?.id;
  if (!enLigne) throw new Error('Version en ligne inconnue : rien n’est retiré');

  const versions = [];
  for (let page = 1; page < 200; page++) {
    const { donnees } = await appel('GET', `${projet}/deployments?per_page=25&page=${page}`);
    versions.push(...(donnees?.result || []));
    if (!donnees?.result?.length || versions.length >= (donnees.result_info?.total_count ?? Infinity)) break;
  }
  if (!versions.some((v) => v.id === enLigne)) throw new Error('Version en ligne absente de la liste : rien n’est retiré');

  const cibles = aRetirer(versions, enLigne);
  console.log(`${versions.length} versions chez Cloudflare : ${versions.length - cibles.length} à garder, ${cibles.length} à retirer.`);
  if (process.env.MODE !== 'retirer') return console.log('Mode compter : rien n’a été retiré.');

  const debut = Date.now();
  let retirees = 0;
  let echecs = 0;
  for (let i = 0; i < cibles.length && Date.now() - debut < DUREE_MAX; i += 3) {
    await Promise.all(cibles.slice(i, i + 3).map(async (v) => {
      try {
        await appel('DELETE', `${projet}/deployments/${v.id}?force=true`, undefined, { tolerer: [404] });
        retirees++;
      } catch (erreur) {
        echecs++;
        if (echecs <= 3) console.log(`Version non retirée : ${String(erreur.message).slice(0, 200)}`);
      }
    }));
    // Cloudflare admet 1 200 appels en cinq minutes : trois toutes les 900 ms restent en dessous.
    await pause(900);
  }
  console.log(`${retirees} versions retirées, ${echecs} en échec, ${cibles.length - retirees - echecs} au prochain passage.`);
  if (echecs) process.exitCode = 1;
}

if (process.argv[1]?.endsWith('anciennes-versions.mjs')) await principal();

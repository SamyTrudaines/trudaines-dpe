/**
 * Nom officiel d'une voie mesurée par le site, lu dans notre propre liste (/estimation-rues.json). Il part
 * dans des emails : c'est toujours notre texte, jamais celui qui a été reçu.
 */
let voies = null;

export async function nomDeRue(request, env, identifiant) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*-\d{2}$/.test(String(identifiant || ''))) return '';
  if (!voies && env.ASSETS) {
    const liste = await env.ASSETS.fetch(new URL('/estimation-rues.json', request.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    voies = (liste && liste.voies) || null;
  }
  const nom = voies && Object.hasOwn(voies, identifiant) ? voies[identifiant].n : '';
  return nom ? nom.charAt(0).toLowerCase() + nom.slice(1) : '';
}

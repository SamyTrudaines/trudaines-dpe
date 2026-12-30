/**
 * Vidéos des biens (/videos/<bien>.mp4), servies par morceaux.
 *
 * Safari, donc tout iPhone, ne lit une vidéo que si le serveur répond à l'en-tête Range par un 206 ;
 * les fichiers statiques de Cloudflare Pages répondent toujours 200, en entier. Lecture seule : le
 * fichier vient du site lui-même. Une vidéo pèse quelques Mo (voir CLAUDE.md), jamais plus de 25.
 */
export async function onRequestGet({ request, env }) {
  const demande = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  const fichier = await env.ASSETS.fetch(new Request(request.url));
  if (!fichier.ok || !(fichier.headers.get('content-type') || '').startsWith('video/')) return new Response(null, { status: 404 });

  const entetes = new Headers(fichier.headers);
  entetes.set('accept-ranges', 'bytes');
  entetes.set('cache-control', 'public, max-age=86400');
  if (!demande || (!demande[1] && !demande[2])) return new Response(fichier.body, { status: 200, headers: entetes });

  const octets = await fichier.arrayBuffer();
  const taille = octets.byteLength;
  /* « bytes=-500 » : les 500 derniers octets. */
  const debut = demande[1] ? Number(demande[1]) : Math.max(0, taille - Number(demande[2]));
  const fin = demande[1] && demande[2] ? Math.min(Number(demande[2]), taille - 1) : taille - 1;
  if (debut > fin || debut >= taille) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${taille}` } });

  entetes.set('content-range', `bytes ${debut}-${fin}/${taille}`);
  entetes.set('content-length', String(fin - debut + 1));
  return new Response(octets.slice(debut, fin + 1), { status: 206, headers: entetes });
}

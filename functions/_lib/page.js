/**
 * Page autonome servie par une fonction : lien « appelé » des demandes, confirmation d'inscription.
 * Sobre, sans script, en noindex, jamais en cache et jamais transmise en référent, puisque son
 * adresse porte un lien signé.
 */
import { echapper } from './brevo.js';

const STYLE = `
@font-face{font-family:"Trudaines Titre";font-style:italic;font-weight:400;font-display:swap;src:url("/fonts/libre-baskerville-latin-400-italic.woff2") format("woff2")}
@font-face{font-family:"Montserrat";font-weight:400;font-display:swap;src:url("/fonts/montserrat-latin-400-normal.woff2") format("woff2")}
@font-face{font-family:"Montserrat";font-weight:600;font-display:swap;src:url("/fonts/montserrat-latin-600-normal.woff2") format("woff2")}
:root{--encre:#1d1d1b;--or:#f8b365;--or-fonce:#e2933a;--ardoise:#5f6268;--trait:#e3e3e0;--papier:#f7f6f3}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--encre);font-family:"Montserrat","Helvetica Neue",Arial,sans-serif;font-size:18px;line-height:1.6}
main{max-width:46rem;margin:0 auto;padding:32px 16px 64px}
.surtitre{margin:0 0 8px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:var(--ardoise)}
h1{margin:0 0 24px;font-family:"Trudaines Titre","Libre Baskerville",Georgia,serif;font-style:italic;font-weight:400;font-size:30px;line-height:1.25}
h2{margin:40px 0 12px;font-family:"Trudaines Titre","Libre Baskerville",Georgia,serif;font-style:italic;font-weight:400;font-size:22px}
p{margin:0 0 12px}
a{color:var(--encre)}
.appel{display:block;margin:8px 0 24px;padding:16px 20px;background:var(--encre);color:#fff;text-decoration:none;font-weight:600;font-size:20px}
dl{margin:0 0 24px;border-top:1px solid var(--trait)}
dl div{display:flex;gap:16px;padding:10px 0;border-bottom:1px solid var(--trait)}
dt{flex:0 0 11rem;color:var(--ardoise);font-size:15px}
dd{margin:0}
.etat{padding:12px 0;border-left:3px solid var(--or-fonce);padding-left:12px;margin:0 0 24px}
.boutons{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0}
button{font:inherit;font-weight:600;padding:14px 12px;border:1px solid var(--encre);background:#fff;color:var(--encre);border-radius:0;cursor:pointer;text-align:left}
button.premier{background:var(--encre);color:#fff}
label{display:block;font-size:15px;color:var(--ardoise);margin:16px 0 4px}
textarea{width:100%;min-height:6rem;font:inherit;font-size:16px;padding:10px;border:1px solid var(--trait);border-radius:0}
.fait{padding:10px 12px;background:var(--papier);border-left:3px solid var(--or-fonce)}
table{width:100%;border-collapse:collapse;font-size:15px;margin:0 0 16px}
th,td{text-align:left;padding:8px 8px 8px 0;border-bottom:1px solid var(--trait);vertical-align:top}
th{color:var(--ardoise);font-weight:400}
.discret{color:var(--ardoise);font-size:15px}
@media (max-width:520px){dl div{flex-direction:column;gap:0}dt{flex:none}.boutons{grid-template-columns:1fr}.large{display:block;overflow-x:auto}}
`;

export function page(titre, corps, statut = 200) {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${echapper(titre)} · Trudaines</title>
<style>${STYLE}</style></head><body><main>${corps}</main></body></html>`;
  return new Response(html, {
    status: statut,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Données personnelles et lien signé : jamais en cache, jamais transmis en référent.
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

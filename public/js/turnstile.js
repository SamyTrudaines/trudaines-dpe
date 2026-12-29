/*
 * Turnstile sur tous les formulaires du site (/api/*). Fichier servi par le site lui-même : la
 * politique de sécurité du contenu n'accepte aucun script en ligne non répertorié, et un script
 * en ligne bloqué laissait les formulaires sans jeton, donc refusés par le serveur (403).
 */
(function () {
  var balise = document.currentScript;
  var cle = balise && balise.getAttribute('data-cle');
  if (!cle) return;
  window.trudainesTurnstile = function () {
    document.querySelectorAll('form[action^="/api/"]').forEach(function (form) {
      if (form.querySelector('.zone-turnstile')) return;
      var zone = document.createElement('div');
      zone.className = 'zone-turnstile';
      form.appendChild(zone);
      /* Le jeton expire au bout de cinq minutes et ne sert qu'une fois : Turnstile le renouvelle
         seul à l'expiration, et formulaires.js le renouvelle après un envoi refusé. */
      var id = window.turnstile.render(zone, {
        sitekey: cle, appearance: 'interaction-only', size: 'flexible', 'refresh-expired': 'auto',
        /* Cloudflare hésite et affiche une case à cocher : formulaires.js le dit au visiteur au moment de l'envoi. */
        'before-interactive-callback': function () { form.setAttribute('data-case-humain', ''); },
        'after-interactive-callback': function () { form.removeAttribute('data-case-humain'); },
      });
      if (id !== undefined && id !== null) zone.setAttribute('data-widget', String(id));
    });
  };
  var api = document.createElement('script');
  api.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=trudainesTurnstile';
  api.async = true;
  /* Script bloqué chez le visiteur (extension, réseau d'entreprise) : formulaires.js n'attend pas un jeton qui ne viendra pas. */
  api.onerror = function () { window.trudainesTurnstileBloque = true; };
  document.head.appendChild(api);
})();

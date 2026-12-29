/*
 * Turnstile sur tous les formulaires du site (/api/*). Fichier servi par le site lui-même : la
 * politique de sécurité du contenu n'accepte aucun script en ligne non répertorié, et un script
 * en ligne bloqué laissait les formulaires sans jeton, donc refusés par le serveur (403).
 *
 * Le contrôle se charge à l'approche d'un formulaire, pas à l'arrivée sur la page : il travaille une
 * à deux secondes, et le faisait à chaque page pour des formulaires que personne ne touchait (jusqu'à
 * deux par page, mesure du 29 décembre 2026). Un formulaire à moins d'un écran, un champ touché ou un
 * envoi le déclenche. Le serveur, lui, exige toujours la même preuve : rien n'est assoupli.
 */
(function () {
  var balise = document.currentScript;
  var cle = balise && balise.getAttribute('data-cle');
  if (!cle) return;
  var pret = false;
  var demande = false;
  var attente = [];

  function poser(form) {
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
  }

  function charger() {
    if (demande) return;
    demande = true;
    var api = document.createElement('script');
    api.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=trudainesTurnstile';
    api.async = true;
    /* Script bloqué chez le visiteur (extension, réseau d'entreprise) : formulaires.js n'attend pas un jeton qui ne viendra pas. */
    api.onerror = function () { window.trudainesTurnstileBloque = true; };
    document.head.appendChild(api);
  }

  window.trudainesTurnstile = function () {
    pret = true;
    attente.splice(0).forEach(poser);
  };

  /* Demande la preuve pour un formulaire. Sans effet s'il l'a déjà : formulaires.js l'appelle encore à l'envoi, par sûreté. */
  function preparer(form) {
    if (pret) return poser(form);
    if (attente.indexOf(form) === -1) attente.push(form);
    charger();
  }
  window.trudainesTurnstilePreparer = preparer;

  var guetteur = 'IntersectionObserver' in window
    ? new IntersectionObserver(function (entrees) {
        entrees.forEach(function (entree) {
          if (!entree.isIntersecting) return;
          guetteur.unobserve(entree.target);
          preparer(entree.target);
        });
      }, { rootMargin: '100% 0px' })
    : null;

  Array.prototype.forEach.call(document.querySelectorAll('form[action^="/api/"]'), function (form) {
    if (!guetteur) return preparer(form);
    guetteur.observe(form);
    form.addEventListener('focusin', function () { preparer(form); });
    form.addEventListener('pointerdown', function () { preparer(form); });
  });
})();

/*
 * Choix entre l'estimation en ligne et le rappel par Samy, dans chaque bloc
 * d'estimation de la page. Sans JavaScript, seul le formulaire en ligne
 * s'affiche et reste envoyable.
 *
 * Passer au rappel garde l'adresse, le prénom et le téléphone déjà saisis. « Samy vous rappelle », sous le
 * champ email, ouvre la même voie : qui ne veut pas donner son email peut parler, sans recevoir d'estimation.
 */
(function () {
  'use strict';
  document.querySelectorAll('[data-choix-estimation]').forEach(function (bloc) {
    if (bloc.dataset.choixLie) return;
    bloc.dataset.choixLie = '1';
    var boutons = bloc.querySelectorAll('[data-voie]');
    bloc.querySelectorAll('[data-rappel-sans-email]').forEach(function (p) { p.hidden = false; });
    var enLigne = bloc.querySelector('[data-voie-formulaire="en-ligne"]');
    var rappel = bloc.querySelector('[data-voie-formulaire="rappel"]');

    /* Une valeur corrigée à la main dans le rappel n'est jamais remplacée. */
    function reporter() {
      if (!enLigne || !rappel) return;
      ['adresse', 'prenom', 'telephone'].forEach(function (nom) {
        var source = enLigne.querySelector('[name="' + nom + '"]');
        var cible = rappel.querySelector('[name="' + nom + '"]');
        var valeur = source ? source.value.trim() : '';
        /* L'adresse posée d'avance sur une page de rue n'est celle du bien qu'une fois confirmée ou complétée. */
        if (nom === 'adresse' && source && source.value === source.defaultValue && !enLigne.querySelector('[data-etape]').hidden) return;
        if (!cible || !valeur || (cible.value.trim() && cible.value !== cible.dataset.reporte)) return;
        cible.value = valeur;
        cible.dataset.reporte = valeur;
      });
    }

    bloc.addEventListener('click', function (e) {
      var depuisEmail = e.target.closest('[data-vers-rappel]');
      var bouton = depuisEmail || e.target.closest('[data-voie]');
      if (!bouton) return;
      var voie = depuisEmail ? 'rappel' : bouton.dataset.voie;
      boutons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.voie === voie)); });
      bloc.querySelectorAll('[data-voie-formulaire]').forEach(function (f) {
        f.hidden = f.dataset.voieFormulaire !== voie;
      });
      if (voie === 'rappel') reporter();
      if (depuisEmail && rappel) {
        var parcours = rappel.querySelector('[name="parcours"]');
        if (parcours) parcours.value = 'estimation';
        /* Le curseur va au premier champ encore vide, sinon au bouton d'envoi : il ne reste qu'à confirmer. */
        var vide = ['prenom', 'telephone'].map(function (nom) { return rappel.querySelector('[name="' + nom + '"]'); })
          .filter(function (c) { return c && !c.value.trim(); })[0];
        bloc.scrollIntoView({ block: 'start' });
        (vide || rappel.querySelector('[type="submit"]')).focus({ preventScroll: true });
      }
      if (typeof window.trudainesEvent === 'function') window.trudainesEvent('estimation_voie', { voie: voie, source: depuisEmail ? 'email' : 'onglet' });
    });
  });
})();

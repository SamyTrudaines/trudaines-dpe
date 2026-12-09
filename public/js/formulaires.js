/* Trudaines - comportement des formulaires.
   Progressive enhancement : sans JavaScript, les formulaires restent envoyables
   en POST classique et la fonction Cloudflare redirige vers /merci. */
(function () {
  'use strict';

  var evt = function (nom, params) {
    if (typeof window.trudainesEvent === 'function') window.trudainesEvent(nom, params || {});
  };

  /* ------------------------------------------------------------------ étapes */
  function initEtapes(form) {
    var etapes = Array.prototype.slice.call(form.querySelectorAll('[data-etape]'));
    if (etapes.length < 2) return;
    var barre = form.querySelector('[data-barre]');
    var compteur = form.querySelector('[data-compteur]');
    var courante = 0;

    function afficher(index) {
      etapes.forEach(function (et, i) {
        et.hidden = i !== index;
      });
      if (barre) barre.style.width = ((index + 1) / etapes.length) * 100 + '%';
      if (compteur) compteur.textContent = 'Étape ' + (index + 1) + ' sur ' + etapes.length;
      courante = index;
      var premier = etapes[index].querySelector('input, select, textarea');
      if (premier && index > 0) premier.focus();
    }

    /* Une étape dont tous les champs sont désactivés (l'étage pour une maison) est sans objet : on la saute. */
    function sansObjet(et) {
      var champs = et.querySelectorAll('input, select, textarea');
      return champs.length > 0 && Array.prototype.every.call(champs, function (c) { return c.disabled; });
    }
    function voisine(index, sens) {
      var i = index + sens;
      while (i > 0 && i < etapes.length - 1 && sansObjet(etapes[i])) i += sens;
      return Math.min(Math.max(i, 0), etapes.length - 1);
    }

    form.addEventListener('click', function (e) {
      var suivant = e.target.closest('[data-suivant]');
      var precedent = e.target.closest('[data-precedent]');
      if (suivant) {
        e.preventDefault();
        var champs = Array.prototype.slice.call(etapes[courante].querySelectorAll('input, select, textarea'));
        var valide = champs.every(function (c) {
          return c.checkValidity();
        });
        if (!valide) {
          champs.some(function (c) {
            if (!c.checkValidity()) {
              c.reportValidity();
              return true;
            }
            return false;
          });
          return;
        }
        /* Une étape franchie, un événement : estimation_etape1, estimation_etape2... mesurent où le tunnel perd ses visiteurs. */
        if (form.dataset.evenementEtape) evt(form.dataset.evenementEtape.replace(/\d+$/, '') + (courante + 1), {});
        if (etapes[courante].hasAttribute('data-envoi-contact')) envoyerContact(form);
        afficher(voisine(courante, 1));
      }
      if (precedent) {
        e.preventDefault();
        afficher(voisine(courante, -1));
      }
    });

    afficher(0);
  }

  /*
   * Coordonnées données à leur étape (data-envoi-contact) : la demande part aussitôt vers l'agence,
   * qui est prévenue par SMS même si le visiteur s'arrête avant la fin. Une seule fois par formulaire ;
   * la demande complète repart à l'envoi final, avec le détail du bien.
   */
  function envoyerContact(form) {
    if (form.dataset.contactEnvoye) return;
    form.dataset.contactEnvoye = '1';
    var donnees = new FormData(form);
    donnees.set('etape', 'contact');
    var champHorodatage = form.querySelector('[name="horodatage"]');
    var debut = champHorodatage ? parseInt(champHorodatage.value, 10) : NaN;
    if (debut) donnees.set('duree', String(Date.now() - debut));
    evt('estimation_contact', {});
    fetch(form.action, { method: 'POST', body: donnees, headers: { Accept: 'application/json' }, keepalive: true }).catch(function () {});
    /* Le jeton Turnstile vient d'être présenté : l'envoi final en demande un neuf, sinon il serait refusé. */
    renouvelerTurnstile(form);
  }

  /* ----------------------------------------------------- autocomplete adresse */
  function initAdresse(champ) {
    var liste = document.getElementById(champ.getAttribute('list'));
    if (!liste) return;
    var minuteur = null;
    champ.addEventListener('input', function () {
      var valeur = champ.value.trim();
      if (valeur.length < 4) return;
      clearTimeout(minuteur);
      minuteur = setTimeout(function () {
        /*
         * API Adresse d'abord ; si elle ne répond pas, la Géoplateforme de l'IGN, qui sert la même
         * Base Adresse Nationale et prend sa suite.
         */
        var q = '?limit=6&q=' + encodeURIComponent(valeur);
        var lire = function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); };
        fetch('https://api-adresse.data.gouv.fr/search/' + q)
          .then(lire)
          .catch(function () { return fetch('https://data.geopf.fr/geocodage/search' + q).then(lire); })
          .then(function (data) {
            if (!data || !data.features) return;
            liste.innerHTML = '';
            data.features.forEach(function (f) {
              var option = document.createElement('option');
              option.value = f.properties.label;
              liste.appendChild(option);
            });
          })
          .catch(function () {});
      }, 250);
    });
  }

  /* -------------------------------------------------------------- envoi ajax */
  function initEnvoi(form) {
    form.addEventListener('submit', function (e) {
      if (!form.checkValidity()) return;
      e.preventDefault();
      var bouton = form.querySelector('[type="submit"]');
      var libelle = bouton ? bouton.textContent : '';
      if (bouton) {
        bouton.disabled = true;
        bouton.textContent = 'Envoi en cours...';
      }
      attendreTurnstile(form, function () {
      var donnees = new FormData(form);
      /* Durée de saisie mesurée sur l'horloge de l'appareil : son avance ou son retard s'annulent. */
      var champHorodatage = form.querySelector('[name="horodatage"]');
      var debut = champHorodatage ? parseInt(champHorodatage.value, 10) : NaN;
      if (debut) donnees.set('duree', String(Date.now() - debut));
      fetch(form.action, { method: 'POST', body: donnees, headers: { Accept: 'application/json' } })
        .then(function (r) {
          return r.json().catch(function () {
            return { ok: r.ok };
          });
        })
        .then(function (reponse) {
          if (reponse && reponse.ok) {
            if (form.dataset.evenement) evt(form.dataset.evenement, { formulaire: form.dataset.evenement });
            /* data-evt : un ou plusieurs noms d'événements, séparés par une espace, qui disent
               de quelle page et de quel livre blanc vient l'envoi. */
            (form.getAttribute('data-evt') || '').split(/\s+/).forEach(function (nom) {
              if (nom) evt(nom, { formulaire: form.dataset.evenement || '' });
            });
            var confirmation = form.querySelector('[data-confirmation]');
            var corps = form.querySelector('[data-corps]');
            if (confirmation && corps) {
              /* Double opt-in lancé par le serveur : le visiteur doit savoir qu'un second email l'attend. */
              var doi = confirmation.querySelector('[data-confirmation-doi]');
              if (doi) doi.hidden = !reponse.doi;
              corps.hidden = true;
              confirmation.hidden = false;
              confirmation.setAttribute('tabindex', '-1');
              confirmation.focus();
            } else {
              window.location.href = '/merci';
            }
          } else {
            renouvelerTurnstile(form);
            afficherErreur(form, (reponse && reponse.message) || "L'envoi a échoué. Merci de réessayer ou de nous appeler.");
            if (bouton) {
              bouton.disabled = false;
              bouton.textContent = libelle;
            }
          }
        })
        .catch(function () {
          renouvelerTurnstile(form);
          afficherErreur(form, "L'envoi a échoué. Merci de réessayer ou de nous appeler au 06 20 46 59 12.");
          if (bouton) {
            bouton.disabled = false;
            bouton.textContent = libelle;
          }
        });
      });
    });
  }

  /*
   * Turnstile valide le visiteur en arrière-plan, en une ou deux secondes. Un envoi plus rapide
   * partirait sans jeton et serait refusé : on attend le jeton six secondes au plus.
   */
  function attendreTurnstile(form, suite) {
    if (!form.querySelector('.zone-turnstile')) return suite();
    var debut = Date.now();
    (function verifier() {
      var jeton = form.querySelector('[name="cf-turnstile-response"]');
      if ((jeton && jeton.value) || Date.now() - debut > 6000) return suite();
      setTimeout(verifier, 250);
    })();
  }

  /*
   * Un jeton Turnstile ne sert qu'une fois : après un envoi refusé (lien retiré, réseau coupé),
   * le second essai du visiteur partirait avec un jeton déjà consommé et serait refusé à son tour.
   */
  function renouvelerTurnstile(form) {
    var zone = form.querySelector('.zone-turnstile');
    if (!zone || !window.turnstile) return;
    var id = zone.getAttribute('data-widget');
    try {
      window.turnstile.reset(id || zone);
    } catch (e) {}
  }

  function afficherErreur(form, message) {
    var zone = form.querySelector('[data-erreur]');
    if (!zone) return;
    zone.textContent = message;
    zone.hidden = false;
  }

  /* ------------------------------------------------------------ pièce jointe */
  function initFichier(champ) {
    var max = parseInt(champ.dataset.maxOctets || '4000000', 10);
    champ.addEventListener('change', function () {
      var fichier = champ.files && champ.files[0];
      if (!fichier) return;
      if (fichier.size > max) {
        champ.setCustomValidity('Le fichier dépasse ' + Math.round(max / 1000000) + ' Mo.');
        champ.reportValidity();
      } else {
        champ.setCustomValidity('');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('form[data-trudaines]').forEach(function (form) {
      var champHorodatage = form.querySelector('[name="horodatage"]');
      if (champHorodatage) champHorodatage.value = String(Date.now());
      initEtapes(form);
      initEnvoi(form);
    });
    document.querySelectorAll('[data-autocomplete-adresse]').forEach(initAdresse);
    document.querySelectorAll('input[type="file"][data-max-octets]').forEach(initFichier);
  });
})();

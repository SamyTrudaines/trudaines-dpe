/* Trudaines - comportement des formulaires.
   Progressive enhancement : sans JavaScript, les formulaires restent envoyables
   en POST classique et la fonction Cloudflare redirige vers /merci. */
(function () {
  'use strict';

  var evt = function (nom, params) {
    if (typeof window.trudainesEvent === 'function') window.trudainesEvent(nom, params || {});
  };

  /*
   * D'où vient la demande : les utm de l'adresse (liens /l/, QR), sinon le site d'où arrive le visiteur, sinon
   * « direct ». Lu à l'envoi d'une estimation ou d'un rappel : ni cookie, ni stockage, ni appel réseau. Seuls des
   * mots courts et sûrs partent : un lien (« www. » compris) ferait refuser la demande par la garde du site.
   */
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign'];
  var MOT_SUR = /^(?!.*www\.)[a-zà-öø-ÿ0-9._ -]{1,40}$/i;

  function utmDe(recherche) {
    var adresse = new URLSearchParams(recherche);
    return UTM.map(function (nom) { return [nom, (adresse.get(nom) || '').trim()]; })
      .filter(function (utm) { return MOT_SUR.test(utm[1]); });
  }

  function pageDAvant() {
    try { return new URL(document.referrer); } catch (e) { return null; }
  }

  /* Les utm de l'adresse ouverte, sinon ceux de la page du site d'où l'on vient (lien court vers l'accueil, puis un clic). */
  function utmArrivee() {
    var utm = utmDe(window.location.search);
    if (utm.length) return utm;
    var avant = pageDAvant();
    return avant && avant.hostname === window.location.hostname ? utmDe(avant.search) : [];
  }

  function provenance() {
    var utm = utmArrivee();
    if (utm.length) return utm.map(function (u) { return u[1]; }).join(' ');
    var avant = pageDAvant();
    var site = avant ? avant.hostname : '';
    if (site === window.location.hostname) return 'direct';
    site = site.replace(/^www\./, '');
    return MOT_SUR.test(site) ? site : 'direct';
  }

  function noterProvenance(form, donnees) {
    if (/\/api\/(estimation|rappel)$/.test(form.action)) donnees.set('provenance', provenance());
  }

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
        if (etapes[courante].hasAttribute('data-envoi-contact') || form.dataset.contactEnvoye === '') envoyerContact(form);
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
   *
   * L'envoi attend le jeton anti-robot quelques secondes, pendant que le visiteur continue. S'il quitte la
   * page entre-temps, il part tel quel : un contact non vérifié vaut mieux qu'un contact perdu.
   */
  function envoyerContact(form) {
    if (form.dataset.contactEnvoye) return;
    form.dataset.contactEnvoye = '1';
    var donnees = new FormData(form);
    donnees.set('etape', 'contact');
    noterProvenance(form, donnees);
    var champHorodatage = form.querySelector('[name="horodatage"]');
    var debut = champHorodatage ? parseInt(champHorodatage.value, 10) : NaN;
    if (debut) donnees.set('duree', String(Date.now() - debut));
    evt('estimation_contact', {});
    var parti = false;
    function partir() {
      if (parti) return;
      parti = true;
      donnees.set('cf-turnstile-response', jetonTurnstile(form));
      /* Refusées (contrôle en attente, réseau coupé) : elles repartent une fois, à l'étape suivante. */
      var refaire = function () {
        if (form.dataset.contactRefait) return;
        form.dataset.contactRefait = '1';
        form.dataset.contactEnvoye = '';
      };
      fetch(form.action, { method: 'POST', body: donnees, headers: { Accept: 'application/json' }, keepalive: true })
        .then(function (r) { if (!r.ok) refaire(); }).catch(refaire);
      /* Le jeton Turnstile vient d'être présenté : l'envoi final en demande un neuf, sinon il serait refusé. */
      renouvelerTurnstile(form);
    }
    window.addEventListener('pagehide', partir);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') partir(); });
    attendreTurnstile(form, partir);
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
      function patienter(encore) {
        attendreTurnstile(form, function () {
          afficherErreur(form, '');
          if (bouton) bouton.textContent = 'Envoi en cours...';
          envoyer(encore);
        }, function () {
          afficherErreur(form, 'Dernière étape : cochez « Vérifiez que vous êtes humain », juste dessous. Votre demande part aussitôt.');
          if (bouton) bouton.textContent = 'Cochez la case ci-dessous';
          var zone = form.querySelector('.zone-turnstile');
          if (zone && zone.scrollIntoView) zone.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
      }
      patienter(true);

      function envoyer(encore) {
      var donnees = new FormData(form);
      noterProvenance(form, donnees);
      /* Durée de saisie mesurée sur l'horloge de l'appareil : son avance ou son retard s'annulent. */
      var champHorodatage = form.querySelector('[name="horodatage"]');
      var debut = champHorodatage ? parseInt(champHorodatage.value, 10) : NaN;
      if (debut) donnees.set('duree', String(Date.now() - debut));
      fetch(form.action, { method: 'POST', body: donnees, headers: { Accept: 'application/json' } })
        .then(function (r) {
          /* Jeton périmé pendant une longue saisie : un second essai part seul, avec un jeton neuf. */
          if (r.status === 403 && encore && !window.trudainesTurnstileBloque) {
            renouvelerTurnstile(form);
            patienter(false);
            return null;
          }
          return r.json().catch(function () {
            return { ok: r.ok };
          });
        })
        .then(function (reponse) {
          if (reponse === null) return;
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
              /* « Un email vient de partir » : seulement si le serveur l'a vraiment envoyé. */
              var mention = confirmation.querySelector('[data-mention-email]');
              if (mention && !reponse.email) mention.hidden = true;
              corps.hidden = true;
              var controle = form.querySelector('.zone-turnstile');
              if (controle) controle.hidden = true;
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
      }
    });
  }

  /*
   * Turnstile valide le visiteur en arrière-plan, en une ou deux secondes. Sans jeton, l'envoi est refusé ou
   * arrive à l'agence comme « non vérifié » : on attend le jeton, même si le contrôle charge encore.
   */
  var ATTENTE_JETON = 8000;
  var ATTENTE_CASE = 120000;

  function jetonTurnstile(form) {
    var champ = form.querySelector('[name="cf-turnstile-response"]');
    return (champ && champ.value) || '';
  }

  /* `prevenir` : à l'envoi final, une case à cocher affichée se dit au visiteur, et l'envoi l'attend deux minutes. */
  function attendreTurnstile(form, suite, prevenir) {
    if (!document.querySelector('script[data-cle]')) return suite();
    /* Contrôle chargé à l'approche du formulaire (turnstile.js) : au plus tard, il est demandé ici. */
    if (window.trudainesTurnstilePreparer) window.trudainesTurnstilePreparer(form);
    var debut = Date.now();
    var prevenu = false;
    (function verifier() {
      if (jetonTurnstile(form) || window.trudainesTurnstileBloque) return suite();
      var aCocher = Boolean(prevenir) && form.hasAttribute('data-case-humain');
      if (aCocher && !prevenu) { prevenu = true; prevenir(); }
      if (Date.now() - debut > (aCocher ? ATTENTE_CASE : ATTENTE_JETON)) return suite();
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
    /* L'ancien jeton est effacé tout de suite : l'envoi suivant attend le neuf. */
    var champ = form.querySelector('[name="cf-turnstile-response"]');
    if (champ) champ.value = '';
    try {
      window.turnstile.reset(id || zone);
    } catch (e) {}
  }

  function afficherErreur(form, message) {
    var zone = form.querySelector('[data-erreur]');
    if (!zone) return;
    zone.textContent = message;
    zone.hidden = !message;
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

  /* ------------------------------------------------ fautes de frappe
   * Choix de Samy du 9 décembre 2026 : trop de demandes arrivaient avec un email absent ou mal
   * tapé et un numéro douteux. Le domaine de l'email est comparé aux messageries courantes
   * (gmial.com, hotmal.fr, .con...) et une correction est proposée d'un clic, sans bloquer.
   * Les adresses jetables et les numéros fictifs (0600000000, 0612345678) sont refusés.
   */
  var DOMAINES = ['gmail.com', 'hotmail.fr', 'hotmail.com', 'yahoo.fr', 'yahoo.com', 'orange.fr', 'wanadoo.fr',
    'free.fr', 'sfr.fr', 'outlook.fr', 'outlook.com', 'live.fr', 'icloud.com', 'laposte.net', 'neuf.fr',
    'me.com', 'aol.com', 'bbox.fr', 'msn.com', 'club-internet.fr', 'numericable.fr', 'protonmail.com', 'proton.me'];
  var CORRECTIONS = { 'gmail.fr': 'gmail.com', 'gmail.co': 'gmail.com', 'icloud.fr': 'icloud.com',
    'laposte.fr': 'laposte.net', 'wanadoo.com': 'wanadoo.fr', 'orange.com': 'orange.fr' };
  var JETABLES = /(^|\.)(yopmail\.(com|fr|net)|mailinator\.com|jetable\.org|trashmail\.(com|fr)|guerrillamail\.com|10minutemail\.com|tempmail\.\w+|temp-mail\.org|test\.(com|fr))$/i;

  function ecart(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    var ligne = [];
    for (var j = 0; j <= b.length; j++) ligne[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var precedent = ligne[0];
      ligne[0] = i;
      for (var k = 1; k <= b.length; k++) {
        var temp = ligne[k];
        ligne[k] = Math.min(ligne[k] + 1, ligne[k - 1] + 1, precedent + (a[i - 1] === b[k - 1] ? 0 : 1));
        if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) ligne[k] = Math.min(ligne[k], precedent);
        precedent = temp;
      }
    }
    return ligne[b.length];
  }

  function domaineCorrige(domaine) {
    domaine = domaine.toLowerCase();
    if (DOMAINES.indexOf(domaine) >= 0) return '';
    if (CORRECTIONS[domaine]) return CORRECTIONS[domaine];
    var fin = domaine.replace(/\.(con|cm|comm|cpm|vom|om|co)$/, '.com').replace(/\.(f|frr|fe|rf)$/, '.fr');
    if (fin !== domaine && DOMAINES.indexOf(fin) >= 0) return fin;
    var meilleur = '';
    var distance = 3;
    DOMAINES.forEach(function (d) {
      var e = ecart(domaine, d);
      if (e < distance) { distance = e; meilleur = d; }
    });
    if (meilleur && distance <= 2) return meilleur;
    return fin !== domaine ? fin : '';
  }

  function initVerifEmail(champ) {
    var zone = champ.form && champ.form.querySelector('[data-suggestion-email]');
    function verifier() {
      var valeur = champ.value.trim();
      champ.setCustomValidity('');
      if (zone) zone.hidden = true;
      var morceaux = valeur.split('@');
      if (morceaux.length !== 2 || !morceaux[1]) return;
      if (JETABLES.test(morceaux[1])) {
        champ.setCustomValidity('Merci d’indiquer votre adresse email habituelle : l’estimation y est envoyée.');
        return;
      }
      var propose = domaineCorrige(morceaux[1]);
      if (!propose || !zone) return;
      var adresse = morceaux[0] + '@' + propose;
      zone.textContent = 'Vouliez-vous dire ';
      var bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'lien-souligne';
      bouton.textContent = adresse;
      bouton.addEventListener('click', function () {
        champ.value = adresse;
        zone.hidden = true;
        champ.focus();
      });
      zone.appendChild(bouton);
      zone.appendChild(document.createTextNode(' ?'));
      zone.hidden = false;
    }
    champ.addEventListener('blur', verifier);
    champ.addEventListener('input', function () { champ.setCustomValidity(''); });
    champ.addEventListener('change', verifier);
  }

  function initVerifTelephone(champ) {
    function verifier() {
      var chiffres = champ.value.replace(/\D/g, '');
      var national = chiffres.replace(/^(0033|33)(?=[1-9]\d{8}$)/, '0');
      var fictif = /^(\d)\1+$/.test(national.slice(1)) || /^0?(123456789|612345678|712345678)$/.test(national)
        || /^0[67]0{8}$/.test(national);
      champ.setCustomValidity(fictif ? 'Ce numéro semble incomplet. Indiquez le numéro où vous joindre pour l’estimation.' : '');
    }
    champ.addEventListener('input', function () { champ.setCustomValidity(''); });
    champ.addEventListener('blur', verifier);
    champ.addEventListener('change', verifier);
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('form[data-trudaines]').forEach(function (form) {
      var champHorodatage = form.querySelector('[name="horodatage"]');
      if (champHorodatage) champHorodatage.value = String(Date.now());
      initEtapes(form);
      initEnvoi(form);
    });
    /* Champ adresse de l'accueil (/estimation?adresse=) : les utm de l'arrivée suivent le visiteur. */
    document.querySelectorAll('form[action^="/estimation"][method="get"]').forEach(function (form) {
      form.addEventListener('formdata', function (e) {
        utmArrivee().forEach(function (utm) { e.formData.set(utm[0], utm[1]); });
      });
    });
    document.querySelectorAll('[data-autocomplete-adresse]').forEach(initAdresse);
    document.querySelectorAll('input[type="file"][data-max-octets]').forEach(initFichier);
    document.querySelectorAll('input[data-verif-email]').forEach(initVerifEmail);
    document.querySelectorAll('input[data-verif-telephone]').forEach(initVerifTelephone);
  });
})();

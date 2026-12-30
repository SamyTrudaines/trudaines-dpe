/* Trudaines WinWin : application des apporteurs. Aucun contenu n'est injecté en HTML : tout passe par des noeuds texte. */
(() => {
  'use strict';

  const RACINE = location.pathname.startsWith('/winwin') ? '/winwin/' : '/';
  const ADRESSE = /\.trudaines\.com$/.test(location.hostname) ? 'https://winwin.trudaines.com/' : location.origin + RACINE;
  const racine = document.getElementById('app');
  const etat = { user: null, config: null, invitation: false, espace: null, flux: null, merci: null, conseiller: null, parrain: null, pour: '' };
  const debut = Date.now();

  /* ------------------------------------------------------------ Outils */

  function h(balise, attributs, ...enfants) {
    const noeud = document.createElement(balise);
    for (const [cle, valeur] of Object.entries(attributs || {})) {
      if (valeur === false || valeur == null) continue;
      if (cle === 'class') noeud.className = valeur;
      else if (cle.startsWith('on')) noeud.addEventListener(cle.slice(2), valeur);
      else if (cle === 'value') noeud.value = valeur;
      else if (cle === 'checked') noeud.checked = Boolean(valeur);
      else noeud.setAttribute(cle, valeur === true ? '' : valeur);
    }
    for (const enfant of enfants.flat(Infinity)) {
      if (enfant === false || enfant == null || enfant === '') continue;
      noeud.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)));
    }
    return noeud;
  }

  async function api(chemin, corps) {
    const reponse = await fetch(`/api/winwin/${chemin}`, {
      method: corps ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: corps ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: corps ? JSON.stringify(corps) : undefined,
    }).catch(() => null);
    if (!reponse) return { ok: false, message: 'Connexion impossible. Vérifiez votre réseau et réessayez.' };
    const donnees = await reponse.json().catch(() => ({ ok: false, message: 'Réponse illisible. Réessayez dans un instant.' }));
    donnees.statut = reponse.status;
    return donnees;
  }

  /* « 1500 » sans espace, « 10 000 » avec une espace insécable pleine : celle d'Intl se voit à peine. */
  const milliers = (n) => (Math.abs(n) < 9999.5 ? String(Math.round(n)) : Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u00a0'));
  const euros = (n) => (n == null ? 'À préciser' : `${milliers(n)}\u00a0€`);
  const jour = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const jourHeure = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '');
  const lireRoute = () => location.hash.replace(/^#/, '') || '/';
  const aller = (route) => { if (location.hash === `#${route}`) rendre(); else location.hash = route; };
  const libelleStatut = (s) => (etat.config.statuts.find(([v]) => v === s) || [s, s])[1];
  const ETAPES = () => etat.config.statuts.filter(([s]) => s !== 'perdu');
  const rang = (s) => ETAPES().findIndex(([v]) => v === s);

  function toast(message) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = h('div', { class: 'toast', role: 'status' }, message);
    document.body.append(t);
    setTimeout(() => t.remove(), 4200);
  }

  function memoire(cle, valeur) {
    try {
      if (valeur === undefined) return localStorage.getItem(cle) || '';
      localStorage.setItem(cle, valeur);
    } catch { /* stockage indisponible */ }
    return valeur || '';
  }

  /* Honoraires TTC d'une vente en mandat exclusif, d'après le barème transmis par le serveur. */
  function primeVente(prix) {
    const b = etat.config.bareme;
    const tranche = b.vente.find(([plafond]) => plafond === null || prix <= plafond);
    const ttc = Math.max(prix * tranche[1], b.minimumVente);
    return Math.round((ttc / (1 + b.tva)) * etat.config.part);
  }
  function primeEstimee(type, valeur, loyer) {
    const b = etat.config.bareme;
    if (type === 'gestion') return loyer ? Math.round(((loyer * 12 * b.gestion) / (1 + b.tva)) * etat.config.part) : null;
    if (!valeur) return null;
    if (type === 'achat') {
      const tranche = b.achat.find(([plafond]) => plafond === null || valeur <= plafond);
      return tranche[1] === null ? null : Math.round(((valeur * tranche[1]) / (1 + b.tva)) * etat.config.part);
    }
    return primeVente(valeur);
  }

  /* Les deux gains, toujours en euros : recommander un contact, inviter quelqu'un. */
  const gainInvitation = () => `de ${etat.config.invitation.minimum} à ${euros(etat.config.invitation.maximum)}`;
  const gainRecommandation = () => `le plus souvent entre ${milliers(etat.config.reperes.bas)} et ${euros(etat.config.reperes.courant)}`;

  /* Qui appelle : le consultant qui a fait entrer l'apporteur, Samy sinon. */
  const agent = () => etat.conseiller || { prenom: 'Samy', telephone: TELEPHONE };
  const telAgent = () => (agent().telephone || TELEPHONE).replace(/[^\d+]/g, '').replace(/^(?:\+|00)33/, '0').replace(/(\d\d)(?=\d)/g, '$1 ');
  const lienTel = () => `tel:${telAgent().replace(/\s/g, '')}`;
  const estConsultant = () => etat.user && etat.user.role === 'consultant';
  const estAgence = () => etat.user && ['admin', 'consultant'].includes(etat.user.role);

  /* ------------------------------------------------------------ Icônes */

  const TRACES = {
    suivi: 'M4 6h16M4 12h16M4 18h10',
    plus: 'M12 5v14M5 12h14',
    message: 'M4 5h16v11H10l-4 4v-4H4Z',
    inviter: 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM3 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 4 1.5M18 14v6M15 17h6',
    agence: 'M4 21V9l8-6 8 6v12M9 21v-7h6v7',
    retour: 'M15 5l-7 7 7 7',
    suite: 'M9 5l7 7-7 7',
    fait: 'M5 12.5l4.5 4.5L19 7.5',
    telephone: 'M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z',
    vente: 'M3 11l9-8 9 8M6 9v12h12V9M12 12v5M9.5 14.5L12 12l2.5 2.5',
    achat: 'M14 10a5 5 0 1 0-4 4.9L12 17h2v2h2v2h4v-3.5L13.6 11.600M8 9h.01',
    gestion: 'M5 21V4h14v17M3 21h18M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4h4v4',
  };
  function icone(nom) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [c, v] of Object.entries({ viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'square', 'aria-hidden': 'true', class: 'icone' })) svg.setAttribute(c, v);
    const trace = document.createElementNS(NS, 'path');
    trace.setAttribute('d', TRACES[nom]);
    svg.append(trace);
    return svg;
  }

  /* ------------------------------------------------------------ La façade : une fenêtre par personne présentée */

  const svg = (balise, attributs, ...enfants) => {
    const noeud = document.createElementNS('http://www.w3.org/2000/svg', balise);
    for (const [c, v] of Object.entries(attributs || {})) noeud.setAttribute(c, v);
    noeud.append(...enfants.flat().filter(Boolean));
    return noeud;
  };

  /**
   * Une fenêtre parisienne dont les volets s'ouvrent avec l'affaire : fermée à 0, grande ouverte à 1.
   * Chaque battant tourne sur son gond ; sa largeur visible suit le cosinus de l'angle.
   */
  function fenetre({ ouverture = 0, initiale = '', fleurs = 0, lumiere = false }) {
    const HAUT = 26, BAS = 118, LARGE = 25, LAMES = 13;
    const battants = [[35, 1], [85, -1]].map(([gond, sens]) => ({ gond, sens, fond: svg('path', { class: 'f-volet' }), lames: svg('path', { class: 'f-lames' }) }));
    const poser = (t) => battants.forEach(({ gond, sens, fond, lames }) => {
      const angle = t * Math.PI, bord = gond + sens * LARGE * Math.cos(angle), fuite = 5 * Math.sin(angle);
      fond.setAttribute('d', `M${gond} ${HAUT}L${bord} ${HAUT - fuite}V${BAS + fuite}L${gond} ${BAS}Z`);
      const dedans = (bord - gond) * 0.16;
      lames.setAttribute('d', Array.from({ length: LAMES }, (_, i) => {
        const part = (i + 1) / (LAMES + 1), y = HAUT + (BAS - HAUT) * part, decale = (part * 2 - 1) * fuite;
        return `M${gond + dedans} ${y + decale * 0.16}L${bord - dedans} ${y + decale * 0.84}`;
      }).join(''));
    });
    const bouquet = Array.from({ length: fleurs }, (_, i) => {
      const x = 40 + (i * 40) / Math.max(1, fleurs - 1), y = 106 - (i % 2) * 5;
      return [svg('path', { class: 'f-tige', d: `M${x} 118V${y}M${x} 114q-5 -1 -6 -6M${x} 113q5 -1 6 -6` }), svg('circle', { class: 'f-fleur', cx: x, cy: y - 1, r: 3.4 }), svg('circle', { class: 'f-fleur', cx: x + 3, cy: y + 2, r: 2.4 })];
    });
    const lettre = svg('text', { class: 'f-lettre', x: 60, y: 76, 'text-anchor': 'middle' });
    lettre.textContent = initiale;
    const dessin = svg('svg', { viewBox: '0 0 120 136', class: `fenetre${lumiere ? ' lumiere' : ''}`, 'aria-hidden': 'true' },
      svg('path', { class: 'f-moulure', d: 'M29 17H91M32 20.500H88' }),
      svg('rect', { class: 'f-vitre', x: 35, y: HAUT, width: 50, height: BAS - HAUT }),
      svg('path', { class: 'f-cadre', d: `M35 ${HAUT}H85V${BAS}H35ZM35 48H85M60 ${HAUT}V48M60 86V${BAS}` }), lettre,
      battants.map((b) => [b.fond, b.lames]).flat(), bouquet.flat(),
      svg('path', { class: 'f-fer', d: `M32 104H88M32 121H88${Array.from({ length: 8 }, (_, i) => `M${32 + i * 8} 104V121`).join('')}` }));
    const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pose = 0;
    dessin.ouvrir = (cible) => {
      const origine = pose;
      let depart = 0;
      pose = cible;
      if (calme) return poser(cible);
      const tourner = (maintenantMs) => {
        depart = depart || maintenantMs;
        const p = Math.min(1, (maintenantMs - depart) / 1100);
        poser(origine + (cible - origine) * (1 - (1 - p) ** 3));
        if (p < 1 && pose === cible) requestAnimationFrame(tourner);
      };
      requestAnimationFrame(tourner);
    };
    poser(0);
    if (ouverture) dessin.ouvrir(ouverture);
    return dessin;
  }

  /* L'avancement d'une affaire, traduit en volets, en fleurs et en lumière. */
  function fenetreReco(reco, lumiere = false) {
    const avance = Math.max(0, rang(reco.statut)) / (ETAPES().length - 1);
    return fenetre({ ouverture: reco.statut === 'perdu' ? 0 : Math.min(1, 0.3 + avance * 1.6), initiale: majuscule(reco.contact_prenom), fleurs: rang(reco.statut) >= rang('mandat_signe') ? 5 : 0, lumiere: lumiere || reco.statut === 'prescripteur_paye' });
  }

  /* Les fenêtres habitées, puis des volets clos jusqu'à finir l'étage. Le premier volet clos invite à présenter quelqu'un. */
  function facade(habitees, { classe = '', libre, nomLibre, vers }) {
    const total = Math.max(6, Math.ceil((habitees.length + 1) / 6) * 6);
    const cases = habitees.map(({ dessin, nom, detail, href }) => h('li', null, h(href ? 'a' : 'div', { href }, dessin, h('strong', null, nom), h('span', null, detail))));
    cases.push(h('li', { class: 'libre' }, h('a', { href: vers }, fenetre({}), h('strong', null, nomLibre), h('span', null, libre))));
    while (cases.length < total) cases.push(h('li', { class: 'close', 'aria-hidden': 'true' }, h('div', null, fenetre({}))));
    return h('ul', { class: `facade ${classe}` }, cases);
  }

  /* ------------------------------------------------------------ Le jeu : trois fenêtres par étage, un immeuble à ouvrir */

  const PAR_ETAGE = 3;
  const ETAGES = [['Rez-de-chaussée', 'le rez-de-chaussée'], ['Entresol', 'l\'entresol'], ['Étage noble', 'l\'étage noble'], ['Balcon filant', 'le balcon filant'], ['Sous les toits', 'le dernier étage']];
  const etage = (i) => ETAGES[i % ETAGES.length];

  /* Où en est l'immeuble, en une phrase. Chaque personne présentée compte, même si son projet s'arrête. */
  function avancee(n) {
    const reste = PAR_ETAGE - (n % PAR_ETAGE), fini = n > 0 && n % PAR_ETAGE === 0;
    if (fini && (n / PAR_ETAGE) % ETAGES.length === 0) return 'Tout l\'immeuble est ouvert.';
    if (fini) return `${majuscules(etage(n / PAR_ETAGE - 1)[1])} est ouvert. Au-dessus, ${etage(n / PAR_ETAGE)[1]}.`;
    if (!n) return 'Chaque personne présentée ouvre une fenêtre.';
    return `Encore ${reste === 1 ? 'une fenêtre' : 'deux fenêtres'} pour ouvrir ${etage(Math.floor(n / PAR_ETAGE))[1]}.`;
  }

  /* L'immeuble se lit de haut en bas : l'étage en cours sous le toit, les étages ouverts dessous. */
  function immeuble(recos, { seulementDernier = false } = {}) {
    const ordre = [...recos].sort((a, b) => new Date(a.cree_le) - new Date(b.cree_le));
    const n = ordre.length;
    const haut = seulementDernier ? Math.max(0, Math.ceil(n / PAR_ETAGE) - 1) : Math.floor(n / PAR_ETAGE);
    const etages = [];
    for (let i = haut; i >= (seulementDernier ? haut : 0); i -= 1) {
      const gens = ordre.slice(i * PAR_ETAGE, (i + 1) * PAR_ETAGE), ouvert = gens.length === PAR_ETAGE;
      const cases = Array.from({ length: PAR_ETAGE }, (_, j) => {
        const reco = gens[j];
        if (reco) return h('li', null, h('a', { href: `#/reco/${reco.id}` }, fenetreReco(reco, ouvert), h('strong', null, reco.contact_prenom), h('span', null, reco.statut === 'perdu' ? 'Merci quand même' : libelleStatut(reco.statut))));
        if (j === gens.length) return h('li', { class: 'libre' }, h('a', { href: '#/recommander' }, fenetre({}), h('strong', null, 'Qui ?'), h('span', null, 'Présenter')));
        return h('li', { 'aria-hidden': 'true' }, h('div', null, fenetre({})));
      });
      etages.push(h('section', { class: `etage${ouvert ? ' ouvert' : ''}` },
        h('p', { class: 'etage-nom' }, h('span', null, etage(i)[0]), h('span', null, `${gens.length} sur ${PAR_ETAGE}`)), h('ul', { class: 'facade' }, cases)));
    }
    return h('div', { class: 'immeuble' }, etages);
  }

  /* Un montant qui se compte sous les yeux, en une seconde. Le chiffre exact est écrit d'emblée pour les lecteurs d'écran. */
  function compteur(montant) {
    const vu = h('span', { 'aria-hidden': 'true' }, euros(montant));
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let depart = 0;
      const compter = (t) => {
        depart = depart || t;
        const p = Math.min(1, (t - depart) / 1000);
        vu.textContent = euros(Math.round(montant * (1 - (1 - p) ** 3)));
        if (p < 1) requestAnimationFrame(compter);
      };
      requestAnimationFrame(compter);
    }
    return h('p', { class: 'montant' }, h('span', { class: 'lu' }, euros(montant)), vu);
  }

  /* Six volets clos. Derrière chacun, un moment de la vie où l'on déménage, et peut-être un prénom qui vient. */
  const MOMENTS = [
    ['Une naissance', 'Il va manquer une chambre.'],
    ['Des enfants qui partent', 'L\'appartement est devenu grand.'],
    ['Une retraite', 'Paris, ou la mer ?'],
    ['Une séparation', 'Il faudra deux adresses.'],
    ['Une succession', 'La famille a un appartement à vendre.'],
    ['Une mutation', 'Le camion passe dans deux mois.'],
  ];
  function jeuDesVolets() {
    const dessous = h('div', { class: 'derriere', 'aria-live': 'polite' }, h('p', { class: 'doux' }, 'Ouvrez une fenêtre.'));
    const cases = MOMENTS.map(([titre, phrase], i) => {
      const dessin = fenetre({ ouverture: i ? 0 : 0.22 }), nom = h('strong', null, '\u00a0');
      const bouton = h('button', { type: 'button', 'aria-label': `Ouvrir la fenêtre ${i + 1}`, onclick: () => {
        cases.forEach((c) => c.bouton.classList.remove('choisie'));
        bouton.classList.add('choisie');
        bouton.setAttribute('aria-label', titre);
        dessin.classList.add('lumiere');
        dessin.ouvrir(1);
        nom.textContent = titre;
        dessous.replaceChildren(h('h3', null, phrase), h('p', null, 'Quelqu\'un vous vient à l\'esprit ?'),
          h('button', { type: 'button', class: 'btn plein', onclick: () => { nouveauFlux({ commentaire: titre }); aller('/recommander'); } }, 'Oui, le présenter'));
      } }, dessin, nom);
      return { bouton, li: h('li', null, bouton) };
    });
    return h('div', { class: 'volets' }, h('ul', { class: 'facade' }, cases.map((c) => c.li)), dessous);
  }

  /* ------------------------------------------------------------ Messages prêts à envoyer */

  const international = (numero) => (numero || '').replace(/[^\d+]/g, '').replace(/^00/, '').replace(/^\+/, '').replace(/^330/, '33').replace(/^0/, '33');
  const bonjourA = (prenom) => `Bonjour${prenom && prenom.trim() ? ` ${prenom.trim()}` : ''}`;

  /**
   * Un message écrit d'avance, que la personne relit, corrige et envoie elle-même.
   * `choix` : [libellé, texte(tu, prénom), tutoiement par défaut]. `tu('ton', 'votre')` rend le bon mot.
   */
  function messagePret({ choix, prenom = () => '', numero, question }) {
    let actif = 0, tutoie = choix[0][2], retouche = false;
    const zone = h('textarea', { rows: '3', 'aria-label': 'Votre message', class: 'lettre' });
    const whatsapp = h('a', { class: 'btn plein', target: '_blank', rel: 'noopener' }, 'Envoyer par WhatsApp');
    const sms = h('a', { class: 'btn clair' }, 'SMS'), email = h('a', { class: 'btn clair' }, 'Email');
    const copier = h('button', { class: 'btn clair', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(zone.value); toast('Message copié.'); } catch { zone.select(); } } }, 'Copier');
    const lier = () => {
      const corps = encodeURIComponent(zone.value), n = international(typeof numero === 'function' ? numero() : numero);
      whatsapp.href = `https://wa.me/${n}?text=${corps}`;
      sms.href = `sms:${n ? `+${n}` : ''}?&body=${corps}`;
      email.href = `mailto:?subject=${encodeURIComponent('Trudaines WinWin')}&body=${corps}`;
      zone.style.height = 'auto';
      if (zone.scrollHeight) zone.style.height = `${zone.scrollHeight + 2}px`;
    };
    const pastille = (texte, presse, onclick) => h('button', { type: 'button', 'aria-pressed': String(presse), onclick }, texte);
    const relations = h('div', { class: 'idees', role: 'group', 'aria-label': question || 'Votre lien avec cette personne' });
    const ton = h('div', { class: 'ton', role: 'group', 'aria-label': 'Tutoyer ou vouvoyer' });
    const ecrire = () => {
      retouche = false;
      zone.value = choix[actif][1]((familier, poli) => (tutoie ? familier : poli), prenom());
      if (choix.length > 1) relations.replaceChildren(...choix.map(([nom, , familier], i) => pastille(nom, i === actif, () => { actif = i; tutoie = familier; ecrire(); })));
      ton.replaceChildren(pastille('Tu', tutoie, () => { tutoie = true; ecrire(); }), pastille('Vous', !tutoie, () => { tutoie = false; ecrire(); }));
      lier();
    };
    zone.addEventListener('input', (e) => { e.stopPropagation(); retouche = true; lier(); });
    const bloc = h('div', { class: 'message' }, choix.length > 1 && relations, h('div', { class: 'message-corps' }, ton, zone), whatsapp, h('div', { class: 'partage' }, sms, !numero && email, copier));
    bloc.ecrire = ecrire;
    /* Prénom ou numéro corrigé après coup : les liens suivent, un texte déjà retouché reste tel quel. */
    bloc.suivre = () => (retouche ? lier() : ecrire());
    ecrire();
    requestAnimationFrame(lier);
    return bloc;
  }

  const PROJETS = { vente: (tu) => tu('ton projet de vente', 'votre projet de vente'), achat: (tu) => tu('ta recherche d\'appartement', 'votre recherche d\'appartement'), gestion: (tu) => tu('la location de ton bien', 'la location de votre bien') };

  /* Demander l'accord de la personne avant de donner son numéro. */
  const demanderAccord = (type) => (tu, prenom) => `${bonjourA(prenom)}, pour ${PROJETS[type](tu)}, j'ai pensé à ${agent().prenom}, de Trudaines. ${tu('Tu veux', 'Voulez-vous')} bien que je lui donne ${tu('ton', 'votre')} numéro ? Je ${tu('te', 'vous')} le dis franchement : l'agence me remercie si l'affaire se fait.`;

  /* Annoncer l'appel : on décroche plus volontiers à un numéro que l'on attend. */
  const annoncerAppel = (tu, prenom) => `${bonjourA(prenom)}, ${agent().prenom}, de Trudaines, ${tu('t\'appelle', 'vous appelle')} de ma part sous 24 heures. Son numéro : ${telAgent()}.`;

  /* L'invitation porte le prénom de la personne : winwin.trudaines.com/pour/Claire. Sans prénom, l'adresse simple. */
  const PRENOM = /^\p{L}[\p{L}' -]{0,23}$/u;
  const lienPour = (prenom, code) => {
    const nom = (prenom || '').trim().replace(/’/g, '\'');
    return `${ADRESSE}${PRENOM.test(nom) ? `pour/${encodeURIComponent(nom)}` : ''}${code ? `?p=${code}` : ''}`;
  };

  /* Ce qu'un apporteur écrit à la personne qu'il invite, selon ce qui les lie. */
  function invitations() {
    const fin = (p) => `une commission à la signature, ${gainRecommandation()}.${estConsultant() ? '' : ' J\'en reçois une aussi, autant le dire.'}\n${lienPour(p, etat.user.code)}`;
    const qui = () => `${agent().prenom}, de Trudaines`;
    return [
      ['Un ami', (tu, p) => `${bonjourA(p)}, j'ai pensé à ${tu('toi', 'vous')}. Le jour où quelqu'un autour de ${tu('toi', 'vous')} vend ou cherche à Paris, ${tu('tu peux', 'vous pouvez')} le présenter à ${qui()}. L'agence fait le travail, et ${tu('tu touches', 'vous touchez')} ${fin(p)}`, true],
      ['Un voisin, un gardien', (tu, p) => `${bonjourA(p)}, dans un immeuble, on sait souvent qui va partir. Si la personne est d'accord, ${tu('tu peux', 'vous pouvez')} la présenter à ${qui()}. Il y a pour ${tu('toi', 'vous')} ${fin(p)}`, false],
      ['Un client', (tu, p) => `${bonjourA(p)}, si l'un de ${tu('tes', 'vos')} proches vend ou achète à Paris, je ${tu('te', 'vous')} recommande ${qui()}. Présenté par ${tu('toi', 'vous')}, il sera bien reçu, et ${tu('tu touches', 'vous touchez')} ${fin(p)}`, false],
    ];
  }

  /* Ce que l'agence écrit à son propre réseau, signé par la personne connectée. */
  function reseau() {
    const moi = etat.user.prenom;
    const fin = (p, tu) => {
      const lien = lienPour(p, estConsultant() ? etat.user.code : '');
      return `${tu ? (lien.includes('/pour/') ? `J'ai mis ${tu('ton', 'votre')} nom dessus :\n` : 'Tout est là :\n') : ''}${lien}\n\n${moi}`;
    };
    return [
      !estConsultant() && ['Ancien client', (tu, p) => `${bonjourA(p)}, c'est ${moi}, de Trudaines. J'espère que ${tu('tu vas', 'vous allez')} bien.\n\nUne bonne part de mes ventes me vient de clients qui ont parlé de moi à un ami. Je voulais les remercier autrement que par un coup de fil : si ${tu('tu me présentes', 'vous me présentez')} quelqu'un qui vend ou qui achète, une part de nos honoraires est pour ${tu('toi', 'vous')}.\n\n${fin(p, tu)}`, false],
      ['Ami', (tu, p) => `${bonjourA(p)}, c'est ${moi}. ${tu('Tu connais', 'Vous connaissez')} du monde, et on écoute ${tu('ton', 'votre')} avis.\n\nLe jour où quelqu'un ${tu('te', 'vous')} dit qu'il vend ou qu'il cherche à Paris, ${tu('tu penses', 'vous pensez')} à moi ? Je m'en occupe moi-même, et une part de nos honoraires est pour ${tu('toi', 'vous')}.\n\n${fin(p, tu)}`, true],
      ['Gardien, commerçant', (tu, p) => `${bonjourA(p)}, c'est ${moi}, de Trudaines. ${tu('Tu sais', 'Vous savez')} avant tout le monde qui s'en va dans le quartier.\n\nSi la personne est d'accord, ${tu('pourrais-tu', 'pourriez-vous')} me la présenter ? J'en prendrai soin, et une part de nos honoraires est pour ${tu('toi', 'vous')}.\n\n${fin(p, tu)}`, false],
      ['Courtier', (tu, p) => `${bonjourA(p)}, c'est ${moi}, de Trudaines. ${tu('Tes', 'Vos')} clients doivent parfois vendre avant d'acheter, et les miens ont besoin d'un bon courtier.\n\nUn café cette semaine, dix minutes, cela ${tu('t\'irait', 'vous irait')} ? D'ici là, voici comment je remercie ceux qui m'envoient quelqu'un :\n${fin(p)}`, false],
    ].filter(Boolean);
  }

  /* ------------------------------------------------------------ Gabarit */

  const TELEPHONE = '06 20 46 59 12';
  const majuscules = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const majuscule = (nom) => (nom || '?').trim().charAt(0).toUpperCase();

  function entete(courant) {
    const u = etat.user;
    const lien = (route, texte) => h('a', { href: `#${route}`, 'aria-current': courant === route ? 'page' : null }, texte);
    return h('header', { class: 'entete' }, h('div', { class: 'page' },
      h('a', { class: 'marque', href: u ? '#/espace' : '#/' }, 'TRUD', h('span', null, 'AI'), 'NES', h('small', null, 'WINWIN')),
      u ? h('div', { class: 'nav' },
        h('nav', { class: 'nav large', 'aria-label': 'Navigation' }, lien('/espace', 'Mon suivi'), lien('/recommander', 'Présenter'), lien('/inviter', 'Inviter'), estAgence() && lien('/admin', 'Agence')),
        h('a', { class: 'avatar', href: '#/compte', 'aria-label': `Mon compte, ${u.prenom}` }, majuscule(u.prenom)))
        : h('nav', { class: 'nav', 'aria-label': 'Navigation' }, lien('/connexion', 'Espace apporteur'))));
  }

  /* Barre du bas, sur téléphone : les trois gestes de l'application, sous le pouce. */
  function barre(courant) {
    if (!etat.user) return null;
    const onglet = (route, nom, texte, classe) => h('a', { href: `#${route}`, class: classe, 'aria-current': courant === route ? 'page' : null }, icone(nom), h('span', null, texte));
    return h('nav', { class: 'barre', 'aria-label': 'Navigation principale' },
      onglet('/espace', 'suivi', 'Mon suivi'), onglet('/recommander', 'plus', 'Présenter', 'geste'), onglet('/inviter', 'inviter', 'Inviter'),
      estAgence() && onglet('/admin', 'agence', 'Agence'));
  }

  function pied() {
    return h('footer', { class: 'pied' }, h('div', { class: 'page' },
      h('p', null, 'Trudaines (Miga SASU) · Carte pro CPI 9201 2024 000 000 114'),
      h('p', null, h('span', { class: 'large' }, 'Recommandation occasionnelle, rémunérée après encaissement des honoraires par l\'agence'), h('span', { class: 'court' }, 'Rémunération après encaissement des honoraires'), ' · ', h('a', { href: '#/conditions' }, 'Conditions'))));
  }

  function afficher(courant, ...contenu) {
    document.body.className = etat.user ? 'connecte' : '';
    racine.replaceChildren(...[entete(courant), h('main', { class: 'vue' }, contenu), pied(), barre(courant)].filter(Boolean));
    window.scrollTo(0, 0);
  }

  /* Écran plein, une seule question : retour en haut, action en bas, rien d'autre. */
  function ecranSeul({ retour, progres, contenu, action, surEnvoi }) {
    document.body.className = 'seul';
    racine.replaceChildren(h('form', { class: 'ecran', novalidate: true, onsubmit: (e) => { e.preventDefault(); surEnvoi(); } },
      h('header', { class: 'ecran-tete' }, h('a', { class: 'rond', href: retour, 'aria-label': 'Retour' }, icone('retour')),
        h('div', { class: 'jauge', role: 'img', 'aria-label': `Étape ${progres[0]} sur ${progres[1]}` }, Array.from({ length: progres[1] }, (_, i) => h('i', { class: i < progres[0] ? 'fait' : '' }))),
        h('a', { class: 'petit', href: etat.user ? '#/espace' : '#/' }, 'Fermer')),
      h('main', { class: 'ecran-corps vue pile-l' }, contenu),
      action && h('div', { class: 'ecran-pied' }, action)));
    racine.querySelector('form').addEventListener('input', () => { const m = racine.querySelector('.erreur'); if (m) m.hidden = true; });
    window.scrollTo(0, 0);
  }

  async function deconnexion() {
    await api('deconnexion', {});
    etat.user = null;
    etat.espace = null;
    etat.flux = null;
    aller('/');
  }

  const rangee = ({ href, onclick, nom, titre, detail, fin, externe }) => h(href ? 'a' : 'button', { class: 'rangee', href, onclick, type: href ? null : 'button', target: externe ? '_blank' : null, rel: externe ? 'noopener' : null },
    nom && icone(nom), h('span', { class: 'rangee-texte' }, h('strong', null, titre), detail && h('span', null, detail)), fin && h('span', { class: 'rangee-fin' }, fin), icone('suite'));

  /* ------------------------------------------------------------ Accueil public */

  function simulateur() {
    const prime = h('p', { class: 'montant', 'aria-live': 'polite' });
    const prix = h('strong');
    const curseur = h('input', { type: 'range', class: 'curseur', min: '200000', max: '3000000', step: '25000', value: String(etat.config.reperes.exemplePrix), 'aria-label': 'Prix de vente du bien' });
    const maj = () => {
      const v = Number(curseur.value);
      prix.textContent = euros(v);
      prime.textContent = euros(primeVente(v));
      curseur.style.setProperty('--rempli', `${((v - 200000) / 2800000) * 100}%`);
    };
    curseur.addEventListener('input', maj);
    maj();
    return h('section', { class: 'page bloc', 'aria-label': 'Montant de votre commission' },
      h('h2', null, 'Montant de votre commission'),
      h('p', { class: 'doux' }, 'Pour un bien vendu ', prix), prime, curseur,
      h('p', { class: 'petit doux' }, 'Montant indicatif, versé après la signature.'));
  }

  async function accueil() {
    // Un lien d'invitation montre toujours la page d'accueil, même sur un téléphone déjà connecté à un espace.
    if (etat.user && !etat.invitation) return aller('/espace');
    const nomme = etat.invitation && etat.pour;
    const invitation = !nomme && etat.parrain && h('p', { class: 'invitation' }, `${etat.parrain} vous invite.`);
    const part = Math.round(etat.config.part * 100);
    const etapes = [
      ['Vous donnez un nom'],
      [`${agent().prenom} l'appelle sous 24 heures`],
      ['L\'affaire se signe, vous êtes payé', `Le plus souvent entre ${milliers(etat.config.reperes.bas)} et ${euros(etat.config.reperes.courant)}`],
    ];
    afficher('/',
      h('div', { class: 'ouverture' },
        h('img', { class: 'decor', src: '/winwin/moulure.webp', width: '1100', height: '1000', alt: '' }),
        h('section', { class: 'page ouverture-texte' }, invitation,
          h('h1', null, nomme ? [`${nomme},`, h('br'), `${etat.parrain || 'Samy'} a pensé à vous.`] : 'Apport d\'affaires immobilier rémunéré'),
          h('p', { class: 'accroche' }, nomme ? `Un proche vend ou achète à Paris ? ${part}\u00a0% de nos honoraires sont pour vous.` : `${part}\u00a0% de nos honoraires pour vous.`),
          h('a', { class: 'btn plein', href: '#/recommander' }, 'Présenter quelqu\'un'))),
      h('section', { class: 'jeu' }, h('div', { class: 'page' }, h('h2', null, 'Qui habite là ?'), h('p', { class: 'doux' }, 'Derrière chaque fenêtre, quelqu\'un que vous connaissez peut-être.')), jeuDesVolets()),
      simulateur(),
      h('section', { class: 'page bloc' }, h('h2', null, 'Les étapes'),
        h('ol', { class: 'chemin' }, etapes.map(([titre, texte]) => h('li', null, h('strong', null, titre), texte && h('span', null, texte))))),
      h('section', { class: 'page bloc' }, h('h2', null, 'Inviter quelqu\'un'),
        h('p', { class: 'doux' }, `${majuscules(gainInvitation())} par affaire conclue.`)));
  }

  /* ------------------------------------------------------------ Contrôle anti-robot */

  /* Turnstile de Cloudflare, le même que sur le site : invisible sauf doute. Chargé seulement devant un formulaire public. */
  let chargement = null;
  function chargerControle() {
    if (!etat.config.turnstile) return Promise.resolve(null);
    if (!chargement) {
      chargement = new Promise((fini) => {
        const script = h('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' });
        script.addEventListener('load', () => fini(window.turnstile || null));
        script.addEventListener('error', () => fini(null));
        document.head.append(script);
      });
    }
    return chargement;
  }

  /**
   * Zone à poser dans le formulaire. `jeton(message)` attend la preuve huit secondes, ou deux minutes quand Cloudflare
   * affiche une case à cocher, ce que dit alors `message`. `neuf()` en redemande une.
   */
  function controleHumain() {
    const zone = h('div', { class: 'controle' });
    let valeur = '', widget = null, aCocher = false;
    let attente = [];
    const poser = (v) => { valeur = v; attente.forEach((suite) => suite(v)); attente = []; };
    chargerControle().then((t) => {
      if (!t || !zone.isConnected) return poser('');
      widget = t.render(zone, {
        sitekey: etat.config.turnstile, appearance: 'interaction-only', size: 'flexible',
        callback: poser, 'expired-callback': () => { valeur = ''; }, 'error-callback': () => { poser(''); return true; },
        'before-interactive-callback': () => { aCocher = true; }, 'after-interactive-callback': () => { aCocher = false; },
      });
      return null;
    });
    zone.jeton = (message) => (valeur || !etat.config.turnstile ? Promise.resolve(valeur)
      : new Promise((suite) => {
        attente.push((v) => { message.hidden = true; suite(v); });
        const debut = Date.now();
        let prevenu = false;
        (function patienter() {
          if (valeur) return;
          if (aCocher && !prevenu) { prevenu = true; message.dire('Dernière étape : cochez « Vérifiez que vous êtes humain », juste au-dessus. L\'envoi part aussitôt.'); }
          if (Date.now() - debut > (aCocher ? 120000 : 8000)) suite(valeur); else setTimeout(patienter, 250);
        })();
      }));
    zone.neuf = () => { valeur = ''; if (widget !== null) window.turnstile.reset(widget); };
    return zone;
  }

  /* ------------------------------------------------------------ Inscription et connexion */

  function champ(libelle, attributs, facultatif) {
    const entree = h(attributs.rows ? 'textarea' : 'input', { type: 'text', ...attributs });
    const bloc = h('div', { class: 'champ' }, h('label', { for: attributs.id }, libelle, facultatif && h('span', { class: 'facultatif' }, ' (facultatif)')), entree);
    bloc.entree = entree;
    return bloc;
  }

  const numeroPlausible = (v) => v.replace(/\D/g, '').length >= 9;

  /* Les coordonnées du prescripteur, communes à l'inscription et à la première recommandation. */
  function champsIdentite() {
    const prenom = champ('Votre prénom', { id: 'prenom', autocomplete: 'given-name', required: true });
    const nom = champ('Votre nom', { id: 'nom', autocomplete: 'family-name', required: true });
    const telephone = champ('Votre mobile', { id: 'telephone', type: 'tel', autocomplete: 'tel', inputmode: 'tel', required: true });
    const email = champ('Votre email', { id: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true });
    const metier = h('select', { id: 'metier' }, h('option', { value: '' }, 'Choisir'), etat.config.metiers.map((m) => h('option', { value: m }, m)));
    const cgu = h('input', { type: 'checkbox', id: 'cgu' });
    const piege = h('input', { type: 'text', name: 'controle', tabindex: '-1', autocomplete: 'off' });
    return {
      prenom, email,
      bloc: h('div', { class: 'pile-l' },
        h('div', null, h('div', { class: 'deux cote' }, prenom, nom), telephone, email,
          h('div', { class: 'champ' }, h('label', { for: 'metier' }, 'Vous êtes', h('span', { class: 'facultatif' }, ' (facultatif)')), metier)),
        h('label', { class: 'case', for: 'cgu' }, cgu, h('span', null, 'J\'accepte les ', h('a', { href: '#/conditions', target: '_blank' }, 'conditions'), ' et d\'être contacté par Trudaines.')),
        h('div', { class: 'piege', 'aria-hidden': 'true' }, piege)),
      valeurs: () => ({
        prenom: prenom.entree.value, nom: nom.entree.value, telephone: telephone.entree.value, email: email.entree.value,
        metier: metier.value || 'Autre', cgu: cgu.checked, parrain: memoire('ww_parrain'), controle: piege.value, duree: Date.now() - debut,
      }),
    };
  }

  function zoneErreur() {
    const message = h('p', { class: 'erreur', hidden: true, role: 'alert' });
    message.dire = (libelle) => { message.textContent = libelle; message.hidden = false; message.scrollIntoView({ block: 'center' }); };
    return message;
  }

  function inscription() {
    if (etat.user) return aller('/espace');
    const moi = champsIdentite();
    const message = zoneErreur();
    const controle = controleHumain();
    const envoyer = h('button', { class: 'btn plein', type: 'submit' }, 'Créer mon espace');
    ecranSeul({
      retour: '#/connexion', progres: [1, 1], action: envoyer,
      contenu: [h('div', { class: 'pile' }, h('h2', null, 'Créer mon espace')), moi.bloc, controle, message],
      surEnvoi: async () => {
        message.hidden = true; envoyer.disabled = true;
        const r = await api('inscription', { ...moi.valeurs(), turnstile: await controle.jeton(message) });
        envoyer.disabled = false;
        if (!r.ok) { controle.neuf(); return message.dire(r.message); }
        if (r.lien) return afficher('/inscription', h('div', { class: 'page etroit bloc pile' }, h('h2', null, 'Un email vous attend'),
          h('p', null, `Un lien de connexion vient de partir vers ${moi.email.entree.value}. Il ouvre votre espace.`)));
        etat.user = r.user; etat.conseiller = r.conseiller || etat.conseiller;
        toast('Bienvenue.');
        return aller('/espace');
      },
    });
  }

  function connexion() {
    if (etat.user) return aller('/espace');
    const email = champ('Votre email', { id: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true });
    const message = zoneErreur();
    const controle = controleHumain();
    const envoyer = h('button', { class: 'btn plein', type: 'submit' }, 'Recevoir mon lien');
    const bloc = h('form', { class: 'pile-l', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      message.hidden = true; envoyer.disabled = true;
      const r = await api('connexion', { email: email.entree.value, turnstile: await controle.jeton(message) });
      envoyer.disabled = false;
      if (!r.ok) { controle.neuf(); return message.dire(r.message); }
      return bloc.replaceChildren(h('div', { class: 'succes pile' }, h('p', null, `Si un espace existe pour ${email.entree.value}, un lien vient de partir. Il s'ouvre sur cet appareil et reste valable 45 minutes.`),
        h('p', { class: 'petit' }, `Rien reçu ? Voyez les indésirables, ou appelez le ${TELEPHONE}.`)));
    } }, email, controle, message, envoyer);
    afficher('/connexion', h('div', { class: 'page etroit bloc pile-l' },
      h('div', { class: 'pile' }, h('h2', null, 'Espace apporteur'), h('p', { class: 'doux' }, 'Un lien arrive par email, sans mot de passe.')),
      bloc,
      h('div', { class: 'liste' }, rangee({ href: '#/recommander', nom: 'plus', titre: 'Présenter quelqu\'un' }),
        rangee({ href: '#/inscription', nom: 'inviter', titre: 'Créer mon espace' }))));
  }

  async function jeton(valeur) {
    afficher('', h('p', { class: 'chargement' }, 'Connexion en cours'));
    const r = await api('jeton', { jeton: valeur });
    if (!r.ok) return afficher('/connexion', h('div', { class: 'page etroit bloc pile' }, h('h2', null, 'Ce lien ne fonctionne plus'), h('p', null, r.message), h('div', null, h('a', { class: 'btn', href: '#/connexion' }, 'Recevoir un nouveau lien'))));
    await charger();
    aller(estAgence() ? '/admin' : '/espace');
  }

  /* ------------------------------------------------------------ Suivi du prescripteur */

  const nomContact = (reco) => `${reco.contact_prenom} ${reco.contact_nom}`.trim();
  const enCours = (reco) => !['perdu', 'prescripteur_paye'].includes(reco.statut);

  /* Ce qui se passe maintenant, dit simplement. */
  function maintenant(reco) {
    const p = reco.contact_prenom;
    const recent = Date.now() - new Date(reco.cree_le).getTime() < 48 * 3600000;
    return {
      nouveau: recent ? `${agent().prenom} appelle ${p} sous 24 heures.` : `Premier appel à ${p} à venir.`,
      contacte: `${agent().prenom} a parlé à ${p}.`,
      rdv_estimation: reco.date_rdv ? `Rendez-vous ${jourHeure(reco.date_rdv)}.` : 'Le rendez-vous est fixé.',
      mandat_signe: 'La recherche commence.',
      offre_acceptee: 'Le compromis se prépare.',
      compromis: 'L\'acte suit, en général trois mois plus tard.',
      acte_signe: 'Votre commission est acquise.',
      honoraires_percus: 'Votre virement part sous quelques jours.',
      prescripteur_paye: `Commission versée${reco.paye_le ? ` le ${jour(reco.paye_le)}` : ''}. Merci.`,
      perdu: 'Ce projet ne s\'est pas fait cette fois.',
    }[reco.statut] || libelleStatut(reco.statut);
  }

  function jaugeReco(reco) {
    const etapes = ETAPES(), ici = rang(reco.statut);
    return h('div', { class: 'jauge', role: 'img', 'aria-label': `Étape ${ici + 1} sur ${etapes.length} : ${libelleStatut(reco.statut)}` }, etapes.map((_, i) => h('i', { class: i <= ici ? 'fait' : '' })));
  }

  function carteReco(reco) {
    return h('a', { class: `affaire${reco.statut === 'perdu' ? ' close' : ''}`, href: `#/reco/${reco.id}` },
      h('div', { class: 'affaire-tete' }, h('strong', null, nomContact(reco)), reco.statut !== 'perdu' && h('span', null, euros(reco.prime))),
      h('p', { class: 'petit doux' }, [etat.config.types[reco.type] || reco.type, reco.lieu].filter(Boolean).join(' · ')),
      reco.statut !== 'perdu' && jaugeReco(reco),
      h('p', { class: 'petit affaire-suite' }, h('span', null, maintenant(reco)), icone('suite')));
  }

  /* Les personnes d'abord : « Marc et Sophie sont entre de bonnes mains. » */
  function titreSuivi(actives) {
    const prenoms = [...new Set(actives.map((r) => r.contact_prenom))];
    if (!prenoms.length) return 'Et maintenant, à qui pensez-vous ?';
    if (actives.length === 1 && actives[0].statut === 'nouveau') return `${agent().prenom} va appeler ${prenoms[0]}.`;
    if (prenoms.length === 1) return `${prenoms[0]} est entre de bonnes mains.`;
    if (prenoms.length === 2) return `${prenoms[0]} et ${prenoms[1]} sont entre de bonnes mains.`;
    return `${prenoms.length} personnes entre de bonnes mains, grâce à vous.`;
  }

  async function espace() {
    if (etat.espace) dessinerEspace(etat.espace);
    else afficher('/espace', h('p', { class: 'chargement' }, 'Votre suivi'));
    const r = await api('espace');
    if (lireRoute() !== '/espace') return;
    if (!r.ok) { if (r.statut === 401) sessionPerdue(); else afficher('/espace', h('div', { class: 'page bloc' }, h('p', { class: 'erreur' }, r.message))); return; }
    const change = JSON.stringify(r) !== JSON.stringify(etat.espace);
    etat.espace = r;
    if (change) dessinerEspace(r);
  }

  function dessinerEspace(r) {
    const actives = r.recos.filter(enCours), closes = r.recos.filter((x) => !enCours(x));
    const verse = r.recos.filter((x) => x.statut === 'prescripteur_paye').reduce((s, x) => s + (x.prime || 0), 0) + r.cercle.verse;
    const aVenir = actives.reduce((s, x) => s + (x.prime || 0), 0) + r.cercle.enCours;
    const bonjour = h('p', { class: 'petit bonjour' }, h('span', null, `Bonjour ${etat.user.prenom}`), h('button', { type: 'button', class: 'lien', onclick: deconnexion }, 'Ce n\'est pas vous ?'));
    const invitation = h('div', { class: 'liste' }, rangee({ href: '#/inviter', nom: 'inviter', titre: 'Inviter quelqu\'un', detail: estConsultant() ? null : majuscules(gainInvitation()), fin: r.filleuls.length ? String(r.filleuls.length) : null }));
    const somme = (libelle, montant) => h('p', null, h('span', { class: 'petit doux' }, libelle), h('strong', null, euros(montant)));
    return afficher('/espace', h('section', { class: 'page tete-suivi' }, bonjour,
      h('h2', { class: 'grand' }, r.recos.length ? titreSuivi(actives) : 'Votre immeuble vous attend.'),
      h('p', { class: 'doux' }, avancee(r.recos.length))),
    r.recos.length ? immeuble(r.recos) : jeuDesVolets(),
    r.recos.length || aVenir + verse > 0 ? h('section', { class: 'page bloc' }, h('div', { class: 'sommes' }, somme('À venir', aVenir), somme('Versé', verse))) : null,
    actives.length > 0 && h('section', { class: 'page bloc serre' }, h('h3', null, 'En cours'), h('div', { class: 'affaires' }, actives.map(carteReco))),
    h('section', { class: 'page bloc serre' }, invitation),
    closes.length > 0 && h('section', { class: 'page bloc serre' }, h('h3', null, 'Terminées'), h('div', { class: 'affaires' }, closes.map(carteReco))),
    blocInstallation());
  }

  /* Une affaire, de la recommandation à la commission : ce qui est fait, où on en est, ce qui vient. */
  async function detailReco(id) {
    if (!etat.espace) {
      afficher('/espace', h('p', { class: 'chargement' }, 'Votre suivi'));
      const r = await api('espace');
      if (!r.ok) { if (r.statut === 401) sessionPerdue(); else toast(r.message); return; }
      etat.espace = r;
    }
    const reco = etat.espace.recos.find((x) => x.id === id);
    if (!reco) return aller('/espace');
    const ici = rang(reco.statut);
    const date = (s) => { const e = reco.etapes.filter((x) => x.statut === s).pop(); return e ? jour(e.cree_le) : ''; };
    afficher('/espace', h('div', { class: 'page etroit bloc pile-l' },
      h('a', { class: 'retour petit', href: '#/espace' }, icone('retour'), 'Mon suivi'),
      h('div', { class: 'portrait' }, fenetreReco(reco)),
      h('div', null, h('p', { class: 'petit doux' }, [etat.config.types[reco.type] || reco.type, reco.lieu].filter(Boolean).join(' · ')), h('h2', null, nomContact(reco)),
        reco.statut !== 'perdu' && h('p', { class: 'montant' }, euros(reco.prime)),
        reco.statut !== 'perdu' && h('p', { class: 'petit doux' }, reco.statut === 'prescripteur_paye' ? 'Versés' : reco.prix ? 'Montant prévu' : 'Montant estimé')),
      reco.message && h('blockquote', { class: 'mot' }, h('p', null, reco.message), h('footer', { class: 'petit doux' }, agent().prenom)),
      reco.statut === 'perdu' ? h('p', null, 'Ce projet ne s\'est pas fait cette fois. Merci.')
        : h('ol', { class: 'chrono' }, ETAPES().map(([s, libelle], i) => h('li', { class: i < ici || reco.statut === 'prescripteur_paye' ? 'fait' : i === ici ? 'ici' : '', 'aria-current': i === ici ? 'step' : null },
          h('strong', null, libelle), i <= ici && date(s) && h('span', null, date(s)), i === ici && h('p', { class: 'petit' }, maintenant(reco))))),
      h('div', { class: 'liste' }, rangee({ href: lienTel(), nom: 'telephone', titre: `Appeler ${agent().prenom}`, detail: telAgent() }))));
  }

  function sessionPerdue() { etat.user = null; etat.espace = null; aller('/connexion'); }

  function compte() {
    const u = etat.user;
    afficher('/compte', h('div', { class: 'page etroit bloc pile-l' },
      h('div', null, h('h2', null, `${u.prenom} ${u.nom}`.trim()), h('p', { class: 'doux' }, u.email), u.telephone && h('p', { class: 'doux' }, u.telephone)),
      h('div', { class: 'liste' },
        !estAgence() && rangee({ href: lienTel(), nom: 'telephone', titre: `Appeler ${agent().prenom}`, detail: telAgent() }),
        rangee({ href: '#/conditions', nom: 'suivi', titre: 'Conditions' }),
        rangee({ onclick: deconnexion, nom: 'inviter', titre: 'Changer de compte' })),
      blocInstallation()));
  }

  /* ------------------------------------------------------------ Recommander : une question par écran */

  /** Les champs vivent dans etat.flux : le bouton retour du téléphone revient d'un écran sans rien perdre. */
  function nouveauFlux(depart = {}) {
    const c = {
      type: '',
      prenom: champ('Son prénom', { id: 'cprenom', required: true, autocomplete: 'off' }),
      nom: champ('Son nom', { id: 'cnom', autocomplete: 'off' }, true),
      telephone: champ('Son téléphone', { id: 'ctel', type: 'tel', inputmode: 'tel', required: true, autocomplete: 'off' }),
      lieu: champ('Adresse ou quartier', { id: 'lieu', placeholder: 'Rue des Martyrs, Paris 9e', autocomplete: 'off' }),
      valeur: champ('Valeur approximative', { id: 'valeur', inputmode: 'numeric', placeholder: '900 000' }),
      loyer: champ('Loyer mensuel envisagé', { id: 'loyer', inputmode: 'numeric', placeholder: '1800' }),
      commentaire: champ('Ce qu\'il faut savoir', { id: 'commentaire', rows: '3', value: depart.commentaire || '', placeholder: 'Le bon moment pour appeler' }),
      accord: h('input', { type: 'checkbox', id: 'accord' }),
      apercu: h('div', { class: 'apercu', hidden: true, 'aria-live': 'polite' }),
      moi: etat.user ? null : champsIdentite(),
      envoi: false,
    };
    const lire = (x) => Number(x.entree.value.replace(/[^\d]/g, '')) || 0;
    c.maj = () => {
      const p = primeEstimee(c.type || 'vente', lire(c.valeur), lire(c.loyer));
      c.apercu.hidden = !p;
      if (p) c.apercu.replaceChildren(h('span', { class: 'petit' }, 'Votre commission estimée'), h('strong', null, euros(p)));
    };
    for (const x of [c.valeur, c.loyer]) {
      x.entree.addEventListener('input', () => { const n = lire(x); x.entree.value = n ? milliers(n) : ''; c.maj(); });
    }
    c.valeurs = () => ({
      type: c.type || 'vente', contact_prenom: c.prenom.entree.value, contact_nom: c.nom.entree.value, contact_telephone: c.telephone.entree.value,
      lieu: c.lieu.entree.value, commentaire: c.commentaire.entree.value, valeur: c.type === 'gestion' ? null : lire(c.valeur) || null, loyer: c.type === 'gestion' ? lire(c.loyer) || null : null, accord: c.accord.checked,
    });
    etat.flux = c;
    return c;
  }

  const contactPret = (c) => c.prenom.entree.value.trim() && numeroPlausible(c.telephone.entree.value) && c.accord.checked;

  function recommander(etape) {
    let c = etat.flux;
    if (!c || Boolean(c.moi) === Boolean(etat.user)) c = nouveauFlux();
    if ((etape > 1 && !c.type) || (etape > 2 && !contactPret(c)) || (etape > 3 && !c.moi)) return aller('/recommander');
    const total = c.moi ? 4 : 3;
    const retour = etape === 1 ? (etat.user ? '#/espace' : '#/') : etape === 2 ? '#/recommander' : `#/recommander/${etape - 1}`;
    const message = zoneErreur();
    const cadre = (options) => ecranSeul({ retour, progres: [etape, total], ...options });

    if (etape === 1) {
      const choix = [['vente', 'Vendre'], ['achat', 'Acheter'], ['gestion', 'Louer son bien']];
      return cadre({ surEnvoi: () => null, contenu: [h('h2', null, 'Que veut faire votre proche ?'),
        h('div', { class: 'grands-choix' }, choix.map(([v, titre]) => h('button', { type: 'button', 'aria-pressed': String(c.type === v), onclick: () => { c.type = v; c.maj(); aller('/recommander/2'); } },
          icone(v), h('span', null, h('strong', null, titre)), icone('suite')))) ] });
    }

    if (etape === 2) {
      let lettre = null;
      /* Android : le carnet d'adresses du téléphone remplit le prénom et le numéro. */
      const carnet = navigator.contacts && navigator.contacts.select ? h('button', { type: 'button', class: 'btn clair plein', onclick: async () => {
        const [choisi] = await navigator.contacts.select(['name', 'tel']).catch(() => []);
        if (!choisi) return;
        const [prenom = '', ...reste] = ((choisi.name || [])[0] || '').trim().split(/\s+/);
        c.prenom.entree.value = prenom; c.nom.entree.value = reste.join(' '); c.telephone.entree.value = (choisi.tel || [])[0] || '';
        if (lettre) lettre.suivre();
      } }, icone('inviter'), 'Choisir dans mes contacts') : null;
      /* Le message de demande se prépare à l'ouverture, avec le prénom et le numéro déjà saisis. */
      const demande = h('details', { class: 'demande', ontoggle: () => {
        if (!demande.open) return;
        const numero = () => (numeroPlausible(c.telephone.entree.value) ? c.telephone.entree.value : '');
        lettre = messagePret({ choix: [['', demanderAccord(c.type), true]], prenom: () => c.prenom.entree.value, numero });
        demande.replaceChildren(demande.firstChild, lettre);
      } }, h('summary', null, icone('message'), h('span', null, h('strong', null, 'Pas encore demandé ?'), 'Message prêt')));
      return cadre({
        action: h('button', { class: 'btn plein', type: 'submit' }, 'Continuer'),
        contenu: [h('h2', null, 'Comment s\'appelle votre proche ?'), carnet,
          h('div', { oninput: () => lettre && lettre.suivre() }, h('div', { class: 'deux cote' }, c.prenom, c.nom), c.telephone),
          h('label', { class: 'case', for: 'accord' }, c.accord, h('span', null, `Cette personne est d'accord pour être appelée par ${agent().prenom}.`)), message, demande],
        surEnvoi: () => {
          if (!c.prenom.entree.value.trim()) return message.dire('Il manque son prénom.');
          if (!numeroPlausible(c.telephone.entree.value)) return message.dire('Son numéro de téléphone semble incomplet.');
          if (!c.accord.checked) return message.dire('Il reste à confirmer son accord.');
          return aller('/recommander/3');
        },
      });
    }

    const controle = c.moi && etape === total ? controleHumain() : null;
    const envoyer = h('button', { class: 'btn plein', type: 'submit' }, etape === total ? `Présenter ${c.prenom.entree.value.trim()}` : 'Continuer');
    const expedier = async (chemin, corps) => {
      if (c.envoi) return;
      c.envoi = true; message.hidden = true; envoyer.disabled = true;
      const r = await api(chemin, controle ? { ...corps, turnstile: await controle.jeton(message) } : corps);
      c.envoi = false; envoyer.disabled = false;
      if (r.statut === 401) { sessionPerdue(); return; }
      if (!r.ok) { if (controle) controle.neuf(); message.dire(r.message); return; }
      if (r.user) { etat.user = r.user; etat.conseiller = r.conseiller || etat.conseiller; }
      etat.flux = null; etat.espace = null;
      etat.merci = { prenom: c.prenom.entree.value.trim(), telephone: c.telephone.entree.value, prime: r.prime, lien: Boolean(r.lien) };
      aller('/merci');
    };

    if (etape === 3) {
      return cadre({
        action: envoyer,
        contenu: [h('div', { class: 'pile' }, h('h2', null, c.type === 'achat' ? `Que cherche ${c.prenom.entree.value.trim()} ?` : 'Un mot sur le bien ?'), h('p', { class: 'doux' }, 'Facultatif')),
          h('div', null, c.lieu, c.type === 'gestion' ? c.loyer : c.valeur, c.commentaire), c.apercu, message],
        surEnvoi: () => (c.moi ? aller('/recommander/4') : expedier('recos', c.valeurs())),
      });
    }

    return cadre({
      action: envoyer,
      contenu: [h('h2', null, 'Et vous ?'), c.moi.bloc, controle, message],
      surEnvoi: () => expedier('express', { ...c.valeurs(), ...c.moi.valeurs() }),
    });
  }

  function merci() {
    const m = etat.merci;
    if (!m) return aller(etat.user ? '/espace' : '/');
    const portrait = h('div', { class: 'portrait' }, fenetre({ ouverture: 0.8, initiale: majuscule(m.prenom), fleurs: 5 }));
    const score = h('p', { class: 'doux' });
    /* La fenêtre qui vient de s'ouvrir, à sa place dans l'étage. */
    if (etat.user && !m.lien) api('espace').then((r) => {
      if (!r.ok || !r.recos.length || lireRoute() !== '/merci') return;
      etat.espace = r;
      portrait.replaceWith(immeuble(r.recos, { seulementDernier: true }));
      score.textContent = avancee(r.recos.length);
    });
    return afficher('/merci', h('div', { class: 'page etroit bloc pile-l' }, portrait,
      h('div', { class: 'pile' }, h('h2', { class: 'grand' }, `Merci pour ${m.prenom}.`), score,
        m.prime && h('div', null, compteur(m.prime), h('p', { class: 'petit doux' }, 'Commission estimée')),
        h('p', null, `${agent().prenom} appelle sous 24 heures.`)),
      m.lien && h('p', { class: 'succes' }, 'Vous aviez déjà un espace : un lien de connexion part par email.'),
      h('section', { class: 'pile' }, h('h3', null, `Prévenir ${m.prenom}`),
        messagePret({ choix: [['', annoncerAppel, true]], prenom: () => m.prenom, numero: m.telephone })),
      h('div', { class: 'liste' }, etat.user && rangee({ href: '#/espace', nom: 'suivi', titre: 'Voir mon suivi' }), rangee({ href: '#/recommander', nom: 'plus', titre: 'Présenter quelqu\'un d\'autre' }),
        etat.user && rangee({ href: '#/inviter', nom: 'inviter', titre: 'Inviter quelqu\'un', detail: majuscules(gainInvitation()) }))));
  }

  /* Installation sur l'écran d'accueil : bouton sur Android, mode d'emploi sur iPhone. */
  let invite = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; });
  function blocInstallation() {
    if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) return null;
    const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!invite && !iphone) return null;
    return h('section', { class: 'page bloc serre' }, iphone
      ? h('p', { class: 'petit doux' }, 'Pour garder WinWin sur votre écran d\'accueil : dans Safari, le bouton Partager, puis « Sur l\'écran d\'accueil ».')
      : h('div', { class: 'liste' }, rangee({ nom: 'plus', titre: 'Installer l\'application', onclick: () => { if (invite) invite.prompt(); invite = null; } })));
  }

  /* ------------------------------------------------------------ Inviter */

  function inviter() {
    const prenom = champ('Son prénom', { id: 'iprenom', autocomplete: 'off' });
    const lettre = messagePret({ choix: invitations(), prenom: () => prenom.entree.value });
    prenom.entree.addEventListener('input', lettre.ecrire);
    const cercle = h('div');
    const dessinerCercle = (r) => cercle.replaceChildren(...(r.filleuls.length ? [h('h3', { class: 'page' }, 'Votre cercle'),
      facade(r.filleuls.map((f) => ({ dessin: fenetre({ ouverture: f.recos ? 1 : 0.35, initiale: majuscule(f.prenom), fleurs: f.recos ? 5 : 0 }), nom: f.prenom, detail: f.recos ? `${f.recos} présenté${f.recos > 1 ? 's' : ''}` : 'Pas encore lancé' })),
        { classe: 'claire', nomLibre: 'Et ensuite ?', libre: 'Inviter', vers: '#/inviter' })] : []));
    afficher('/inviter',
      h('section', { class: 'page tete-suivi pile' }, h('h2', { class: 'grand' }, 'À qui en parler ?'),
        !estConsultant() && h('p', { class: 'doux' }, `${majuscules(gainInvitation())} pour vous, par affaire conclue.`)),
      h('section', { class: 'page bloc serre colonne-lettre' }, h('div', { class: 'pile' }, prenom, lettre)),
      h('section', { class: 'cercle' }, cercle),
      h('section', { class: 'page bloc serre' }, h('div', { class: 'liste' }, rangee({ href: '#/recommander', nom: 'plus', titre: 'Présenter quelqu\'un' }))));
    if (etat.espace) dessinerCercle(etat.espace);
    api('espace').then((r) => { if (r.ok) { etat.espace = r; dessinerCercle(r); } else if (r.statut === 401) sessionPerdue(); });
  }

  function conditions() {
    const part = Math.round(etat.config.part * 100);
    const articles = [
      ['Le principe', `Vous présentez ponctuellement à Trudaines Immobilier une personne qui a un projet de vente, d'achat ou de gestion locative. Si elle confie son projet à l'agence et que l'opération se conclut, ${part} % des honoraires hors taxes encaissés par l'agence vous reviennent. En gestion locative, la commission porte sur les honoraires de la première année.`],
      ['Votre rôle', 'Vous mettez en relation, rien de plus : ni visite, ni négociation, ni conseil. La recommandation reste occasionnelle. Si elle devient habituelle, parlons-en : un statut adapté existe.'],
      ['L\'accord de votre contact', 'Vous ne transmettez les coordonnées d\'une personne qu\'avec son accord. Elles servent uniquement à la rappeler au sujet de son projet et ne sont jamais cédées.'],
      ['Le versement', 'La commission est due après la signature de l\'acte chez le notaire et l\'encaissement des honoraires par l\'agence. Un accord écrit la fixe avant la mise en relation. Les montants affichés avant la signature sont des estimations.'],
      ['Votre cercle', `Les personnes inscrites avec votre lien entrent dans votre cercle. Pour chaque affaire conclue grâce à leurs recommandations, vous recevez une commission d'invitation, ${gainInvitation()} : un dixième de la commission de la personne invitée, dans ces deux limites. Sa propre commission n'est pas réduite. Les consultants de l'agence n'en reçoivent pas.`],
      ['Fiscalité', 'La commission est un revenu que vous déclarez selon votre situation. Les professionnels soumis à une règle déontologique (notaires, courtiers, syndics) vérifient qu\'elle leur permet de la percevoir.'],
      ['Vos données', 'Trudaines Immobilier (MIGA SASU, 2 rue Livingstone, 75018 Paris) traite vos données pour gérer le programme. Vous pouvez y accéder, les corriger ou les faire supprimer en écrivant à samy.santamarina@trudaines.com.'],
    ];
    afficher('/conditions', h('div', { class: 'page etroit bloc pile-l' }, h('h2', null, 'Conditions du programme WinWin'),
      articles.map(([titre, texte]) => h('div', { class: 'pile' }, h('h3', null, titre), h('p', { class: 'petit' }, texte))),
      h('div', null, h('a', { class: 'btn clair', href: etat.user ? '#/espace' : '#/' }, 'Retour'))));
  }

  /* ------------------------------------------------------------ Back-office */

  const admin = { donnees: null };
  /* Ces étapes engagent un versement : Samy seul les valide. */
  const RESERVES = ['acte_signe', 'honoraires_percus', 'prescripteur_paye'];

  async function chargerAdmin() {
    const r = await api('admin/tableau');
    if (!r.ok) { if (r.statut === 401) sessionPerdue(); else afficher('/admin', h('div', { class: 'page section' }, h('p', { class: 'erreur' }, r.message))); return null; }
    admin.donnees = r;
    return r;
  }

  const personne = (id) => admin.donnees.users.find((u) => u.id === id) || { prenom: 'Apporteur', nom: '', email: '', telephone: '' };
  const heuresDepuis = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
  const telLien = (numero) => (numero ? h('a', { href: `tel:${numero.replace(/[^\d+]/g, '')}` }, numero) : '');

  function onglets(courant) {
    const d = admin.donnees;
    const echecs = d.emails.filter((e) => e.etat !== 'envoyé').length;
    return h('nav', { class: 'onglets', 'aria-label': 'Back-office' },
      [['/admin', `Dossiers (${d.recos.length})`], ['/admin/reseau', 'Mon réseau'], ['/admin/prescripteurs', `Apporteurs (${d.users.filter((u) => !u.admin && u.role !== 'consultant').length})`], !estConsultant() && ['/admin/emails', `Alertes${echecs ? ` (${echecs} à voir)` : ''}`]].filter(Boolean)
        .map(([route, texte]) => h('a', { href: `#${route}`, 'aria-current': courant === route ? 'page' : null }, texte)));
  }

  async function changerStatut(id, statut, bouton) {
    if (bouton) bouton.disabled = true;
    const r = await api(`admin/recos/${id}`, { statut });
    if (!r.ok) { toast(r.message); if (bouton) bouton.disabled = false; return; }
    toast(`Étape enregistrée : ${libelleStatut(statut).toLowerCase()}. L'apporteur est prévenu.`);
    adminDossiers();
  }

  async function adminDossiers() {
    const d = await chargerAdmin();
    if (!d) return;
    const actives = d.recos.filter((r) => !['perdu', 'prescripteur_paye'].includes(r.statut));
    const aAppeler = d.recos.filter((r) => r.statut === 'nouveau');
    const mandats = d.recos.filter((r) => rang(r.statut) >= rang('mandat_signe')).length;
    const aVerser = d.recos.filter((r) => ['acte_signe', 'honoraires_percus'].includes(r.statut)).reduce((s, r) => s + (r.prime || 0) + (r.prime_parrain || 0), 0);
    const honoraires = actives.filter((r) => rang(r.statut) >= rang('mandat_signe')).reduce((s, r) => s + (r.honoraires_ht || 0), 0);
    const kpi = (libelle, valeur, detail) => h('div', null, h('p', { class: 'sur' }, libelle), h('p', { class: 'chiffre' }, valeur), h('p', { class: 'mini doux' }, detail));

    const urgence = aAppeler.length
      ? h('section', { class: 'cadre accent pile' }, h('h3', null, `À appeler (${aAppeler.length})`),
        aAppeler.map((r) => {
          const p = personne(r.user_id), heures = heuresDepuis(r.cree_le);
          return h('div', { class: 'dossier' }, h('div', { class: 'tete' },
            h('div', null, h('p', null, h('strong', null, `${r.contact_prenom} ${r.contact_nom}`.trim()), ' · ', telLien(r.contact_telephone)),
              h('p', { class: 'mini doux' }, `${etat.config.types[r.type]}${r.lieu ? ` · ${r.lieu}` : ''} · de la part de ${p.prenom} ${p.nom}`),
              r.commentaire && h('p', { class: 'petit' }, r.commentaire)),
            h('div', { class: 'rang' }, h('span', { class: `pastille ${heures >= 24 ? 'alerte' : 'or'}` }, heures < 1 ? 'À l\'instant' : heures < 48 ? `Depuis ${heures} h` : `Depuis ${Math.floor(heures / 24)} j`),
              h('button', { class: 'btn fin', type: 'button', onclick: (e) => changerStatut(r.id, 'contacte', e.currentTarget) }, 'Contact pris'),
              h('a', { class: 'btn fin clair', href: `#/admin/reco/${r.id}` }, 'Ouvrir'))));
        }))
      : h('p', { class: 'succes' }, 'Aucune recommandation en attente d\'appel.');

    const colonnes = ETAPES().concat([['perdu', 'Sans suite']]).map(([statut, libelle]) => {
      const cartes = d.recos.filter((r) => r.statut === statut);
      return h('div', { class: 'colonne' }, h('h3', null, h('span', null, libelle), h('span', null, String(cartes.length))),
        cartes.map((r) => h('button', { class: `carte${statut === 'nouveau' && heuresDepuis(r.cree_le) >= 24 ? ' retard' : ''}`, type: 'button', onclick: () => aller(`/admin/reco/${r.id}`) },
          h('strong', null, `${r.contact_prenom} ${r.contact_nom}`.trim()), h('br'),
          h('span', { class: 'mini doux' }, `${etat.config.types[r.type]} · ${personne(r.user_id).prenom} ${personne(r.user_id).nom}`), h('br'),
          h('span', { class: 'mini' }, r.prime ? `Commission ${euros(r.prime)}` : 'Commission à préciser'))));
    });

    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('div', { class: 'tete pile' }, h('p', { class: 'sur' }, 'Back-office'), h('h2', null, 'Recommandations')),
      onglets('/admin'),
      urgence,
      !estConsultant() && h('div', { class: 'kpis' },
        kpi('À appeler', String(aAppeler.length), aAppeler.some((r) => heuresDepuis(r.cree_le) >= 24) ? 'Dont en retard de plus de 24 h' : 'Dans les 24 heures'),
        kpi('En cours', String(actives.length), `${d.recos.length} reçues au total`),
        kpi('Transformation', d.recos.length ? `${Math.round((mandats / d.recos.length) * 100)} %` : '0 %', `${mandats} mandat${mandats > 1 ? 's' : ''} signé${mandats > 1 ? 's' : ''}`),
        kpi('Honoraires HT attendus', euros(honoraires), 'Dossiers sous mandat'),
        kpi('Commissions à verser', euros(aVerser), 'Actes signés, non réglés')),
      h('section', { class: 'pile' }, h('div', { class: 'tete rang', style: null }, h('h3', null, 'Tous les dossiers, par étape'), h('button', { class: 'lien petit', type: 'button', onclick: exporter }, 'Exporter en CSV')),
        h('div', { class: 'pipeline' }, colonnes))));
  }

  function exporter() {
    const d = admin.donnees;
    const cellule = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lignes = [['Reçue le', 'Projet', 'Contact', 'Téléphone', 'Lieu', 'Statut', 'Apporteur', 'Email apporteur', 'Prix', 'Honoraires HT', 'Commission', 'Commission invitation', 'Payée le']]
      .concat(d.recos.map((r) => { const p = personne(r.user_id); return [r.cree_le.slice(0, 10), etat.config.types[r.type], `${r.contact_prenom} ${r.contact_nom}`.trim(), r.contact_telephone, r.lieu, libelleStatut(r.statut), `${p.prenom} ${p.nom}`, p.email, r.prix || r.valeur || '', r.honoraires_ht || '', r.prime || '', r.prime_parrain || '', (r.paye_le || '').slice(0, 10)]; }));
    const fichier = new Blob([`﻿${lignes.map((l) => l.map(cellule).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const lien = h('a', { href: URL.createObjectURL(fichier), download: `winwin-recommandations-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(lien); lien.click(); lien.remove();
  }

  const versChampLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

  async function adminReco(id) {
    const d = admin.donnees || await chargerAdmin();
    if (!d) return;
    const r = d.recos.find((x) => x.id === id);
    if (!r) return aller('/admin');
    const p = personne(r.user_id);
    const parrain = p.parrain_id ? personne(p.parrain_id) : null;
    const statut = h('select', { id: 'statut' }, etat.config.statuts.filter(([v]) => !estConsultant() || !RESERVES.includes(v) || v === r.statut).map(([v, l]) => h('option', { value: v, selected: v === r.statut }, l)));
    const rdv = champ('Date du rendez-vous', { id: 'rdv', type: 'datetime-local', value: versChampLocal(r.date_rdv) }, true);
    const prix = champ(r.type === 'gestion' ? 'Loyer mensuel' : 'Prix de vente réel', { id: 'prix', inputmode: 'numeric', value: r.type === 'gestion' ? (r.loyer || '') : (r.prix || '') }, true);
    const valeur = champ('Valeur estimée', { id: 'valeur', inputmode: 'numeric', value: r.valeur || '' }, true);
    const taux = champ('Taux d\'honoraires TTC du mandat, en %', { id: 'taux', inputmode: 'decimal', value: r.taux || '', placeholder: 'Vide : barème publié' }, true);
    const message = champ('Message à l\'apporteur', { id: 'message', rows: '3', placeholder: 'Un mot sur l\'avancement, envoyé par email avec le changement d\'étape.' }, true);
    const notes = champ('Notes internes, jamais montrées', { id: 'notes', rows: '4', value: r.notes || '' }, true);
    const prevenir = h('input', { type: 'checkbox', id: 'prevenir', checked: true });
    const erreur = h('p', { class: 'erreur', hidden: true, role: 'alert' });
    const enregistrer = h('button', { class: 'btn plein', type: 'submit' }, 'Enregistrer');
    const apres = ETAPES()[rang(r.statut) + 1];
    const suivante = apres && !(estConsultant() && RESERVES.includes(apres[0])) ? apres : null;
    const formulaire = h('form', { class: 'pile-l', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      erreur.hidden = true; enregistrer.disabled = true;
      const corps = { statut: statut.value, date_rdv: rdv.entree.value ? new Date(rdv.entree.value).toISOString() : null, valeur: valeur.entree.value, taux: taux.entree.value, message: message.entree.value, notes: notes.entree.value, prevenir: prevenir.checked };
      if (estConsultant()) delete corps.taux;
      else if (r.type === 'gestion') corps.loyer = prix.entree.value; else corps.prix = prix.entree.value;
      const rep = await api(`admin/recos/${id}`, corps);
      enregistrer.disabled = false;
      if (!rep.ok) { erreur.textContent = rep.message; erreur.hidden = false; return; }
      toast('Dossier enregistré.');
      await chargerAdmin();
      adminReco(id);
    } },
      suivante && r.statut !== 'perdu' && h('div', { class: 'cadre papier pile' }, h('p', { class: 'sur' }, 'Étape suivante'),
        h('button', { class: 'btn plein', type: 'button', onclick: () => { statut.value = suivante[0]; formulaire.requestSubmit(); } }, `Passer à : ${suivante[1]}`)),
      h('div', null, h('div', { class: 'champ' }, h('label', { for: 'statut' }, 'Étape'), statut), rdv, h('div', { class: 'deux champ' }, !estConsultant() && prix, valeur), !estConsultant() && taux, message),
      h('label', { class: 'case', for: 'prevenir' }, prevenir, h('span', null, 'Prévenir l\'apporteur par email')),
      notes, erreur, enregistrer);

    const ligne = (terme, valeurAffichee) => (valeurAffichee ? [h('dt', null, terme), h('dd', null, valeurAffichee)] : []);
    const historique = d.etapes.filter((e) => e.reco_id === id);
    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('p', { class: 'petit' }, h('a', { href: '#/admin' }, 'Retour aux dossiers')),
      h('div', { class: 'tete pile' }, h('p', { class: 'sur' }, `${etat.config.types[r.type]} · reçue le ${jour(r.cree_le)}`), h('h2', null, `${r.contact_prenom} ${r.contact_nom}`.trim()),
        h('p', null, h('span', { class: `pastille ${r.statut === 'perdu' ? '' : 'or'}` }, libelleStatut(r.statut)))),
      h('div', { class: 'fiche' },
        h('div', { class: 'pile-l' },
          h('div', { class: 'cadre pile' }, h('p', { class: 'sur' }, 'Le contact'),
            h('dl', { class: 'lignes' }, ligne('Téléphone', telLien(r.contact_telephone)), ligne('Email', r.contact_email && h('a', { href: `mailto:${r.contact_email}` }, r.contact_email)), ligne('Lieu', r.lieu),
              ligne('Valeur estimée', r.valeur ? euros(r.valeur) : ''), ligne('Loyer', r.loyer ? euros(r.loyer) : ''), ligne('À savoir', r.commentaire))),
          h('div', { class: 'cadre pile' }, h('p', { class: 'sur' }, 'L\'apporteur'),
            h('dl', { class: 'lignes' }, ligne('Nom', `${p.prenom} ${p.nom}`), ligne('Activité', p.metier), ligne('Téléphone', telLien(p.telephone)), ligne('Email', p.email && h('a', { href: `mailto:${p.email}` }, p.email)), ligne('Invité par', parrain && `${parrain.prenom} ${parrain.nom}`))),
          h('div', { class: 'cadre accent pile' }, h('p', { class: 'sur' }, 'Les montants'),
            h('dl', { class: 'lignes' }, ligne('Honoraires HT', euros(r.honoraires_ht)), ligne(`Commission de l'apporteur, ${Math.round(etat.config.part * 100)} %`, euros(r.prime)),
              parrain ? ligne('Commission d\'invitation', euros(r.prime_parrain)) : [], ligne('Payée le', jour(r.paye_le))),
            h('p', { class: 'mini doux' }, r.prix ? 'Calculés sur le prix réel.' : 'Estimation sur la valeur déclarée.')),
          h('div', { class: 'pile' }, h('p', { class: 'sur' }, 'Historique'), historique.map((e) => h('p', { class: 'petit' }, `${jour(e.cree_le)} · ${libelleStatut(e.statut)}`)))),
        formulaire)));
  }

  async function adminPrescripteurs() {
    const d = await chargerAdmin();
    if (!d) return;
    const message = (u) => `Bonjour ${u.prenom}, c'est ${etat.user.prenom}, de Trudaines. Si quelqu'un autour de vous pense à vendre ou à acheter à Paris, pourriez-vous me le présenter ? ${ADRESSE}`;
    const nommer = async (u, actif) => { const r = await api('admin/consultant', { id: u.id, actif }); toast(r.ok ? (actif ? `${u.prenom} rejoint les consultants.` : `${u.prenom} redevient apporteur.`) : r.message); if (r.ok) adminPrescripteurs(); };
    const inscrits = d.users.filter((u) => !u.admin);
    const lignes = inscrits.map((u) => {
      const recos = d.recos.filter((r) => r.user_id === u.id);
      const filleuls = d.users.filter((x) => x.parrain_id === u.id).length;
      const mobile = (u.telephone || '').replace(/[^\d+]/g, '').replace(/^0/, '33').replace(/^\+/, '');
      return h('tr', null,
        h('td', null, h('strong', null, `${u.prenom} ${u.nom}`), h('br'), h('span', { class: 'mini doux' }, u.role === 'consultant' ? 'Consultant Trudaines' : u.metier || '')),
        h('td', null, telLien(u.telephone), h('br'), h('a', { class: 'mini', href: `mailto:${u.email}` }, u.email)),
        h('td', null, jour(u.cree_le), h('br'), h('span', { class: 'mini doux' }, u.vu_le ? `Vu le ${jour(u.vu_le)}` : 'Jamais reconnecté')),
        h('td', null, recos.length ? String(recos.length) : h('span', { class: 'pastille' }, 'Aucune')),
        h('td', null, String(filleuls), u.parrain_id ? h('span', { class: 'mini doux' }, ` · invité par ${personne(u.parrain_id).prenom}`) : ''),
        h('td', null, h('div', { class: 'rang' },
          mobile && h('a', { class: 'btn fin clair', href: `https://wa.me/${mobile}?text=${encodeURIComponent(message(u))}`, target: '_blank', rel: 'noopener' }, 'WhatsApp'),
          h('a', { class: 'btn fin clair', href: `mailto:${u.email}?subject=${encodeURIComponent('Votre espace Trudaines WinWin')}&body=${encodeURIComponent(message(u))}` }, 'Email'),
          !estConsultant() && h('button', { class: 'btn fin clair', type: 'button', onclick: () => nommer(u, u.role !== 'consultant') }, u.role === 'consultant' ? 'Retirer consultant' : 'Nommer consultant'))));
    });
    const dormants = inscrits.filter((u) => !d.recos.some((r) => r.user_id === u.id)).length;
    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('div', { class: 'tete pile' }, h('p', { class: 'sur' }, 'Back-office'), h('h2', null, 'Apporteurs')),
      onglets('/admin/prescripteurs'),
      h('p', { class: 'petit doux' }, `${dormants} sans recommandation`),
      lignes.length ? h('div', { class: 'defile' }, h('table', { class: 'table' },
        h('thead', null, h('tr', null, ['Apporteur', 'Contact', 'Inscrit le', 'Recos', 'Cercle', 'Relancer'].map((t) => h('th', null, t)))), h('tbody', null, lignes)))
        : h('p', { class: 'cadre papier' }, 'Aucun inscrit pour l\'instant.')));
  }

  /* Écrire à son réseau, une personne à la fois. */
  async function adminReseau() {
    const d = admin.donnees || await chargerAdmin();
    if (!d) return;
    const prenom = champ('Son prénom', { id: 'rprenom', autocomplete: 'off' });
    const lettre = messagePret({ choix: reseau(), prenom: () => prenom.entree.value });
    prenom.entree.addEventListener('input', lettre.ecrire);
    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('h2', null, 'À qui écrire aujourd\'hui ?'),
      onglets('/admin/reseau'),
      h('div', { class: 'colonne-lettre pile' }, prenom, lettre)));
  }

  async function adminEmails() {
    const d = await chargerAdmin();
    if (!d) return;
    const resultat = h('p', { class: 'succes', hidden: true });
    const essai = h('button', { class: 'btn', type: 'button', onclick: async () => {
      essai.disabled = true;
      const r = await api('admin/essai', {});
      essai.disabled = false;
      resultat.hidden = false;
      resultat.textContent = r.ok ? `Email : ${r.email ? 'accepté par Brevo' : 'refusé, voir le journal'}. SMS : ${r.sms ? 'accepté par Brevo' : 'refusé'}. Vérifiez votre boîte et votre téléphone.` : r.message;
      const maj = await chargerAdmin();
      if (maj) journal.replaceChildren(...lignesJournal(maj.emails));
    } }, 'Tester les alertes maintenant');
    const lignesJournal = (emails) => emails.map((e) => h('tr', null, h('td', null, new Date(e.cree_le).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })),
      h('td', null, e.genre), h('td', null, e.destinataire), h('td', null, e.sujet), h('td', null, h('span', { class: `pastille ${e.etat === 'envoyé' ? 'encre' : 'alerte'}` }, e.etat), e.etat !== 'envoyé' && e.detail ? h('span', { class: 'mini doux' }, ` ${e.detail}`) : '')));
    const journal = h('tbody', null, lignesJournal(d.emails));
    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('div', { class: 'tete pile' }, h('p', { class: 'sur' }, 'Back-office'), h('h2', null, 'Alertes et emails')),
      onglets('/admin/emails'),
      h('div', { class: 'cadre pile' }, h('p', null, 'Chaque nouvelle recommandation vous envoie un email et un SMS. Chaque changement d\'étape prévient l\'apporteur.'), h('div', null, essai), resultat),
      h('div', { class: 'defile' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, ['Date', 'Type', 'Destinataire', 'Objet', 'État'].map((t) => h('th', null, t)))), journal))));
  }

  /* ------------------------------------------------------------ Aiguillage */

  async function charger() {
    const r = await api('moi');
    if (r.config) etat.config = r.config;
    etat.user = r.user || null;
    etat.conseiller = r.conseiller || null;
    const code = memoire('ww_parrain');
    if (code && (!etat.user || etat.invitation)) {
      const p = await api(`parrain?code=${encodeURIComponent(code)}`);
      etat.parrain = p.prenom || null;
      if (!etat.user && p.conseiller) etat.conseiller = p.conseiller;
    }
    return r;
  }

  function rendre() {
    const route = lireRoute();
    if (route !== '/') etat.invitation = false;
    const prive = (vue) => (etat.user ? vue() : aller('/connexion'));
    const agence = (vue) => (estAgence() ? vue() : aller(etat.user ? '/espace' : '/connexion'));
    let m;
    if ((m = /^\/jeton\/([a-f0-9]{64})$/.exec(route))) return jeton(m[1]);
    if (route === '/') return accueil();
    if (route === '/inscription') return inscription();
    if (route === '/connexion') return connexion();
    if (route === '/conditions') return conditions();
    if (route === '/espace') return prive(espace);
    if ((m = /^\/recommander(?:\/([234]))?$/.exec(route))) return recommander(Number(m[1] || 1));
    if (route === '/merci') return merci();
    if (route === '/compte') return prive(compte);
    if ((m = /^\/reco\/([a-zA-Z0-9-]+)$/.exec(route))) return prive(() => detailReco(m[1]));
    if (route === '/inviter') return prive(inviter);
    if (route === '/admin') return agence(adminDossiers);
    if (route === '/admin/reseau') return agence(adminReseau);
    if (route === '/admin/prescripteurs') return agence(adminPrescripteurs);
    if (route === '/admin/emails') return agence(estConsultant() ? adminDossiers : adminEmails);
    if ((m = /^\/admin\/reco\/([a-zA-Z0-9-]+)$/.exec(route))) return agence(() => adminReco(m[1]));
    return aller('/');
  }

  (async () => {
    const code = new URLSearchParams(location.search).get('p');
    if (code && /^[A-Za-z0-9]{4,12}$/.test(code)) {
      memoire('ww_parrain', code.toUpperCase());
      etat.invitation = true;
    }
    /* Invitation au nom de la personne : /pour/Claire. */
    const pour = /^\/pour\/([^/]+)$/.exec(location.pathname);
    if (pour) {
      try { const nom = decodeURIComponent(pour[1]); if (PRENOM.test(nom)) { etat.pour = majuscules(nom); etat.invitation = true; } } catch { /* Adresse abîmée : l'accueil simple. */ }
    }
    const r = await charger();
    if (!etat.config) {
      racine.replaceChildren(h('p', { class: 'chargement' }, r.message || 'Application momentanément indisponible. Appelez-nous au 06 20 46 59 12.'));
      return;
    }
    window.addEventListener('hashchange', rendre);
    rendre();
  })();
})();

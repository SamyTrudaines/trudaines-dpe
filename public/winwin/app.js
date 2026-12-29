/* Trudaines WinWin : application des apporteurs. Aucun contenu n'est injecté en HTML : tout passe par des noeuds texte. */
(() => {
  'use strict';

  const RACINE = location.pathname.startsWith('/winwin') ? '/winwin/' : '/';
  const ADRESSE = location.origin + RACINE;
  const racine = document.getElementById('app');
  const etat = { user: null, config: null, invitation: false, espace: null, flux: null, merci: null };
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

  const euros = (n) => (n == null ? 'À préciser' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n));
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
  const gainInvitation = () => `entre ${euros(etat.config.invitation.minimum)} et ${euros(etat.config.invitation.maximum)}`;
  const gainRecommandation = () => `le plus souvent entre ${euros(etat.config.reperes.bas)} et ${euros(etat.config.reperes.courant)}`;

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
    poser(calme ? ouverture : 0);
    if (!calme && ouverture) {
      let depart = 0;
      const tourner = (maintenantMs) => {
        depart = depart || maintenantMs;
        const p = Math.min(1, (maintenantMs - depart) / 1100);
        poser(ouverture * (1 - (1 - p) ** 3));
        if (p < 1) requestAnimationFrame(tourner);
      };
      requestAnimationFrame(tourner);
    }
    return dessin;
  }

  /* L'avancement d'une affaire, traduit en volets, en fleurs et en lumière. */
  function fenetreReco(reco) {
    const avance = Math.max(0, rang(reco.statut)) / (ETAPES().length - 1);
    return fenetre({ ouverture: reco.statut === 'perdu' ? 0 : Math.min(1, 0.3 + avance * 1.6), initiale: majuscule(reco.contact_prenom), fleurs: rang(reco.statut) >= rang('mandat_signe') ? 5 : 0, lumiere: reco.statut === 'prescripteur_paye' });
  }

  /* Les fenêtres habitées, puis des volets clos jusqu'à finir l'étage. Le premier volet clos invite à présenter quelqu'un. */
  function facade(habitees, { classe = '', libre, nomLibre, vers }) {
    const total = Math.max(6, Math.ceil((habitees.length + 1) / 6) * 6);
    const cases = habitees.map(({ dessin, nom, detail, href }) => h('li', null, h(href ? 'a' : 'div', { href }, dessin, h('strong', null, nom), h('span', null, detail))));
    cases.push(h('li', { class: 'libre' }, h('a', { href: vers }, fenetre({}), h('strong', null, nomLibre), h('span', null, libre))));
    while (cases.length < total) cases.push(h('li', { class: 'close', 'aria-hidden': 'true' }, h('div', null, fenetre({}))));
    return h('ul', { class: `facade ${classe}` }, cases);
  }

  /* ------------------------------------------------------------ Messages prêts à envoyer */

  const international = (numero) => (numero || '').replace(/[^\d+]/g, '').replace(/^00/, '').replace(/^\+/, '').replace(/^0/, '33');
  const bonjourA = (prenom) => `Bonjour${prenom && prenom.trim() ? ` ${prenom.trim()}` : ''}`;

  /**
   * Un message écrit d'avance, que la personne relit, corrige et envoie elle-même.
   * `choix` : [libellé, texte(tu, prénom), tutoiement par défaut]. `tu('ton', 'votre')` rend le bon mot.
   */
  function messagePret({ choix, prenom = () => '', numero, question }) {
    let actif = 0, tutoie = choix[0][2];
    const zone = h('textarea', { rows: '7', 'aria-label': 'Votre message', class: 'lettre' });
    const whatsapp = h('a', { class: 'btn plein', target: '_blank', rel: 'noopener' }, 'Envoyer par WhatsApp');
    const sms = h('a', { class: 'btn clair' }, 'SMS'), email = h('a', { class: 'btn clair' }, 'Email');
    const copier = h('button', { class: 'btn clair', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(zone.value); toast('Message copié.'); } catch { zone.select(); } } }, 'Copier');
    const lier = () => {
      const corps = encodeURIComponent(zone.value), n = international(numero);
      whatsapp.href = `https://wa.me/${n}?text=${corps}`;
      sms.href = `sms:${n ? `+${n}` : ''}?&body=${corps}`;
      email.href = `mailto:?subject=${encodeURIComponent('Samy, de l\'agence Trudaines')}&body=${corps}`;
      zone.style.height = 'auto';
      if (zone.scrollHeight) zone.style.height = `${zone.scrollHeight + 2}px`;
    };
    const pastille = (texte, presse, onclick) => h('button', { type: 'button', 'aria-pressed': String(presse), onclick }, texte);
    const relations = h('div', { class: 'idees', role: 'group', 'aria-label': question || 'Votre lien avec cette personne' });
    const ton = h('div', { class: 'ton', role: 'group', 'aria-label': 'Tutoyer ou vouvoyer' });
    const ecrire = () => {
      zone.value = choix[actif][1]((familier, poli) => (tutoie ? familier : poli), prenom());
      if (choix.length > 1) relations.replaceChildren(...choix.map(([nom, , familier], i) => pastille(nom, i === actif, () => { actif = i; tutoie = familier; ecrire(); })));
      ton.replaceChildren(pastille('Tu', tutoie, () => { tutoie = true; ecrire(); }), pastille('Vous', !tutoie, () => { tutoie = false; ecrire(); }));
      lier();
    };
    zone.addEventListener('input', (e) => { e.stopPropagation(); lier(); });
    const bloc = h('div', { class: 'message' }, choix.length > 1 && relations, h('div', { class: 'message-corps' }, ton, zone), whatsapp, h('div', { class: 'partage' }, sms, !numero && email, copier));
    bloc.ecrire = ecrire;
    ecrire();
    requestAnimationFrame(lier);
    return bloc;
  }

  const PROJETS = { vente: (tu) => tu('ton projet de vente', 'votre projet de vente'), achat: (tu) => tu('ta recherche d\'appartement', 'votre recherche d\'appartement'), gestion: (tu) => tu('la location de ton bien', 'la location de votre bien') };

  /* Demander l'accord de la personne avant de donner son numéro. */
  const demanderAccord = (type) => (tu, prenom) => `${bonjourA(prenom)}, j'ai repensé à ${PROJETS[type](tu)}. J'aimerais ${tu('te', 'vous')} présenter Samy, de l'agence Trudaines, qui s'en occuperait personnellement. ${tu('Es-tu', 'Êtes-vous')} d'accord pour que je lui donne ${tu('ton', 'votre')} numéro ? Il ${tu('t\'appelle', 'vous appelle')} une fois, sans engagement. En toute transparence, l'agence me remercie si cela se fait.`;

  /* Annoncer l'appel : on décroche plus volontiers à un numéro que l'on attend. */
  const annoncerAppel = (tu, prenom) => `${bonjourA(prenom)}, c'est fait : Samy, de l'agence Trudaines, ${tu('t\'appelle', 'vous appelle')} de ma part sous 24 heures ouvrées. Son numéro est le ${TELEPHONE}, pour que ${tu('tu le reconnaisses', 'vous le reconnaissiez')}. ${tu('Tu me diras', 'Vous me direz')} comment cela s'est passé ?`;

  /* Ce qu'un apporteur écrit à la personne qu'il invite, selon ce qui les lie. */
  function invitations(lien) {
    const fin = (tu) => ` L'agence ${tu('te', 'vous')} remercie par une prime quand l'affaire se signe, ${gainRecommandation()}. En toute transparence, je reçois aussi quelque chose si cela aboutit. C'est ici : ${lien}`;
    return [
      ['Un ami', (tu) => `Bonjour, si quelqu'un autour de ${tu('toi', 'vous')} pense à vendre ou à acheter à Paris, ${tu('tu peux', 'vous pouvez')} le présenter à Samy, de l'agence Trudaines. Il s'en occupe lui-même et ${tu('te', 'vous')} tient au courant.${fin(tu)}`, true],
      ['Un voisin, un gardien', (tu) => `Bonjour, ${tu('tu connais', 'vous connaissez')} du monde dans le quartier. Si quelqu'un ${tu('te', 'vous')} parle de vendre ou de chercher un appartement, ${tu('tu peux', 'vous pouvez')} le présenter à Samy, de l'agence Trudaines, avec son accord.${fin(tu)}`, false],
      ['Un client', (tu) => `Bonjour, dans ${tu('ton', 'votre')} entourage, quelqu'un pense peut-être à vendre ou à acheter à Paris. ${tu('Tu peux', 'Vous pouvez')} le confier à Samy, de l'agence Trudaines, qui le suivra personnellement.${fin(tu)}`, false],
      ['Un collègue', (tu) => `Bonjour, quand on ${tu('te', 'vous')} parle d'un appartement à vendre ou à trouver, ${tu('tu peux', 'vous pouvez')} faire le lien avec Samy, de l'agence Trudaines. Un prénom et un numéro suffisent, il fait le reste.${fin(tu)}`, true],
    ];
  }

  /* Ce que Samy écrit à son propre réseau. */
  const RESEAU = [
    ['Ancien client', (tu, p) => `${bonjourA(p)}, c'est Samy, de Trudaines. J'espère que tout va bien chez ${tu('toi', 'vous')}. Mon agence grandit grâce aux personnes qui me font confiance, et ${tu('tu en fais', 'vous en faites')} partie. Si quelqu'un autour de ${tu('toi', 'vous')} pense à vendre ou à acheter, ${tu('pourrais-tu', 'pourriez-vous')} me le présenter ? Je m'en occuperai comme je l'ai fait pour ${tu('toi', 'vous')}, et l'agence ${tu('te', 'vous')} remercie par une prime à la signature : ${ADRESSE}\nEt si ${tu('tu passes', 'vous passez')} dans le quartier, le café est pour moi.\nSamy`, false],
    ['Ami', (tu, p) => `${bonjourA(p)}, c'est Samy. Comment ${tu('vas-tu', 'allez-vous')} ? De mon côté, je fais grandir l'agence, et tout part des gens qui parlent de moi. Si ${tu('tu entends', 'vous entendez')} quelqu'un dire qu'il vend ou qu'il cherche à Paris, ${tu('peux-tu', 'pouvez-vous')} me le présenter ? C'est rapide, et l'agence ${tu('te', 'vous')} remercie par une prime si cela se signe : ${ADRESSE}\nOn se voit bientôt autour d'un café ?\nSamy`, true],
    ['Gardien, commerçant', (tu, p) => `${bonjourA(p)}, c'est Samy, de l'agence Trudaines. ${tu('Tu es', 'Vous êtes')} souvent la première personne à savoir que quelqu'un pense à partir. Si cela arrive, ${tu('pourrais-tu', 'pourriez-vous')} me le présenter, avec son accord ? Je prendrai soin de cette personne, et l'agence ${tu('te', 'vous')} remercie par une prime à la signature : ${ADRESSE}\nJe passe ${tu('te', 'vous')} saluer très vite.\nSamy`, false],
    ['Courtier, partenaire', (tu, p) => `${bonjourA(p)}, c'est Samy, de Trudaines. Quand l'un de ${tu('tes', 'vos')} clients doit vendre avant d'acheter, je peux m'en charger, et ${tu('tu suis', 'vous suivez')} chaque étape de ${tu('ton', 'votre')} côté : ${ADRESSE}\nJ'aimerais aussi pouvoir ${tu('te', 'vous')} présenter mes acquéreurs. Dix minutes au téléphone cette semaine, cela ${tu('t\'irait', 'vous irait')} ?\nSamy`, false],
  ];

  /* ------------------------------------------------------------ Gabarit */

  const TELEPHONE = '06 20 46 59 12', TELEPHONE_LIEN = 'tel:+33620465912';
  const majuscule = (nom) => (nom || '?').trim().charAt(0).toUpperCase();

  function entete(courant) {
    const u = etat.user;
    const lien = (route, texte) => h('a', { href: `#${route}`, 'aria-current': courant === route ? 'page' : null }, texte);
    return h('header', { class: 'entete' }, h('div', { class: 'page' },
      h('a', { class: 'marque', href: u ? '#/espace' : '#/' }, 'TRUD', h('span', null, 'AI'), 'NES', h('small', null, 'WINWIN')),
      u ? h('div', { class: 'nav' },
        h('nav', { class: 'nav large', 'aria-label': 'Navigation' }, lien('/espace', 'Mon suivi'), lien('/recommander', 'Présenter'), lien('/inviter', 'Inviter'), u.role === 'admin' && lien('/admin', 'Back-office')),
        h('a', { class: 'avatar', href: '#/compte', 'aria-label': `Mon compte, ${u.prenom}` }, majuscule(u.prenom)))
        : h('nav', { class: 'nav', 'aria-label': 'Navigation' }, lien('/connexion', 'Espace apporteur'))));
  }

  /* Barre du bas, sur téléphone : les trois gestes de l'application, sous le pouce. */
  function barre(courant) {
    if (!etat.user) return null;
    const onglet = (route, nom, texte, classe) => h('a', { href: `#${route}`, class: classe, 'aria-current': courant === route ? 'page' : null }, icone(nom), h('span', null, texte));
    return h('nav', { class: 'barre', 'aria-label': 'Navigation principale' },
      onglet('/espace', 'suivi', 'Mon suivi'), onglet('/recommander', 'plus', 'Présenter', 'geste'), onglet('/inviter', 'inviter', 'Inviter'),
      etat.user.role === 'admin' && onglet('/admin', 'agence', 'Agence'));
  }

  function pied() {
    return h('footer', { class: 'pied' }, h('div', { class: 'page pile' },
      h('p', null, `Trudaines Immobilier, 2 rue Livingstone, 75018 Paris. ${TELEPHONE}. Carte professionnelle CPI 9201 2024 000 000 114.`),
      h('p', null, 'Recommandation occasionnelle, rémunérée après encaissement des honoraires par l\'agence. ',
        h('a', { href: '#/conditions' }, 'Conditions du programme'), ' · ', h('a', { href: 'https://www.trudaines.com' }, 'trudaines.com'))));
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
    return h('section', { class: 'page bloc', 'aria-label': 'Simulateur de prime' },
      h('h2', null, 'Et pour vous ?'),
      h('p', null, 'Votre prime pour un bien vendu ', prix), prime, curseur,
      h('p', { class: 'petit doux' }, 'Versée après la signature chez le notaire. Montant indicatif, au barème du mandat exclusif.'));
  }

  async function accueil() {
    // Un lien d'invitation montre toujours la page d'accueil, même sur un téléphone déjà connecté à un espace.
    if (etat.user && !etat.invitation) return aller('/espace');
    const code = memoire('ww_parrain');
    const invitation = h('p', { class: 'invitation', hidden: true });
    if (code) api(`parrain?code=${encodeURIComponent(code)}`).then((r) => { if (r.prenom) { invitation.textContent = `${r.prenom} vous invite sur Trudaines WinWin.`; invitation.hidden = false; } });
    const part = Math.round(etat.config.part * 100);
    const etapes = [
      ['Vous demandez son accord', 'Le message est déjà écrit, il vous reste à l\'envoyer.'],
      ['Samy l\'appelle sous 24 heures', 'De votre part, et vous suivez chaque étape.'],
      ['L\'affaire se signe, l\'agence vous remercie', `Le plus souvent entre ${euros(etat.config.reperes.bas)} et ${euros(etat.config.reperes.courant)}, jusqu'à ${euros(etat.config.reperes.haut)}.`],
    ];
    afficher('/',
      h('div', { class: 'ouverture' },
        h('figure', { class: 'vue-fenetre' }, h('img', { src: '/winwin/fenetre-abbesses.webp', width: '800', height: '880', alt: 'Une fenêtre ouverte sur une façade rose, aux Abbesses' }),
          h('figcaption', null, 'Derrière une fenêtre, quelqu\'un que vous connaissez.')),
        h('section', { class: 'page ouverture-texte' }, invitation,
          h('h1', null, 'Apport d\'affaires immobilier rémunéré'),
          h('p', { class: 'accroche' }, h('strong', null, `${part} % de nos honoraires pour vous.`), ' Un proche vend, achète ou loue à Paris ou en proche banlieue ? Présentez-le à Samy, il s\'en occupe personnellement.'),
          h('div', { class: 'appel' }, h('a', { class: 'btn plein', href: '#/recommander' }, 'Présenter quelqu\'un'), h('p', { class: 'mini doux centre' }, 'Deux minutes, sans mot de passe')))),
      h('section', { class: 'page bloc' }, h('h2', null, 'À qui pensez-vous ?'),
        h('p', { class: 'doux' }, 'Un projet immobilier commence souvent par un moment de vie.'), moments()),
      simulateur(),
      h('section', { class: 'page bloc' }, h('h2', null, 'Comment ça se passe'),
        h('ol', { class: 'chemin' }, etapes.map(([titre, texte]) => h('li', null, h('strong', null, titre), h('span', null, texte))))),
      h('section', { class: 'page bloc' }, h('h2', null, 'Inviter quelqu\'un à faire pareil'),
        h('p', { class: 'doux' }, `Vous recevez ${gainInvitation()} à chaque affaire conclue grâce à cette personne. Elle garde sa prime entière.`)));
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
        h('label', { class: 'case', for: 'cgu' }, cgu, h('span', null, 'J\'accepte les ', h('a', { href: '#/conditions', target: '_blank' }, 'conditions du programme'), ' et d\'être contacté par Trudaines au sujet de mes recommandations.')),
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
      contenu: [h('div', { class: 'pile' }, h('h2', null, 'Créer mon espace'), h('p', { class: 'doux' }, 'Aucun mot de passe : vous restez connecté sur cet appareil.')), moi.bloc, controle, message],
      surEnvoi: async () => {
        message.hidden = true; envoyer.disabled = true;
        const r = await api('inscription', { ...moi.valeurs(), turnstile: await controle.jeton(message) });
        envoyer.disabled = false;
        if (!r.ok) { controle.neuf(); return message.dire(r.message); }
        if (r.lien) return afficher('/inscription', h('div', { class: 'page etroit bloc pile' }, h('h2', null, 'Un email vous attend'),
          h('p', null, `Un lien de connexion vient de partir vers ${moi.email.entree.value}. Il ouvre votre espace.`)));
        etat.user = r.user;
        toast('Votre espace est ouvert. Bienvenue.');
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
        h('p', { class: 'petit' }, `Rien reçu ? Il est peut-être dans les indésirables. Sinon, Samy répond au ${TELEPHONE}.`)));
    } }, email, controle, message, envoyer);
    afficher('/connexion', h('div', { class: 'page etroit bloc pile-l' },
      h('div', { class: 'pile' }, h('h2', null, 'Espace apporteur'), h('p', { class: 'doux' }, 'Pas de mot de passe à retenir : un lien arrive par email et ouvre votre suivi.')),
      bloc,
      h('div', { class: 'liste' }, rangee({ href: '#/recommander', nom: 'plus', titre: 'Première recommandation', detail: 'Votre espace s\'ouvre en même temps' }),
        rangee({ href: '#/inscription', nom: 'inviter', titre: 'Créer mon espace', detail: 'Sans recommander tout de suite' }))));
  }

  async function jeton(valeur) {
    afficher('', h('p', { class: 'chargement' }, 'Connexion en cours'));
    const r = await api('jeton', { jeton: valeur });
    if (!r.ok) return afficher('/connexion', h('div', { class: 'page etroit bloc pile' }, h('h2', null, 'Ce lien ne fonctionne plus'), h('p', null, r.message), h('div', null, h('a', { class: 'btn', href: '#/connexion' }, 'Recevoir un nouveau lien'))));
    await charger();
    aller(etat.user && etat.user.role === 'admin' ? '/admin' : '/espace');
  }

  /* ------------------------------------------------------------ Suivi du prescripteur */

  const nomContact = (reco) => `${reco.contact_prenom} ${reco.contact_nom}`.trim();
  const enCours = (reco) => !['perdu', 'prescripteur_paye'].includes(reco.statut);

  /* Ce qui se passe maintenant, dit simplement. */
  function maintenant(reco) {
    const p = reco.contact_prenom;
    const recent = Date.now() - new Date(reco.cree_le).getTime() < 48 * 3600000;
    return {
      nouveau: recent ? `Samy appelle ${p} sous 24 heures ouvrées.` : `Premier appel à ${p} à venir.`,
      contacte: `Samy a parlé à ${p}. Prochaine étape : le rendez-vous.`,
      rdv_estimation: reco.date_rdv ? `Rendez-vous ${jourHeure(reco.date_rdv)}.` : 'Le rendez-vous est fixé.',
      mandat_signe: 'Le mandat est signé. Place à la recherche.',
      offre_acceptee: 'Une offre est acceptée. Le compromis se prépare.',
      compromis: 'Le compromis est signé. L\'acte suit, en général trois mois plus tard.',
      acte_signe: 'L\'acte est signé. Votre prime est acquise.',
      honoraires_percus: 'Votre virement part sous quelques jours.',
      prescripteur_paye: `Prime versée${reco.paye_le ? ` le ${jour(reco.paye_le)}` : ''}. Merci.`,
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

  const SITUATIONS = ['Une naissance', 'Un déménagement', 'Un départ à la retraite', 'Une séparation', 'Une succession', 'Des enfants qui partent'];
  const moments = () => h('div', { class: 'idees' }, SITUATIONS.map((s) => h('button', { type: 'button', onclick: () => { nouveauFlux({ commentaire: s }); aller('/recommander'); } }, s)));

  /* Les personnes d'abord : « Marc et Sophie sont entre de bonnes mains. » */
  function titreSuivi(actives) {
    const prenoms = [...new Set(actives.map((r) => r.contact_prenom))];
    if (!prenoms.length) return 'Et maintenant, à qui pensez-vous ?';
    if (actives.length === 1 && actives[0].statut === 'nouveau') return `Samy va appeler ${prenoms[0]}.`;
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
    const invitation = h('div', { class: 'liste' }, rangee({ href: '#/inviter', nom: 'inviter', titre: 'Inviter quelqu\'un', detail: `De ${euros(etat.config.invitation.minimum)} à ${euros(etat.config.invitation.maximum)} par affaire conclue`, fin: r.filleuls.length ? String(r.filleuls.length) : null }));

    const visibles = [...actives, ...closes.filter((x) => x.statut !== 'perdu')];
    const mur = facade(visibles.map((x) => ({ dessin: fenetreReco(x), nom: x.contact_prenom, detail: libelleStatut(x.statut), href: `#/reco/${x.id}` })),
      { nomLibre: visibles.length ? 'Et ensuite ?' : 'Qui ?', libre: 'Présenter', vers: '#/recommander' });
    const somme = (libelle, montant) => h('p', null, h('span', { class: 'petit doux' }, libelle), h('strong', null, euros(montant)));
    return afficher('/espace', h('section', { class: 'page tete-suivi' }, bonjour,
      h('h2', { class: 'grand' }, r.recos.length ? titreSuivi(actives) : 'Qui, autour de vous, pense à déménager ?')),
    mur,
    h('p', { class: 'page petit doux legende' }, visibles.length ? 'Les volets s\'ouvrent à mesure que l\'affaire avance.' : 'Chaque personne présentée ouvre une fenêtre.'),
    r.recos.length || aVenir + verse > 0
      ? h('section', { class: 'page bloc serre' }, h('div', { class: 'sommes' }, somme('Pour vous, si tout aboutit', aVenir), somme('Déjà versé', verse)))
      : h('section', { class: 'page bloc serre pile' }, h('h3', null, 'Un moment de vie, peut-être ?'), moments(), h('p', { class: 'petit doux' }, `Une affaire conclue vous rapporte ${gainRecommandation()}.`)),
    actives.length > 0 && h('section', { class: 'page bloc serre' }, h('h3', null, 'En cours'), h('div', { class: 'affaires' }, actives.map(carteReco))),
    h('section', { class: 'page bloc serre' }, invitation),
    closes.length > 0 && h('section', { class: 'page bloc serre' }, h('h3', null, 'Terminées'), h('div', { class: 'affaires' }, closes.map(carteReco))),
    blocInstallation());
  }

  /* Une affaire, de la recommandation à la prime : ce qui est fait, où on en est, ce qui vient. */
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
        reco.statut !== 'perdu' && h('p', { class: 'petit doux' }, reco.statut === 'prescripteur_paye' ? 'versés' : reco.prix ? 'pour vous, montant prévu' : 'pour vous, montant estimé si l\'affaire aboutit')),
      reco.message && h('blockquote', { class: 'mot' }, h('p', null, reco.message), h('footer', { class: 'petit doux' }, 'Samy')),
      reco.statut === 'perdu' ? h('p', null, 'Ce projet ne s\'est pas fait cette fois. Merci de nous l\'avoir présenté.')
        : h('ol', { class: 'chrono' }, ETAPES().map(([s, libelle], i) => h('li', { class: i < ici || reco.statut === 'prescripteur_paye' ? 'fait' : i === ici ? 'ici' : '', 'aria-current': i === ici ? 'step' : null },
          h('strong', null, libelle), i <= ici && date(s) && h('span', null, date(s)), i === ici && h('p', { class: 'petit' }, maintenant(reco))))),
      h('div', { class: 'liste' }, rangee({ href: TELEPHONE_LIEN, nom: 'telephone', titre: 'Une question ? Appeler Samy', detail: TELEPHONE }))));
  }

  function sessionPerdue() { etat.user = null; etat.espace = null; aller('/connexion'); }

  function compte() {
    const u = etat.user;
    afficher('/compte', h('div', { class: 'page etroit bloc pile-l' },
      h('div', null, h('h2', null, `${u.prenom} ${u.nom}`.trim()), h('p', { class: 'doux' }, u.email), u.telephone && h('p', { class: 'doux' }, u.telephone)),
      h('div', { class: 'liste' },
        rangee({ href: TELEPHONE_LIEN, nom: 'telephone', titre: 'Appeler Samy', detail: TELEPHONE }),
        rangee({ href: '#/conditions', nom: 'suivi', titre: 'Conditions du programme' }),
        rangee({ onclick: deconnexion, nom: 'inviter', titre: 'Changer de compte', detail: `Vous n'êtes pas ${u.prenom} ?` })),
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
      loyer: champ('Loyer mensuel envisagé', { id: 'loyer', inputmode: 'numeric', placeholder: '1 800' }),
      commentaire: champ('Ce qu\'il faut savoir', { id: 'commentaire', rows: '3', value: depart.commentaire || '', placeholder: 'Son projet, le bon moment pour l\'appeler' }),
      accord: h('input', { type: 'checkbox', id: 'accord' }),
      apercu: h('div', { class: 'apercu', hidden: true, 'aria-live': 'polite' }),
      moi: etat.user ? null : champsIdentite(),
      envoi: false,
    };
    const lire = (x) => Number(x.entree.value.replace(/[^\d]/g, '')) || 0;
    c.maj = () => {
      const p = primeEstimee(c.type || 'vente', lire(c.valeur), lire(c.loyer));
      c.apercu.hidden = !p;
      if (p) c.apercu.replaceChildren(h('span', { class: 'petit' }, 'Votre prime estimée'), h('strong', null, euros(p)));
    };
    for (const x of [c.valeur, c.loyer]) {
      x.entree.addEventListener('input', () => { const n = lire(x); x.entree.value = n ? n.toLocaleString('fr-FR') : ''; c.maj(); });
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
      const choix = [['vente', 'Vendre', 'Un appartement, une maison, un local'], ['achat', 'Acheter', 'Pour y vivre ou pour investir'], ['gestion', 'Louer son bien', 'Et le faire gérer par l\'agence']];
      return cadre({ surEnvoi: () => null, contenu: [h('h2', null, 'Que veut faire votre proche ?'),
        h('div', { class: 'grands-choix' }, choix.map(([v, titre, detail]) => h('button', { type: 'button', 'aria-pressed': String(c.type === v), onclick: () => { c.type = v; c.maj(); aller('/recommander/2'); } },
          icone(v), h('span', null, h('strong', null, titre), h('span', null, detail)), icone('suite')))) ] });
    }

    if (etape === 2) {
      /* Android : le carnet d'adresses du téléphone remplit le prénom et le numéro. */
      const carnet = navigator.contacts && navigator.contacts.select ? h('button', { type: 'button', class: 'btn clair plein', onclick: async () => {
        const [choisi] = await navigator.contacts.select(['name', 'tel']).catch(() => []);
        if (!choisi) return;
        const [prenom = '', ...reste] = ((choisi.name || [])[0] || '').trim().split(/\s+/);
        c.prenom.entree.value = prenom; c.nom.entree.value = reste.join(' '); c.telephone.entree.value = (choisi.tel || [])[0] || '';
      } }, icone('inviter'), 'Choisir dans mes contacts') : null;
      /* Le message de demande se prépare à l'ouverture, avec le prénom et le numéro déjà saisis. */
      const demande = h('details', { class: 'demande', ontoggle: () => {
        if (!demande.open) return;
        const numero = c.telephone.entree.value;
        demande.replaceChildren(demande.firstChild, messagePret({ choix: [['', demanderAccord(c.type), true]], prenom: () => c.prenom.entree.value, numero: numeroPlausible(numero) ? numero : '' }));
      } }, h('summary', null, icone('message'), h('span', null, h('strong', null, 'Pas encore demandé ?'), 'Le message est prêt à envoyer.')));
      return cadre({
        action: h('button', { class: 'btn plein', type: 'submit' }, 'Continuer'),
        contenu: [h('div', { class: 'pile' }, h('h2', null, 'Comment s\'appelle votre proche ?'), h('p', { class: 'doux' }, 'Samy l\'appelle de votre part, sous 24 heures ouvrées.')), carnet,
          h('div', null, h('div', { class: 'deux cote' }, c.prenom, c.nom), c.telephone),
          h('label', { class: 'case', for: 'accord' }, c.accord, h('span', null, 'Cette personne est d\'accord pour être appelée par Samy Santamarina, de ma part.')), message, demande],
        surEnvoi: () => {
          if (!c.prenom.entree.value.trim()) return message.dire('Il manque son prénom.');
          if (!numeroPlausible(c.telephone.entree.value)) return message.dire('Son numéro de téléphone semble incomplet.');
          if (!c.accord.checked) return message.dire('Il reste à confirmer son accord. Le message pour le demander est prêt, juste en dessous.');
          return aller('/recommander/3');
        },
      });
    }

    const controle = c.moi && etape === total ? controleHumain() : null;
    const envoyer = h('button', { class: 'btn plein', type: 'submit' }, etape === total ? `Présenter ${c.prenom.entree.value.trim()} à Samy` : 'Continuer');
    const expedier = async (chemin, corps) => {
      if (c.envoi) return;
      c.envoi = true; message.hidden = true; envoyer.disabled = true;
      const r = await api(chemin, controle ? { ...corps, turnstile: await controle.jeton(message) } : corps);
      c.envoi = false; envoyer.disabled = false;
      if (r.statut === 401) { sessionPerdue(); return; }
      if (!r.ok) { if (controle) controle.neuf(); message.dire(r.message); return; }
      if (r.user) etat.user = r.user;
      etat.flux = null; etat.espace = null;
      etat.merci = { prenom: c.prenom.entree.value.trim(), telephone: c.telephone.entree.value, prime: r.prime, lien: Boolean(r.lien) };
      aller('/merci');
    };

    if (etape === 3) {
      return cadre({
        action: envoyer,
        contenu: [h('div', { class: 'pile' }, h('h2', null, c.type === 'achat' ? `Que cherche ${c.prenom.entree.value.trim()} ?` : 'Un mot sur le bien ?'), h('p', { class: 'doux' }, 'Tout est facultatif. Vous pouvez continuer sans rien remplir.')),
          h('div', null, c.lieu, c.type === 'gestion' ? c.loyer : c.valeur, c.commentaire), c.apercu, message],
        surEnvoi: () => (c.moi ? aller('/recommander/4') : expedier('recos', c.valeurs())),
      });
    }

    return cadre({
      action: envoyer,
      contenu: [h('div', { class: 'pile' }, h('h2', null, 'Et vous, qui êtes-vous ?'), h('p', { class: 'doux' }, 'Pour que Samy vous cite, vous tienne au courant et vous verse la prime.')), c.moi.bloc, controle, message],
      surEnvoi: () => expedier('express', { ...c.valeurs(), ...c.moi.valeurs() }),
    });
  }

  function merci() {
    const m = etat.merci;
    if (!m) return aller(etat.user ? '/espace' : '/');
    return afficher('/merci', h('div', { class: 'page etroit bloc pile-l' },
      h('div', { class: 'portrait' }, fenetre({ ouverture: 0.8, initiale: majuscule(m.prenom), fleurs: 5 })),
      h('div', { class: 'pile' }, h('h2', { class: 'grand' }, `Merci pour ${m.prenom}.`),
        h('p', null, 'Samy appelle sous 24 heures ouvrées, de votre part. Vous recevez un email à chaque étape.', m.prime ? ` Votre prime est estimée à ${euros(m.prime)}.` : '')),
      m.lien && h('p', { class: 'succes' }, 'Vous aviez déjà un espace à cette adresse : un lien de connexion vient de partir par email.'),
      h('section', { class: 'pile' }, h('h3', null, `Prévenir ${m.prenom}`), h('p', { class: 'petit doux' }, 'On décroche plus volontiers quand on attend l\'appel.'),
        messagePret({ choix: [['', annoncerAppel, true]], prenom: () => m.prenom, numero: m.telephone })),
      h('div', { class: 'liste' }, etat.user && rangee({ href: '#/espace', nom: 'suivi', titre: 'Voir mon suivi' }), rangee({ href: '#/recommander', nom: 'plus', titre: 'Présenter quelqu\'un d\'autre' }),
        etat.user && rangee({ href: '#/inviter', nom: 'inviter', titre: 'Inviter quelqu\'un', detail: `De ${euros(etat.config.invitation.minimum)} à ${euros(etat.config.invitation.maximum)} par affaire conclue` }))));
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
      : h('div', { class: 'liste' }, rangee({ nom: 'plus', titre: 'Installer l\'application', detail: 'WinWin sur votre écran d\'accueil', onclick: () => { if (invite) invite.prompt(); invite = null; } })));
  }

  /* ------------------------------------------------------------ Inviter */

  function inviter() {
    const lien = `${ADRESSE}?p=${etat.user.code}`;
    const cercle = h('div');
    const dessinerCercle = (r) => cercle.replaceChildren(...(r.filleuls.length ? [h('h3', { class: 'page' }, 'Votre cercle'),
      facade(r.filleuls.map((f) => ({ dessin: fenetre({ ouverture: f.recos ? 1 : 0.35, initiale: majuscule(f.prenom), fleurs: f.recos ? 5 : 0 }), nom: f.prenom, detail: f.recos ? `${f.recos} présenté${f.recos > 1 ? 's' : ''}` : 'Pas encore lancé' })),
        { classe: 'claire', nomLibre: 'Et ensuite ?', libre: 'Inviter', vers: '#/inviter' })] : []));
    afficher('/inviter',
      h('section', { class: 'page tete-suivi pile' }, h('h2', { class: 'grand' }, 'À qui en parler ?'),
        h('p', null, 'Vous recevez ', h('strong', null, `de ${euros(etat.config.invitation.minimum)} à ${euros(etat.config.invitation.maximum)}`), ' à chaque affaire conclue grâce à cette personne, selon le montant. Elle garde sa prime entière.')),
      h('section', { class: 'page bloc serre colonne-lettre' }, messagePret({ choix: invitations(lien) })),
      h('section', { class: 'cercle' }, cercle),
      h('section', { class: 'page bloc serre' }, h('div', { class: 'liste' }, rangee({ href: '#/recommander', nom: 'plus', titre: 'Présenter quelqu\'un vous-même', detail: `De ${euros(etat.config.reperes.bas)} à ${euros(etat.config.reperes.haut)} pour vous` }))));
    if (etat.espace) dessinerCercle(etat.espace);
    api('espace').then((r) => { if (r.ok) { etat.espace = r; dessinerCercle(r); } else if (r.statut === 401) sessionPerdue(); });
  }

  function conditions() {
    const part = Math.round(etat.config.part * 100);
    const articles = [
      ['Le principe', `Vous présentez ponctuellement à Trudaines Immobilier une personne qui a un projet de vente, d'achat ou de gestion locative. Si elle confie son projet à l'agence et que l'opération se conclut, ${part} % des honoraires hors taxes encaissés par l'agence vous reviennent. En gestion locative, la prime porte sur les honoraires de la première année.`],
      ['Votre rôle', 'Vous mettez en relation, rien de plus : ni visite, ni négociation, ni conseil. La recommandation reste occasionnelle. Si elle devient habituelle, parlons-en : un statut adapté existe.'],
      ['L\'accord de votre contact', 'Vous ne transmettez les coordonnées d\'une personne qu\'avec son accord. Elles servent uniquement à la rappeler au sujet de son projet et ne sont jamais cédées.'],
      ['Le versement', 'La prime est due après la signature de l\'acte chez le notaire et l\'encaissement des honoraires par l\'agence. Un accord écrit la fixe avant la mise en relation. Les montants affichés avant la signature sont des estimations.'],
      ['Votre cercle', `Les personnes inscrites avec votre lien entrent dans votre cercle. Pour chaque affaire conclue grâce à leurs recommandations, vous recevez une prime d'invitation ${gainInvitation()} : un dixième de la prime de la personne invitée, dans ces deux limites. Sa propre prime n'est pas réduite.`],
      ['Fiscalité', 'La prime est un revenu que vous déclarez selon votre situation. Les professionnels soumis à une règle déontologique (notaires, courtiers, syndics) vérifient qu\'elle leur permet de la percevoir.'],
      ['Vos données', 'Trudaines Immobilier (MIGA SASU, 2 rue Livingstone, 75018 Paris) traite vos données pour gérer le programme. Vous pouvez y accéder, les corriger ou les faire supprimer en écrivant à samy.santamarina@trudaines.com.'],
    ];
    afficher('/conditions', h('div', { class: 'page etroit bloc pile-l' }, h('h2', null, 'Conditions du programme WinWin'),
      articles.map(([titre, texte]) => h('div', { class: 'pile' }, h('h3', null, titre), h('p', { class: 'petit' }, texte))),
      h('div', null, h('a', { class: 'btn clair', href: etat.user ? '#/espace' : '#/' }, 'Retour'))));
  }

  /* ------------------------------------------------------------ Back-office */

  const admin = { donnees: null };

  async function chargerAdmin() {
    const r = await api('admin/tableau');
    if (!r.ok) { if (r.statut === 401) sessionPerdue(); else afficher('/admin', h('div', { class: 'page section' }, h('p', { class: 'erreur' }, r.message))); return null; }
    admin.donnees = r;
    return r;
  }

  const personne = (id) => admin.donnees.users.find((u) => u.id === id) || { prenom: 'Prescripteur', nom: '', email: '', telephone: '' };
  const heuresDepuis = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
  const telLien = (numero) => (numero ? h('a', { href: `tel:${numero.replace(/[^\d+]/g, '')}` }, numero) : '');

  function onglets(courant) {
    const d = admin.donnees;
    const echecs = d.emails.filter((e) => e.etat !== 'envoyé').length;
    return h('nav', { class: 'onglets', 'aria-label': 'Back-office' },
      [['/admin', `Dossiers (${d.recos.length})`], ['/admin/reseau', 'Mon réseau'], ['/admin/prescripteurs', `Prescripteurs (${d.users.filter((u) => !u.admin).length})`], ['/admin/emails', `Alertes${echecs ? ` (${echecs} à voir)` : ''}`]]
        .map(([route, texte]) => h('a', { href: `#${route}`, 'aria-current': courant === route ? 'page' : null }, texte)));
  }

  async function changerStatut(id, statut, bouton) {
    if (bouton) bouton.disabled = true;
    const r = await api(`admin/recos/${id}`, { statut });
    if (!r.ok) { toast(r.message); if (bouton) bouton.disabled = false; return; }
    toast(`Étape enregistrée : ${libelleStatut(statut).toLowerCase()}. Le prescripteur est prévenu.`);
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
          h('span', { class: 'mini' }, r.prime ? `Prime ${euros(r.prime)}` : 'Prime à préciser'))));
    });

    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('div', { class: 'tete pile' }, h('p', { class: 'sur' }, 'Back-office'), h('h2', null, 'Recommandations')),
      onglets('/admin'),
      urgence,
      h('div', { class: 'kpis' },
        kpi('À appeler', String(aAppeler.length), aAppeler.some((r) => heuresDepuis(r.cree_le) >= 24) ? 'Dont en retard de plus de 24 h' : 'Dans les 24 heures'),
        kpi('En cours', String(actives.length), `${d.recos.length} reçues au total`),
        kpi('Transformation', d.recos.length ? `${Math.round((mandats / d.recos.length) * 100)} %` : '0 %', `${mandats} mandat${mandats > 1 ? 's' : ''} signé${mandats > 1 ? 's' : ''}`),
        kpi('Honoraires HT attendus', euros(honoraires), 'Dossiers sous mandat'),
        kpi('Primes à verser', euros(aVerser), 'Actes signés, non réglés')),
      h('section', { class: 'pile' }, h('div', { class: 'tete rang', style: null }, h('h3', null, 'Tous les dossiers, par étape'), h('button', { class: 'lien petit', type: 'button', onclick: exporter }, 'Exporter en CSV')),
        h('div', { class: 'pipeline' }, colonnes))));
  }

  function exporter() {
    const d = admin.donnees;
    const cellule = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lignes = [['Reçue le', 'Projet', 'Contact', 'Téléphone', 'Lieu', 'Statut', 'Prescripteur', 'Email prescripteur', 'Prix', 'Honoraires HT', 'Prime', 'Prime invitation', 'Payée le']]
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
    const statut = h('select', { id: 'statut' }, etat.config.statuts.map(([v, l]) => h('option', { value: v, selected: v === r.statut }, l)));
    const rdv = champ('Date du rendez-vous', { id: 'rdv', type: 'datetime-local', value: versChampLocal(r.date_rdv) }, true);
    const prix = champ(r.type === 'gestion' ? 'Loyer mensuel' : 'Prix de vente réel', { id: 'prix', inputmode: 'numeric', value: r.type === 'gestion' ? (r.loyer || '') : (r.prix || '') }, true);
    const valeur = champ('Valeur estimée', { id: 'valeur', inputmode: 'numeric', value: r.valeur || '' }, true);
    const taux = champ('Taux d\'honoraires TTC du mandat, en %', { id: 'taux', inputmode: 'decimal', value: r.taux || '', placeholder: 'Vide : barème publié' }, true);
    const message = champ('Message au prescripteur', { id: 'message', rows: '3', placeholder: 'Un mot sur l\'avancement, envoyé par email avec le changement d\'étape.' }, true);
    const notes = champ('Notes internes, jamais montrées', { id: 'notes', rows: '4', value: r.notes || '' }, true);
    const prevenir = h('input', { type: 'checkbox', id: 'prevenir', checked: true });
    const erreur = h('p', { class: 'erreur', hidden: true, role: 'alert' });
    const enregistrer = h('button', { class: 'btn plein', type: 'submit' }, 'Enregistrer');
    const suivante = ETAPES()[rang(r.statut) + 1];
    const formulaire = h('form', { class: 'pile-l', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      erreur.hidden = true; enregistrer.disabled = true;
      const corps = { statut: statut.value, date_rdv: rdv.entree.value ? new Date(rdv.entree.value).toISOString() : null, valeur: valeur.entree.value, taux: taux.entree.value, message: message.entree.value, notes: notes.entree.value, prevenir: prevenir.checked };
      if (r.type === 'gestion') corps.loyer = prix.entree.value; else corps.prix = prix.entree.value;
      const rep = await api(`admin/recos/${id}`, corps);
      enregistrer.disabled = false;
      if (!rep.ok) { erreur.textContent = rep.message; erreur.hidden = false; return; }
      toast('Dossier enregistré.');
      await chargerAdmin();
      adminReco(id);
    } },
      suivante && r.statut !== 'perdu' && h('div', { class: 'cadre papier pile' }, h('p', { class: 'sur' }, 'Étape suivante'),
        h('button', { class: 'btn plein', type: 'button', onclick: () => { statut.value = suivante[0]; formulaire.requestSubmit(); } }, `Passer à : ${suivante[1]}`)),
      h('div', null, h('div', { class: 'champ' }, h('label', { for: 'statut' }, 'Étape'), statut), rdv, h('div', { class: 'deux champ' }, prix, valeur), taux, message),
      h('label', { class: 'case', for: 'prevenir' }, prevenir, h('span', null, 'Prévenir le prescripteur par email')),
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
          h('div', { class: 'cadre pile' }, h('p', { class: 'sur' }, 'Le prescripteur'),
            h('dl', { class: 'lignes' }, ligne('Nom', `${p.prenom} ${p.nom}`), ligne('Activité', p.metier), ligne('Téléphone', telLien(p.telephone)), ligne('Email', p.email && h('a', { href: `mailto:${p.email}` }, p.email)), ligne('Invité par', parrain && `${parrain.prenom} ${parrain.nom}`))),
          h('div', { class: 'cadre accent pile' }, h('p', { class: 'sur' }, 'Les montants'),
            h('dl', { class: 'lignes' }, ligne('Honoraires HT', euros(r.honoraires_ht)), ligne(`Prime prescripteur, ${Math.round(etat.config.part * 100)} %`, euros(r.prime)),
              parrain ? ligne('Prime d\'invitation', euros(r.prime_parrain)) : [], ligne('Payée le', jour(r.paye_le))),
            h('p', { class: 'mini doux' }, r.prix ? 'Calculés sur le prix réel.' : 'Estimation sur la valeur déclarée, au barème publié. Saisissez le prix réel et le taux du mandat pour les figer.')),
          h('div', { class: 'pile' }, h('p', { class: 'sur' }, 'Historique'), historique.map((e) => h('p', { class: 'petit' }, `${jour(e.cree_le)} · ${libelleStatut(e.statut)}`)))),
        formulaire)));
  }

  async function adminPrescripteurs() {
    const d = await chargerAdmin();
    if (!d) return;
    const message = (u) => `Bonjour ${u.prenom}, c'est Samy de Trudaines. Votre espace WinWin est ouvert : si quelqu'un autour de vous parle de vendre ou d'acheter à Paris, présentez-le-moi en deux minutes ici : ${ADRESSE} Belle journée.`;
    const inscrits = d.users.filter((u) => !u.admin);
    const lignes = inscrits.map((u) => {
      const recos = d.recos.filter((r) => r.user_id === u.id);
      const filleuls = d.users.filter((x) => x.parrain_id === u.id).length;
      const mobile = (u.telephone || '').replace(/[^\d+]/g, '').replace(/^0/, '33').replace(/^\+/, '');
      return h('tr', null,
        h('td', null, h('strong', null, `${u.prenom} ${u.nom}`), h('br'), h('span', { class: 'mini doux' }, u.metier || '')),
        h('td', null, telLien(u.telephone), h('br'), h('a', { class: 'mini', href: `mailto:${u.email}` }, u.email)),
        h('td', null, jour(u.cree_le), h('br'), h('span', { class: 'mini doux' }, u.vu_le ? `Vu le ${jour(u.vu_le)}` : 'Jamais reconnecté')),
        h('td', null, recos.length ? String(recos.length) : h('span', { class: 'pastille' }, 'Aucune')),
        h('td', null, String(filleuls), u.parrain_id ? h('span', { class: 'mini doux' }, ` · invité par ${personne(u.parrain_id).prenom}`) : ''),
        h('td', null, h('div', { class: 'rang' },
          mobile && h('a', { class: 'btn fin clair', href: `https://wa.me/${mobile}?text=${encodeURIComponent(message(u))}`, target: '_blank', rel: 'noopener' }, 'WhatsApp'),
          h('a', { class: 'btn fin clair', href: `mailto:${u.email}?subject=${encodeURIComponent('Votre espace Trudaines WinWin')}&body=${encodeURIComponent(message(u))}` }, 'Email'))));
    });
    const dormants = inscrits.filter((u) => !d.recos.some((r) => r.user_id === u.id)).length;
    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('div', { class: 'tete pile' }, h('p', { class: 'sur' }, 'Back-office'), h('h2', null, 'Prescripteurs')),
      onglets('/admin/prescripteurs'),
      h('p', { class: 'petit doux' }, `${dormants} inscrit${dormants > 1 ? 's' : ''} sans recommandation : un message personnel suffit souvent à déclencher la première. Les boutons ouvrent un message déjà rédigé, que vous envoyez vous-même.`),
      lignes.length ? h('div', { class: 'defile' }, h('table', { class: 'table' },
        h('thead', null, h('tr', null, ['Prescripteur', 'Contact', 'Inscrit le', 'Recos', 'Cercle', 'Relancer'].map((t) => h('th', null, t)))), h('tbody', null, lignes)))
        : h('p', { class: 'cadre papier' }, 'Aucun prescripteur inscrit pour l\'instant. Partagez l\'adresse de l\'application ou votre lien d\'invitation.')));
  }

  /* Écrire à son réseau, une personne à la fois. */
  async function adminReseau() {
    const d = admin.donnees || await chargerAdmin();
    if (!d) return;
    const prenom = champ('Son prénom', { id: 'rprenom', autocomplete: 'off' });
    const lettre = messagePret({ choix: RESEAU, prenom: () => prenom.entree.value });
    prenom.entree.addEventListener('input', lettre.ecrire);
    afficher('/admin', h('div', { class: 'page section pile-l' },
      h('h2', null, 'À qui écrivez-vous aujourd\'hui ?'),
      onglets('/admin/reseau'),
      h('div', { class: 'colonne-lettre pile' }, prenom, h('p', { class: 'petit doux' }, 'Quel est votre lien ? Le message s\'adapte, et vous pouvez le corriger avant de l\'envoyer.'), lettre)));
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
      h('div', { class: 'cadre pile' }, h('p', null, 'Chaque nouvelle recommandation vous envoie un email et un SMS. Chaque changement d\'étape prévient le prescripteur.'), h('div', null, essai), resultat),
      h('div', { class: 'defile' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, ['Date', 'Type', 'Destinataire', 'Objet', 'État'].map((t) => h('th', null, t)))), journal))));
  }

  /* ------------------------------------------------------------ Aiguillage */

  async function charger() {
    const r = await api('moi');
    if (r.config) etat.config = r.config;
    etat.user = r.user || null;
    return r;
  }

  function rendre() {
    const route = lireRoute();
    if (route !== '/') etat.invitation = false;
    const prive = (vue) => (etat.user ? vue() : aller('/connexion'));
    const agence = (vue) => (etat.user && etat.user.role === 'admin' ? vue() : aller(etat.user ? '/espace' : '/connexion'));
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
    if (route === '/admin/emails') return agence(adminEmails);
    if ((m = /^\/admin\/reco\/([a-zA-Z0-9-]+)$/.exec(route))) return agence(() => adminReco(m[1]));
    return aller('/');
  }

  (async () => {
    const code = new URLSearchParams(location.search).get('p');
    if (code && /^[A-Za-z0-9]{4,12}$/.test(code)) {
      memoire('ww_parrain', code.toUpperCase());
      etat.invitation = true;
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

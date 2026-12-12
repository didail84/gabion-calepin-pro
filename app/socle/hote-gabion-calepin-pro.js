/*
 * Gabion Calepin Pro — branchement du socle 2.0
 * ------------------------------------------------------------------
 * Ajoute sans toucher au fonctionnement du logiciel : barre d'état, recherche universelle (Ctrl+K)
 * sur les écrans, base commune des clients et chantiers, assistant commun (Ctrl+I), notifications,
 * profils, code de verrouillage, Réglages communs (Ctrl+,), aide (F1), raccourcis (Ctrl+/),
 * statistiques d'usage et rapports de plantage.
 * Le logiciel garde ses propres sauvegardes, son Ctrl+Z et son thème.
 */
(function () {
  'use strict';
  var S = window.Socle;
  if (!S) return;
  S.init({logiciel: "Gabion Calepin Pro", version: "2.6.0", suite: 'chantier', cles: ["gabion-calepin-pro-v1"], depot: 'didail84/gabion-calepin-pro',
    recharger: function () { location.reload(); }});
  var RETIRER = ["Ctrl+Z", "Ctrl+Maj+Z", "Ctrl+Maj+D", "Ctrl+K"]; /* Gabion a sa propre palette Ctrl+K */
  S.raccourcis = S.raccourcis.filter(function (r) { return RETIRER.indexOf(r.combo) < 0; });
  S.ui.installer({barre: true});
  /* La barre d'état du socle prend 30 px en bas : la page du logiciel s'arrête au-dessus */
  var st = document.createElement('style');
  st.textContent = 'html.sc-avec-barre,html.sc-avec-barre body{height:100%}html.sc-avec-barre body{box-sizing:border-box}';
  document.head.appendChild(st);
  /* Recherche Ctrl+K : les écrans du logiciel */
  var NAV = "#mainnav button[data-go], .mainnav.bottom button[data-go], #tree button, nav.tabs button[data-a=\"tab\"]";
  S.recherche.source('Écrans', function () {
    return Array.prototype.slice.call(document.querySelectorAll(NAV)).filter(function (b) { return b.textContent.trim(); }).map(function (b) {
      var t = b.textContent.replace(/\s+/g, ' ').trim();
      return {titre: t, sous: 'Aller à l’écran', ouvrir: function () { b.click(); S.usage.noter('ecran:' + t); }};
    });
  });
  S.aide.page({titre: 'Nouveautés du socle commun', texte: 'La loupe de la barre du bas cherche dans les écrans et la base commune (clients, chantiers partagés avec les autres logiciels). Ctrl+, ouvre les Réglages communs : profils, code de verrouillage, taille du texte, contraste, lecture à voix haute, statistiques, mode démo. Ctrl+/ affiche tous les raccourcis. Le bouton 🔔 regroupe les notifications.'});

  /* ---------- Socle 3.0 : Le Carrefour — nouveautés, prochainement, liens avec les autres logiciels ---------- */
  var SC = window.Socle;
  SC.conf.nouveautes = [{version: '2.6.0', date: '2026-12-12', lignes: [
    "Envoyer (📤 en bas de la fenêtre, Ctrl+Maj+E) : par WhatsApp ou par mail, avec le PDF de l’écran affiché ; carnet de contacts commun à tous les logiciels.",
    "Imprimer (🖨, Ctrl+P) : avec l’en-tête de la société, la date, les numéros de page et la mention © DIDIER BELTRAN en pied de page.",
    "Documents et photos (📎, Ctrl+Maj+J) : pièces jointes rangées par dossier ; Numériser avec le scanner de l’ordinateur, la caméra ou une photo — recadrée, contrastée, plusieurs pages réunies en un seul PDF."
  ]}, {version: '2.5.0', date: '2026-12-05', lignes: [
    'Mention de propriété en bas de la fenêtre : © DIDIER BELTRAN — Toute reproduction et modification du logiciel est interdite.',
    {texte: 'Le Carrefour (Ctrl+Maj+K) : tous vos logiciels en tuiles, « Reprendre » là où vous en étiez, chercher dans tous les logiciels, santé de l’ensemble, copie de toutes les sauvegardes sur clé USB ou NAS.', aller: function () { window.Socle.carrefour.ouvrir(); }},
    {texte: 'Réglages communs : thème, taille du texte, densité, langue, niveau d’affichage, clé de l’assistant IA, code de verrouillage, profils et en-tête société (PDF, devis) — changés une fois, appliqués dans tous les logiciels.', aller: function () { window.Socle.ui.reglages('communs'); }},
    {texte: 'Fenêtre : Ctrl+Alt+← → ↑ ↓ rangent la fenêtre sur une moitié de l’écran (Ctrl+Alt+Entrée : grande), bords des panneaux à tirer à la souris, dispositions mémorisées, mode chantier à gros boutons (Ctrl+Alt+M).', aller: function () { window.Socle.fenetre.ouvrirDispositions(); }},
    'Passer d’un logiciel à l’autre : Ctrl+Maj+1 à 9 pour vos favoris, « Côte à côte » pour en ouvrir un à droite de celui-ci, fiche chantier commune, presse-papiers chantier.',
    'Niveau d’affichage des calculs : Simple (la réponse en clair), Détail ou Expert (Réglages communs › Affichage).',
    {texte: 'Prochainement : votez pour les nouveautés qui vous serviraient et notez vos idées (Ctrl+K › « Mon idée »).', aller: function () { window.Socle.carrefour.ouvrirProchainement(); }},
    'Envoi du chiffrage de l’ouvrage ouvert vers Roseau Gestion (Ctrl+Maj+K › « Envoyer vers Roseau Gestion ») ou copie des quantités dans le presse-papiers chantier.'
  ]}].concat(SC.conf.nouveautes || []);
  SC.conf.prochainement = [
    {id: "seisme", titre: "Stabilité au séisme (Eurocode 8)", texte: "Poussée dynamique de Mononobe-Okabe pour les murs de soutènement."},
    {id: "souspression", titre: "Sous-pressions et renard", texte: "Vérification des murs en berge et des seuils."},
    {id: "pose", titre: "Plan de pose par rangée", texte: "PDF rang par rang pour l’équipe sur le chantier."}
  ];

  function LOT() {
    var GC = window.GabionCalepin; if (!GC) return null;
    var c = GC.chantier(), o = GC.ouvrage();
    if (!o) { SC.notifications.toast('Ouvrez d’abord un ouvrage', 'info'); return null; }
    var r = GC.calcul(o), lots = {};
    r.prix.lignes.forEach(function (l) { (lots[l.lot] = lots[l.lot] || []).push({designation: l.des, unite: l.unite, qte: l.qte, achat: l.pu, tva: 20}); });
    return {format: 'didail-lot', source: 'Gabion Calepin Pro', titre: (c ? c.nom + ' — ' : '') + (o.nom || 'Ouvrage'), chantier: c && c.nom, lots: Object.keys(lots).map(function (k) { return {titre: k, lignes: lots[k]}; })};
  }

  /* ---------- Envoi vers Roseau Gestion (didail-lot) ---------- */
  function envoyerLot(lot, copie) {
    if (!lot) return;
    if (copie) { var l = []; lot.lots.forEach(function (x) { x.lignes.forEach(function (y) { l.push(Object.assign({lot: x.titre}, y)); }); }); SC.carrefour.copier({type: 'lignes', titre: lot.titre, lignes: l, texte: l.map(function (y) { return [y.lot, y.designation, y.qte, y.unite].join('\t'); }).join('\n')}); return; }
    SC.carrefour.envoyer('Roseau Gestion', lot);
  }
  SC.recherche.commande('Envoyer vers Roseau Gestion (nouveau devis)', function () { envoyerLot(LOT()); });
  SC.recherche.commande('Copier les quantités (presse-papiers chantier)', function () { envoyerLot(LOT(), true); });
  SC.carrefour.action('➜ Envoyer vers Roseau Gestion', function () { envoyerLot(LOT()); });
  SC.carrefour.action('📋 Copier les quantités', function () { envoyerLot(LOT(), true); });
})();

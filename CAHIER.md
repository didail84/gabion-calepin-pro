# Gabion Calepin Pro — fiche projet

Suite **Chantier**. Dépôt : `didail84/gabion-calepin-pro`.

## État au 4 décembre 2026

- Version : **2.4.1** (2.3.1 = version livrée par Didier, premier envoi).
- Ce que fait le logiciel : Calepinage des gabions souples, électrosoudés et matelas Reno (soutènement, clôture), grilles, agrafes, tirants, géotechnique.
- Technique : Electron 33.4.11 ; moteur 3D dans src3d/ (assemblé dans app/vendor/g3d.js) ; kit d’installation dans kit/ ; relais.json pour Relais.

## Reste à faire

- Contrôle qualité du moteur de calepinage et de stabilité (valeurs de référence recopiées à la main, double calcul, chantiers réels) : aujourd’hui le banc vérifie le socle et le démarrage réel, pas encore les calculs.
- Export « didail-lot » vers Devis Global.

## Historique

- 2026-12-12 — **2.6.0** : socle 3.3.0 « Partager » (envoyer par WhatsApp ou mail avec PDF de l’écran, contacts communs, impression avec en-tête et mention ©, numérisation scanner / caméra / photo en PDF, documents et photos par dossier).

- 2026-12-05 — **2.5.0** : socle 3.0.0 « Le Carrefour » (réglages communs, registre et lancement des logiciels, Ctrl+Maj+K, rangement de la fenêtre, panneaux redimensionnables, dispositions, mode chantier, presse-papiers chantier, envois entre logiciels, Quoi de neuf, Prochainement, Mon idée, astuces, santé).

- 2026-12-04 — **2.4.1** : banc d'essai des calculs `tests/banc-calculs.js` (52 cas : poussée Rankine/Coulomb à la main, double calcul des volumes, pierre et chiffrage, mur type vérifié à la main, sens de variation) ; correction : le total d'une ligne de chiffrage est maintenant la quantité affichée × le prix affiché (écart de quelques centimes sur la grave d'assise).
- 2026-12-04 — **2.4.0** : socle 2.0 (barre d’état, base commune, assistant, profils, verrouillage, Réglages communs, plantages ; Gabion garde sa palette Ctrl+K, son Ctrl+Z, ses sauvegardes et son thème), banc d’essai `npm test`, installateurs fabriqués par GitHub (electron-builder).

- 2026-12-04 : première mise en ligne du code sur GitHub.

## Propriété (2026-12-11)
- Mention « © DIDIER BELTRAN — Toute reproduction et modification du logiciel est interdite. » en bas de la fenêtre (barre d'état) et dans « À propos » — socle 3.2.0 pour les logiciels JavaScript, étiquette permanente de la barre d'état pour les logiciels Python. Licence : tous droits réservés (fichier `LICENSE`, `"license": "UNLICENSED"`), validé par Didier le 11/12/2026.

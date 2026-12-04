# Gabion Calepin Pro

Logiciel de calepinage, de quantitatif, de vérification de stabilité et de chiffrage des ouvrages en gabions :
gabions souples double torsion (NF EN 10223-3), gabions rigides électrosoudés (NF EN 10223-8), matelas Reno et gabions en plastique recyclé.

## Ce qu'il fait
- Ouvrages : soutènement de talus, clôture / muret, protection de berge, revêtement en matelas, seuil, bassin / phyto, mobilier.
- Tracé en tronçons avec angles et courbes, hauteur constante ou profil variable (fondations en escalier).
- Section type automatique (base, redans extérieurs / intérieurs / mixtes, fruit) ou manuelle.
- Calepinage cage par cage avec harpage, cages à recouper repérées, numérotation, modification à la souris.
- Quantités : cages par format, diaphragmes, grilles électrosoudées (mutualisées ou en kits), agrafes, spirales, fil, tirants, tirants d'angle, piquets, poteaux, pierre, parement, géotextile, drain, fondation, déblais, acier, carbone.
- Stabilité (pré-dimensionnement) : poussée par la méthode des coins, glissement, renversement, excentricité, portance (EC7 annexe D), joints internes, stabilité générale (Bishop), nappe, séisme ; coefficients globaux ou Eurocode 7 approche 2.
- Chiffrage, devis PDF, bon de commande arrondi aux conditionnements, planning.
- Exports PDF, Excel, CSV, DXF, sauvegarde JSON. Assistant IA (Gemini) et conseiller hors ligne.

## Installation
Télécharger `GabionCalepinPro-installation.zip` dans les Releases, décompresser, puis double-clic sur
`Installer_Mac.command` (Mac) ou `Installer_Windows.bat` (Windows). Voir `LISEZMOI.txt`.

## Développement
```
npm install
npm start
```

Les calculs de stabilité sont un pré-dimensionnement et ne remplacent pas une étude géotechnique (mission G2, NF P94-500).

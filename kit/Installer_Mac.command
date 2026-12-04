#!/bin/bash
# Gabion Calepin Pro — installation sur Mac (double-clic)
cd "$(dirname "$0")" || exit 1
clear
echo "=============================================="
echo "   Installation de Gabion Calepin Pro 2.3.1"
echo "=============================================="
echo ""
pause_fin() { echo ""; read -n 1 -s -r -p "Appuie sur une touche pour fermer cette fenêtre..."; echo ""; exit "$1"; }

# 1. Node.js (nécessaire uniquement pour construire l'application)
if ! command -v node >/dev/null 2>&1 && [ -x /usr/local/bin/node ]; then export PATH="/usr/local/bin:$PATH"; fi
if ! command -v node >/dev/null 2>&1; then
  echo "[1/4] Node.js n'est pas installé : téléchargement de Node.js 20 (compatible macOS 12)..."
  curl -fL --progress-bar -o /tmp/node-gabion.pkg "https://nodejs.org/dist/v20.18.1/node-v20.18.1.pkg" || { echo "ERREUR : téléchargement impossible. Vérifie la connexion Internet."; pause_fin 1; }
  echo "Ton mot de passe de session va être demandé pour installer Node.js :"
  sudo installer -pkg /tmp/node-gabion.pkg -target / || { echo "ERREUR : installation de Node.js refusée."; pause_fin 1; }
  export PATH="/usr/local/bin:$PATH"
else
  echo "[1/4] Node.js présent : $(node -v)"
fi

# 2. Dépendances
echo "[2/4] Téléchargement des composants (quelques minutes la première fois)..."
cd source || { echo "ERREUR : dossier « source » introuvable à côté de ce script."; pause_fin 1; }
npm install --no-fund --no-audit || { echo "ERREUR pendant npm install. Relance le script ; si ça recommence, envoie une capture de cette fenêtre."; pause_fin 1; }

# 3. Construction de l'application
echo "[3/4] Construction de l'application..."
export CSC_IDENTITY_AUTO_DISCOVERY=false
npx electron-builder --mac dir || { echo "ERREUR pendant la construction de l'application."; pause_fin 1; }
APP=$(find dist -maxdepth 2 -name "Gabion Calepin Pro.app" | head -1)
[ -z "$APP" ] && { echo "ERREUR : application construite introuvable."; pause_fin 1; }

# 4. Copie dans Applications
echo "[4/4] Copie dans le dossier Applications..."
rm -rf "/Applications/Gabion Calepin Pro.app" 2>/dev/null
ditto "$APP" "/Applications/Gabion Calepin Pro.app" || { echo "Copie refusée : on réessaie avec ton mot de passe..."; sudo ditto "$APP" "/Applications/Gabion Calepin Pro.app" || pause_fin 1; }
xattr -cr "/Applications/Gabion Calepin Pro.app" 2>/dev/null
echo ""
echo "Installation terminée ! Gabion Calepin Pro est dans le dossier Applications."
echo "Tes données sont dans : ~/Library/Application Support/Gabion Calepin Pro"
open "/Applications/Gabion Calepin Pro.app"
pause_fin 0

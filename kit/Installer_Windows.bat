@echo off
chcp 65001 >nul
title Installation de Gabion Calepin Pro
cd /d "%~dp0"
echo ==============================================
echo    Installation de Gabion Calepin Pro 2.3.1
echo ==============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [1/4] Node.js n'est pas installé : téléchargement de Node.js 20...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://nodejs.org/dist/v20.18.1/node-v20.18.1-x64.msi' -OutFile \"$env:TEMP\node-gabion.msi\"" || goto erreur_net
  echo Une fenêtre d'installation de Node.js va s'ouvrir : clique sur Suivant jusqu'au bout.
  msiexec /i "%TEMP%\node-gabion.msi" || goto erreur_node
  set "PATH=%PATH%;%ProgramFiles%\nodejs"
) else (
  for /f "delims=" %%v in ('node -v') do echo [1/4] Node.js présent : %%v
)

echo [2/4] Téléchargement des composants (quelques minutes la première fois)...
cd source || goto erreur_source
call npm install --no-fund --no-audit || goto erreur_npm

echo [3/4] Construction de l'application...
call npx electron-builder --win dir || goto erreur_build

echo [4/4] Copie dans %LOCALAPPDATA%\GabionCalepinPro et raccourci sur le Bureau...
if exist "%LOCALAPPDATA%\GabionCalepinPro" rmdir /s /q "%LOCALAPPDATA%\GabionCalepinPro"
xcopy /e /i /q /y "dist\win-unpacked" "%LOCALAPPDATA%\GabionCalepinPro" >nul || goto erreur_copie
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Gabion Calepin Pro.lnk'); $s.TargetPath=$env:LOCALAPPDATA+'\GabionCalepinPro\Gabion Calepin Pro.exe'; $s.WorkingDirectory=$env:LOCALAPPDATA+'\GabionCalepinPro'; $s.Save()"
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Programs')+'\Gabion Calepin Pro.lnk'); $s.TargetPath=$env:LOCALAPPDATA+'\GabionCalepinPro\Gabion Calepin Pro.exe'; $s.Save()"
echo.
echo Installation terminée ! Un raccourci « Gabion Calepin Pro » est sur le Bureau.
echo Tes données sont dans : %APPDATA%\Gabion Calepin Pro
start "" "%LOCALAPPDATA%\GabionCalepinPro\Gabion Calepin Pro.exe"
pause
exit /b 0

:erreur_net
echo ERREUR : téléchargement de Node.js impossible. Vérifie Internet, ou installe Node.js 20 depuis https://nodejs.org puis relance ce script.
goto fin
:erreur_node
echo ERREUR : l'installation de Node.js n'a pas abouti (droits administrateur ?). Installe-le depuis https://nodejs.org puis relance ce script.
goto fin
:erreur_source
echo ERREUR : dossier « source » introuvable à côté de ce script. Décompresse bien tout le fichier zip.
goto fin
:erreur_npm
echo ERREUR pendant npm install. Relance le script ; si ça recommence, envoie une capture de cette fenêtre.
goto fin
:erreur_build
echo ERREUR pendant la construction de l'application (antivirus ? place disque ?). Envoie une capture de cette fenêtre.
goto fin
:erreur_copie
echo ERREUR : copie impossible. Ferme Gabion Calepin Pro s'il est ouvert et relance.
goto fin
:fin
echo.
pause
exit /b 1

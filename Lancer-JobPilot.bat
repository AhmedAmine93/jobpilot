@echo off
setlocal
cd /d "%~dp0"
title JobPilot - Serveur prive
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 ou superieur est requis : https://nodejs.org/
  pause
  exit /b 1
)
if not defined PORT set "PORT=4375"
node scripts\doctor.mjs
if errorlevel 1 (
  echo Le diagnostic bloque le lancement. Corrige les erreurs ci-dessus.
  echo Voir INSTALLATION.md pour choisir un autre port ou installer Node.js 24.
  pause
  exit /b 1
)
set "PAGE=/"
if exist "desktop-ui\dist\browser\index.html" set "PAGE=/app/"
echo JobPilot va ouvrir ton espace prive dans ton navigateur.
echo Garde cette fenetre ouverte pour le suivi des candidatures.
echo Appuie sur CTRL+C pour arreter le serveur.
start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process ('http://localhost:' + $env:PORT + $env:PAGE)"
node server.mjs
pause

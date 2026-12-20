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
echo JobPilot va ouvrir ton espace prive dans ton navigateur.
echo Garde cette fenetre ouverte pour le suivi des candidatures.
echo Appuie sur CTRL+C pour arreter le serveur.
start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:4375'"
node server.mjs
pause

@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   Umbra II - creation de l'installeur Windows
echo ==============================================
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js n'est pas installe. Installe la version LTS, puis relance ce fichier.
  start https://nodejs.org
  pause
  exit /b 1
)
if not exist bin\llama-server.exe (
  echo.
  echo [1/3] Telechargement du moteur d'IA...
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\get-engine.ps1
  if errorlevel 1 ( echo Echec du telechargement du moteur. & pause & exit /b 1 )
)
echo.
echo [2/3] Installation des outils (quelques minutes)...
call npm install
if errorlevel 1 ( echo Echec de npm install. & pause & exit /b 1 )
echo.
echo [3/3] Creation de l'installeur...
call npx electron-builder --win nsis --publish never
if errorlevel 1 ( echo Echec. Si l'erreur parle de liens symboliques, active le Mode developpeur de Windows et relance. & pause & exit /b 1 )
echo.
echo Termine ! Ton installeur est dans le dossier "dist" : umbra-ii-setup.exe
explorer dist
pause

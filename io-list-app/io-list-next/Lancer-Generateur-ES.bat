@echo off
chcp 65001 >nul
title Generateur E/S Automate
set "PATH=%PATH%;C:\Program Files\nodejs"
cd /d "%~dp0"

echo ================================================
echo    Generateur E/S Automate
echo    Preparation (compilation de l'application)...
echo    Microsoft Edge s'ouvrira automatiquement.
echo    Laissez cette fenetre OUVERTE pendant l'usage.
echo    Fermez-la pour arreter l'application.
echo ================================================
echo.

rem Compile l'application en mode PRODUCTION (incremental grace au cache .next).
rem Le mode production evite l'overlay de developpement (boite rouge, sondes
rem sessionStorage) qui apparait dans certains navigateurs verrouilles / avec extensions.
echo Compilation en cours (peut prendre un moment au premier lancement)...
call npm run build
if errorlevel 1 (
  echo.
  echo [ERREUR] La compilation a echoue. Verifie le message ci-dessus.
  pause
  exit /b 1
)
echo.
echo Demarrage du serveur local (port 3000)...

rem Ouvre Microsoft Edge des que le serveur repond
rem (Edge = navigateur Chromium requis pour la boite "Enregistrer sous" de la generation)
start "" powershell -NoProfile -WindowStyle Hidden -Command "$u='http://localhost:3000'; for($i=0;$i -lt 120;$i++){ try{ [void](Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 2); try { Start-Process 'msedge.exe' $u } catch { Start-Process ('microsoft-edge:'+$u) }; break } catch { Start-Sleep -Milliseconds 800 } }"

call npm run start

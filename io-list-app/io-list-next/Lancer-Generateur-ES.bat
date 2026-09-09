@echo off
chcp 65001 >nul
title Generateur E/S Automate
set "PATH=%PATH%;C:\Program Files\nodejs"
cd /d "%~dp0"

echo ================================================
echo    Generateur E/S Automate
echo    Demarrage du serveur local (port 3000)...
echo    Microsoft Edge s'ouvrira automatiquement.
echo    Laissez cette fenetre OUVERTE pendant l'usage.
echo    Fermez-la pour arreter l'application.
echo ================================================
echo.

rem Ouvre Microsoft Edge des que le serveur repond
rem (Edge = navigateur Chromium requis pour la boite "Enregistrer sous" de la generation)
start "" powershell -NoProfile -WindowStyle Hidden -Command "$u='http://localhost:3000'; for($i=0;$i -lt 120;$i++){ try{ [void](Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 2); try { Start-Process 'msedge.exe' $u } catch { Start-Process ('microsoft-edge:'+$u) }; break } catch { Start-Sleep -Milliseconds 800 } }"

call npm run dev

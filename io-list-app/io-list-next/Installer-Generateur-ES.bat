@echo off
chcp 65001 >nul
title Installation - Generateur E/S Automate
setlocal
set "PATH=%PATH%;C:\Program Files\nodejs"
cd /d "%~dp0"

echo ================================================
echo    Installation - Generateur E/S Automate
echo ================================================
echo.

rem 1) Verifier / installer Node.js automatiquement
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js introuvable - tentative d'installation automatique...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-node.ps1"
  if errorlevel 1 (
    echo.
    echo [ERREUR] Node.js n'a pas pu etre installe automatiquement.
    echo Installe-le manuellement depuis https://nodejs.org puis relance ce script.
    start "" https://nodejs.org/fr/download
    echo.
    pause
    exit /b 1
  )
  rem Rafraichir le PATH de la session courante (le MSI l'ajoute au PATH systeme)
  set "PATH=%PATH%;C:\Program Files\nodejs"
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo [INFO] Node.js est installe mais pas encore visible dans cette fenetre.
    echo Ferme cette fenetre et relance l'installeur pour terminer.
    pause
    exit /b 1
  )
)
for /f "delims=" %%v in ('node -v') do echo Node.js detecte : %%v
echo.

rem 2) Installer les dependances
echo Installation des dependances ^(npm install^)...
call npm install
if errorlevel 1 (
  echo.
  echo [ERREUR] npm install a echoue. Verifie ta connexion internet et relance.
  pause
  exit /b 1
)
echo.

rem 3) Compiler l'application (mode production)
echo Compilation de l'application ^(npm run build^)...
call npm run build
if errorlevel 1 (
  echo.
  echo [ERREUR] La compilation a echoue. Verifie le message ci-dessus et relance.
  pause
  exit /b 1
)
echo.

rem 4) Creer un raccourci sur le Bureau
echo Creation du raccourci sur le Bureau...
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; $lnk=$w.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Generateur E-S.lnk')); $lnk.TargetPath=(Join-Path '%~dp0' 'Lancer-Generateur-ES.bat'); $lnk.WorkingDirectory='%~dp0'; $lnk.IconLocation='%SystemRoot%\System32\shell32.dll,13'; $lnk.Description='Generateur E/S Automate'; $lnk.Save()"
if errorlevel 1 (
  echo [Avertissement] Le raccourci n'a pas pu etre cree ^(sans gravite^).
) else (
  echo Raccourci "Generateur E-S" cree sur le Bureau.
)
echo.

echo ================================================
echo    Installation terminee.
echo    Double-clique "Generateur E-S" sur le Bureau
echo    ^(ou Lancer-Generateur-ES.bat^) pour demarrer.
echo ================================================
echo.

set /p launch="Lancer l'application maintenant ? (O/N) "
if /i "%launch%"=="O" start "" "%~dp0Lancer-Generateur-ES.bat"
endlocal

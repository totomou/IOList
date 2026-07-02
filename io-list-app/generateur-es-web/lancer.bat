@echo off
title Generateur E/S Automate - Web
color 0A

cd /d "%~dp0"

echo Verification de Node.js...
node --version >nul 2>nul
if errorlevel 1 (
    echo.
    echo [ERREUR] Node.js n'est pas installe.
    echo Telechargez et installez Node.js depuis https://nodejs.org
    pause
    exit /b 1
)

if not exist node_modules (
    echo Installation des dependances Node.js...
    call npm install
)

echo.
echo Demarrage du serveur sur http://localhost:3000
echo Pour arreter : Ctrl+C
echo.

start "" http://localhost:3000
node server.js
pause

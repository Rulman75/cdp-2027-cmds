@echo off
title Sistema CDP-2027 — CMDS Antofagasta
echo ============================================================
echo   CMDS Antofagasta — Sistema CDP-2027 (CGR IN4/2026)
echo   Iniciando servidor en http://localhost:3010
echo ============================================================
cd /d "%~dp0backend"
start "" http://localhost:3010
node server.js
pause

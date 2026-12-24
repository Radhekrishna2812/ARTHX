@echo off
title ARTHX Launcher (http://localhost:5000 - Neon Postgres)
set "PATH=C:\node-v26.15.1-win-x64;%PATH%"

echo ================================================
echo   ARTHX - Unified Server (Neon Postgres)
echo   URL: http://localhost:5000
echo ================================================
echo.

echo Starting ARTHX Server (Frontend + API + Neon Postgres) on http://localhost:5000...
start "ARTHX Server (localhost:5000)" cmd /k "cd /d D:\ARTHX\backend && set PATH=C:\node-v26.15.1-win-x64;%PATH% && npm.cmd run dev"

timeout /t 3 >nul
start http://localhost:5000
echo.
echo ARTHX is running!
echo   Website:  http://localhost:5000
echo   API:      http://localhost:5000/api/health
echo   Database: Neon Serverless Postgres (long-morning-68324216)
pause

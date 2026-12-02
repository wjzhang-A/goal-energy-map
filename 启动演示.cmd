@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Please install Node.js 22 or later first. & pause & exit /b 1)
if not exist node_modules (call npm install & if errorlevel 1 exit /b 1)
start "" "http://127.0.0.1:4339/demo.html"
node scripts/demo.mjs
pause

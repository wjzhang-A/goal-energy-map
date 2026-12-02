@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Please install Node.js 22 or later first. & pause & exit /b 1)
if not exist node_modules (call npm install & if errorlevel 1 exit /b 1)
set GOAL_MAP_OPEN=1
node scripts/demo.mjs
pause

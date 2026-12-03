@echo off
setlocal
title Studio Teleprompter Server
cd /d "%~dp0"

set "NODE_EXE=%~dp0runtime\node.exe"
if not exist "%NODE_EXE%" (
  where node >nul 2>&1
  if errorlevel 1 (
    echo ERROR: Neither runtime\node.exe nor system Node.js was found.
    echo Please copy the complete Teleprompter folder including runtime\node.exe, or install Node.js from https://nodejs.org
    pause
    exit /b 1
  )
  set "NODE_EXE=node"
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo ERROR: Failed to install dependencies.
    pause
    exit /b 1
  )
)

if not exist "dist\server\server\index.js" (
  echo Building Studio Teleprompter...
  call npm run build
  if errorlevel 1 (
    echo ERROR: Build failed.
    pause
    exit /b 1
  )
)

echo.
echo Starting Studio Teleprompter using %NODE_EXE%
echo Opening http://localhost:3000 in 2 seconds...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
"%NODE_EXE%" dist\server\server\index.js
pause

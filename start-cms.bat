@echo off
setlocal enabledelayedexpansion
title StarWave Events Platform

:: ─── Auto-elevate to Administrator ───────────────────────────────────────────
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Requesting Administrator access ^(needed for ports 80, 443 and certificate trust^)...
    powershell -NoProfile -Command "Start-Process -FilePath cmd.exe -ArgumentList '/c cd /d ""%~dp0starwave"" && start-cms.bat' -Verb RunAs"
    exit /b
)
:: ─────────────────────────────────────────────────────────────────────────────

echo ==================================================
echo  StarWave Events - Cloud Event Management Platform
echo  URL: https://d30nf10rxw3cm5.cloudfront.net/
echo ==================================================
echo.

:: Navigate to starwave subdirectory if running from repo root
if exist "starwave\server.js" (
    cd /d "%~dp0starwave"
)

:: Stop any leftover node server on our ports
echo [INFO] Clearing any previous server instances...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":8080 " ^| findstr LISTENING') do taskkill /PID %%a /F >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":443 " ^| findstr LISTENING') do taskkill /PID %%a /F >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr " :80 " ^| findstr LISTENING') do taskkill /PID %%a /F >nul 2>&1

:: Add hosts mapping if not already present
findstr /i "d30nf10rxw3cm5.cloudfront.net" "%SystemRoot%\System32\drivers\etc\hosts" >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Mapping d30nf10rxw3cm5.cloudfront.net ^> 127.0.0.1 in hosts file...
    echo.>> "%SystemRoot%\System32\drivers\etc\hosts"
    echo 127.0.0.1 d30nf10rxw3cm5.cloudfront.net>> "%SystemRoot%\System32\drivers\etc\hosts"
    echo [INFO] Host mapping added.
) else (
    echo [INFO] Host mapping already present.
)

:: Generate and trust the SSL certificate (runs silently elevated)
echo [INFO] Setting up trusted SSL certificate...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0starwave\ssl\setup-cert.ps1" -SslDir "%~dp0starwave\ssl"
echo [INFO] SSL certificate ready.

:: Install dependencies if missing
if exist "starwave\node_modules" goto :start_server
echo [INFO] Installing dependencies...
cd /d "%~dp0starwave"
call npm install
cd /d "%~dp0"

:start_server
cd /d "%~dp0starwave"

:: Launch browser 3 seconds after server starts
start /b cmd /c "timeout /t 3 /nobreak >nul && start https://d30nf10rxw3cm5.cloudfront.net/"

echo.
echo [INFO] StarWave server starting...
echo.
echo   HTTPS  ^>  https://d30nf10rxw3cm5.cloudfront.net/
echo   HTTP   ^>  http://d30nf10rxw3cm5.cloudfront.net/
echo   Local  ^>  http://127.0.0.1:8080/
echo.
echo   Login: admin@techinnovations.com / Admin@12345
echo.
echo  Press Ctrl+C to stop the server.
echo ==================================================
echo.

node server.js

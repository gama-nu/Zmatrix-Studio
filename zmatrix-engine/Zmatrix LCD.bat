@echo off
setlocal
rem Zmatrix LCD: muestra en la pantalla el diseno activo (el ultimo que abriste o guardaste en Zmatrix Studio)
rem sin abrir el editor. Usa poca CPU. Cierra esta ventana o pulsa Ctrl+C para soltar el LCD.

rem 1) Permisos de administrador (LibreHardwareMonitor y los FPS de juegos los necesitan)
net session >nul 2>&1
if errorlevel 1 (
  echo Pidiendo permisos de administrador...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

rem 2) Buscar node.exe (por su nombre completo: asi Windows nunca abre zmatrix.js con Windows Script Host)
set "NODO="
for /f "delims=" %%i in ('where node.exe 2^>nul') do if not defined NODO set "NODO=%%i"
if not defined NODO if exist "%ProgramFiles%\nodejs\node.exe" set "NODO=%ProgramFiles%\nodejs\node.exe"
if not defined NODO if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODO=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODO if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODO=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODO if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" set "NODO=%NVM_SYMLINK%\node.exe"
if not defined NODO (
  echo No encontre node.exe. Instala Node.js desde https://nodejs.org o revisa que este en el PATH.
  pause
  exit /b 1
)

rem 3) Correr el motor con el diseno activo
cd /d "%~dp0"
title Zmatrix LCD
echo Node: "%NODO%"
"%NODO%" "%~dp0zmatrix.js" correr activo
echo.
echo El motor se detuvo. El LCD vuelve a su logo.
pause

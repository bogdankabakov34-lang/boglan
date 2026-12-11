@echo off
chcp 65001 >nul
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo [Ошибка] Node.js не найден. Установите Node.js 18+ с https://nodejs.org
  pause
  exit /b 1
)
node "%~dp0bin\ollamacode.js" %*
endlocal

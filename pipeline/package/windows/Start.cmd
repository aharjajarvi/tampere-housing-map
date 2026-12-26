@echo off
rem Starts the routing engine, which also serves the app, and opens the browser.
rem Made by "npm run package" from pipeline/package/windows/.
setlocal
chcp 65001 >nul
title Tampere housing map
cd /d "%~dp0"

rem The port stays the same: browsers keep profiles and homes by address.
set "ADDRESS=http://127.0.0.1:{{port}}"
set "SYSTEM=%SystemRoot%\System32"
set "CURL=%SYSTEM%\curl.exe"
set "LOG=%TEMP%\tampere-housing-map.log"

if not exist "engine\data\tt.bin" goto not_extracted
if not exist "%CURL%" goto too_old

rem 7 means that nothing answers there, so the port is free.
"%CURL%" -s -m 10 --noproxy * -o nul "%ADDRESS%/build.txt"
if %ERRORLEVEL% equ 7 goto start
"%CURL%" -s -m 10 --noproxy * "%ADDRESS%/build.txt" | "%SYSTEM%\findstr.exe" /b /c:"{{id}}" >nul
if errorlevel 1 goto taken
start "" "%ADDRESS%/"
exit /b 0

:start
echo.
echo   Asuntokartta käynnistyy ja avautuu selaimeen.
echo   Pidä tämä ikkuna auki. Kun suljet sen, kartta sammuu.
echo.
echo   The housing map is starting and will open in your browser.
echo   Keep this window open. Closing it stops the map.
echo.
start "" /b "%SYSTEM%\cmd.exe" /c engine\open-when-ready.cmd
engine\motis.exe server -d engine/data >"%LOG%" 2>&1
echo   Kartta sammui. Lisätietoja / The map stopped. Details:
echo   %LOG%
goto end

:not_extracted
echo.
echo   Pura ensin koko zip-tiedosto: napsauta sitä hiiren oikealla ja valitse "Pura kaikki".
echo   Extract the whole zip file first: right-click it and choose "Extract All".
goto end

:too_old
echo.
echo   Tarvitaan Windows 10 (versio 1803) tai uudempi.
echo   Windows 10 (version 1803) or newer is needed.
goto end

:taken
echo.
echo   Toinen ohjelma tai kartan toinen versio on jo käynnissä osoitteessa %ADDRESS%.
echo   Sulje se ja yritä uudelleen.
echo.
echo   Another program, or another version of the map, is already running at %ADDRESS%.
echo   Close it and try again.
goto end

:end
echo.
pause
exit /b 1

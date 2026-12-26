@echo off
rem Run by Start.cmd: opens the browser once the engine answers. Gives up when it has stopped.
:wait
"%SYSTEM%\ping.exe" -n 2 127.0.0.1 >nul
"%CURL%" -s -f -m 5 --noproxy * -o nul "%ADDRESS%/api/v1/health"
if not errorlevel 1 goto ready
"%SYSTEM%\tasklist.exe" /fi "imagename eq motis.exe" 2>nul | "%SYSTEM%\findstr.exe" /i "motis.exe" >nul
if errorlevel 1 exit
goto wait

:ready
start "" "%ADDRESS%/"
exit

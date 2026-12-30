@echo off
setlocal
title Tanglaw check
cd /d "%~dp0"
if not exist "Tanglaw.exe" (
  echo Put this file in the same folder as Tanglaw.exe, then open it again.
  pause
  exit /b 1
)
set "R=%~dp0Tanglaw report.txt"
set "D=%APPDATA%\Tanglaw"
set "C=%TEMP%\tanglaw-engine.txt"
echo This closes Tanglaw, opens it again, and writes down what happens.
echo It takes about 40 seconds. Please wait.
del "%C%" >nul 2>&1
echo TANGLAW REPORT %DATE% %TIME% > "%R%"
ver >> "%R%"
echo Folder: %CD% >> "%R%"
echo. >> "%R%"
echo [1] Already running >> "%R%"
tasklist /fi "imagename eq Tanglaw.exe" >> "%R%" 2>&1
taskkill /f /im Tanglaw.exe >nul 2>&1
echo. >> "%R%"
echo [2] App version and files >> "%R%"
findstr version "resources\app\package.json" >> "%R%"
dir /a-d . resources resources\app resources\app\app resources\app\data >> "%R%" 2>&1
echo. >> "%R%"
echo [3] Opening Tanglaw >> "%R%"
start "" "Tanglaw.exe" --enable-logging=file "--log-file=%C%"
ping -n 6 127.0.0.1 >nul
echo After 5 seconds: >> "%R%"
tasklist /fi "imagename eq Tanglaw.exe" >> "%R%" 2>&1
ping -n 26 127.0.0.1 >nul
echo After 30 seconds: >> "%R%"
tasklist /v /fi "imagename eq Tanglaw.exe" >> "%R%" 2>&1
echo. >> "%R%"
echo [4] Tanglaw log >> "%R%"
if exist "%D%\log.txt" (type "%D%\log.txt" >> "%R%") else (echo none, the app code never ran or this is version 0.5.1 or older>> "%R%")
echo. >> "%R%"
echo [5] Engine log >> "%R%"
if exist "%C%" (type "%C%" >> "%R%") else (echo none>> "%R%")
echo. >> "%R%"
echo [6] Windows >> "%R%"
powershell -NoProfile -Command "$t=(Get-Date).AddHours(-3); 'Graphics:'; Get-CimInstance Win32_VideoController | ForEach-Object { '  ' + $_.Name + '  driver ' + $_.DriverVersion }; 'Smart App Control: ' + (Get-MpComputerStatus).SmartAppControlState; 'Antivirus:'; Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | ForEach-Object { '  ' + $_.displayName }; 'Crashes:'; Get-WinEvent -FilterHashtable @{LogName='Application';StartTime=$t;Id=1000,1001,1002} -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'Tanglaw' } | Select-Object -First 5 | ForEach-Object { '  ' + $_.TimeCreated + ' ' + $_.Message }; 'Blocked by Defender:'; Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational';StartTime=$t;Id=1116,1117,1121} -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'Tanglaw' } | Select-Object -First 5 | ForEach-Object { '  ' + $_.TimeCreated + ' ' + $_.Message }; 'Blocked by Windows policy:'; Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-CodeIntegrity/Operational';StartTime=$t} -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'Tanglaw' } | Select-Object -First 5 | ForEach-Object { '  ' + $_.TimeCreated + ' ' + $_.Message }" >> "%R%" 2>&1
echo END >> "%R%"
echo.
echo Done. The report is "Tanglaw report.txt" in this folder.
if not "%1"=="quiet" start "" notepad "%R%"

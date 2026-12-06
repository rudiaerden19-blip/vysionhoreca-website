@echo off
setlocal EnableExtensions
title Vysion — alles verwijderen (kassa-PC)
color 0C

echo.
echo  ============================================================
echo   VYSION WEG — processen, mappen, snelkoppelingen EN
echo   Windows "Geinstalleerde apps" (ook als Uninstall.exe ontbreekt)
echo  ============================================================
echo.
pause

echo [1/6] Agent-processen stoppen...
taskkill /F /IM "Vysion Print Agent.exe" >nul 2>&1
taskkill /F /IM "Vysion Retail Print Agent.exe" >nul 2>&1
timeout /t 2 /nobreak >nul
echo OK.

echo [2/6] Watchdog-taak...
schtasks /Delete /TN "VysionPrintAgentWatchdog" /F >nul 2>&1
echo OK.

echo [3/6] Installatiemappen wissen...
set "DIRS=%LOCALAPPDATA%\Programs\vysion-print-agent"
set "DIRS=%DIRS%|%LOCALAPPDATA%\Programs\Vysion Print Agent"
set "DIRS=%DIRS%|%LOCALAPPDATA%\Programs\Vysion Retail Print Agent"
set "DIRS=%DIRS%|%LOCALAPPDATA%\VysionPrintAgent"
set "DIRS=%DIRS%|%APPDATA%\vysion-print-agent"
set "DIRS=%DIRS%|%APPDATA%\Vysion Print Agent"
set "DIRS=%DIRS%|%APPDATA%\Vysion Retail Print Agent"
for %%D in ("%LOCALAPPDATA%\Programs\vysion-print-agent" "%LOCALAPPDATA%\Programs\Vysion Print Agent" "%LOCALAPPDATA%\Programs\Vysion Retail Print Agent" "%LOCALAPPDATA%\VysionPrintAgent" "%APPDATA%\vysion-print-agent" "%APPDATA%\Vysion Print Agent" "%APPDATA%\Vysion Retail Print Agent") do (
  if exist %%~D (
    echo     - %%~D
    rd /s /q %%~D 2>nul
  )
)
echo OK.

echo [4/6] Bureaublad + startmenu snelkoppelingen...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$desk = [Environment]::GetFolderPath('Desktop');" ^
  "Get-ChildItem -LiteralPath $desk -Filter '*.lnk' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'Vysion' } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue };" ^
  "$pub = [Environment]::GetFolderPath('CommonDesktopDirectory');" ^
  "Get-ChildItem -LiteralPath $pub -Filter '*.lnk' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'Vysion' } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue };" ^
  "$sm = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs';" ^
  "Get-ChildItem -LiteralPath $sm -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'Vysion' -or $_.DirectoryName -match 'Vysion' } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue };" ^
  "$vdir = Join-Path $sm 'Vysion'; if (Test-Path -LiteralPath $vdir) { Remove-Item -LiteralPath $vdir -Recurse -Force -ErrorAction SilentlyContinue }"
echo OK.

echo [5/6] Autostart register...
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "VysionPrintAgent" /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "Vysion Print Agent" /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "vysion-print-agent" /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "Vysion Retail Print Agent" /f >nul 2>&1
echo OK.

echo [6/6] Geinstalleerde apps (spook Vysion) uit register...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$bases = @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall');" ^
  "foreach ($base in $bases) { if (-not (Test-Path -LiteralPath $base)) { continue }; Get-ChildItem -LiteralPath $base -ErrorAction SilentlyContinue | ForEach-Object { $p = Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue; $dn = $p.DisplayName; if ($dn -and ($dn -like '*Vysion*')) { Write-Host ('    register weg: ' + $dn); Remove-Item -LiteralPath $_.PSPath -Recurse -Force -ErrorAction SilentlyContinue } } };" ^
  "foreach ($ek in @('HKCU:\Software\com.vysionhoreca.printagent','HKCU:\Software\com.vysionhoreca.retailprintagent','HKLM:\Software\com.vysionhoreca.printagent','HKLM:\Software\com.vysionhoreca.retailprintagent')) { if (Test-Path -LiteralPath $ek) { Remove-Item -LiteralPath $ek -Recurse -Force -ErrorAction SilentlyContinue; Write-Host ('    register weg: ' + $ek) } }"

echo.
echo  ============================================================
echo   KLAAR. Sluit Instellingen - Geinstalleerde apps en open
echo   opnieuw — Vysion zou WEG moeten zijn.
echo.
echo   Daarna EENMAAL installeren vanaf USB:
echo   Vysion-Retail-Print-Agent\Setup\2.0.21-retail setup
echo  ============================================================
echo.
pause
endlocal
@echo off
rem LAST 100 LITRES - build and automated tests on an Intel Windows PC
cd /d "%~dp0"
echo === Intel CPU ===
wmic cpu get name
echo === Node ===
node -v || (echo Node.js 18+ is required: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
echo === Build ===
node build.mjs || goto fail
copy /y dist\index.html intel\last-100-litres.html >nul
echo === Test 1: full 72-hour playthrough ===
node tests\full-72h.mjs > test-log-full-72h.txt 2>&1
echo === Test 2-4: conspiracy paths expose / exploit / hide ===
node tests\conspiracy-path.mjs expose  > test-log-expose.txt 2>&1
node tests\conspiracy-path.mjs exploit > test-log-exploit.txt 2>&1
node tests\conspiracy-path.mjs hide    > test-log-hide.txt 2>&1
echo === Test 5: endings G H I ===
node tests\endings-ghi.mjs > test-log-endings.txt 2>&1
echo === Test 6: The First Rain finale (rain catch, rebuild, 2052, message) ===
node tests\first-rain.mjs > test-log-first-rain.txt 2>&1
echo Done. Logs: test-log-*.txt, screenshots: test-shots\
pause
exit /b 0
:fail
echo Build failed.
pause

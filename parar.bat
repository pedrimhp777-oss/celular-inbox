@echo off
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :8099 ^| findstr LISTENING') do taskkill /f /pid %%a
echo Servidor parado.
pause
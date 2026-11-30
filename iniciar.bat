@echo off
cd /d "%~dp0"
title Celular Inbox - feche esta janela para parar
echo Abrindo o servidor. Para parar, feche esta janela.
node server.js
pause
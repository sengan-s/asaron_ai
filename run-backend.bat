@echo off
title Asaron Backend Server (http://127.0.0.1:8787)
cd /d "%~dp0"
echo Starting Asaron Backend on http://127.0.0.1:8787 ...
echo Make sure server\.env has your LLM_API_KEY set.
call npm.cmd run server
pause

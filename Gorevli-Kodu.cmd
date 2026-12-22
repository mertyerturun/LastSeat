@echo off
cd /d "%~dp0"
docker compose exec -T app node src/staff.js
pause

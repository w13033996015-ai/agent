@echo off
cd /d "%~dp0.."
".venv\Scripts\python.exe" -m uvicorn gateway.main:app --host 0.0.0.0 --port 8000 >> "data\gateway-service.log" 2>&1

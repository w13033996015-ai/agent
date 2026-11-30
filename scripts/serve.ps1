$ErrorActionPreference = "Stop"
Set-Location -LiteralPath (Join-Path $PSScriptRoot "..")
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$log = Join-Path $root "data\gateway-service.log"
$python = Join-Path $root ".venv\Scripts\python.exe"

& $python -m uvicorn gateway.main:app --host 0.0.0.0 --port 8000 *>> $log

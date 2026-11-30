param(
    [int]$Port = 8000,
    [switch]$NoReload,
    [switch]$SkipInstall,
    [string]$IndexUrl = "https://pypi.tuna.tsinghua.edu.cn/simple"
)

$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
chcp 65001 | Out-Null
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw "未找到 Python。请先安装 Python 3.10+，并勾选 Add to PATH。"
}

if (-not (Test-Path ".venv\Scripts\python.exe")) {
    Write-Host "[1/3] 创建虚拟环境 .venv ..." -ForegroundColor Cyan
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw "创建虚拟环境失败" }
}

$python = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"

if (-not $SkipInstall) {
    Write-Host "[2/3] 安装依赖（首次会下载约 40MB 的 FFmpeg，请耐心等待）..." -ForegroundColor Cyan
    & $python -m pip install --upgrade pip --quiet -i $IndexUrl
    & $python -m pip install -r requirements.txt -i $IndexUrl
    if ($LASTEXITCODE -ne 0) { throw "依赖安装失败，请检查网络或换一个 pip 镜像：.\start.ps1 -IndexUrl https://pypi.org/simple" }
} else {
    Write-Host "[2/3] 跳过依赖安装" -ForegroundColor DarkGray
}

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "已根据 .env.example 创建 .env" -ForegroundColor Yellow
}
if (-not (Test-Path "assets\bgm")) {
    New-Item -ItemType Directory -Path "assets\bgm" -Force | Out-Null
}

Write-Host ""
Write-Host "[3/3] 启动渲染网关" -ForegroundColor Cyan
Write-Host "      本机面板: http://localhost:$Port" -ForegroundColor Green
Write-Host "      Dify 容器内访问: http://host.docker.internal:$Port" -ForegroundColor Green
Write-Host "      API 文档: http://localhost:$Port/docs" -ForegroundColor Green
Write-Host ""

# 提示 Docker / Dify 状态，不阻塞启动
try {
    $dockerOk = (docker info 2>$null) -ne $null
    if (-not $dockerOk) {
        Write-Host "提示：Docker Desktop 似乎未启动，Dify 暂时无法调用网关。" -ForegroundColor Yellow
    }
} catch {
    Write-Host "提示：未检测到运行中的 Docker，Dify 暂时无法调用网关。" -ForegroundColor Yellow
}

$uvicornArgs = @(
    "-m", "uvicorn", "gateway.main:app",
    "--host", "0.0.0.0",
    "--port", "$Port"
)
if (-not $NoReload) {
    $uvicornArgs += "--reload"
}

& $python @uvicornArgs

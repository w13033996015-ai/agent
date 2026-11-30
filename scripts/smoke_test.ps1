param(
    [string]$BaseUrl = "http://localhost:8000",
    [switch]$NoOpen
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "检查网关 $BaseUrl ..." -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "$BaseUrl/health" -TimeoutSec 10
Write-Host "网关正常 · FFmpeg: $($health.ffmpeg)" -ForegroundColor Green

$jsonPath = Join-Path $PSScriptRoot "..\samples\episode_demo.json"
$payload = Get-Content -LiteralPath $jsonPath -Raw -Encoding UTF8
$bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)

Write-Host "提交渲染任务 ..." -ForegroundColor Cyan
$job = Invoke-RestMethod `
    -Method Post `
    -Uri "$BaseUrl/api/v1/episodes/jobs" `
    -ContentType "application/json; charset=utf-8" `
    -Body $bytes

Write-Host "任务 ID: $($job.id)" -ForegroundColor DarkGray

$deadline = (Get-Date).AddMinutes(10)
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    $current = Invoke-RestMethod -Uri "$BaseUrl/api/v1/episodes/jobs/$($job.id)"
    Write-Host ("  {0,3}%  {1}" -f $current.progress, $current.message)

    if ($current.status -eq "succeeded") {
        Write-Host ""
        Write-Host "渲染完成: $($current.preview_url)" -ForegroundColor Green
        Write-Host "时长: $($current.duration) 秒 · 镜头: $($current.shots.Count) 个"
        if (-not $NoOpen) {
            Start-Process $current.preview_url
        }
        exit 0
    }
    if ($current.status -eq "failed") {
        Write-Host "渲染失败: $($current.error)" -ForegroundColor Red
        exit 1
    }
}

throw "等待超时，请到 $BaseUrl 查看任务状态。"

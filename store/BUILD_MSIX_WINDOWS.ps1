# One-click Windows build script for Player Plus (NSIS EXE + Portable EXE + Microsoft Store AppX/MSIX)
# Run on Windows 10/11 with Node.js 20+ installed:
#   powershell -ExecutionPolicy Bypass -File .\store\BUILD_MSIX_WINDOWS.ps1

param(
    [string]$IdentityName = "PlayerPlusStudio.PlayerPlusCinema",
    [string]$Publisher = "CN=00000000-0000-0000-0000-000000000000",
    [string]$PublisherDisplayName = "Player Plus Studio"
)

$ErrorActionPreference = "Stop"
Write-Host "=== Building Player Plus Windows & Microsoft Store Packages ===" -ForegroundColor Yellow

# Ensure we run from project root
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing npm dependencies..." -ForegroundColor Cyan
    npm install
}

Write-Host "Building NSIS installer, Portable EXE, and Store AppX package..." -ForegroundColor Cyan
npx electron-builder --win nsis portable appx --x64 --publish never `
    -c.appx.identityName="$IdentityName" `
    -c.appx.publisher="$Publisher" `
    -c.appx.publisherDisplayName="$PublisherDisplayName"

Write-Host ""
Write-Host "DONE! Output packages are inside the .\release\ folder:" -ForegroundColor Green
Get-ChildItem .\release | Where-Object { $_.Extension -in ".exe", ".appx", ".msix" } | Select-Object Name, Length
Write-Host ""
Write-Host "TIP: For Microsoft Store upload, upload the .appx/.msix package in Partner Center." -ForegroundColor Yellow
Write-Host "Microsoft Store automatically re-signs MSIX/AppX packages — no paid certificate required!" -ForegroundColor Yellow

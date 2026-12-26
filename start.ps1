# Windows için başlatıcı. Kullanım: powershell -ExecutionPolicy Bypass -File start.ps1
Set-Location $PSScriptRoot

# Sanal ortam yoksa oluştur, eksik paketleri yükle
if (-not (Test-Path "backend\.venv")) {
    python -m venv backend\.venv
}
Write-Host "Paketler kontrol ediliyor..."
& "backend\.venv\Scripts\python.exe" -m pip install -q -r backend\requirements.txt
if ($LASTEXITCODE -ne 0) {
    Write-Host "HATA: Python paketleri yüklenemedi."
    exit 1
}

# Backend'i ayrı pencerede başlat
Start-Process powershell -WorkingDirectory "$PSScriptRoot\backend" -ArgumentList "-NoExit", "-Command", ".venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
Write-Host "Backend:  http://localhost:8000"

# Frontend klasörü varsa ayrı pencerede başlat
if (Test-Path "frontend\package.json") {
    Start-Process powershell -WorkingDirectory "$PSScriptRoot\frontend" -ArgumentList "-NoExit", "-Command", "npm.cmd install; npm.cmd run dev"
    Write-Host "Frontend: http://localhost:5173"
} else {
    Write-Host "UYARI: frontend klasörü yok, sadece backend başlatıldı."
}

Write-Host "Durdurmak için açılan pencereleri kapatın."

#!/bin/bash
# Mac/Linux için başlatıcı. Kullanım: bash start.sh
cd "$(dirname "$0")"

# Sanal ortam yoksa oluştur, eksik paketleri yükle
if [ ! -d backend/.venv ]; then
  python3 -m venv backend/.venv
fi
echo "Paketler kontrol ediliyor..."
if ! backend/.venv/bin/python -m pip install -q -r backend/requirements.txt; then
  echo "HATA: Python paketleri yüklenemedi."
  exit 1
fi

# Ctrl+C ile çıkınca frontend de kapansın
trap "kill 0" EXIT

# Frontend klasörü varsa arka planda başlat
if [ -f frontend/package.json ]; then
  (cd frontend && npm install && npm run dev) &
  echo "Frontend: http://localhost:5173"
else
  echo "UYARI: frontend klasörü yok, sadece backend başlatılıyor."
fi

echo "Backend:  http://localhost:8000"
echo "Durdurmak için Ctrl+C"
cd backend
.venv/bin/python -m uvicorn app.main:app --reload --port 8000

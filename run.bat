@echo off
echo Proje gelistirme sunucusu baslatiliyor...
echo.
echo Tarayicida http://localhost:8085 adresi acilacak.
echo Sunucuyu kapatmak icin bu pencerede Ctrl+C tuslarina basabilirsiniz.
echo.

:: Port parametresini kesinlestirmek ve npx'in port degisimini zorlamak icin --port argumani kullanildi
call npx --yes http-server -p 8085 -o /index.html

if %errorlevel% neq 0 (
    echo.
    echo [HATA] Sunucu baslatilamadi! 8085 portu da dolu olabilir.
    echo.
)

pause

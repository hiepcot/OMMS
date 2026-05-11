@echo off
chcp 65001 >nul
echo ======================================================
echo   THIẾT LẬP MARKITDOWN CHO MÁY TÍNH MỚI
echo ======================================================
echo.

REM 1. Kiểm tra Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [LỖI] Máy này chưa cài Python!
    echo Vui lòng tải và cài Python tại python.org trước khi chạy file này.
    pause
    exit /b
)

echo [+] Đang kiểm tra và cài đặt thư viện MarkItDown...
pip install "markitdown[pdf, docx, pptx]"

echo [+] Đang cài đặt thư viện cho Enhanced Mode (Tracked Changes)...
pip install lxml python-docx

echo.
echo [+] Đang tự động tạo Shortcut vào menu "Send To"...
set "TARGET_PATH=%~dp0convert.bat"
set "SHORTCUT_PATH=%APPDATA%\Microsoft\Windows\SendTo\MarkItDown Converter.lnk"

powershell -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut('%SHORTCUT_PATH%');$s.TargetPath='%TARGET_PATH%';$s.Save()"

echo.
echo ======================================================
echo   THIẾT LẬP HOÀN TẤT!
echo ======================================================
echo - Bạn có thể Chuột phải vào bất kỳ file nào và chọn 'Send to'.
echo - Bạn thấy 'MarkItDown Converter' là đã thành công.
echo ======================================================
echo.
pause

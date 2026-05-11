@echo off
chcp 65001 > nul
setlocal

:: =========================================================
::  SCRIPT CÀI ĐẶT MARKDOWN TO WORD CONVERTER v2.0
:: =========================================================

color 0B

cls
echo.
echo  ╔══════════════════════════════════════════════════════════════╗
echo  ║                                                              ║
echo  ║              SETUP - MD TO WORD CONVERTER v2.0               ║
echo  ║                                                              ║
echo  ╚══════════════════════════════════════════════════════════════╝
echo.

echo  ⚙️  Đang kiểm tra môi trường...
echo.

:: Kiểm tra Node.js
echo  [1/3] Kiểm tra Node.js...
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo  ❌ Node.js chưa được cài đặt!
    echo.
    echo  Vui lòng:
    echo  1. Tải Node.js tại: https://nodejs.org
    echo  2. Cài đặt phiên bản LTS (Long Term Support^)
    echo  3. Khởi động lại máy tính
    echo  4. Chạy lại file setup.bat này
    echo.
    pause
    exit /b 1
)

:: Hiển thị phiên bản Node.js
for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
echo  ✅ Node.js: %NODE_VERSION%

:: Kiểm tra npm
echo  [2/3] Kiểm tra npm...
where npm >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo  ❌ npm chưa được cài đặt!
    echo  (npm thường đi kèm với Node.js, vui lòng cài lại Node.js^)
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i
echo  ✅ npm: %NPM_VERSION%

:: Cài đặt dependencies
echo  [3/3] Cài đặt dependencies...
echo.

cd /d "%~dp0"

if exist "package.json" (
    echo  📦 Đang cài đặt docx-js và các thư viện cần thiết...
    echo.
    
    call npm install
    
    if !ERRORLEVEL! EQU 0 (
        echo.
        echo  ╔══════════════════════════════════════════════════════════════╗
        echo  ║                                                              ║
        echo  ║  ✅ CÀI ĐẶT THÀNH CÔNG!                                      ║
        echo  ║                                                              ║
        echo  ║  Bạn có thể bắt đầu sử dụng:                                 ║
        echo  ║  • Kéo thả file .md vào convert.bat                          ║
        echo  ║  • Hoặc: node md_to_docx_converter.js your-file.md           ║
        echo  ║                                                              ║
        echo  ╚══════════════════════════════════════════════════════════════╝
        echo.
    ) else (
        echo.
        echo  ❌ Lỗi khi cài đặt dependencies!
        echo.
        echo  Vui lòng thử:
        echo  1. Mở Command Prompt với quyền Administrator
        echo  2. Chạy lại: npm install
        echo.
    )
) else (
    echo  ❌ Không tìm thấy package.json!
    echo  Vui lòng đảm bảo các file sau cùng thư mục:
    echo  • setup.bat
    echo  • convert.bat
    echo  • md_to_docx_converter.js
    echo  • package.json
    echo.
)

pause

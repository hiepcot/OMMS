@echo off
chcp 65001 >nul
echo ======================================================
echo   THIET LAP MD TO DOCX CONVERTER CHO MAY TINH MOI
echo ======================================================
echo.

REM 1. Kiem tra Node.js
echo [BUOC 1/3] Kiem tra Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo [LOI] May nay chua cai Node.js!
    echo.
    echo Vui long tai va cai Node.js tai: https://nodejs.org
    echo Sau do chay lai file nay.
    echo.
    pause
    exit /b
)

for /f "tokens=*" %%i in ('node --version') do set NODE_VER=%%i
echo [OK] Da cai Node.js %NODE_VER%
echo.

REM 2. Cai dat dependencies
echo [BUOC 2/3] Cai dat thu vien Node.js...
set "CORE_DIR=%~dp0core"

if not exist "%CORE_DIR%" (
    echo [LOI] Khong tim thay thu muc core!
    pause
    exit /b
)

cd /d "%CORE_DIR%"
echo Dang cai dat dependencies (co the mat vai phut)...
call npm install

if errorlevel 1 (
    echo.
    echo [LOI] Loi khi cai dat dependencies!
    echo Vui long kiem tra ket noi mang va thu lai.
    echo.
    cd /d "%~dp0"
    pause
    exit /b
)

echo [OK] Cai dat dependencies thanh cong!
echo.

cd /d "%~dp0"

REM 3. Tao SendTo shortcut
echo [BUOC 3/3] Tao shortcut vao menu "Send To"...
set "TARGET_PATH=%~dp0convert.bat"
set "SHORTCUT_PATH=%APPDATA%\Microsoft\Windows\SendTo\MD to DOCX Converter.lnk"

powershell -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut('%SHORTCUT_PATH%');$s.TargetPath='%TARGET_PATH%';$s.Save()"

if exist "%SHORTCUT_PATH%" (
    echo [OK] Tao shortcut thanh cong!
) else (
    echo [CANH BAO] Khong the tao shortcut tu dong.
    echo Ban co the tao thu cong bang cach:
    echo 1. Chuot phai vao convert.bat ^> Tao shortcut
    echo 2. Di chuyen shortcut vao: %APPDATA%\Microsoft\Windows\SendTo\
)
echo.

REM 4. Tao thu muc Input va Output
echo [BUOC 4/4] Tao thu muc Input va Output...
if not exist "%~dp0Input" mkdir "%~dp0Input"
if not exist "%~dp0Output" mkdir "%~dp0Output"
echo [OK] Tao thu muc thanh cong!
echo.

echo ======================================================
echo   THIET LAP HOAN TAT!
echo ======================================================
echo.
echo CAC CACH SU DUNG:
echo.
echo 1. DOUBLE-CLICK:
echo    - Dat file .md vao thu muc Input
echo    - Double-click vao convert.bat
echo    - File .docx se xuat hien trong thu muc Output
echo.
echo 2. KEO THA:
echo    - Keo file .md vao convert.bat
echo    - File .docx se luu ben canh file nguon
echo.
echo 3. SEND TO:
echo    - Chuot phai vao file .md
echo    - Chon "Send to" ^> "MD to DOCX Converter"
echo    - File .docx se luu ben canh file nguon
echo.
echo ======================================================
echo.
pause

@echo off
setlocal enabledelayedexpansion
chcp 65001 > nul
color 0A

:: =========================================================
::  CONG CU CHUYEN DOI MARKDOWN SANG WORD v3.1 (DEBUG MODE)
:: =========================================================

echo.
echo  [DEBUG] Script path: %~dp0
echo  [DEBUG] Input arguments: "%*"
echo.

set "ROOT_DIR=%~dp0"
set "CORE_DIR=%ROOT_DIR%core\"
set "INPUT_DIR=%ROOT_DIR%Input\"
set "OUTPUT_DIR=%ROOT_DIR%Output\"
set "NODE_CONVERTER=%CORE_DIR%md_to_docx_converter.js"

:: 1. Kiem tra Node.js
echo  [DEBUG] Dang kiem tra Node.js...
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo  [LOI] Khong tim thay Node.js!
    echo  Vui long cai dat tai https://nodejs.org
    echo.
    pause
    exit /b 1
)
echo  [DEBUG] Node.js OK.

:: 2. Kiem tra Dependencies
echo  [DEBUG] Dang kiem tra dependencies...
if not exist "%CORE_DIR%node_modules\" (
    color 0E
    echo.
    echo  [CANH BAO] Dependencies chua duoc cai dat.
    echo  Dang chay cai dat tu dong...
    echo.
    cd /d "%CORE_DIR%"
    call npm install
    cd /d "%ROOT_DIR%"
    if !ERRORLEVEL! NEQ 0 (
        color 0C
        echo.
        echo  [LOI] Cai dat dependencies that bai!
        pause
        exit /b 1
    )
    echo  [DEBUG] Dependencies OK.
) else (
    echo  [DEBUG] Dependencies OK.
)

:: 3. Tao thu muc
if not exist "%INPUT_DIR%" mkdir "%INPUT_DIR%"
if not exist "%OUTPUT_DIR%" mkdir "%OUTPUT_DIR%"

echo.
echo  ==============================================================
echo                 MARKDOWN TO WORD CONVERTER v3.1
echo  ==============================================================
echo.

:: 4. Xac dinh che do
if "%~1"=="" (
    goto :MODE_BATCH
) else (
    goto :MODE_SINGLE
)

:: ============================================================
:: CHE DO 1: BATCH (Double-click)
:: ============================================================
:MODE_BATCH
echo  [CHE DO] Batch Processing (Quet thu muc Input)
echo.

set "FILE_COUNT=0"
for %%F in ("%INPUT_DIR%*.md") do (
    set /a FILE_COUNT+=1
    set "INPUT_FILE=%%F"
    set "FILE_NAME=%%~nF"
    set "OUT_FILE=%OUTPUT_DIR%!FILE_NAME!.docx"
    
    echo  [!FILE_COUNT!] Dang xu ly: %%~nxF
    
    node "%NODE_CONVERTER%" "!INPUT_FILE!" "!OUT_FILE!"
    
    if exist "!OUT_FILE!" (
        echo     [OK] Xong.
    ) else (
        color 0C
        echo     [LOI] Khong tao duoc file docx!
        echo     (Kiem tra file .md hoac node_modules)
        color 0A
        pause
    )
    echo.
)

if !FILE_COUNT! EQU 0 (
    echo  [THONG BAO] Khong co file .md nao trong thu muc Input!
    echo.
    echo  Huong dan:
    echo  1. Dat file .md vao thu muc Input
    echo  2. Chay lai file nay
    echo  3. File .docx se o thu muc Output
    echo.
    echo  HOAC: Keo tha file truc tiep vao script nay.
) else (
    echo  Da xu ly xong !FILE_COUNT! file.
)
echo.
pause
exit /b

:: ============================================================
:: CHE DO 2: KEO THA / SEND TO
:: ============================================================
:MODE_SINGLE
echo  [CHE DO] Direct Processing (Keo tha / SendTo)
echo.

set /a TOTAL=0
set /a SUCCESS=0
set /a FAIL=0

:LOOP
if "%~1"=="" goto :DONE

set /a TOTAL+=1
set "IN_FILE=%~f1"
set "IN_DIR=%~dp1"
set "IN_NAME=%~n1"
set "IN_EXT=%~x1"
set "OUT_FILE=%~dp1%~n1.docx"

if /i not "!IN_EXT!"==".md" (
    echo  [BO QUA] !IN_NAME!!IN_EXT! (Khong phai file .md)
    set /a FAIL+=1
) else (
    echo  [%TOTAL%] Dang xu ly: !IN_NAME!.md
    
    node "%NODE_CONVERTER%" "!IN_FILE!" "!OUT_FILE!"
    
    if exist "!OUT_FILE!" (
        echo      [OK] Tao thanh cong: !IN_NAME!.docx
        set /a SUCCESS+=1
    ) else (
        color 0C
        echo      [LOI] That bai!
        echo      (Vui long chup anh man hinh neu can ho tro)
        color 0A
        set /a FAIL+=1
        pause
    )
)

echo.
shift
goto :LOOP

:DONE
echo  ==============================================================
echo  KET QUA: %SUCCESS%/%TOTAL% file da xu ly thanh cong.
echo  ==============================================================
echo.
pause
exit /b

@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ========================================
echo   MarkItDown Converter (V3 - Enhanced)
echo   Chuyển đổi PDF/DOCX/PPTX sang Markdown
echo   Hỗ trợ Tracked Changes cho file DOCX
echo ========================================
echo.

REM Lấy đường dẫn thư mục hiện tại của batch file
set "SCRIPT_DIR=%~dp0"
set "INPUT_DIR=%SCRIPT_DIR%Input"
set "OUTPUT_DIR=%SCRIPT_DIR%Output"
set "ADVANCED_SCRIPT=%SCRIPT_DIR%convert_docx_advanced.py"

REM Kiểm tra thư mục Input và Output tồn tại
if not exist "%INPUT_DIR%" (mkdir "%INPUT_DIR%")
if not exist "%OUTPUT_DIR%" (mkdir "%OUTPUT_DIR%")

REM --- TRƯỜNG HỢP 1: KHÔNG CÓ FILE KÉO THẢ (QUÉT THƯ MỤC INPUT) ---
if "%~1"=="" (
    echo [CHẾ ĐỘ] Tự động quét thư mục Input
    echo.
    set "FILE_COUNT=0"
    for %%F in ("%INPUT_DIR%\*.pdf" "%INPUT_DIR%\*.docx" "%INPUT_DIR%\*.pptx" "%INPUT_DIR%\*.doc" "%INPUT_DIR%\*.ppt") do (
        if exist "%%F" (
            set /a FILE_COUNT+=1
            set "FILE_PATH=%%F"
            set "FILE_NAME=%%~nF"
            set "FILE_EXT=%%~xF"
            echo [!FILE_COUNT!] Đang xử lý: %%~nxF
            
            REM Kiểm tra nếu là DOCX và có tracked changes
            if /i "!FILE_EXT!"==".docx" (
                python "%ADVANCED_SCRIPT%" "!FILE_PATH!" --check >nul 2>&1
                if !errorlevel!==0 (
                    echo    [Enhanced Mode] File có tracked changes
                    python "%ADVANCED_SCRIPT%" "!FILE_PATH!" -o "%OUTPUT_DIR%\!FILE_NAME!.md"
                ) else (
                    set "OUT_FILE=%OUTPUT_DIR%\!FILE_NAME!.md"
                    markitdown "!FILE_PATH!" -o "!OUT_FILE!" 2>nul
                    if errorlevel 1 (
                        python -m markitdown "!FILE_PATH!" -o "!OUT_FILE!"
                    )
                    if exist "!OUT_FILE!" (
                        echo    ✓ Thành công.
                    ) else (
                        echo    ✗ Thất bại.
                    )
                )
            ) else (
                set "OUT_FILE=%OUTPUT_DIR%\!FILE_NAME!.md"
                markitdown "!FILE_PATH!" -o "!OUT_FILE!" 2>nul
                if errorlevel 1 (
                    python -m markitdown "!FILE_PATH!" -o "!OUT_FILE!"
                )
                if exist "!OUT_FILE!" (
                    echo    ✓ Thành công.
                ) else (
                    echo    ✗ Thất bại.
                )
            )
            echo.
        )
    )
    if !FILE_COUNT!==0 (
        echo [THÔNG BÁO] Không tìm thấy file nào trong thư mục Input.
    ) else (
        echo Hoàn tất! Đã xử lý !FILE_COUNT! file.
    )
    goto :end
)

REM --- TRƯỜNG HỢP 2: CÓ FILE KÉO THẢ (XỬ LÝ TẠI CHỖ) ---
echo [CHẾ ĐỘ] Chuyển đổi file kéo thả (Lưu tại chỗ)
echo.

set "TOTAL_DROP=0"
:loop
if "%~1"=="" goto :after_loop
set /a TOTAL_DROP+=1

set "IN_FILE=%~1"
set "F_NAME=%~n1"
set "F_EXT=%~x1"
set "F_DIR=%~dp1"
set "OUT_MD=%~dp1%~n1.md"

echo [%TOTAL_DROP%] Đang xử lý: %~nx1

REM Kiểm tra định dạng
set "IS_OK=0"
for %%E in (.pdf .docx .pptx .doc .ppt) do (
    if /i "!F_EXT!"=="%%E" set "IS_OK=1"
)

if "!IS_OK!"=="0" (
    echo    [LỖI] Định dạng !F_EXT! không hỗ trợ.
) else (
    REM Đặc biệt xử lý DOCX với Enhanced Mode
    if /i "!F_EXT!"==".docx" (
        python "%ADVANCED_SCRIPT%" "!IN_FILE!" --check >nul 2>&1
        if !errorlevel!==0 (
            echo    [Enhanced Mode] File có tracked changes, headings...
            echo    Chọn chế độ chuyển đổi:
            echo      [1] Standard Mode - Nhanh, dùng MarkItDown
            echo      [2] Enhanced Mode - Giữ tracked changes, headings
            set /p "MODE_CHOICE=    Nhập lựa chọn (1 hoặc 2, mặc định=2): "
            if "!MODE_CHOICE!"=="1" (
                markitdown "!IN_FILE!" -o "!OUT_MD!" 2>nul
                if errorlevel 1 (
                    python -m markitdown "!IN_FILE!" -o "!OUT_MD!"
                )
            ) else (
                python "%ADVANCED_SCRIPT%" "!IN_FILE!" -o "!OUT_MD!"
            )
        ) else (
            markitdown "!IN_FILE!" -o "!OUT_MD!" 2>nul
            if errorlevel 1 (
                python -m markitdown "!IN_FILE!" -o "!OUT_MD!"
            )
        )
    ) else (
        markitdown "!IN_FILE!" -o "!OUT_MD!" 2>nul
        if errorlevel 1 (
            python -m markitdown "!IN_FILE!" -o "!OUT_MD!"
        )
    )
    
    if exist "!OUT_MD!" (
        echo    ✓ Xong: !F_NAME!.md
    ) else (
        echo    ✗ Lỗi khi chuyển đổi.
    )
)
echo.

shift
goto :loop

:after_loop
echo ========================================
echo Đã xử lý xong %TOTAL_DROP% file kéo thả.
echo ========================================

:end
echo.
pause

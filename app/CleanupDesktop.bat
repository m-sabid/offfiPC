@echo off
REM Batch file to clean desktop and move files to temp folder
REM Created to organize desktop files

setlocal enabledelayedexpansion

REM Define desktop and temp folder paths
set DESKTOP=%USERPROFILE%\Desktop
set TEMP_FOLDER=%USERPROFILE%\Desktop\Temp_Backup

REM Create temp folder if it doesn't exist
if not exist "%TEMP_FOLDER%" (
    mkdir "%TEMP_FOLDER%"
    echo.
    echo Temp folder created at: %TEMP_FOLDER%
    echo.
)

REM Move all files and folders to temp folder (excluding this script and temp folder)
echo Cleaning desktop...
echo.

for /d %%D in ("%DESKTOP%\*") do (
    if /i not "%%~nxD"=="Temp_Backup" (
        if /i not "%%~nxD"=="temp" (
            move "%%D" "%TEMP_FOLDER%\" >nul 2>&1
            echo Moved folder: %%~nxD
        )
    )
)

for %%F in ("%DESKTOP%\*") do (
    if /i not "%%~nxF"=="CleanupDesktop.bat" (
        if /i not "%%~nxF"=="desktop.ini" (
            if /i not "%%~nxF"=="CreateDocx.bat" (
                if /i not "%%~nxF"=="CreateExcel.bat" (
                    if /i not "%%~nxF"=="BD_TIME.exe" (
                        move "%%F" "%TEMP_FOLDER%\" >nul 2>&1
                        echo Moved file: %%~nxF
                    )
                )
            )
        )
    )
)

echo.
echo ========================================
echo Desktop cleanup completed!
echo All files and folders moved to:
echo %TEMP_FOLDER%
echo ========================================
echo.
pause
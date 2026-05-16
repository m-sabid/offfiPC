@echo off
setlocal enabledelayedexpansion

REM Ask user for filename
set /p filename="Enter filename (default: note): "

REM If empty, use default
if "!filename!"=="" (
    set filename=note
)

REM Remove spaces from filename
set filename=!filename: =!

REM Check if file exists
if exist "!filename!.xlsx" (
    echo Opening !filename!.xlsx...
    start "" "!filename!.xlsx"
) else (
    REM Find next available number
    set counter=2
    :findnext
    if exist "!filename!!counter!.xlsx" (
        set /a counter+=1
        goto findnext
    )
    
    REM Create new file with available number
    if !counter! equ 2 (
        echo Opening new spreadsheet: !filename!.xlsx
        powershell -Command "$excel = New-Object -ComObject Excel.Application; $excel.Visible = $true; $workbook = $excel.Workbooks.Add(); $workbook.SaveAs([System.IO.Path]::GetFullPath('!filename!.xlsx'), 51)"
    ) else (
        set prevfile=!filename!!counter!.xlsx
        echo Opening new spreadsheet: !prevfile!
        powershell -Command "$excel = New-Object -ComObject Excel.Application; $excel.Visible = $true; $workbook = $excel.Workbooks.Add(); $workbook.SaveAs([System.IO.Path]::GetFullPath('!prevfile!'), 51)"
    )
)

endlocal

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
if exist "!filename!.docx" (
    echo Opening !filename!.docx...
    start "" "!filename!.docx"
) else (
    REM Find next available number
    set counter=2
    :findnext
    if exist "!filename!!counter!.docx" (
        set /a counter+=1
        goto findnext
    )
    
    REM Create new file with the counter number (if counter > 2, else use base filename)
    if !counter! equ 2 (
        echo Opening new document: !filename!.docx
        powershell -Command "$word = New-Object -ComObject Word.Application; $word.Visible = $true; $doc = $word.Documents.Add(); $doc.SaveAs([System.IO.Path]::GetFullPath('!filename!.docx'), 16)"
    ) else (
        set prevfile=!filename!!counter!.docx
        echo Opening new document: !prevfile!
        powershell -Command "$word = New-Object -ComObject Word.Application; $word.Visible = $true; $doc = $word.Documents.Add(); $doc.SaveAs([System.IO.Path]::GetFullPath('!prevfile!'), 16)"
    )
)

endlocal

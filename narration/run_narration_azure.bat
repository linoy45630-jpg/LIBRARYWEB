@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
echo Installing Azure Speech SDK...
python -m pip install --upgrade azure-cognitiveservices-speech > narration.log 2>&1
echo Generating narration...
python generate_narration_azure.py >> narration.log 2>&1
echo EXIT %ERRORLEVEL% >> narration.log
type narration.log
echo.
echo Done. Files are in assets\audio
pause

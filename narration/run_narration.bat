@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m pip install --upgrade edge-tts
python generate_narration.py
echo.
echo Done. Files are in assets\audio
pause

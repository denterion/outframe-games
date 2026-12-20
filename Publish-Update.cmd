@echo off
cd /d "%~dp0"
python launcher\publish.py
if errorlevel 1 pause

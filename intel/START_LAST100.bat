@echo off
title LAST 100 LITRES - AQUA Intel AI server
cd /d "%~dp0"
echo Starting LAST 100 LITRES with Intel OpenVINO...
set PY=python
where py >nul 2>nul && set PY=py -3
if not exist .venv\Scripts\python.exe (
  echo First run: creating Python environment and installing OpenVINO. This takes a few minutes.
  %PY% -m venv .venv || goto nopy
  .venv\Scripts\python.exe -m pip install --upgrade pip
  .venv\Scripts\python.exe -m pip install openvino openvino-genai huggingface_hub numpy
)
.venv\Scripts\python.exe aqua_server.py %*
pause
goto :eof
:nopy
echo Python 3.10+ is required. Install it from https://www.python.org/downloads/ (tick "Add to PATH") and run this again.
pause

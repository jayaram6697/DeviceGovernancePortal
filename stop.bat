@echo off
taskkill /FI "WINDOWTITLE eq GateLogiq Backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq GateLogiq Website*" /T /F >nul 2>&1
echo GateLogiq backend and website windows have been closed.
pause

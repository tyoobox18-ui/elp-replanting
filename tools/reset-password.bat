@echo off
rem Reset password akun ELP ke password awal (mode lokal).
rem Klik dua kali untuk reset admin, atau: reset-password.bat kebun.demo
cd /d "%~dp0.."
C:\xampp\php\php.exe tools\reset-password.php %*
echo.
pause

@echo off
setlocal
ssh -F "%USERPROFILE%\.ssh\config" revayatbot-v2ray %*

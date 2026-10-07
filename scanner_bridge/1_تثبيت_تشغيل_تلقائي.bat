@echo off
chcp 65001 >nul
title تثبيت OPDC Scanner Bridge - شركة توزيع المنتجات النفطية
color 0B
cls
echo ========================================================
echo   تثبيت وتفعيل خدمة سكنر ويندوز (OPDC Scanner Bridge)
echo   شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة
echo ========================================================
echo.
echo [*] جاري إعداد مجلد الخدمة...
set "TARGET_DIR=%LOCALAPPDATA%\OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

rem إيقاف أي عملية سابقة عالقة على المنفذ 8000
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

echo [*] جاري استخراج وتثبيت كود الماسح الضوئي...
if exist "%~dp0ScannerBridge.ps1" (
    copy /y "%~dp0ScannerBridge.ps1" "%TARGET_DIR%\ScannerBridge.ps1" >nul
) else (
    set "B64_FILE=%TEMP%\scanner_bridge_%RANDOM%.b64"
    (
echo -----BEGIN CERTIFICATE-----
echo IyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
echo PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0KIyBPUERDIFNjYW5uZXIg
echo QnJpZGdlIHYxLjEuMCAtINi02LHZg9ipINiq2YjYstmK2Lkg2KfZhNmF2YbYqtis
echo 2KfYqiDYp9mE2YbZgdi32YrYqQojINiu2KfYr9mFINix2KjYtyDZhdit2YTZiiDZ
echo hNiz2YPZhtixINmI2YrZhtiv2YjYsiDYudio2LEg2KjYsdmI2KrZiNmD2YjZhCBX
echo SUEgKFdpbmRvd3MgSW1hZ2UgQWNxdWlzaXRpb24pCiMg2YTYpyDZitiq2LfZhNio
echo INiq2KvYqNmK2Kog2KjYp9mK2KvZiNmGINij2Ygg2KPZiiDYqNix2KfZhdisINil
echo 2LbYp9mB2YrYqSAtINmK2LnZhdmEINi52YTZiSDZiNmK2YbYr9mI2LIgMTAg2Ygg
echo MTEg2KrZhNmC2KfYptmK2KfZiwojID09PT09PT09PT09PT09PT09PT09PT09PT09
echo PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
echo PT09PQoKW0NvbnNvbGVdOjpPdXRwdXRFbmNvZGluZyA9IFtTeXN0ZW0uVGV4dC5F
echo bmNvZGluZ106OlVURjgKJEhvc3QuVUkuUmF3VUkuV2luZG93VGl0bGUgPSAiT1BE
echo QyBTY2FubmVyIEJyaWRnZSAtINiu2K/ZhdipINix2KjYtyDYp9mE2YXYp9iz2K0g
echo 2KfZhNi22YjYptmKIgoKV3JpdGUtSG9zdCAiPT09PT09PT09PT09PT09PT09PT09
echo PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSIgLUZvcmVncm91
echo bmRDb2xvciBDeWFuCldyaXRlLUhvc3QgIiAgICAgICBPUERDIFNjYW5uZXIgQnJp
echo ZGdlIC0g2LTYsdmD2Kkg2KrZiNiy2YrYuSDYp9mE2YXZhtiq2KzYp9iqINin2YTZ
echo htmB2LfZitipICAgICIgLUZvcmVncm91bmRDb2xvciBZZWxsb3cKV3JpdGUtSG9z
echo dCAiICAgICAgINiu2K/ZhdipINix2KjYtyDYp9mE2YXYp9iz2K0g2KfZhNi22YjY
echo ptmKIChTY2FubmVyKSDZhdi5INmG2LjYp9mFINin2YTZhdix2KfYs9mE2KfYqiAg
echo ICIgLUZvcmVncm91bmRDb2xvciBHcmVlbgpXcml0ZS1Ib3N0ICI9PT09PT09PT09
echo PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
echo IiAtRm9yZWdyb3VuZENvbG9yIEN5YW4KCnRyeSB7IEFkZC1UeXBlIC1Bc3NlbWJs
echo eU5hbWUgU3lzdGVtLkRyYXdpbmcgfSBjYXRjaCB7fQoKJFBPUlQgPSA4MDAwCiRQ
echo UkVGSVggPSAiaHR0cDovLzEyNy4wLjAuMTokUE9SVC8iCgokbGlzdGVuZXIgPSBO
echo ZXctT2JqZWN0IFN5c3RlbS5OZXQuSHR0cExpc3RlbmVyCiRsaXN0ZW5lci5QcmVm
echo aXhlcy5BZGQoJFBSRUZJWCkKCnRyeSB7CiAgICAkbGlzdGVuZXIuU3RhcnQoKQog
echo ICAgV3JpdGUtSG9zdCAiWytdINiq2YUg2KrYtNi62YrZhCDYp9mE2K7Yr9mF2Kkg
echo 2KjZhtis2KfYrSDYudmE2Yk6ICRQUkVGSVgiIC1Gb3JlZ3JvdW5kQ29sb3IgR3Jl
echo ZW4KICAgIFdyaXRlLUhvc3QgIlsrXSDYrNin2YfYsiDZhNin2LPYqtmC2KjYp9mE
echo INi32YTYqNin2Kog2KfZhNiz2K3YqCDZhdmGINin2YTZhdiq2LXZgditLi4uIiAt
echo Rm9yZWdyb3VuZENvbG9yIFdoaXRlCn0gY2F0Y2ggewogICAgV3JpdGUtSG9zdCAi
echo WyFdINiq2LnYsNixINmB2KrYrSDYp9mE2YXZhtmB2LAgJFBPUlQuINmC2K8g2KrZ
echo g9mI2YYg2KfZhNiu2K/ZhdipINiq2LnZhdmEINio2KfZhNmB2LnZhCDZhdiz2KjZ
echo gtin2YsuIiAtRm9yZWdyb3VuZENvbG9yIFJlZAogICAgV3JpdGUtSG9zdCAi2KfZ
echo hNiu2LfYozogJF8iIC1Gb3JlZ3JvdW5kQ29sb3IgRGFya1llbGxvdwogICAgU3Rh
echo cnQtU2xlZXAgLVNlY29uZHMgMwogICAgZXhpdAp9CgpmdW5jdGlvbiBQZXJmb3Jt
echo LVdpYVNjYW4gewogICAgdHJ5IHsKICAgICAgICBXcml0ZS1Ib3N0ICJbKl0g2KzY
echo p9ix2Yog2YHYqtitINmG2KfZgdiw2Kkg2KfZhNiz2YPZhtixINin2YTYsdiz2YXZ
echo itipINmE2YjZitmG2K/ZiNiyIChXSUEpLi4uIiAtRm9yZWdyb3VuZENvbG9yIFll
echo bGxvdwogICAgICAgIHRyeSB7CiAgICAgICAgICAgICRkaWFsb2cgPSBOZXctT2Jq
echo ZWN0IC1Db21PYmplY3QgV0lBLkNvbW1vbkRpYWxvZwogICAgICAgIH0gY2F0Y2gg
echo ewogICAgICAgICAgICBXcml0ZS1Ib3N0ICJbIV0g2KzYp9ix2Yog2YXYrdin2YjZ
echo hNipINiq2LPYrNmK2YQg2YXZg9iq2KjYqSBXSUEuLi4iIC1Gb3JlZ3JvdW5kQ29s
echo b3IgRGFya1llbGxvdwogICAgICAgICAgICBTdGFydC1Qcm9jZXNzIHJlZ3N2cjMy
echo LmV4ZSAtQXJndW1lbnRMaXN0ICIvcyB3aWFhdXQuZGxsIiAtV2FpdCAtRXJyb3JB
echo Y3Rpb24gU2lsZW50bHlDb250aW51ZQogICAgICAgICAgICAkZGlhbG9nID0gTmV3
echo LU9iamVjdCAtQ29tT2JqZWN0IFdJQS5Db21tb25EaWFsb2cKICAgICAgICB9Cgog
echo ICAgICAgICMgU2hvdyBzdGFuZGFyZCBXaW5kb3dzIGFjcXVpc2l0aW9uIGRpYWxv
echo ZwogICAgICAgICMgRGV2aWNlVHlwZT0xIChTY2FubmVyKSwgSW50ZW50PTAgKFVu
echo c3BlY2lmaWVkKSwgQmlhcz0yIChNaW5pbWl6ZSBzaXplKSwgRm9ybWF0PUJNUCwg
echo QWx3YXlzU2VsZWN0RGV2aWNlPSRmYWxzZSwgVXNlRGV2aWNlUGFnZT0kdHJ1ZSwg
echo Q2FuY2VsRXJyb3I9JGZhbHNlCiAgICAgICAgJGltYWdlID0gJGRpYWxvZy5TaG93
echo QWNxdWlyZUltYWdlKDEsIDAsIDIsICJ7Qjk2QjNDQUUtMDcyOC0xMUQzLTlEN0It
echo MDAwMEY4MUVGMzJFfSIsICRmYWxzZSwgJHRydWUsICRmYWxzZSkKICAgICAgICAK
echo ICAgICAgICBpZiAoJG51bGwgLWVxICRpbWFnZSkgewogICAgICAgICAgICBXcml0
echo ZS1Ib3N0ICJbLV0g2KrZhSDYpdmE2LrYp9ihINi52YXZhNmK2Kkg2KfZhNiz2K3Y
echo qCDZhdmGINmC2KjZhCDYp9mE2YXYs9iq2K7Yr9mFINij2Ygg2YTYpyDZitmI2KzY
echo ryDYs9mD2YbYsSDZhdiq2LXZhC4iIC1Gb3JlZ3JvdW5kQ29sb3IgRGFya1llbGxv
echo dwogICAgICAgICAgICByZXR1cm4gJG51bGwKICAgICAgICB9CgogICAgICAgICR0
echo ZW1wQm1wID0gW1N5c3RlbS5JTy5QYXRoXTo6Q29tYmluZShbU3lzdGVtLklPLlBh
echo dGhdOjpHZXRUZW1wUGF0aCgpLCAib3BkY19zY2FuXyIgKyBbU3lzdGVtLkd1aWRd
echo OjpOZXdHdWlkKCkuVG9TdHJpbmcoKSArICIuYm1wIikKICAgICAgICBpZiAoVGVz
echo dC1QYXRoICR0ZW1wQm1wKSB7IFJlbW92ZS1JdGVtICR0ZW1wQm1wIC1Gb3JjZSB9
echo CiAgICAgICAgJGltYWdlLlNhdmVGaWxlKCR0ZW1wQm1wKQoKICAgICAgICAkYm1w
echo ID0gW1N5c3RlbS5EcmF3aW5nLkJpdG1hcF06OkZyb21GaWxlKCR0ZW1wQm1wKQog
echo ICAgICAgICRtcyA9IE5ldy1PYmplY3QgU3lzdGVtLklPLk1lbW9yeVN0cmVhbQog
echo ICAgICAgIAogICAgICAgICMgU2F2ZSBhcyBKUEVHIHdpdGggODUlIHF1YWxpdHkK
echo ICAgICAgICAkY29kZWMgPSBbU3lzdGVtLkRyYXdpbmcuSW1hZ2luZy5JbWFnZUNv
echo ZGVjSW5mb106OkdldEltYWdlRW5jb2RlcnMoKSB8IFdoZXJlLU9iamVjdCB7ICRf
echo LkZvcm1hdElEIC1lcSBbU3lzdGVtLkRyYXdpbmcuSW1hZ2luZy5JbWFnZUZvcm1h
echo dF06OkpwZWcuR3VpZCB9CiAgICAgICAgJGVuY29kZXJQYXJhbXMgPSBOZXctT2Jq
echo ZWN0IFN5c3RlbS5EcmF3aW5nLkltYWdpbmcuRW5jb2RlclBhcmFtZXRlcnMoMSkK
echo ICAgICAgICAkZW5jb2RlclBhcmFtcy5QYXJhbVswXSA9IE5ldy1PYmplY3QgU3lz
echo dGVtLkRyYXdpbmcuSW1hZ2luZy5FbmNvZGVyUGFyYW1ldGVyKFtTeXN0ZW0uRHJh
echo d2luZy5JbWFnaW5nLkVuY29kZXJdOjpRdWFsaXR5LCBbbG9uZ104NSkKCiAgICAg
echo ICAgaWYgKCRjb2RlYykgewogICAgICAgICAgICAkYm1wLlNhdmUoJG1zLCAkY29k
echo ZWMsICRlbmNvZGVyUGFyYW1zKQogICAgICAgIH0gZWxzZSB7CiAgICAgICAgICAg
echo ICRibXAuU2F2ZSgkbXMsIFtTeXN0ZW0uRHJhd2luZy5JbWFnaW5nLkltYWdlRm9y
echo bWF0XTo6SnBlZykKICAgICAgICB9CgogICAgICAgICRieXRlcyA9ICRtcy5Ub0Fy
echo cmF5KCkKICAgICAgICAKICAgICAgICAkYm1wLkRpc3Bvc2UoKQogICAgICAgICRt
echo cy5EaXNwb3NlKCkKICAgICAgICBSZW1vdmUtSXRlbSAkdGVtcEJtcCAtRm9yY2Ug
echo LUVycm9yQWN0aW9uIFNpbGVudGx5Q29udGludWUKCiAgICAgICAgJGI2NCA9IFtD
echo b252ZXJ0XTo6VG9CYXNlNjRTdHJpbmcoJGJ5dGVzKQogICAgICAgIFdyaXRlLUhv
echo c3QgIlsrXSDYqtmFINiz2K3YqCDYp9mE2YXYs9iq2YbYryDYqNmG2KzYp9itINmI
echo 2KrYrdmI2YrZhNmHINil2YTZiSDYtdmK2LrYqSDYsdmC2YXZitipISIgLUZvcmVn
echo cm91bmRDb2xvciBHcmVlbgogICAgICAgIHJldHVybiAiZGF0YTppbWFnZS9qcGVn
echo O2Jhc2U2NCwiICsgJGI2NAogICAgfSBjYXRjaCB7CiAgICAgICAgV3JpdGUtSG9z
echo dCAiWyFdINiq2YbYqNmK2Ycg2KPZiCDYrti32KMg2KPYq9mG2KfYoSDYs9it2Kgg
echo 2KfZhNmF2LPYqtmG2K86ICRfIiAtRm9yZWdyb3VuZENvbG9yIFJlZAogICAgICAg
echo IHJldHVybiAkbnVsbAogICAgfQp9Cgp3aGlsZSAoJGxpc3RlbmVyLklzTGlzdGVu
echo aW5nKSB7CiAgICB0cnkgewogICAgICAgICRjb250ZXh0ID0gJGxpc3RlbmVyLkdl
echo dENvbnRleHQoKQogICAgICAgICRyZXF1ZXN0ID0gJGNvbnRleHQuUmVxdWVzdAog
echo ICAgICAgICRyZXNwb25zZSA9ICRjb250ZXh0LlJlc3BvbnNlCgogICAgICAgICRy
echo ZXNwb25zZS5BZGRIZWFkZXIoIkFjY2Vzcy1Db250cm9sLUFsbG93LU9yaWdpbiIs
echo ICIqIikKICAgICAgICAkcmVzcG9uc2UuQWRkSGVhZGVyKCJBY2Nlc3MtQ29udHJv
echo bC1BbGxvdy1NZXRob2RzIiwgIkdFVCwgUE9TVCwgT1BUSU9OUyIpCiAgICAgICAg
echo JHJlc3BvbnNlLkFkZEhlYWRlcigiQWNjZXNzLUNvbnRyb2wtQWxsb3ctSGVhZGVy
echo cyIsICIqIikKCiAgICAgICAgJHVybCA9ICRyZXF1ZXN0LlVybC5BYnNvbHV0ZVBh
echo dGguVG9Mb3dlcigpCgogICAgICAgIGlmICgkcmVxdWVzdC5IdHRwTWV0aG9kIC1l
echo cSAiT1BUSU9OUyIpIHsKICAgICAgICAgICAgJHJlc3BvbnNlLlN0YXR1c0NvZGUg
echo PSAyMDAKICAgICAgICAgICAgJHJlc3BvbnNlLkNsb3NlKCkKICAgICAgICAgICAg
echo Y29udGludWUKICAgICAgICB9CgogICAgICAgIGlmICgkdXJsIC1lcSAiL3Bpbmci
echo KSB7CiAgICAgICAgICAgICRidWZmZXIgPSBbU3lzdGVtLlRleHQuRW5jb2Rpbmdd
echo OjpVVEY4LkdldEJ5dGVzKCJwb25nIikKICAgICAgICAgICAgJHJlc3BvbnNlLkNv
echo bnRlbnRUeXBlID0gInRleHQvcGxhaW4iCiAgICAgICAgICAgICRyZXNwb25zZS5T
echo dGF0dXNDb2RlID0gMjAwCiAgICAgICAgICAgICRyZXNwb25zZS5PdXRwdXRTdHJl
echo YW0uV3JpdGUoJGJ1ZmZlciwgMCwgJGJ1ZmZlci5MZW5ndGgpCiAgICAgICAgICAg
echo ICRyZXNwb25zZS5DbG9zZSgpCiAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAg
echo fQoKICAgICAgICBpZiAoJHVybCAtZXEgIi9oZWFsdGgiKSB7CiAgICAgICAgICAg
echo ICRqc29uID0gJ3sic3RhdHVzIjoib2siLCJ2ZXJzaW9uIjoiMS4xLjAiLCJzZXJ2
echo aWNlIjoiT1BEQyBTY2FubmVyIEJyaWRnZSIsInBsYXRmb3JtIjoiV2luZG93cyIs
echo IndpYSI6dHJ1ZX0nCiAgICAgICAgICAgICRidWZmZXIgPSBbU3lzdGVtLlRleHQu
echo RW5jb2RpbmddOjpVVEY4LkdldEJ5dGVzKCRqc29uKQogICAgICAgICAgICAkcmVz
echo cG9uc2UuQ29udGVudFR5cGUgPSAiYXBwbGljYXRpb24vanNvbiIKICAgICAgICAg
echo ICAgJHJlc3BvbnNlLlN0YXR1c0NvZGUgPSAyMDAKICAgICAgICAgICAgJHJlc3Bv
echo bnNlLk91dHB1dFN0cmVhbS5Xcml0ZSgkYnVmZmVyLCAwLCAkYnVmZmVyLkxlbmd0
echo aCkKICAgICAgICAgICAgJHJlc3BvbnNlLkNsb3NlKCkKICAgICAgICAgICAgY29u
echo dGludWUKICAgICAgICB9CgogICAgICAgIGlmICgkdXJsIC1lcSAiL3NjYW5uZXJz
echo IikgewogICAgICAgICAgICAkanNvbiA9ICd7ImRldmljZXMiOlt7ImlkIjoiZGVm
echo YXVsdF93aWEiLCJuYW1lIjoiV2luZG93cyBXSUEgU2Nhbm5lciBEZWZhdWx0Iiwi
echo dHlwZSI6IldJQSJ9XSwiY291bnQiOjF9JwogICAgICAgICAgICAkYnVmZmVyID0g
echo W1N5c3RlbS5UZXh0LkVuY29kaW5nXTo6VVRGOC5HZXRCeXRlcygkanNvbikKICAg
echo ICAgICAgICAgJHJlc3BvbnNlLkNvbnRlbnRUeXBlID0gImFwcGxpY2F0aW9uL2pz
echo b24iCiAgICAgICAgICAgICRyZXNwb25zZS5TdGF0dXNDb2RlID0gMjAwCiAgICAg
echo ICAgICAgICRyZXNwb25zZS5PdXRwdXRTdHJlYW0uV3JpdGUoJGJ1ZmZlciwgMCwg
echo JGJ1ZmZlci5MZW5ndGgpCiAgICAgICAgICAgICRyZXNwb25zZS5DbG9zZSgpCiAg
echo ICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgfQoKICAgICAgICBpZiAoJHVybCAt
echo ZXEgIi9zY2FuIikgewogICAgICAgICAgICAkaW1nQmFzZTY0ID0gUGVyZm9ybS1X
echo aWFTY2FuCiAgICAgICAgICAgIGlmICgkaW1nQmFzZTY0KSB7CiAgICAgICAgICAg
echo ICAgICAkcmVzT2JqID0gQHsKICAgICAgICAgICAgICAgICAgICBzdWNjZXNzID0g
echo JHRydWUKICAgICAgICAgICAgICAgICAgICBpbWFnZSA9ICRpbWdCYXNlNjQKICAg
echo ICAgICAgICAgICAgICAgICBtZXRob2QgPSAiV0lBIgogICAgICAgICAgICAgICAg
echo fQogICAgICAgICAgICAgICAgJGpzb24gPSAkcmVzT2JqIHwgQ29udmVydFRvLUpz
echo b24gLUNvbXByZXNzCiAgICAgICAgICAgICAgICAkYnVmZmVyID0gW1N5c3RlbS5U
echo ZXh0LkVuY29kaW5nXTo6VVRGOC5HZXRCeXRlcygkanNvbikKICAgICAgICAgICAg
echo ICAgICRyZXNwb25zZS5TdGF0dXNDb2RlID0gMjAwCiAgICAgICAgICAgICAgICAk
echo cmVzcG9uc2UuQ29udGVudFR5cGUgPSAiYXBwbGljYXRpb24vanNvbiIKICAgICAg
echo ICAgICAgICAgICRyZXNwb25zZS5PdXRwdXRTdHJlYW0uV3JpdGUoJGJ1ZmZlciwg
echo MCwgJGJ1ZmZlci5MZW5ndGgpCiAgICAgICAgICAgIH0gZWxzZSB7CiAgICAgICAg
echo ICAgICAgICAkcmVzT2JqID0gQHsKICAgICAgICAgICAgICAgICAgICBzdWNjZXNz
echo ID0gJGZhbHNlCiAgICAgICAgICAgICAgICAgICAgZXJyb3IgPSAi2YTZhSDZitiq
echo 2YUg2LPYrdioINij2Yog2LXZiNix2Kkg2KPZiCDYqtmFINil2YTYutin2KEg2KfZ
echo hNi52YXZhNmK2Kkg2KPZiCDZhNmFINmK2KrZhSDYp9mE2LnYq9mI2LEg2LnZhNmJ
echo INiz2YPZhtixINmF2KrYtdmELiIKICAgICAgICAgICAgICAgIH0KICAgICAgICAg
echo ICAgICAgICRqc29uID0gJHJlc09iaiB8IENvbnZlcnRUby1Kc29uIC1Db21wcmVz
echo cwogICAgICAgICAgICAgICAgJGJ1ZmZlciA9IFtTeXN0ZW0uVGV4dC5FbmNvZGlu
echo Z106OlVURjguR2V0Qnl0ZXMoJGpzb24pCiAgICAgICAgICAgICAgICAkcmVzcG9u
echo c2UuU3RhdHVzQ29kZSA9IDUwMAogICAgICAgICAgICAgICAgJHJlc3BvbnNlLkNv
echo bnRlbnRUeXBlID0gImFwcGxpY2F0aW9uL2pzb24iCiAgICAgICAgICAgICAgICAk
echo cmVzcG9uc2UuT3V0cHV0U3RyZWFtLldyaXRlKCRidWZmZXIsIDAsICRidWZmZXIu
echo TGVuZ3RoKQogICAgICAgICAgICB9CiAgICAgICAgICAgICRyZXNwb25zZS5DbG9z
echo ZSgpCiAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgfQoKICAgICAgICAkcmVz
echo cG9uc2UuU3RhdHVzQ29kZSA9IDQwNAogICAgICAgICRyZXNwb25zZS5DbG9zZSgp
echo CiAgICB9IGNhdGNoIHsKICAgICAgICBXcml0ZS1Ib3N0ICLYrti32KMg2YHZiiDZ
echo hdi52KfZhNis2Kkg2KfZhNi32YTYqDogJF8iIC1Gb3JlZ3JvdW5kQ29sb3IgRGFy
echo a0dyYXkKICAgIH0KfQo=
echo -----END CERTIFICATE-----
    ) > "%B64_FILE%"
    certutil -decode "%B64_FILE%" "%TARGET_DIR%\ScannerBridge.ps1" >nul
    del "%B64_FILE%" >nul 2>&1
)

if not exist "%TARGET_DIR%\ScannerBridge.ps1" (
    color 0C
    echo [X] فشل في إنشاء ملف الخدمة! تأكد من صلاحيات ويندوز.
    pause
    exit /b 1
)

rem تسجيل WIA COM DLL في ويندوز
if exist "%SystemRoot%\System32\wiaaut.dll" regsvr32 /s "%SystemRoot%\System32\wiaaut.dll" >nul 2>&1
if exist "%SystemRoot%\SysWOW64\wiaaut.dll" regsvr32 /s "%SystemRoot%\SysWOW64\wiaaut.dll" >nul 2>&1

rem إنشاء اختصار في Startup لبدء التشغيل التلقائي مع ويندوز
set "STARTUP_VBS=%TEMP%\create_scanner_shortcut_%RANDOM%.vbs"
echo Set oWS = WScript.CreateObject("WScript.Shell") > "%STARTUP_VBS%"
echo sLinkFile = oWS.SpecialFolders("Startup") ^& "\OPDCScannerBridge.lnk" >> "%STARTUP_VBS%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%STARTUP_VBS%"
echo oLink.TargetPath = "powershell.exe" >> "%STARTUP_VBS%"
echo oLink.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""%TARGET_DIR%\ScannerBridge.ps1""" >> "%STARTUP_VBS%"
echo oLink.WorkingDirectory = "%TARGET_DIR%" >> "%STARTUP_VBS%"
echo oLink.Description = "OPDC Scanner Bridge Service" >> "%STARTUP_VBS%"
echo oLink.Save >> "%STARTUP_VBS%"
cscript /nologo "%STARTUP_VBS%" >nul 2>&1
del "%STARTUP_VBS%" >nul 2>&1

rem إنشاء اختصار تشغيل يدوي على سطح المكتب
set "DESKTOP_VBS=%TEMP%\create_desktop_shortcut_%RANDOM%.vbs"
echo Set oWS = WScript.CreateObject("WScript.Shell") > "%DESKTOP_VBS%"
echo sLinkFile = oWS.SpecialFolders("Desktop") ^& "\تشغيل سكنر OPDC.lnk" >> "%DESKTOP_VBS%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%DESKTOP_VBS%"
echo oLink.TargetPath = "powershell.exe" >> "%DESKTOP_VBS%"
echo oLink.Arguments = "-NoProfile -ExecutionPolicy Bypass -File ""%TARGET_DIR%\ScannerBridge.ps1""" >> "%DESKTOP_VBS%"
echo oLink.WorkingDirectory = "%TARGET_DIR%" >> "%DESKTOP_VBS%"
echo oLink.Description = "تشغيل خدمة سكنر OPDC" >> "%DESKTOP_VBS%"
echo oLink.Save >> "%DESKTOP_VBS%"
cscript /nologo "%DESKTOP_VBS%" >nul 2>&1
del "%DESKTOP_VBS%" >nul 2>&1

echo [*] جاري تشغيل الخدمة الآن في الخلفية...
start "OPDC Scanner Service" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%TARGET_DIR%\ScannerBridge.ps1"

timeout /t 2 >nul 2>&1

color 0A
echo.
echo ========================================================
echo   [OK] تم التثبيت والتشغيل بنجاح!
echo ========================================================
echo   - الخدمة تعمل الآن في الخلفية على: http://127.0.0.1:8000
echo   - تم تفعيل التشغيل التلقائي عند فتح الكمبيوتر.
echo   - تم وضع اختصار على سطح المكتب (تشغيل سكنر OPDC).
echo.
echo   يمكنك الآن العودة للمتصفح وسحب المستندات مباشرة عبر السكنر!
echo ========================================================
echo.
pause

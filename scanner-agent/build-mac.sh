#!/bin/bash
# بناء أداة السكنر لويندوز من حاسوب الماك (مرة واحدة عند كل تحديث للأداة)
# المتطلب: .NET 8 SDK للماك — https://dotnet.microsoft.com/download/dotnet/8.0
set -e
cd "$(dirname "$0")"
command -v dotnet >/dev/null || { echo "ثبّت .NET 8 SDK أولاً: https://dotnet.microsoft.com/download/dotnet/8.0"; exit 1; }
echo "[1/2] بناء OPDC-Scan-Agent لويندوز 64-bit ..."
dotnet publish OPDC.ScanAgent.csproj -c Release -r win-x64 --self-contained true -p:EnableWindowsTargeting=true -o dist/win-x64
echo "[2/2] ضغط الحزمة إلى public/scanner/OPDC-Scan-Agent-Win64.zip ..."
mkdir -p ../public/scanner
rm -f ../public/scanner/OPDC-Scan-Agent-Win64.zip
( cd dist/win-x64 && zip -qr ../../../public/scanner/OPDC-Scan-Agent-Win64.zip . )
ls -lh ../public/scanner/OPDC-Scan-Agent-Win64.zip
unzip -l ../public/scanner/OPDC-Scan-Agent-Win64.zip | grep -E "OPDC-Scan-Agent.exe|NAPS2.Worker" || true
echo "تم. الحزمة جاهزة للنشر."

# OPDC Scan Agent v2.3.2 (Smart-App-Control-Safe Pure PowerShell + TcpListener + WIA/TWAIN Multi-Page ADF)
# Runs via Microsoft-signed powershell.exe — zero unsigned .exe, zero Admin/UAC required!

param(
    [switch]$Silent
)

$ErrorActionPreference = "Continue"
Add-Type -AssemblyName System.Windows.Forms | Out-Null

$AgentVersion = "2.3.2"
$AgentPort = 47321
$AgentToken = "opdc-local-scan-agent-v2"

# 1) Single-instance Mutex so duplicate launches don't conflict
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\OPDC_Scan_Agent_PS_v2", [ref]$createdNew)
if (-not $createdNew) {
    if (-not $Silent) {
        [System.Windows.Forms.MessageBox]::Show(
            "OPDC Scan Agent is already running on 127.0.0.1:$AgentPort.`nReturn to Chrome/Edge and click Check Connection.",
            "OPDC Scan Agent",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Information
        ) | Out-Null
    }
    exit 0
}

# 2) Auto-install to %LOCALAPPDATA%\OPDC-Scan-Agent and register Windows auto-start
try {
    $installDir = Join-Path $env:LOCALAPPDATA "OPDC-Scan-Agent"
    if (-not (Test-Path $installDir)) { New-Item -ItemType Directory -Path $installDir -Force | Out-Null }
    $destPs1 = Join-Path $installDir "OPDC-Scan-Agent.ps1"
    if ($MyInvocation.MyCommand.Path -and ($MyInvocation.MyCommand.Path -ne $destPs1)) {
        Copy-Item -Path $MyInvocation.MyCommand.Path -Destination $destPs1 -Force
    }
    $runCmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$destPs1`" -Silent"
    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "OPDCScanAgent" -Value $runCmd -Force
} catch {}

function Find-Naps2Console {
    $candidates = @(
        (Join-Path $env:ProgramFiles "NAPS2\NAPS2.Console.exe"),
        (Join-Path ${env:ProgramFiles(x86)} "NAPS2\NAPS2.Console.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\NAPS2\NAPS2.Console.exe")
    )
    foreach ($p in $candidates) {
        if ($p -and (Test-Path $p)) { return $p }
    }
    return $null
}

function Is-VirtualScanner([string]$name) {
    if ([string]::IsNullOrWhiteSpace($name)) { return $true }
    $l = $name.ToLowerInvariant()
    return ($l.Contains("freeimage") -or $l.Contains("virtual") -or $l.Contains("simulator") -or $l.Contains("twacker"))
}

function Get-ConnectedScanners {
    $list = @()
    $seen = @{}

    # 1) Built-in Windows WIA 2.0 Scanners
    try {
        $dm = New-Object -ComObject WIA.DeviceManager
        foreach ($info in $dm.DeviceInfos) {
            if ($info.Type -ne 1) { continue }
            $name = ""
            try { $name = [string]$info.Properties.Item("Name").Value } catch {}
            if (-not $name) { $name = [string]$info.DeviceID }
            if (Is-VirtualScanner $name) { continue }
            $k = "wia::" + $info.DeviceID.ToLowerInvariant()
            if (-not $seen.ContainsKey($k)) {
                $seen[$k] = $true
                $list += [PSCustomObject]@{
                    id        = [string]$info.DeviceID
                    name      = $name
                    driver    = "wia"
                    isDefault = ($list.Count -eq 0)
                }
            }
        }
    } catch {}

    # 2) Optional TWAIN Scanners via NAPS2.Console.exe if installed
    $naps2 = Find-Naps2Console
    if ($naps2) {
        try {
            $raw = & $naps2 --listdevices --driver twain 2>$null
            foreach ($line in $raw) {
                $n = [string]$line
                $n = $n.Trim()
                if (-not $n -or (Is-VirtualScanner $n) -or $n.ToLowerInvariant().StartsWith("error")) { continue }
                $k = "twain::" + $n.ToLowerInvariant()
                if (-not $seen.ContainsKey($k)) {
                    $seen[$k] = $true
                    $list += [PSCustomObject]@{
                        id        = $n
                        name      = $n
                        driver    = "twain"
                        isDefault = ($list.Count -eq 0)
                    }
                }
            }
        } catch {}
    }

    return ,$list
}

function Invoke-ScannerJob($req) {
    $dpi = 200
    if ($req.dpi -in @(150, 200, 300)) { $dpi = [int]$req.dpi }

    $color = "gray"
    if ($req.color -in @("color", "gray", "bw")) { $color = [string]$req.color }
    $intent = 2
    if ($color -eq "color") { $intent = 1 }
    elseif ($color -eq "bw") { $intent = 4 }

    $source = "feeder"
    if ($req.duplex -eq $true -or $req.source -eq "duplex") { $source = "duplex" }
    elseif ($req.source -eq "flatbed" -or $req.source -eq "glass") { $source = "flatbed" }
    elseif ($req.source -eq "feeder" -or $req.source -eq "adf" -or $req.source -eq "auto") { $source = "feeder" }

    $tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("opdc-scan-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

    try {
        # TWAIN via NAPS2 if explicitly selected
        if ($req.driver -eq "twain") {
            $naps2 = Find-Naps2Console
            if ($naps2) {
                $srcArg = if ($source -eq "duplex") { "duplex" } elseif ($source -eq "feeder") { "feeder" } else { "glass" }
                $outPat = Join-Path $tmpDir 'page_$(n).jpg'
                $argsList = @("-o", $outPat, "--driver", "twain", "--dpi", "$dpi", "--bitdepth", $color, "--source", $srcArg, "--force")
                if ($req.deviceName) { $argsList += @("--device", [string]$req.deviceName) }
                & $naps2 @argsList 2>&1 | Out-Null
                $files = Get-ChildItem -Path $tmpDir -Filter "page_*.jpg" | Sort-Object Name
                $pages = @()
                foreach ($f in $files) {
                    $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
                    if ($bytes.Length -gt 0) {
                        $pages += ("data:image/jpeg;base64," + [Convert]::ToBase64String($bytes))
                    }
                }
                if ($pages.Count -gt 0) {
                    return [PSCustomObject]@{
                        success    = $true
                        deviceName = [string]$req.deviceName
                        driver     = "twain"
                        count      = $pages.Count
                        pages      = @($pages)
                    }
                }
            }
        }

        # Built-in Windows WIA 2.0 Scan
        $dm = New-Object -ComObject WIA.DeviceManager
        $selectedInfo = $null
        foreach ($info in $dm.DeviceInfos) {
            if ($info.Type -ne 1) { continue }
            $n = ""
            try { $n = [string]$info.Properties.Item("Name").Value } catch {}
            if ($req.deviceId -and ([string]$info.DeviceID -eq [string]$req.deviceId)) { $selectedInfo = $info; break }
            if ($req.deviceName -and ($n -eq [string]$req.deviceName)) { $selectedInfo = $info; break }
            if (-not $selectedInfo) { $selectedInfo = $info }
        }
        if (-not $selectedInfo) {
            return [PSCustomObject]@{
                success = $false
                code    = "NO_SCANNER"
                error   = "No connected scanner was found. Please power on the scanner and check USB."
                count   = 0
                pages   = @()
            }
        }

        $devName = ""
        try { $devName = [string]$selectedInfo.Properties.Item("Name").Value } catch {}
        if (-not $devName) { $devName = [string]$selectedInfo.DeviceID }

        $device = $selectedInfo.Connect()

        # Detect real hardware capabilities (WIA_DPS_DOCUMENT_HANDLING_CAPABILITIES = 3086)
        # FEED=1, FLAT=2, DUP=4. Never force Flatbed on ADF-only scanners (e.g. Fujitsu fi-8170)!
        $caps = 0
        try { $caps = [int]$device.Properties.Item("3086").Value } catch {}
        $hasFeeder = if ($caps -gt 0) { ($caps -band 1) -ne 0 } else { $true }
        $hasFlatbed = if ($caps -gt 0) { ($caps -band 2) -ne 0 } else { $true }
        $hasDuplex = if ($caps -gt 0) { ($caps -band 4) -ne 0 } else { $false }

        $effectiveSource = $source
        if ($effectiveSource -eq "flatbed" -and -not $hasFlatbed -and $hasFeeder) {
            $effectiveSource = "feeder"
        } elseif ($effectiveSource -eq "duplex" -and -not $hasDuplex -and $hasFeeder) {
            $effectiveSource = "feeder"
        } elseif ($effectiveSource -eq "feeder" -and -not $hasFeeder -and $hasFlatbed) {
            $effectiveSource = "flatbed"
        }

        # Paper Source: WIA_DPS_DOCUMENT_HANDLING_SELECT (3088): Flatbed=2, Feeder=1, Duplex=5 (FEEDER|DUPLEX)
        try {
            $selProp = $device.Properties.Item("3088")
            if ($effectiveSource -eq "duplex") { $selProp.Value = 5 }
            elseif ($effectiveSource -eq "feeder") { $selProp.Value = 1 }
            elseif ($hasFlatbed) { $selProp.Value = 2 }
        } catch {}

        # WIA_DPS_PAGES (3096): 0 = scan ALL pages until feeder is empty (fallback to 1 if driver rejects 0)
        if ($effectiveSource -eq "feeder" -or $effectiveSource -eq "duplex") {
            try { $device.Properties.Item("3096").Value = 1 } catch {}
        }

        # Smart WIA 2.0 item selection (some drivers expose separate Feeder / Flatbed items)
        $item = $device.Items.Item(1)
        try {
            if ($device.Items.Count -gt 1) {
                for ($ii = 1; $ii -le $device.Items.Count; $ii++) {
                    $cand = $device.Items.Item($ii)
                    $iName = ""
                    try { $iName = [string]$cand.Properties.Item("Item Name").Value } catch {}
                    if ($effectiveSource -eq "flatbed" -and $iName -match "flatbed|glass") { $item = $cand; break }
                    if (($effectiveSource -eq "feeder" -or $effectiveSource -eq "duplex") -and $iName -match "feeder|adf|document") { $item = $cand; break }
                }
            }
        } catch {}

        try { $item.Properties.Item("6146").Value = $intent } catch {}
        try { $item.Properties.Item("6147").Value = $dpi } catch {}
        try { $item.Properties.Item("6148").Value = $dpi } catch {}

        $wiaFormatJPEG = "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}"
        $useDefaultTransfer = $false
        $triedMinimalWia = $false
        $pages = @()
        $pageIdx = 0
        $maxPages = if ($effectiveSource -eq "flatbed") { 1 } else { 100 }

        while ($pageIdx -lt $maxPages) {
            try {
                if ($pageIdx -gt 0 -and ($effectiveSource -eq "feeder" -or $effectiveSource -eq "duplex")) {
                    try { $device.Properties.Item("3096").Value = 1 } catch {}
                }
                if ($useDefaultTransfer) {
                    $img = $item.Transfer()
                } else {
                    try {
                        $img = $item.Transfer($wiaFormatJPEG)
                    } catch {
                        $tMsg = $_.Exception.Message
                        if ($pageIdx -eq 0 -and -not ($tMsg -match "0x80210003|0x80210004|0x80210005|0x80210006|paper|empty|jam|busy|offline")) {
                            $useDefaultTransfer = $true
                            $img = $item.Transfer()
                        } else {
                            throw
                        }
                    }
                }
                if (-not $img) { break }
                $pageIdx++
                $savePath = Join-Path $tmpDir ("page_" + $pageIdx.ToString("000") + ".jpg")
                try {
                    $ip = New-Object -ComObject WIA.ImageProcess
                    $ip.Filters.Add($ip.FilterInfos.Item("Convert").FilterID)
                    $ip.Filters.Item(1).Properties.Item("FormatID").Value = $wiaFormatJPEG
                    $ip.Filters.Item(1).Properties.Item("Quality").Value = 78
                    $img = $ip.Apply($img)
                } catch {}
                $img.SaveFile($savePath)
                $bytes = [System.IO.File]::ReadAllBytes($savePath)
                if ($bytes.Length -gt 0) {
                    $pages += ("data:image/jpeg;base64," + [Convert]::ToBase64String($bytes))
                }
                if ($effectiveSource -eq "flatbed") { break }
            } catch {
                $msg = $_.Exception.Message
                # Only fallback to flatbed when the scanner ACTUALLY has a flatbed and ADF is empty on page 0
                if ($pageIdx -eq 0 -and $effectiveSource -eq "feeder" -and $hasFlatbed -and ($msg -match "0x80210003" -or $msg -match "paper" -or $msg -match "empty" -or $msg -match "feeder")) {
                    try {
                        $effectiveSource = "flatbed"
                        $maxPages = 1
                        $device.Properties.Item("3088").Value = 2
                        $item = $device.Items.Item(1)
                        try { $item.Properties.Item("6146").Value = $intent } catch {}
                        try { $item.Properties.Item("6147").Value = $dpi } catch {}
                        try { $item.Properties.Item("6148").Value = $dpi } catch {}
                        continue
                    } catch {}
                }
                # Normal end-of-stack in ADF/Duplex after at least 1 page was scanned
                if ($pageIdx -gt 0) {
                    break
                }
                # Clean minimal WIA fallback on page 0 (matches v2.2 behavior for strict drivers like Fujitsu fi-8170)
                if ($pageIdx -eq 0 -and -not $triedMinimalWia -and -not ($msg -match "0x80210003|0x80210004|0x80210005|0x80210006|paper|empty|jam|busy|offline")) {
                    $triedMinimalWia = $true
                    try {
                        $device = $selectedInfo.Connect()
                        $item = $device.Items.Item(1)
                        $useDefaultTransfer = $true
                        continue
                    } catch {}
                }
                if ($pageIdx -eq 0) {
                    $code = "SCAN_FAILED"
                    if ($msg -match "0x80210003" -or ($msg -match "paper" -and $msg -match "empty")) { $code = "PAPER_EMPTY" }
                    elseif ($msg -match "0x80210004" -or $msg -match "jam") { $code = "PAPER_JAM" }
                    elseif ($msg -match "0x80210006" -or $msg -match "busy") { $code = "BUSY" }
                    elseif ($msg -match "0x80210005" -or $msg -match "offline") { $code = "OFFLINE" }
                    return [PSCustomObject]@{
                        success    = $false
                        deviceName = $devName
                        driver     = "wia"
                        code       = $code
                        error      = $msg
                        count      = 0
                        pages      = @()
                    }
                }
                break
            }
        }

        if ($pages.Count -eq 0) {
            return [PSCustomObject]@{
                success    = $false
                deviceName = $devName
                driver     = "wia"
                code       = "NO_IMAGE"
                error      = "No page was received from the scanner."
                count      = 0
                pages      = @()
            }
        }

        return [PSCustomObject]@{
            success    = $true
            deviceName = $devName
            driver     = "wia"
            count      = $pages.Count
            pages      = @($pages)
        }
    } finally {
        try { Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue } catch {}
    }
}

function Send-HttpResponse($stream, [int]$statusCode, [string]$statusText, [string]$body, [string]$origin) {
    $utf8 = [System.Text.Encoding]::UTF8
    $bodyBytes = $utf8.GetBytes($body)
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append("HTTP/1.1 $statusCode $statusText`r`n")
    [void]$sb.Append("Content-Type: application/json; charset=utf-8`r`n")
    [void]$sb.Append("Content-Length: $($bodyBytes.Length)`r`n")
    [void]$sb.Append("Connection: close`r`n")
    if ($origin) {
        [void]$sb.Append("Access-Control-Allow-Origin: $origin`r`n")
        [void]$sb.Append("Vary: Origin`r`n")
    } else {
        [void]$sb.Append("Access-Control-Allow-Origin: *`r`n")
    }
    [void]$sb.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS`r`n")
    [void]$sb.Append("Access-Control-Allow-Headers: Content-Type, X-OPDC-Agent-Token`r`n")
    [void]$sb.Append("Access-Control-Allow-Private-Network: true`r`n")
    [void]$sb.Append("Access-Control-Max-Age: 600`r`n")
    [void]$sb.Append("`r`n")
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($sb.ToString())
    $stream.Write($headerBytes, 0, $headerBytes.Length)
    if ($bodyBytes.Length -gt 0) {
        $stream.Write($bodyBytes, 0, $bodyBytes.Length)
    }
    $stream.Flush()
}

# 3) Start TcpListener strictly on 127.0.0.1:47321 (ZERO Admin privileges needed!)
$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $AgentPort)
try {
    $listener.Start()
} catch {
    if (-not $Silent) {
        [System.Windows.Forms.MessageBox]::Show(
            "Could not start OPDC Scan Agent on 127.0.0.1:$AgentPort`n$($_.Exception.Message)",
            "OPDC Scan Agent",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        ) | Out-Null
    }
    exit 1
}

if (-not $Silent) {
    # Show non-blocking confirmation via a tiny background process so listener handles requests immediately
    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList @(
        "-NoProfile", "-Command",
        "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('OPDC Scan Agent v$AgentVersion is now running!`n`nAddress: http://127.0.0.1:$AgentPort`nAuto-start with Windows: Enabled`n`nReturn to Chrome/Edge and click Check Connection.', 'OPDC Scan Agent', 'OK', 'Information')"
    ) | Out-Null
}

# 4) Main HTTP Loop
while ($true) {
    $client = $null
    try {
        $client = $listener.AcceptTcpClient()
        $client.ReceiveTimeout = 15000
        $client.SendTimeout = 180000
        $stream = $client.GetStream()

        # Read HTTP headers
        $mem = New-Object System.IO.MemoryStream
        $buf = New-Object byte[] 4096
        $headerEnd = -1
        while ($headerEnd -lt 0) {
            $read = $stream.Read($buf, 0, $buf.Length)
            if ($read -le 0) { break }
            $mem.Write($buf, 0, $read)
            $arr = $mem.ToArray()
            $str = [System.Text.Encoding]::ASCII.GetString($arr)
            $headerEnd = $str.IndexOf("`r`n`r`n")
            if ($arr.Length -gt 65536) { break }
        }
        if ($headerEnd -lt 0) { continue }

        $allBytes = $mem.ToArray()
        $headerText = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEnd)
        $headerLines = $headerText -split "`r`n"
        $reqParts = $headerLines[0] -split " "
        $method = $reqParts[0].ToUpperInvariant()
        $path = ($reqParts[1] -split "\?")[0].ToLowerInvariant()

        $headers = @{}
        for ($i = 1; $i -lt $headerLines.Length; $i++) {
            $idx = $headerLines[$i].IndexOf(":")
            if ($idx -gt 0) {
                $k = $headerLines[$i].Substring(0, $idx).Trim().ToLowerInvariant()
                $v = $headerLines[$i].Substring($idx + 1).Trim()
                $headers[$k] = $v
            }
        }

        $origin = if ($headers.ContainsKey("origin")) { $headers["origin"] } else { "" }
        $contentLength = 0
        if ($headers.ContainsKey("content-length")) { [int]::TryParse($headers["content-length"], [ref]$contentLength) | Out-Null }

        # Read remaining body if needed
        $bodyStart = $headerEnd + 4
        $alreadyRead = $allBytes.Length - $bodyStart
        $bodyText = ""
        if ($contentLength -gt 0) {
            $bodyMem = New-Object System.IO.MemoryStream
            if ($alreadyRead -gt 0) { $bodyMem.Write($allBytes, $bodyStart, $alreadyRead) }
            while ($bodyMem.Length -lt $contentLength) {
                $r = $stream.Read($buf, 0, [Math]::Min($buf.Length, $contentLength - $bodyMem.Length))
                if ($r -le 0) { break }
                $bodyMem.Write($buf, 0, $r)
            }
            $bodyText = [System.Text.Encoding]::UTF8.GetString($bodyMem.ToArray())
        }

        if ($method -eq "OPTIONS") {
            Send-HttpResponse $stream 204 "No Content" "" $origin
            continue
        }

        if ($path -eq "/health") {
            $json = @{
                ok      = $true
                agent   = "OPDC-Scan-Agent"
                version = $AgentVersion
                os      = "windows"
                port    = $AgentPort
                drivers = @("wia", "twain")
            } | ConvertTo-Json -Compress
            Send-HttpResponse $stream 200 "OK" $json $origin
            continue
        }

        # Verify local security token
        $tok = if ($headers.ContainsKey("x-opdc-agent-token")) { $headers["x-opdc-agent-token"] } else { "" }
        if ($tok -ne $AgentToken) {
            $json = @{ ok = $false; code = "UNAUTHORIZED"; error = "Invalid local token" } | ConvertTo-Json -Compress
            Send-HttpResponse $stream 401 "Unauthorized" $json $origin
            continue
        }

        if ($path -eq "/devices" -and $method -eq "GET") {
            $devs = Get-ConnectedScanners
            $json = @{ ok = $true; count = $devs.Count; devices = @($devs) } | ConvertTo-Json -Compress -Depth 4
            Send-HttpResponse $stream 200 "OK" $json $origin
            continue
        }

        if ($path -eq "/scan" -and $method -eq "POST") {
            $reqObj = @{}
            if ($bodyText) {
                try { $reqObj = $bodyText | ConvertFrom-Json } catch {}
            }
            $res = Invoke-ScannerJob $reqObj
            $json = $res | ConvertTo-Json -Compress -Depth 4
            $code = if ($res.success) { 200 } else { 400 }
            $txt = if ($res.success) { "OK" } else { "Bad Request" }
            Send-HttpResponse $stream $code $txt $json $origin
            continue
        }

        Send-HttpResponse $stream 404 "Not Found" '{"ok":false,"error":"Not found"}' $origin
    } catch {
        # Keep loop alive on any client disconnect
    } finally {
        if ($client) { try { $client.Close() } catch {} }
    }
}


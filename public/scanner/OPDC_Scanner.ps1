# =============================================================================
# OPDC Scanner Bridge v3.0  (Oil Products Distribution Co. - Central Coordination)
# Local bridge between the web system and the Windows scanner (WIA).
# Compatible with Windows 7 / 8 / 8.1 / 10 / 11  (PowerShell 2.0 and later).
#  - Listens ONLY on this computer (127.0.0.1:47115). Nothing is exposed to the network.
#  - Accepts requests ONLY from the OPDC system web pages (origin allow-list).
#  - Direct scan (no dialog) with automatic fallback to the Windows scan dialog.
#  - Multi-page scanning from the document feeder (ADF) when available.
# =============================================================================

$ErrorActionPreference = 'Continue'
$VERSION = '3.0.0'
$PORT = 47115
$ALLOWED_ORIGINS = @(
  'https://tansiq.online', 'https://www.tansiq.online',
  'http://localhost:3000', 'http://127.0.0.1:3000'
)
$ALLOWED_SUFFIX = '.vercel.app'   # preview deployments of the system

try { Add-Type -AssemblyName System.Drawing } catch {}
try { $Host.UI.RawUI.WindowTitle = "OPDC Scanner Bridge $VERSION" } catch {}

$WIA_FORMAT_JPEG = '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}'
$WIA_FORMAT_BMP  = '{B96B3CAB-0728-11D3-9D7B-0000F81EF32E}'

function Write-Log($msg) {
  try {
    $dir = Join-Path $env:LOCALAPPDATA 'OPDCScanner'
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    $line = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + '  ' + $msg
    Add-Content -Path (Join-Path $dir 'bridge.log') -Value $line
  } catch {}
  Write-Host $msg
}

function JsonEscape([string]$s) {
  if ($null -eq $s) { return '' }
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if ($ch -eq '"') { [void]$sb.Append('\"') }
    elseif ($ch -eq '\') { [void]$sb.Append('\\') }
    elseif ($c -lt 32) { [void]$sb.Append(('\u{0:x4}' -f $c)) }
    elseif ($c -gt 126) { [void]$sb.Append(('\u{0:x4}' -f $c)) }
    else { [void]$sb.Append($ch) }
  }
  return $sb.ToString()
}

function Get-Scanners {
  $list = @()
  try {
    $mgr = New-Object -ComObject WIA.DeviceManager
    foreach ($info in $mgr.DeviceInfos) {
      if ($info.Type -eq 1) {
        $name = ''
        try { $name = [string]$info.Properties.Item('Name').Value } catch {}
        $list += ,@([string]$info.DeviceID, $name)
      }
    }
  } catch {}
  return ,$list
}

function Set-WiaProp($props, [int]$id, $value) {
  try {
    foreach ($p in $props) { if ($p.PropertyID -eq $id) { $p.Value = $value; return $true } }
  } catch {}
  return $false
}

# Convert a WIA ImageFile to a JPEG data URL (quality 85) via a temp file
function To-JpegDataUrl($imageFile) {
  $tmp = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), 'opdc_scan_' + [guid]::NewGuid().ToString() + '.bmp')
  $imageFile.SaveFile($tmp)
  $bmp = [System.Drawing.Image]::FromFile($tmp)
  $ms = New-Object System.IO.MemoryStream
  $codec = $null
  foreach ($e in [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()) { if ($e.MimeType -eq 'image/jpeg') { $codec = $e } }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]85)
  if ($codec) { $bmp.Save($ms, $codec, $ep) } else { $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Jpeg) }
  $bytes = $ms.ToArray()
  $bmp.Dispose(); $ms.Dispose()
  try { Remove-Item $tmp -Force } catch {}
  return 'data:image/jpeg;base64,' + [Convert]::ToBase64String($bytes)
}

# Direct scan without dialog. Returns @(pages[], errorCode)
function Scan-Direct([string]$deviceId, [int]$dpi, [int]$intent, [bool]$useFeeder) {
  $pages = @()
  $mgr = New-Object -ComObject WIA.DeviceManager
  $info = $null
  foreach ($d in $mgr.DeviceInfos) {
    if ($d.Type -eq 1 -and ($deviceId -eq '' -or $d.DeviceID -eq $deviceId)) { $info = $d; break }
  }
  if ($null -eq $info) { return ,@(@(), 'NO_SCANNER') }
  $dev = $info.Connect()
  if ($useFeeder) {
    # 3088 = Document Handling Select (1 = Feeder); 3096 = Pages (0 = all)
    [void](Set-WiaProp $dev.Properties 3088 1)
    [void](Set-WiaProp $dev.Properties 3096 0)
  }
  $item = $dev.Items.Item(1)
  # 6146 intent (1 color, 2 gray, 4 text); 6147/6148 DPI
  [void](Set-WiaProp $item.Properties 6146 $intent)
  [void](Set-WiaProp $item.Properties 6147 $dpi)
  [void](Set-WiaProp $item.Properties 6148 $dpi)
  $max = 1
  if ($useFeeder) { $max = 20 }
  for ($i = 0; $i -lt $max; $i++) {
    try {
      $img = $item.Transfer($WIA_FORMAT_BMP)
      if ($null -eq $img) { break }
      $pages += ,(To-JpegDataUrl $img)
    } catch {
      $msg = [string]$_.Exception.Message
      # 0x80210003 = paper empty (normal end of feeder pages)
      if ($pages.Count -gt 0) { break }
      if ($msg -match '80210003') { return ,@(@(), 'PAPER_EMPTY') }
      if ($msg -match '80210006') { return ,@(@(), 'BUSY') }
      if ($msg -match '80210005') { return ,@(@(), 'OFFLINE') }
      throw
    }
  }
  return ,@($pages, '')
}

function Scan-Dialog {
  $dlg = New-Object -ComObject WIA.CommonDialog
  $img = $dlg.ShowAcquireImage(1, 1, 2, $WIA_FORMAT_BMP, $false, $true, $false)
  if ($null -eq $img) { return ,@(@(), 'CANCELLED') }
  return ,@(@(To-JpegDataUrl $img), '')
}

function Origin-Allowed([string]$origin) {
  if ([string]::IsNullOrEmpty($origin)) { return $true }  # direct calls (curl / same machine tools)
  foreach ($o in $ALLOWED_ORIGINS) { if ($origin -eq $o) { return $true } }
  if ($origin.StartsWith('https://') -and $origin.EndsWith($ALLOWED_SUFFIX)) { return $true }
  return $false
}

function Send($ctx, [int]$status, [string]$json) {
  $res = $ctx.Response
  $origin = $ctx.Request.Headers['Origin']
  if (Origin-Allowed $origin) {
    if ($origin) { $res.AddHeader('Access-Control-Allow-Origin', $origin) }
    $res.AddHeader('Vary', 'Origin')
    $res.AddHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
    $res.AddHeader('Access-Control-Allow-Headers', 'X-OPDC, Content-Type')
    # Chrome / Edge "Private Network Access": allow an https site to reach this local bridge
    $res.AddHeader('Access-Control-Allow-Private-Network', 'true')
  }
  $res.AddHeader('Cache-Control', 'no-store')
  $res.StatusCode = $status
  $res.ContentType = 'application/json; charset=utf-8'
  $buf = [System.Text.Encoding]::UTF8.GetBytes($json)
  try { $res.OutputStream.Write($buf, 0, $buf.Length) } catch {}
  try { $res.Close() } catch {}
}

# ---- start listener (127.0.0.1 first, then localhost; neither needs admin rights) ----
$listener = $null
foreach ($prefix in @("http://127.0.0.1:$PORT/", "http://localhost:$PORT/")) {
  try {
    $l = New-Object System.Net.HttpListener
    $l.Prefixes.Add($prefix)
    $l.Start()
    $listener = $l
    Write-Log "OPDC Scanner Bridge $VERSION listening on $prefix"
    break
  } catch { Write-Log "Could not listen on $prefix : $($_.Exception.Message)" }
}
if ($null -eq $listener) { Write-Log 'Bridge already running or port busy. Exiting.'; exit 0 }

$busy = $false
while ($listener.IsListening) {
  $ctx = $null
  try { $ctx = $listener.GetContext() } catch { continue }
  try {
    $req = $ctx.Request
    $path = $req.Url.AbsolutePath.ToLower()
    if (-not (Origin-Allowed $req.Headers['Origin'])) { Send $ctx 403 '{"success":false,"code":"FORBIDDEN_ORIGIN"}'; continue }
    if ($req.HttpMethod -eq 'OPTIONS') { Send $ctx 204 ''; continue }

    if ($path -eq '/ping') { Send $ctx 200 ('{"ok":true,"service":"opdc-scanner","version":"' + $VERSION + '"}'); continue }

    if ($path -eq '/health' -or $path -eq '/scanners') {
      $sc = Get-Scanners
      $items = @()
      foreach ($s in $sc) { $items += ('{"id":"' + (JsonEscape $s[0]) + '","name":"' + (JsonEscape $s[1]) + '"}') }
      Send $ctx 200 ('{"ok":true,"service":"opdc-scanner","version":"' + $VERSION + '","os":"' + (JsonEscape ([string][Environment]::OSVersion.VersionString)) + '","scanners":[' + ($items -join ',') + '],"count":' + $sc.Count + '}')
      continue
    }

    if ($path -eq '/scan') {
      # Must come from the OPDC page itself (custom header other sites cannot send without CORS approval)
      if ($req.Headers['X-OPDC'] -ne '1') { Send $ctx 403 '{"success":false,"code":"FORBIDDEN"}'; continue }
      if ($busy) { Send $ctx 409 '{"success":false,"code":"BUSY"}'; continue }
      $busy = $true
      $q = $req.QueryString
      $mode = [string]$q['mode']; if (-not $mode) { $mode = 'direct' }
      $dpi = 200; try { if ($q['dpi']) { $dpi = [int]$q['dpi'] } } catch {}
      if ($dpi -lt 100 -or $dpi -gt 600) { $dpi = 200 }
      $intent = 2  # grayscale: clear text & stamps, small files
      if ($q['color'] -eq 'color') { $intent = 1 } elseif ($q['color'] -eq 'bw') { $intent = 4 }
      $feeder = ($q['feeder'] -eq '1')
      $device = [string]$q['device']
      Write-Log "Scan request: mode=$mode dpi=$dpi intent=$intent feeder=$feeder"
      $result = $null; $method = ''
      try {
        if ($mode -eq 'dialog') { $result = Scan-Dialog; $method = 'WIA-dialog' }
        else {
          try { $result = Scan-Direct $device $dpi $intent $feeder; $method = 'WIA-direct' }
          catch {
            Write-Log "Direct scan failed ($($_.Exception.Message)); falling back to dialog"
            $result = Scan-Dialog; $method = 'WIA-dialog'
          }
          if ($result[1] -eq 'PAPER_EMPTY' -and $feeder) {
            # feeder empty: try the flatbed
            $result = Scan-Direct $device $dpi $intent $false; $method = 'WIA-direct-flatbed'
          }
        }
      } catch {
        $result = @(@(), 'ERROR'); Write-Log "Scan error: $($_.Exception.Message)"
      }
      $busy = $false
      $pages = $result[0]; $code = [string]$result[1]
      if ($pages.Count -gt 0) {
        $quoted = @(); foreach ($p in $pages) { $quoted += ('"' + $p + '"') }
        Send $ctx 200 ('{"success":true,"method":"' + $method + '","count":' + $pages.Count + ',"image":"' + $pages[0] + '","pages":[' + ($quoted -join ',') + '],"timestamp":"' + (Get-Date).ToString('s') + '"}')
        Write-Log "Scan done: $($pages.Count) page(s) via $method"
      } else {
        if (-not $code) { $code = 'NO_IMAGE' }
        Send $ctx 500 ('{"success":false,"code":"' + $code + '"}')
        Write-Log "Scan failed: $code"
      }
      continue
    }
    Send $ctx 404 '{"success":false,"code":"NOT_FOUND"}'
  } catch {
    $busy = $false
    Write-Log "Request error: $($_.Exception.Message)"
    try { Send $ctx 500 '{"success":false,"code":"ERROR"}' } catch {}
  }
}

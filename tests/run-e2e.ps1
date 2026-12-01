<#
.SYNOPSIS
  Runs Huh? Duh! browser unit tests and end-to-end tests in real headless Chrome
  with zero external dependencies (uses a local loopback TCP server).
#>
param(
  [string]$ChromePath = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $ChromePath)) {
  $alt = 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
  if (Test-Path $alt) { $ChromePath = $alt }
  else { throw "Chrome not found at $ChromePath" }
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port

$serverPS = [powershell]::Create().AddScript({
  param($listener, $root)
  $mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.svg'  = 'image/svg+xml'
  }
  while ($true) {
    try {
      $client = $listener.AcceptTcpClient()
    } catch {
      break
    }
    try {
      $stream = $client.GetStream()
      $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
      $requestLine = $reader.ReadLine()
      while ($true) {
        $line = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($line)) { break }
      }
      if ($requestLine -match '^[A-Z]+\s+([^\s?]+)') {
        $rel = [System.Uri]::UnescapeDataString($Matches[1].TrimStart('/')).Replace('/', '\')
        $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
        if ($full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path $full -PathType Leaf)) {
          $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
          $ct = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
          $body = [System.IO.File]::ReadAllBytes($full)
          $hdr = "HTTP/1.1 200 OK`r`nContent-Type: $ct`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
          $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($hdr)
          $stream.Write($hdrBytes, 0, $hdrBytes.Length)
          $stream.Write($body, 0, $body.Length)
        } else {
          $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 404 Not Found`r`nContent-Length: 0`r`nConnection: close`r`n`r`n")
          $stream.Write($hdrBytes, 0, $hdrBytes.Length)
        }
      }
    } catch {
      # ignore single request errors
    } finally {
      $client.Close()
    }
  }
}).AddArgument($listener).AddArgument($root)
$serverAsync = $serverPS.BeginInvoke()

$profileDir = Join-Path ([System.IO.Path]::GetTempPath()) ("huh-duh-e2e-profile-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null

$allPassed = $true
try {
  foreach ($suite in @('tests/browser-test.html', 'tests/e2e.html')) {
    Write-Output "=== Running $suite in headless Chrome ==="
    $url = "http://127.0.0.1:$port/$suite"
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $ChromePath
    $psi.Arguments = "--headless=new --disable-gpu --no-first-run --no-default-browser-check --user-data-dir=`"$profileDir`" --virtual-time-budget=6000 --dump-dom `"$url`""
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true

    $proc = [System.Diagnostics.Process]::Start($psi)
    $stdoutTask = $proc.StandardOutput.ReadToEndAsync()
    $stderrTask = $proc.StandardError.ReadToEndAsync()
    if (-not $proc.WaitForExit(20000)) {
      try { $proc.Kill() } catch {}
      Write-Output "Chrome timed out on $suite"
      $allPassed = $false
      continue
    }
    $html = $stdoutTask.GetAwaiter().GetResult()
    $stderr = $stderrTask.GetAwaiter().GetResult()
    $chromeExit = $proc.ExitCode

    if ($html -match '<pre id="results">([\s\S]*?)</pre>') {
      $summary = [System.Net.WebUtility]::HtmlDecode($Matches[1].Trim())
      Write-Output $summary
      if ($summary -match '(?m)^FAIL:' -or $summary -eq 'RUNNING') {
        $allPassed = $false
      }
    } else {
      Write-Output "Chrome exit=$chromeExit; stdout snippet:"
      Write-Output $html.Substring(0, [Math]::Min(1000, $html.Length))
      if ($stderr) {
        Write-Output "stderr snippet:"
        Write-Output $stderr.Substring(0, [Math]::Min(800, $stderr.Length))
      }
      $allPassed = $false
    }
    Write-Output ""
  }
} finally {
  $listener.Stop()
  $serverPS.Dispose()
  Start-Sleep -Milliseconds 200
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $profileDir
}

if (-not $allPassed) {
  exit 1
}
Write-Output "ALL CHROME TEST SUITES PASSED!"

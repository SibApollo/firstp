param(
  [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $RootDir "data"
$BookingsFile = Join-Path $DataDir "bookings.json"

if (-not (Test-Path $DataDir)) {
  New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}
if (-not (Test-Path $BookingsFile)) {
  "[]" | Set-Content -Path $BookingsFile -Encoding UTF8
}

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".png"  = "image/png"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
}

function Send-BytesResponse {
  param(
    [System.Net.HttpListenerResponse]$Response,
    [int]$StatusCode,
    [string]$ContentType,
    [byte[]]$Bytes
  )
  $Response.StatusCode = $StatusCode
  $Response.ContentType = $ContentType
  $Response.ContentLength64 = $Bytes.Length
  $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
  $Response.OutputStream.Close()
}

function Send-JsonResponse {
  param(
    [System.Net.HttpListenerResponse]$Response,
    [int]$StatusCode,
    $Payload
  )
  $json = $Payload | ConvertTo-Json -Depth 6
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  Send-BytesResponse -Response $Response -StatusCode $StatusCode -ContentType "application/json; charset=utf-8" -Bytes $bytes
}

$Listener = New-Object System.Net.HttpListener
$Prefix = "http://localhost:$Port/"
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "Site server running at $Prefix"

try {
  while ($Listener.IsListening) {
    $context = $Listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    try {
      $path = $request.Url.AbsolutePath

      if ($path -eq "/api/bookings" -and $request.HttpMethod -eq "GET") {
        $raw = Get-Content -Path $BookingsFile -Raw -Encoding UTF8
        if ([string]::IsNullOrWhiteSpace($raw)) { $raw = "[]" }
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($raw)
        Send-BytesResponse -Response $response -StatusCode 200 -ContentType "application/json; charset=utf-8" -Bytes $bytes
        continue
      }

      if ($path -eq "/api/bookings" -and $request.HttpMethod -eq "POST") {
        $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
        $body = $reader.ReadToEnd()
        $reader.Close()

        $payload = $body | ConvertFrom-Json
        if ([string]::IsNullOrWhiteSpace($payload.name) -or [string]::IsNullOrWhiteSpace($payload.contact)) {
          Send-JsonResponse -Response $response -StatusCode 400 -Payload @{ error = "Name and contact are required" }
          continue
        }

        $rawExisting = Get-Content -Path $BookingsFile -Raw -Encoding UTF8
        $items = @()
        if (-not [string]::IsNullOrWhiteSpace($rawExisting)) {
          $parsed = $rawExisting | ConvertFrom-Json
          if ($null -ne $parsed) {
            $items = @($parsed)
          }
        }

        $entry = [PSCustomObject]@{
          id            = [guid]::NewGuid().ToString("N").Substring(0, 8)
          createdAt     = (Get-Date).ToString("o")
          name          = [string]$payload.name
          contactMethod = [string]$payload.contactMethod
          contact       = [string]$payload.contact
          format        = [string]$payload.format
          preferredTime = [string]$payload.preferredTime
          preferredDate = [string]$payload.preferredDate
          note          = [string]$payload.note
        }

        $items += $entry
        $updatedJson = ConvertTo-Json -InputObject @($items) -Depth 6
        [System.IO.File]::WriteAllText($BookingsFile, $updatedJson, [System.Text.UTF8Encoding]::new($false))

        Send-JsonResponse -Response $response -StatusCode 201 -Payload @{ ok = $true; booking = $entry }
        continue
      }

      if ($path -eq "/") {
        $path = "/index.html"
      }

      $relative = $path.TrimStart("/").Replace("/", [System.IO.Path]::DirectorySeparatorChar)
      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $RootDir $relative))

      if (-not $fullPath.StartsWith($RootDir, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
        $notFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        Send-BytesResponse -Response $response -StatusCode 404 -ContentType "text/plain; charset=utf-8" -Bytes $notFound
        continue
      }

      $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      $contentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { "application/octet-stream" }
      $fileBytes = [System.IO.File]::ReadAllBytes($fullPath)
      Send-BytesResponse -Response $response -StatusCode 200 -ContentType $contentType -Bytes $fileBytes
    }
    catch {
      $errJson = @{ error = $_.Exception.Message } | ConvertTo-Json
      $errBytes = [System.Text.Encoding]::UTF8.GetBytes($errJson)
      Send-BytesResponse -Response $response -StatusCode 500 -ContentType "application/json; charset=utf-8" -Bytes $errBytes
    }
  }
}
finally {
  $Listener.Stop()
  $Listener.Close()
}

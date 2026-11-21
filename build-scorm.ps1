param(
  [string]$OutputDirectory = 'dist'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$resolvedRepo = [IO.Path]::GetFullPath($repoRoot)
$outputRoot = [IO.Path]::GetFullPath((Join-Path $repoRoot $OutputDirectory))
$packageRoot = [IO.Path]::GetFullPath((Join-Path $outputRoot 'scorm-package'))
$zipPath = [IO.Path]::GetFullPath((Join-Path $outputRoot 'LIBRARYWEB-SCORM-1.2.zip'))

if (-not $packageRoot.StartsWith($resolvedRepo, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'The SCORM build directory must remain inside the repository.'
}

New-Item -ItemType Directory -Path $outputRoot -Force | Out-Null
if (Test-Path -LiteralPath $packageRoot) {
  Remove-Item -LiteralPath $packageRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $packageRoot -Force | Out-Null

$manifestPath = Join-Path $repoRoot 'imsmanifest.xml'
[xml]$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8
$resourceFiles = $manifest.SelectNodes("//*[local-name()='resource']/*[local-name()='file']") |
  ForEach-Object { $_.GetAttribute('href') }
$packageFiles = @('imsmanifest.xml') + $resourceFiles

foreach ($relativePath in $packageFiles) {
  $source = [IO.Path]::GetFullPath((Join-Path $repoRoot $relativePath))
  if (-not $source.StartsWith($resolvedRepo, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Manifest path escapes the repository: $relativePath"
  }
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
    throw "Manifest file is missing: $relativePath"
  }
  $destination = Join-Path $packageRoot $relativePath
  $destinationDirectory = Split-Path -Parent $destination
  New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
  Copy-Item -LiteralPath $source -Destination $destination
}

if (Test-Path -LiteralPath $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}
Compress-Archive -Path (Join-Path $packageRoot '*') -DestinationPath $zipPath -CompressionLevel Optimal

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  $entryNames = $archive.Entries | Where-Object { $_.Name } | ForEach-Object { $_.FullName.Replace('\', '/') }
  if ($entryNames -notcontains 'imsmanifest.xml') {
    throw 'imsmanifest.xml is not located at the ZIP root.'
  }
  if ($entryNames | Where-Object { $_ -match '(^|/)\.idea/' }) {
    throw 'The ZIP contains an IDE settings directory.'
  }
  if ($entryNames.Count -ne $packageFiles.Count) {
    throw "ZIP entry count mismatch. Expected $($packageFiles.Count), found $($entryNames.Count)."
  }
}
finally {
  $archive.Dispose()
}

Write-Output $zipPath

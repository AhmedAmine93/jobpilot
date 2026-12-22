$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$target = Join-Path $env:LOCALAPPDATA 'JobPilot-dev'
if (Test-Path $target) { throw 'Installation existante : sauvegarde et mise à jour manuelle requises.' }
if (!(Test-Path (Join-Path $source 'PACKAGE-MANIFEST.json'))) { throw 'Extraire d’abord un paquet source vérifié.' }
if (!(Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 24+ requis.' }
New-Item -ItemType Directory -Path $target | Out-Null
Get-ChildItem -LiteralPath $source | Copy-Item -Destination $target -Recurse
Write-Output "Installation non signée dans $target ; lancement manuel via npm start."

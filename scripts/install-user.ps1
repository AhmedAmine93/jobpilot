# Copie dans le dossier du compte un paquet deja extrait et verifie. N'installe aucune dependance, ne remplace rien.
# Texte sans accent ni apostrophe courbe : PowerShell 7 lit cette apostrophe comme une fin de texte.
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$target = Join-Path $env:LOCALAPPDATA 'JobPilot'
foreach ($old in @($target, (Join-Path $env:LOCALAPPDATA 'JobPilot-dev'))) {
  if (Test-Path -LiteralPath $old) { throw "Installation existante dans $old : utilise npm run update, ou installe ailleurs." }
}
$known = @('RELEASE.json', 'PACKAGE-MANIFEST.json') | Where-Object { Test-Path -LiteralPath (Join-Path $source $_) }
if (!$known) { throw 'Utilise un paquet extrait et verifie.' }
if (!(Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 24 ou plus recent est requis.' }
New-Item -ItemType Directory -Path $target | Out-Null
Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $target -Recurse
Write-Output "Installe dans $target"
Write-Output 'Pour lancer : ouvre ce dossier et double-clique sur Lancer-JobPilot.bat'

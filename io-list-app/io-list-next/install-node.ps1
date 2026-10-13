# Installe Node.js LTS automatiquement si absent.
# Strategie : winget (OpenJS.NodeJS.LTS) si disponible, sinon telechargement du MSI officiel nodejs.org.
$ErrorActionPreference = 'Stop'

function Test-Node {
  $p = Join-Path $env:ProgramFiles 'nodejs\node.exe'
  if (Test-Path $p) { return $true }
  return [bool](Get-Command node -ErrorAction SilentlyContinue)
}

if (Test-Node) { Write-Host 'Node.js deja present.'; exit 0 }

Write-Host 'Node.js introuvable - installation automatique en cours...'

# 1) winget (Windows 10 1809+ / 11 avec App Installer)
$winget = Get-Command winget -ErrorAction SilentlyContinue
if ($winget) {
  Write-Host 'Tentative via winget (OpenJS.NodeJS.LTS)...'
  try {
    & winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements | Out-Host
  } catch {
    Write-Host ("winget : " + $_.Exception.Message)
  }
  if (Test-Node) { Write-Host 'Node.js installe (winget).'; exit 0 }
  Write-Host 'winget n a pas abouti, bascule sur le telechargement direct du MSI.'
}

# 2) Telechargement du MSI officiel
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $arch = switch ($env:PROCESSOR_ARCHITECTURE) {
    'AMD64' { 'x64' }
    'ARM64' { 'arm64' }
    'x86'   { 'x86' }
    default { 'x64' }
  }
  Write-Host 'Recherche de la derniere version LTS...'
  $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
  $lts = $index | Where-Object { $_.lts } | Select-Object -First 1
  if (-not $lts) { throw 'Impossible de determiner la version LTS.' }
  $ver = $lts.version                          # ex : v20.17.0
  $msi = "node-$ver-$arch.msi"
  $url = "https://nodejs.org/dist/$ver/$msi"
  $dest = Join-Path $env:TEMP $msi
  Write-Host ("Telechargement : " + $url)
  Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
  Write-Host 'Installation de Node.js (une fenetre Windows peut demander une autorisation)...'
  $proc = Start-Process 'msiexec.exe' -ArgumentList '/i', ('"' + $dest + '"'), '/qn', '/norestart' -Verb RunAs -Wait -PassThru
  Remove-Item $dest -ErrorAction SilentlyContinue
  if ($proc.ExitCode -ne 0) { throw ("msiexec a retourne le code " + $proc.ExitCode + '.') }
  if (Test-Node) { Write-Host 'Node.js installe.'; exit 0 }
  throw 'Node.js reste introuvable apres installation.'
} catch {
  Write-Host ('[ERREUR] Installation automatique de Node.js echouee : ' + $_.Exception.Message)
  Write-Host 'Installe Node.js (LTS) manuellement depuis https://nodejs.org puis relance l installeur.'
  exit 1
}

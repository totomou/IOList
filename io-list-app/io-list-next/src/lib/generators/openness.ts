// Génère un script PowerShell TIA Openness qui importe, dans le projet TIA ouvert,
// toutes les tables de variables (*.xml) et toutes les sources SCL (*.scl) placées à côté du script.
export interface OpennessOptions {
  tiaVersion: string; // ex. "V17"
  plcName: string;    // vide = premier PLC trouvé
}

export function genOpennessScript(opts: OpennessOptions): string {
  const v = (opts.tiaVersion || "V17").replace("_", ".");
  const plc = opts.plcName || "";
  return `#Requires -Version 5.1
<#
  Import automatique dans TIA Portal via Openness.
   - Importe toutes les tables de variables (*.xml) presentes dans le dossier de ce script.
   - Importe toutes les sources SCL (*.scl) puis genere les blocs.

  Pre-requis :
   - TIA Portal ${v} installe sur ce PC.
   - Utilisateur Windows membre du groupe local "Siemens TIA Openness".
   - Ouvrez votre projet dans TIA Portal AVANT de lancer ce script (le script s'y connecte).
   - A la 1re connexion, validez la demande d'acces Openness affichee par TIA.

  Lancement : clic droit sur ce fichier > "Executer avec PowerShell".
#>

# ===================== Configuration =====================
$tiaVersion  = "${v}"   # version de TIA Portal (doit correspondre au XML genere)
$plcName     = "${plc}"   # nom du PLC cible ; vide = premier PLC trouve
$projectPath = ""       # optionnel : chemin du .ap${"xx"} si TIA n'est pas deja ouvert
# =========================================================

$ErrorActionPreference = "Stop"
$scriptDir = $PSScriptRoot
Write-Host "=== Import TIA Openness ($tiaVersion) ==="

# --- Chargement de l'assembly Openness ---
$portalRoot = "C:\\Program Files\\Siemens\\Automation\\Portal $tiaVersion"
if (-not (Test-Path $portalRoot)) { throw "TIA Portal $tiaVersion introuvable : $portalRoot" }
$apiDll = Get-ChildItem -Path (Join-Path $portalRoot "PublicAPI") -Recurse -Filter "Siemens.Engineering.dll" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $apiDll) { throw "Siemens.Engineering.dll introuvable sous $portalRoot\\PublicAPI" }
$libDir = $apiDll.Directory.FullName
[System.AppDomain]::CurrentDomain.add_AssemblyResolve({
  param($sender, $e)
  $shortName = ($e.Name -split ",")[0]
  $candidate = Join-Path $libDir ($shortName + ".dll")
  if (Test-Path $candidate) { return [System.Reflection.Assembly]::LoadFrom($candidate) }
  return $null
})
Add-Type -Path $apiDll.FullName

# --- Connexion a TIA Portal ---
$portal = $null
$project = $null
$procs = [Siemens.Engineering.TiaPortal]::GetProcesses()
if ($procs -and $procs.Count -gt 0) {
  Write-Host "Connexion a l'instance TIA Portal ouverte..."
  $portal = $procs[0].Attach()
  if ($portal.Projects.Count -gt 0) { $project = $portal.Projects[0] }
}
if (-not $project) {
  if (-not $projectPath) { throw "Aucun projet TIA ouvert. Ouvrez votre projet dans TIA, ou renseignez la variable projectPath en haut du script." }
  Write-Host "Demarrage de TIA Portal et ouverture du projet..."
  $portal = New-Object Siemens.Engineering.TiaPortal([Siemens.Engineering.TiaPortalMode]::WithUserInterface)
  $project = $portal.Projects.Open((New-Object System.IO.FileInfo $projectPath))
}
Write-Host ("Projet : " + $project.Name)

# --- Recherche des PlcSoftware (parcours recursif des appareils) ---
function Get-PlcSoftwareList($proj) {
  $results = @()
  foreach ($device in $proj.Devices) {
    $stack = New-Object System.Collections.Stack
    foreach ($di in $device.DeviceItems) { $stack.Push($di) }
    while ($stack.Count -gt 0) {
      $item = $stack.Pop()
      $sc = $item.GetService([Siemens.Engineering.HW.Features.SoftwareContainer])
      if ($sc -and $sc.Software -is [Siemens.Engineering.SW.PlcSoftware]) { $results += $sc.Software }
      foreach ($child in $item.DeviceItems) { $stack.Push($child) }
    }
  }
  return $results
}
$plcs = Get-PlcSoftwareList $project
if ($plcName) { $plc = $plcs | Where-Object { $_.Name -eq $plcName } | Select-Object -First 1 }
else { $plc = $plcs | Select-Object -First 1 }
if (-not $plc) { throw "Aucun PLC trouve (plcName='$plcName')." }
Write-Host ("PLC cible : " + $plc.Name)

# --- Import des tables de variables (*.xml) ---
$xmls = Get-ChildItem -Path $scriptDir -Filter *.xml
foreach ($f in $xmls) {
  Write-Host ("Import table de variables : " + $f.Name)
  [void]$plc.TagTableGroup.TagTables.Import((New-Object System.IO.FileInfo $f.FullName), [Siemens.Engineering.ImportOptions]::Override)
}

# --- Import des sources SCL (*.scl) + generation des blocs ---
$scls = Get-ChildItem -Path $scriptDir -Filter *.scl
foreach ($f in $scls) {
  Write-Host ("Import source SCL : " + $f.Name)
  $src = $plc.ExternalSourceGroup.ExternalSources.CreateFromFile($f.BaseName, (New-Object System.IO.FileInfo $f.FullName))
  Write-Host "  Generation des blocs depuis la source..."
  [void]$src.GenerateBlocksFromSource()
}

Write-Host "=== Termine. Verifiez le projet dans TIA Portal puis enregistrez. ==="
`;
}

export function opennessReadme(tiaVersion: string): string {
  const v = (tiaVersion || "V17").replace("_", ".");
  return `PAQUET D'IMPORT TIA PORTAL (Openness) — version ${v}

Contenu :
  - *_tags.xml   : tables de variables PLC (un fichier par automate)
  - *.scl        : sources SCL (DB IX/IW/QX/QW + fonctions d'affectation)
  - Import_TIA.ps1 : script d'import automatique

Procedure :
  1. Copiez tout le contenu de ce dossier sur le PC ou TIA Portal ${v} est installe.
  2. Ouvrez votre projet dans TIA Portal.
  3. Clic droit sur Import_TIA.ps1 > "Executer avec PowerShell".
  4. Validez la demande d'acces Openness affichee par TIA (1re fois).
  5. Le script importe les tables de variables (*.xml) et les sources SCL (*.scl),
     puis genere les blocs. Verifiez et enregistrez le projet.

Pre-requis :
  - TIA Portal ${v} (la version doit correspondre au XML).
  - Utilisateur membre du groupe Windows "Siemens TIA Openness".

Remarque : le script importe dans le 1er PLC du projet (ou celui defini par \$plcName
dans le script). Pour plusieurs automates/PLC distincts, generez et importez un paquet par PLC.
`;
}

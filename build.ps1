param([string]$Python = "python")
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & $Python -m unittest discover -s tests -q
    if ($LASTEXITCODE) {throw 'Job tests failed'}
    if (Test-Path 'dist/Dielna') {throw 'Pick a fresh output directory for this build.'}
    & $Python -m PyInstaller --name Dielna --onedir --console --noupx --add-data "web:web" --collect-data reportlab --hidden-import reportlab.platypus --log-level WARN server.py
    if (($LASTEXITCODE -ne 0) -or !(Test-Path 'dist/Dielna/Dielna.exe')) {throw 'Packaging failed'}
    Get-FileHash 'dist/Dielna/Dielna.exe'
} finally {
    Pop-Location
}

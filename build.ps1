param(
    [string]$Python = "python",
    [string]$Output = (Join-Path $PSScriptRoot 'dist/release-1.2.0')
)
$ErrorActionPreference = 'Stop'
$Output = [System.IO.Path]::GetFullPath($Output)
if (Test-Path -LiteralPath $Output) { throw 'Choose a new release folder to avoid overwriting a previous build.' }
if (Test-Path -LiteralPath $Python) { $Python = (Resolve-Path -LiteralPath $Python).Path }
Push-Location $PSScriptRoot
try {
    & $Python -B -m unittest discover -s tests -q
    if ($LASTEXITCODE) { throw 'Job tests failed' }
    $Base = & $Python -c "import platform,sys; assert sys.platform=='win32' and platform.machine().lower() in ('amd64','x86_64'); print(sys.base_prefix)"
    if ($LASTEXITCODE) { throw 'Build requires an x64 Python interpreter on Windows.' }
    $Name = 'Dielna-1.2.0-windows-x64'
    $App = Join-Path $Output 'Dielna'
    $Zip = Join-Path $Output "$Name.zip"
    $HashFile = $Zip + '.sha256'
    $null = New-Item -ItemType Directory -Path $Output
    $Arguments = @(
        '--name', 'Dielna', '--onedir', '--console', '--noupx',
        '--distpath', $Output, '--workpath', (Join-Path $Output 'work'),
        '--specpath', (Join-Path $Output 'spec'), '--log-level', 'WARN',
        '--icon', (Join-Path $PSScriptRoot 'Dielna.ico'),
        '--version-file', (Join-Path $PSScriptRoot 'Dielna.version.txt'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/index.html') + ':web'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/app.js') + ':web'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/workshop.js') + ':web'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/style.css') + ':web'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/mark.svg') + ':web'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/fonts/IBMPlexSans-Regular.ttf') + ':web/fonts'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/fonts/IBMPlexSans-SemiBold.ttf') + ':web/fonts'),
        '--add-data', ((Join-Path $PSScriptRoot 'web/fonts/LICENSE.txt') + ':web/fonts'),
        '--collect-data', 'reportlab', '--hidden-import', 'reportlab.platypus',
        '--copy-metadata', 'reportlab', '--copy-metadata', 'pillow',
        '--copy-metadata', 'charset-normalizer',
        '--exclude-module', 'pypdf', '--exclude-module', 'fontTools',
        (Join-Path $PSScriptRoot 'server.py')
    )
    & $Python -B -m PyInstaller @Arguments
    $Exe = Join-Path $App 'Dielna.exe'
    if ($LASTEXITCODE -or !(Test-Path -LiteralPath $Exe)) { throw 'Packaging failed' }
    if ((Get-Item -LiteralPath $Exe).VersionInfo.ProductVersion -ne '1.2.0') { throw 'Wrong version resource' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'START.txt') -Destination $App
    Copy-Item -LiteralPath (Join-Path $Base 'LICENSE.txt') -Destination (Join-Path $App 'LICENSE-Python.txt')
    if (Get-ChildItem -LiteralPath $App -Recurse -File | Where-Object { $_.Name -match '\.(sqlite.*|db|log|csv|pdf)$' }) {
        throw 'Unexpected data found in the application folder'
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory(
        $App, $Zip, [System.IO.Compression.CompressionLevel]::Optimal, $true
    )
    $Hash = (Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash.ToLowerInvariant()
    $Line = "$Hash  $Name.zip"
    [System.IO.File]::WriteAllText($HashFile, ($Line + [Environment]::NewLine), [System.Text.Encoding]::ASCII)
    if ((Get-Content -Raw -LiteralPath $HashFile).Trim() -ne $Line) { throw 'Checksum write failed' }
    Get-Item -LiteralPath $Exe,$Zip,$HashFile | Select-Object Name,Length
    Write-Output $Line
} finally {
    Pop-Location
}

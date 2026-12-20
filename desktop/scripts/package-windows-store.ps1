#Requires -Version 7.4
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $X64Directory,
    [Parameter(Mandatory)] [string] $Arm64Directory,
    [Parameter(Mandatory)] [string] $OutputDirectory
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$desktop = Split-Path -Parent $PSScriptRoot
$config = Get-Content -LiteralPath "$desktop/src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json
$version = $config.version
if ($version -notmatch '^[1-9][0-9]*\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$' -or
    ($version.Split('.') | Where-Object { [int]$_ -gt 65535 })) {
    throw "Invalid Microsoft Store version: $version"
}
# Microsoft reserves the revision field.
$packageVersion = "$version.0"
[xml]$manifest = Get-Content -LiteralPath "$desktop/windows/AppxManifest.xml" -Raw
$identity = $manifest.Package.Identity
$identity.Version = $packageVersion

# The publisher and app name are assigned by Partner Center. Never use a preview identity here.
if ($identity.Name -cne 'OpenDataEnsemble.ODEDesktop' -or
    $identity.Publisher -cne 'CN=3F1CCDFC-02F0-4B02-AF13-E48A8F8EA346' -or
    $manifest.Package.Properties.PublisherDisplayName -cne 'Open Data Ensemble') {
    throw 'AppxManifest.xml does not match the ODE Desktop Store identity.'
}

function Test-DesktopExecutable([string]$Path, [string]$Machine) {
    $file = Get-Item -LiteralPath $Path
    $pe = [System.Reflection.PortableExecutable.PEReader]::new($file.OpenRead())
    try {
        if (!$pe.PEHeaders.IsExe -or $pe.PEHeaders.IsDll -or
            $pe.PEHeaders.CoffHeader.Machine.ToString() -ne $Machine) {
            throw "Expected $Machine executable at $Path"
        }
    } finally {
        $pe.Dispose()
    }
    if ($file.VersionInfo.ProductName -cne $config.productName -or $file.VersionInfo.ProductVersion -cne $version) {
        throw "Expected $($config.productName) $version at $Path"
    }
}

$targets = @(
    @{ Arch = 'x64'; Machine = 'Amd64'; Directory = $X64Directory }
    @{ Arch = 'arm64'; Machine = 'Arm64'; Directory = $Arm64Directory }
)
$executables = 'odedesktop.exe', 'ode.exe'
foreach ($target in $targets) {
    foreach ($exe in $executables) {
        Test-DesktopExecutable (Join-Path $target.Directory $exe) $target.Machine
    }
}

$kits = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
$makeAppx = Get-ChildItem "$kits\10.0.*\x64\makeappx.exe" |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (!$makeAppx) { throw 'Install the Windows SDK with MakeAppx.exe.' }

function Invoke-MakeAppx {
    & $makeAppx.FullName @args
    if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed with exit code $LASTEXITCODE" }
}

# Stage an explicit allowlist so no installer, PDB or unrelated build output is shipped.
$temp = [IO.Directory]::CreateTempSubdirectory('ode-msix-')
try {
    $packages = New-Item -ItemType Directory -Path "$temp/packages"
    foreach ($target in $targets) {
        $arch = $target.Arch
        $layout = New-Item -ItemType Directory -Path "$temp/$arch"
        $assets = New-Item -ItemType Directory -Path "$layout/Assets"
        foreach ($logo in 'StoreLogo.png', 'Square44x44Logo.png', 'Square150x150Logo.png') {
            Copy-Item -LiteralPath "$desktop/src-tauri/icons/$logo" -Destination $assets
        }
        foreach ($exe in $executables) {
            Copy-Item -LiteralPath (Join-Path $target.Directory $exe) -Destination $layout
        }
        $identity.ProcessorArchitecture = $arch
        $manifest.Save("$layout/AppxManifest.xml")
        Invoke-MakeAppx pack /d $layout.FullName /p "$packages/ODEDesktop_$arch.msix"
    }
    $name = "ODEDesktop_${packageVersion}_x64_arm64.msixbundle"
    Invoke-MakeAppx bundle /bv $packageVersion /d $packages.FullName /p "$temp/$name"
    $output = New-Item -Path $OutputDirectory -ItemType Directory -Force
    [IO.File]::Copy("$temp/$name", (Join-Path $output.FullName $name))
    Write-Host "Created unsigned Store bundle: $output/$name"
} finally {
    $temp.Delete($true)
}

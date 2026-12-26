#Requires -Version 7.4
# Run on the finished bundle with the same inputs as package-windows-store.ps1.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $X64Directory,
    [Parameter(Mandatory)] [string] $Arm64Directory,
    [Parameter(Mandatory)] [string] $OutputDirectory
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$desktop = Split-Path -Parent $PSScriptRoot
$version = (Get-Content "$desktop/package.json" -Raw | ConvertFrom-Json).version + '.0'
$bundle = Get-Item -LiteralPath "$OutputDirectory/ODEDesktop_${version}_x64_arm64.msixbundle"
$dirs = @{ x64 = $X64Directory; arm64 = $Arm64Directory }
$kits = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
$makeAppx = Get-ChildItem "$kits\10.0.*\x64\makeappx.exe" |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
$temp = [IO.Directory]::CreateTempSubdirectory('ode-msix-test-')
try {
    & $makeAppx.FullName unbundle /p $bundle.FullName /d "$temp/packages"
    if ($LASTEXITCODE -ne 0) { throw 'Cannot unpack the Store bundle.' }
    [xml]$index = Get-Content "$temp/packages/AppxMetadata/AppxBundleManifest.xml" -Raw
    if ($index.Bundle.Identity.Version -cne $version -or
        $index.Bundle.Identity.Name -cne 'OpenDataEnsemble.ODEDesktop' -or
        $index.Bundle.Identity.Publisher -cne 'CN=3F1CCDFC-02F0-4B02-AF13-E48A8F8EA346' -or
        @($index.Bundle.Packages.Package).Count -ne 2) {
        throw 'Unexpected bundle identity, version or package count.'
    }
    foreach ($arch in $dirs.Keys) {
        $file = "ODEDesktop_$arch.msix"
        $entry = $index.Bundle.Packages.Package | Where-Object FileName -CEQ $file
        if ($entry.Architecture -cne $arch -or $entry.Version -cne $version) {
            throw "Invalid $arch entry in the bundle manifest."
        }
        & $makeAppx.FullName unpack /p "$temp/packages/$file" /d "$temp/$arch"
        if ($LASTEXITCODE -ne 0) { throw "Cannot unpack $file" }
        [xml]$manifest = Get-Content "$temp/$arch/AppxManifest.xml" -Raw
        $pkg = $manifest.Package
        if ($pkg.Identity.Name -cne $index.Bundle.Identity.Name -or
            $pkg.Identity.Publisher -cne $index.Bundle.Identity.Publisher -or
            $pkg.Identity.ProcessorArchitecture -cne $arch -or $pkg.Identity.Version -cne $version -or
            $pkg.Properties.PublisherDisplayName -cne 'Open Data Ensemble' -or
            $pkg.Applications.Application.Executable -cne 'odedesktop.exe') {
            throw "Incorrect manifest in $file"
        }
        foreach ($path in 'odedesktop.exe', 'ode.exe', 'Assets/StoreLogo.png',
                 'Assets/Square44x44Logo.png', 'Assets/Square150x150Logo.png') {
            $source = if ($path -like 'Assets/*') {
                Join-Path "$desktop/src-tauri/icons" (Split-Path $path -Leaf)
            } else {
                Join-Path $dirs[$arch] $path
            }
            $actual = Get-FileHash -LiteralPath "$temp/$arch/$path"
            if ($actual.Hash -ne (Get-FileHash -LiteralPath $source).Hash) {
                throw "Unexpected bytes in $file for $path"
            }
        }
    }

    # A copy of the x64 build under the ARM64 directory must never pass.
    try {
        & "$PSScriptRoot/package-windows-store.ps1" -X64Directory $X64Directory -Arm64Directory $X64Directory -OutputDirectory "$temp/invalid"
        throw 'Accepted x64 binaries in place of ARM64.'
    } catch {
        if ($_.Exception.Message -notlike 'Expected Arm64 executable*') { throw }
    }
    Write-Host "Verified ODE Desktop $version for x64 and ARM64."
} finally {
    $temp.Delete($true)
}

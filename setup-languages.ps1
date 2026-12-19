# Installs what CodeZone needs to run Python, JavaScript, C++, Rust and C# code on this Windows computer.
# Java needs nothing extra: the backend itself runs on a JDK.
#
# Run it from PowerShell, in this folder:
#     powershell -ExecutionPolicy Bypass -File .\setup-languages.ps1
# Windows may ask for permission during the installs. Already installed tools are skipped.

$ErrorActionPreference = "Continue"
$mingw = "C:\msys64\mingw64\bin"
$cargo = "$env:USERPROFILE\.cargo\bin"

function Install-Package($id) {
    winget install -e --id $id --accept-package-agreements --accept-source-agreements
}

function Add-UserPath($dir) {
    $user = [Environment]::GetEnvironmentVariable("Path", "User")
    if (($user -split ";") -notcontains $dir) {
        [Environment]::SetEnvironmentVariable("Path", "$user;$dir", "User")
        Write-Host "  Added $dir to your PATH"
    }
}

function Test-Python {
    foreach ($cmd in @("python", "py")) {
        try {
            $out = & $cmd --version 2>&1
            if ($LASTEXITCODE -eq 0 -and "$out" -match "Python 3") { return $true }
        } catch { }
    }
    return $false
}

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host "winget was not found. Install 'App Installer' from the Microsoft Store, then run this script again."
    exit 1
}

Write-Host "`n[1/5] Python"
if (Test-Python) { Write-Host "  already installed" } else { Install-Package "Python.Python.3.12" }

Write-Host "`n[2/5] JavaScript (Node.js)"
if (Get-Command node -ErrorAction SilentlyContinue) { Write-Host "  already installed" } else { Install-Package "OpenJS.NodeJS.LTS" }

Write-Host "`n[3/5] C++ (g++ from MSYS2 MinGW-w64)"
if (Test-Path "$mingw\g++.exe") {
    Write-Host "  already installed"
} else {
    if (-not (Test-Path "C:\msys64\usr\bin\bash.exe")) { Install-Package "MSYS2.MSYS2" }
    if (Test-Path "C:\msys64\usr\bin\bash.exe") {
        & "C:\msys64\usr\bin\bash.exe" -lc "pacman -S --noconfirm --needed mingw-w64-x86_64-gcc"
    } else {
        Write-Host "  MSYS2 was not found in C:\msys64. Install it from msys2.org, then run this script again."
    }
}
if (Test-Path "$mingw\g++.exe") { Add-UserPath $mingw }

Write-Host "`n[4/5] Rust"
# The GNU toolchain is used because it needs only the MinGW compiler above, not the large Visual Studio Build Tools.
if (-not (Test-Path "$cargo\rustup.exe")) { Install-Package "Rustlang.Rustup" }
if (Test-Path "$cargo\rustup.exe") {
    & "$cargo\rustup.exe" default stable-x86_64-pc-windows-gnu
    Add-UserPath $cargo
} else {
    Write-Host "  rustup was not found. Install it from rustup.rs, then run this script again."
}

Write-Host "`n[5/5] C# (.NET SDK 8)"
$sdks = ""
if (Get-Command dotnet -ErrorAction SilentlyContinue) { $sdks = (& dotnet --list-sdks 2>$null) -join "`n" }
if ($sdks -match "(?m)^8\.") { Write-Host "  already installed" } else { Install-Package "Microsoft.DotNet.SDK.8" }

Write-Host "`n================ Result ================"
function Show($label, $cmd, $arg) {
    try {
        $line = (& $cmd $arg 2>&1 | Select-Object -First 1)
        Write-Host ("{0,-12} {1}" -f $label, $line)
    } catch {
        Write-Host ("{0,-12} NOT FOUND" -f $label)
    }
}
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
Show "Python"     "python" "--version"
Show "Node.js"    "node" "--version"
Show "C++ (g++)"  "$mingw\g++.exe" "--version"
Show "Rust"       "$cargo\rustc.exe" "--version"
Show "C# (dotnet)" "dotnet" "--version"

Write-Host "`nNow close ALL terminals and VS Code, then start the backend again."

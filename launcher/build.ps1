param([switch]$Test)
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\.."
$env:CARGO_TARGET_DIR = "$pwd\dist\target"
if (Test-Path dist\rust\bin\cargo.exe) {
    $env:PATH = "$pwd\dist\rust\bin;$env:PATH"
    $env:CARGO_HOME = "$pwd\dist\cargo"
}
if (Test-Path C:\msys64\ucrt64\bin\windres.exe) { $env:PATH = "C:\msys64\ucrt64\bin;$env:PATH" }
if ($Test) {
    cargo test --manifest-path launcher/Cargo.toml --locked --release
    if ($LASTEXITCODE) { throw 'Tests failed' }
    exit 0
}
cargo build --manifest-path launcher/Cargo.toml --locked --release
if ($LASTEXITCODE) { throw 'Build failed' }
$metadata = cargo metadata --format-version 1 --locked --offline --filter-platform x86_64-pc-windows-gnu --manifest-path launcher/Cargo.toml | ConvertFrom-Json
if ($LASTEXITCODE) { throw 'Metadata failed' }
$loader = $metadata.packages | Where-Object name -eq webview2-com-sys
$dll = Join-Path (Split-Path $loader.manifest_path) 'x64\WebView2Loader.dll'
if ((Get-AuthenticodeSignature $dll).Status -ne 'Valid') { throw 'Invalid WebView2 loader signature' }
New-Item -ItemType Directory -Force dist\desktop | Out-Null
Copy-Item dist\target\release\outframe.exe dist\desktop\OUTFRAME.exe
Copy-Item $dll dist\desktop
$notices = foreach ($pkg in $metadata.packages) {
    if (!$pkg.source) { continue }
    "$($pkg.name) $($pkg.version) | $($pkg.license) | $($pkg.repository)"
    Get-ChildItem (Split-Path $pkg.manifest_path) -File | Where-Object Name -Match '^(LICENSE|COPYING|NOTICE)' | ForEach-Object {
        Get-Content -LiteralPath $_.FullName -Encoding utf8 -Raw
    }
}
$notices += Get-Content site\vendor\LICENSE.txt,site\GolosText-OFL.txt,site\Unbounded-OFL.txt -Encoding utf8 -Raw
$notices | Set-Content dist\desktop\OUTFRAME-LICENSES.txt -Encoding utf8
$nsis = 'dist\nsis\nsis-3.13\makensis.exe'
if (!(Test-Path $nsis)) { $nsis = (Get-Command makensis.exe).Source }
& $nsis /V2 /INPUTCHARSET UTF8 launcher\setup.nsi
if ($LASTEXITCODE) { throw 'Installer build failed' }

param([switch]$Test, [string]$Name = 'OUTFRAME')
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\.."
$net = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$refs = 'WindowsBase','PresentationCore','PresentationFramework' | ForEach-Object { "/r:$net\WPF\$_.dll" }
$games = Get-Content site\games.json -Raw -Encoding UTF8 | ConvertFrom-Json
$files = foreach ($game in $games) {
    $game.image
    foreach ($shot in $game.screenshots) { $shot[0] }
}
$assets = $files | Sort-Object -Unique | ForEach-Object { "/resource:site\$_,$_" }
New-Item -ItemType Directory -Force dist | Out-Null
$options = @('/nologo','/codepage:65001','/optimize','/r:System.Web.Extensions.dll','/resource:site\games.json,games.json')
if ($Test) {
    & "$net\csc.exe" @options /out:dist/Test.exe launcher\Catalog.cs launcher\Test.cs
    if ($LASTEXITCODE) { throw 'Test compilation failed' }
    & .\dist\Test.exe
    if ($LASTEXITCODE) { throw 'Test failed' }
} else {
    & "$PSScriptRoot\brand.ps1" -Name $Name
    & "$net\csc.exe" @options @refs @assets "/resource:dist\$Name.g.resources,$Name.g.resources" /resource:dist\mark.png,mark.png /resource:site\Unbounded-OFL.txt,Unbounded-OFL.txt /win32icon:dist\mark.ico /resource:site\pulse-cover.jpg,pulse-cover.jpg /r:System.Xaml.dll /target:winexe "/out:dist/$Name.exe" launcher\Catalog.cs launcher\App.cs launcher\Library.cs
    if ($LASTEXITCODE) { throw 'Build failed' }
}

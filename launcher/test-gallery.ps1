$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
$a = [Reflection.Assembly]::LoadFrom("$PSScriptRoot\..\dist\OUTFRAME.exe")
[Windows.Application]::ResourceAssembly = $a
[Catalog]::Root = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
$type = $a.GetType('Launcher')
$window = [Activator]::CreateInstance($type,$true)
[Reflection.BindingFlags]$flags = 'Instance,NonPublic'
function Read-Field($name) { $type.GetField($name,$flags).GetValue($window) }
function Click-Control($button) { $button.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent)) }
foreach ($game in (Read-Field games)) {
    $type.GetMethod('Open',$flags).Invoke($window,@('Home',$game))
    $viewer = Read-Field viewer
    foreach ($i in 0..($game.screenshots.Length-1)) {
        Click-Control (Read-Field thumbnails).Children[$i]
        if ($viewer.Visibility -ne 'Visible' -or $window.OwnedWindows.Count -ne 0) { throw 'Expected inline gallery' }
        if ((Read-Field currentShot) -ne $i -or !(Read-Field fullShot).Source) { throw 'Missing image' }
        Click-Control $viewer.Children[1].Children[0]
        if ((Read-Field currentShot) -ne (($i+1) % $game.screenshots.Length)) { throw 'Next' }
        Click-Control $viewer.Children[1].Children[1]
        if ((Read-Field currentShot) -ne $i) { throw 'Previous' }
        $type.GetMethod('Draw',$flags).Invoke($window,@())
        Click-Control $viewer.Children[0].Children[0]
        if ($viewer.Visibility -ne 'Collapsed' -or !$window.Content.Children[0].IsEnabled) { throw 'Close' }
    }
    Write-Output "Gallery passed: $($game.id)"
}

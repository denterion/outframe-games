param([string]$Name)
# Package the same vector mark and typeface that the website uses.
Add-Type -AssemblyName WindowsBase,PresentationCore,PresentationFramework
[xml]$svg = Get-Content site\mark.svg -Raw
$visual = [Windows.Media.DrawingVisual]::new()
$ctx = $visual.RenderOpen()
$ctx.PushTransform([Windows.Media.ScaleTransform]::new(4,4))
foreach ($path in $svg.svg.path) {
    $ctx.DrawGeometry([Windows.Media.BrushConverter]::new().ConvertFromString($path.fill),$null,[Windows.Media.Geometry]::Parse($path.d))
}
$ctx.Pop()
$ctx.Close()
$image = [Windows.Media.Imaging.RenderTargetBitmap]::new(256,256,96,96,[Windows.Media.PixelFormats]::Pbgra32)
$image.Render($visual)
$enc = [Windows.Media.Imaging.PngBitmapEncoder]::new()
$enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($image))
$ms = [IO.MemoryStream]::new()
$enc.Save($ms)
$png = $ms.ToArray()
[IO.File]::WriteAllBytes("$pwd\dist\mark.png",$png)
$icon = [IO.BinaryWriter]::new([IO.File]::Create("$pwd\dist\mark.ico"))
try {
    $icon.Write([byte[]](0,0,1,0,1,0,0,0,0,0,1,0,32,0))
    $icon.Write([int]$png.Length)
    $icon.Write([int]22)
    $icon.Write($png)
} finally { $icon.Dispose() }
$writer = [Resources.ResourceWriter]::new("$pwd\dist\$Name.g.resources")
try {
    $writer.AddResource('fonts/unbounded.ttf',[IO.File]::OpenRead("$pwd\site\Unbounded.ttf"),$true)
} finally { $writer.Dispose() }

# Rasterize the same paths used by the Android adaptive launcher and splash.
# Windows PowerShell -STA -File tools/generate-app-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$resourceRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../android/app/src/main/res'))
[xml]$vector = Get-Content -Raw -LiteralPath (Join-Path $resourceRoot 'drawable/ic_member_card.xml')
[xml]$colors = Get-Content -Raw -LiteralPath (Join-Path $resourceRoot 'values/ic_launcher_background.xml')
$background = [Windows.Media.BrushConverter]::new().ConvertFromString($colors.resources.color.InnerText)
$group = $vector.vector.group
$android = 'http://schemas.android.com/apk/res/android'
$art = [Windows.Media.DrawingGroup]::new()
$draw = $art.Open()
try {
    foreach ($path in $group.path) {
        $fill = $null
        $pen = $null
        if ($path.fillColor) { $fill = [Windows.Media.BrushConverter]::new().ConvertFromString($path.fillColor) }
        if ($path.strokeColor) {
            $brush = [Windows.Media.BrushConverter]::new().ConvertFromString($path.strokeColor)
            $pen = [Windows.Media.Pen]::new($brush, [double]$path.strokeWidth)
            $pen.StartLineCap = $pen.EndLineCap = [Windows.Media.PenLineCap]::Round
            $pen.LineJoin = [Windows.Media.PenLineJoin]::Round
        }
        $draw.DrawGeometry($fill, $pen, [Windows.Media.Geometry]::Parse($path.GetAttribute('pathData', $android)))
    }
} finally { $draw.Close() }

$assets = Get-ChildItem -LiteralPath $resourceRoot -Recurse -File | Where-Object {
    $_.Name -in @('ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png','splash.png')
}
foreach ($asset in $assets) {
    $image = [Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new($asset.FullName),
        [Windows.Media.Imaging.BitmapCreateOptions]::IgnoreImageCache, [Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
    $width = $image.PixelWidth
    $height = $image.PixelHeight
    [double]$side = [Math]::Min($width,$height)
    $visual = [Windows.Media.DrawingVisual]::new()
    $canvas = $visual.RenderOpen()
    try {
        $foreground = $asset.Name -eq 'ic_launcher_foreground.png'
        $round = $asset.Name -eq 'ic_launcher_round.png'
        if ($asset.Name -eq 'splash.png') {
            $canvas.DrawRectangle([Windows.Media.Brushes]::White, $null, [Windows.Rect]::new(0,0,$width,$height))
            $side *= 0.32
        }
        $canvas.PushTransform([Windows.Media.TranslateTransform]::new(($width-$side)/2,($height-$side)/2))
        if ($foreground) {
            $unit = $side / [double]$vector.vector.viewportWidth
            $canvas.PushTransform([Windows.Media.TranslateTransform]::new($unit*$group.translateX,$unit*$group.translateY))
            $canvas.PushTransform([Windows.Media.ScaleTransform]::new($unit*$group.scaleX,$unit*$group.scaleY))
        } else {
            $radius = if ($round) { $side/2 } else { $side/4 }
            $canvas.DrawRoundedRectangle($background,$null,[Windows.Rect]::new(0,0,$side,$side),$radius,$radius)
            # Leave extra clearance for the star on circular launchers.
            $scale = if ($round) { 0.88 } else { 1.0 }
            $margin = $side * (1-$scale)/2
            $canvas.PushTransform([Windows.Media.TranslateTransform]::new($margin,$margin))
            $canvas.PushTransform([Windows.Media.ScaleTransform]::new($scale*$side/128,$scale*$side/128))
        }
        $canvas.DrawDrawing($art)
        $canvas.Pop()
        $canvas.Pop()
        $canvas.Pop()
    } finally { $canvas.Close() }
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new($width,$height,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($visual)
    $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
    $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream = [IO.MemoryStream]::new()
    try {
        $encoder.Save($stream)
        [IO.File]::WriteAllBytes($asset.FullName,$stream.ToArray())
    } finally { $stream.Dispose() }
}
Write-Output "Updated $($assets.Count) launcher and splash images"

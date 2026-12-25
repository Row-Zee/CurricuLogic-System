# Reads photos and PDFs with the text recognition built into Windows. Nothing leaves this computer.
# powershell -File ocr.ps1 <file> [<file> ...]   -> JSON: one entry per page, with every word and where it is
param([Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)][string[]]$Files)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]

$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$asOperation = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asAction = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-Result($op, [Type]$type) { $t = $asOperation.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
function Wait-Done($op) { $asAction.Invoke($null, @($op)).Wait() }

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) { throw 'Windows has no text recognition language installed.' }

function Read-Picture($stream, $file, $page) {
    $decoder = Wait-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    # Small print is read better when the picture is enlarged first.
    $scale = [Math]::Min(3, [Math]::Max(1, 3200 / [Math]::Max($decoder.PixelWidth, $decoder.PixelHeight)))
    $t = New-Object Windows.Graphics.Imaging.BitmapTransform
    $t.ScaledWidth = [uint32]($decoder.PixelWidth * $scale); $t.ScaledHeight = [uint32]($decoder.PixelHeight * $scale)
    $t.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode]::Cubic
    $bitmap = Wait-Result ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied,
        $t, [Windows.Graphics.Imaging.ExifOrientationMode]::IgnoreExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Wait-Result ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $lines = @(foreach ($line in $result.Lines) { , @(foreach ($w in $line.Words) { $r = $w.BoundingRect
        @{ t = $w.Text; x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height } }) })
    @{ file = $file; page = $page; lines = $lines }
}

$pages = @()
$n = 0
foreach ($path in $Files) {
    $n++
    $file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    if ($path -like '*.pdf') {
        $pdf = Wait-Result ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
        for ($i = 0; $i -lt [Math]::Min(20, $pdf.PageCount); $i++) {
            $p = $pdf.GetPage($i)
            $o = New-Object Windows.Data.Pdf.PdfPageRenderOptions
            $o.DestinationWidth = 2400
            $s = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
            Wait-Done ($p.RenderToStreamAsync($s, $o))
            $pages += Read-Picture $s $n ($i + 1)
        }
    } else {
        $s = Wait-Result ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
        $pages += Read-Picture $s $n 1
        $s.Dispose()
    }
}
ConvertTo-Json -InputObject @{ pages = $pages } -Depth 8 -Compress

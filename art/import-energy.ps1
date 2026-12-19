Add-Type -AssemblyName System.Drawing
$src=[System.Drawing.Bitmap]::new($args[0])
$out=[System.Drawing.Bitmap]::new(768,768,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g=[System.Drawing.Graphics]::FromImage($out)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode=[System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$rects=@(@(25,100,300,175),@(355,50,310,275),@(705,15,305,315),@(45,470,245,215),@(345,365,330,320),@(720,345,290,350),@(25,720,295,285),@(350,765,320,210),@(705,730,300,280))
for($i=0;$i -lt 9;$i++){
 $r=$rects[$i];$part=[System.Drawing.Bitmap]::new($r[2],$r[3])
 $pg=[System.Drawing.Graphics]::FromImage($part)
 if($i -eq 5){
  $pts=@(@(828,497),@(861,492),@(888,646),@(940,666),@(940,690),@(777,690),@(777,666),@(807,646))
  $poly=[System.Drawing.Point[]]@($pts | ForEach-Object { [System.Drawing.Point]::new(($_[0]-$r[0]),($_[1]-$r[1])) })
  $pg.SetClip([System.Drawing.Drawing2D.GraphicsPath]::new())
  $path=[System.Drawing.Drawing2D.GraphicsPath]::new();$path.AddPolygon($poly);$pg.SetClip($path)
  $path.Dispose()
 }
 $pg.DrawImage($src,[System.Drawing.Rectangle]::new(0,0,$r[2],$r[3]),[System.Drawing.Rectangle]::new($r[0],$r[1],$r[2],$r[3]),[System.Drawing.GraphicsUnit]::Pixel)
 $pg.Dispose()
 $scale=236/[Math]::Max($r[2],$r[3]);$w=[int][Math]::Round($r[2]*$scale);$h=[int][Math]::Round($r[3]*$scale)
 $x=($i%3)*256+[int]((256-$w)/2);$y=[int][Math]::Floor($i/3)*256+[int]((256-$h)/2)
 $g.DrawImage($part,[System.Drawing.Rectangle]::new($x,$y,$w,$h));$part.Dispose()
}
$g.Dispose();$src.Dispose();$out.Save($args[1],[System.Drawing.Imaging.ImageFormat]::Png);$out.Dispose()
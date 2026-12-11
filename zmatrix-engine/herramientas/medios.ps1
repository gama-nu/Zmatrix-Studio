# Zmatrix: lee la cancion que suena en Windows (el mismo dato que muestra el panel de volumen/medios:
# Spotify, YouTube en el navegador, el reproductor de Windows, etc.). Solo LEE: no controla nada.
# Escribe una linea JSON cada segundo y medio: titulo, artista, album, app, estado, posicion y duracion.
# La portada (si la hay) va en base64 solo cuando cambia la cancion.
$ErrorActionPreference = 'Stop'  # los errores se atrapan y se informan (antes se perdian en silencio)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGen = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Esperar($op, [Type]$tipo) {
  $t = $asTaskGen.MakeGenericMethod($tipo).Invoke($null, @($op))
  if (-not $t.Wait(4000)) { return $null }
  return $t.Result
}
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$gestor = Esperar ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
if ($null -eq $gestor) { [Console]::Out.WriteLine('{"error":"sin acceso a los medios de Windows"}'); exit 1 }
$ultima = ''
$huella = ''        # huella (MD5) de la ultima portada enviada
$revisar = 0        # ciclos seguidos en que se vuelve a leer la portada (llega tarde tras cambiar de cancion)
$ciclo = 0
$md5 = [System.Security.Cryptography.MD5]::Create()
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$script:infoPortada = ''   # que paso al leer la portada (va al registro de Zmatrix cuando cambia)
function LeerPortada($p) {
  if (-not $p) { $script:infoPortada = 'sin datos de la cancion'; return $null }
  $ref = $p.Thumbnail
  if ($null -eq $ref) { $script:infoPortada = 'la app no publica portada'; return $null }
  $st = $null
  try { $st = Esperar ($ref.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType]) } catch { $script:infoPortada = 'no pude abrir la portada: ' + $_.Exception.Message; return $null }
  if ($null -eq $st) { $script:infoPortada = 'la portada no respondio a tiempo'; return $null }
  $b = $null
  # PowerShell no ve los metodos de los objetos de Windows Runtime (por eso "AsStreamForRead" no se
  # encontraba): se llaman por reflexion con su interfaz, igual que AsTask arriba.
  $IIn = [Windows.Storage.Streams.IInputStream]
  $IRas = [Windows.Storage.Streams.IRandomAccessStream]
  # metodo 1: como flujo de .NET
  try {
    $metodo = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@($IIn))
    $net = $metodo.Invoke($null, @($st))
    $ms = New-Object System.IO.MemoryStream
    $net.CopyTo($ms)
    $b = $ms.ToArray()
    $ms.Dispose()
  } catch { $script:infoPortada = 'metodo 1: ' + $_.Exception.InnerException.Message + $_.Exception.Message }
  # metodo 2: con DataReader de Windows (si el 1 fallo o vino vacio)
  if (-not $b -or $b.Length -eq 0) {
    try {
      $tam = [uint32]($IRas.GetProperty('Size').GetValue($st))
      if ($tam -gt 0) {
        $entrada = $IRas.GetMethod('GetInputStreamAt').Invoke($st, @([uint64]0))
        $lector = [Windows.Storage.Streams.DataReader].GetConstructor([Type[]]@($IIn)).Invoke(@($entrada))
        $TDr = [Windows.Storage.Streams.DataReader]
        [void](Esperar ($TDr.GetMethod('LoadAsync').Invoke($lector, @($tam))) ([uint32]))
        $b = New-Object byte[] $tam
        [void]$TDr.GetMethod('ReadBytes').Invoke($lector, @(, $b))
      } else { $script:infoPortada += ' | metodo 2: tamano 0' }
    } catch { $script:infoPortada += ' | metodo 2: ' + $_.Exception.Message; $b = $null }
  }
  try { [void][System.IDisposable].GetMethod('Dispose').Invoke($st, @()) } catch {}   # [void]: si no, su $null se mezclaba con los bytes
  if ($b -and $b.Length -gt 0 -and $b.Length -lt 3000000) { $script:infoPortada = 'ok ' + $b.Length + ' bytes'; return , $b }
  if (-not $script:infoPortada) { $script:infoPortada = 'portada vacia' }
  return $null
}
while ($true) {
  $ciclo++
  $o = @{ estado = 'ninguna'; titulo = ''; artista = ''; album = ''; app = '' }
  try {
    $s = $gestor.GetCurrentSession()
    if ($s) {
      $p = Esperar ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $info = $s.GetPlaybackInfo()
      $tl = $s.GetTimelineProperties()
      $o.estado = [string]$info.PlaybackStatus
      $o.app = [string]$s.SourceAppUserModelId
      if ($p) { $o.titulo = [string]$p.Title; $o.artista = [string]$p.Artist; $o.album = [string]$p.AlbumTitle }
      if ($tl) { $o.pos = [math]::Round($tl.Position.TotalSeconds, 1); $o.dur = [math]::Round($tl.EndTime.TotalSeconds, 1); $o.act = [math]::Round(([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds, 1) }
      $clave = $o.titulo + '|' + $o.artista
      if ($clave -ne $ultima) { $ultima = $clave; $revisar = 5 }
      # La portada es la misma que muestra Windows en el cuadro de volumen. Muchas apps la publican
      # un momento despues del titulo: se relee varias veces tras cambiar de cancion y luego cada ~6 s.
      if ($revisar -gt 0 -or ($ciclo % 4) -eq 0) {
        if ($revisar -gt 0) { $revisar-- }
        $script:infoPortada = ''
        $b = LeerPortada $p
        $o.infoPortada = $script:infoPortada
        $h = if ($b) { [BitConverter]::ToString($md5.ComputeHash($b)) } else { '' }
        if ($h -ne $huella -and ($b -or $revisar -eq 0)) {
          $huella = $h
          $o.portada = if ($b) { [Convert]::ToBase64String($b) } else { '' }
        }
      }
    } else {
      $ultima = ''
      if ($huella -ne '') { $huella = ''; $o.portada = '' }
    }
  } catch { $o.error = $_.Exception.Message }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1500
}

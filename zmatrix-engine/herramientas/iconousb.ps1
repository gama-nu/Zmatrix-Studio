# Zmatrix: quita la pantalla LCD (USB 38C1:000A) del icono "Quitar hardware de forma segura".
# Solo cambia, en el registro de Windows, la marca "se puede desconectar sin avisar" (SurpriseRemovalOK)
# de ESE dispositivo. No toca el LCD ni MasterCenter. Windows la vuelve a escribir cada vez que
# reconoce el dispositivo, por eso Zmatrix la aplica en cada conexion.
# Lo ejecuta la tarea programada "Zmatrix USB" (como SYSTEM: esas claves solo las puede cambiar el sistema):
# cuando Zmatrix la llama y al encender Windows (antes de que aparezca la bandeja, asi no queda el icono vacio).
# Modo (archivo iconousb-modo.txt en %ProgramData%\Zmatrix): "ocultar" (por defecto) o "restaurar".
# El estado (modo, valores originales, log) va en %ProgramData%\Zmatrix y no junto al script: en la version
# instalada el script esta en Program Files y una actualizacion borraria los valores originales.
$ErrorActionPreference = 'SilentlyContinue'
$script = Split-Path -Parent $MyInvocation.MyCommand.Path
$dir = Join-Path $env:ProgramData 'Zmatrix'
if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
# copia de desarrollo anterior: el estado estaba junto al script
foreach ($f in 'iconousb-originales.txt', 'iconousb-modo.txt') {
  $viejo = Join-Path $script $f
  if ((Test-Path -LiteralPath $viejo) -and -not (Test-Path -LiteralPath (Join-Path $dir $f))) { Copy-Item -LiteralPath $viejo -Destination $dir }
}
$modo = (Get-Content -LiteralPath (Join-Path $dir 'iconousb-modo.txt') -TotalCount 1)
if ($modo) { $modo = $modo.Trim() } else { $modo = 'ocultar' }
$originales = Join-Path $dir 'iconousb-originales.txt'
$log = Join-Path $dir 'iconousb.log'
$SIN_AVISO = 0x80   # CM_DEVCAP_SURPRISEREMOVALOK

function Instancias {
  Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Enum\USB' |
    Where-Object { $_.PSChildName -like 'VID_38C1&PID_000A*' } |
    ForEach-Object { Get-ChildItem -LiteralPath $_.PSPath }
}
$EXTRAIBLE = 0x04   # CM_DEVCAP_REMOVABLE: mientras este, Windows 10 deja el icono de USB (aunque vacio)
function Aplicar {
  $n = 0
  $ya = @{}
  if (Test-Path -LiteralPath $originales) { foreach ($l in Get-Content -LiteralPath $originales) { $ya[$l.Split('|')[0]] = $true } }
  foreach ($k in Instancias) {
    $c = (Get-ItemProperty -LiteralPath $k.PSPath -Name Capabilities).Capabilities
    if ($null -eq $c) { continue }
    $nuevo = ($c -bor $SIN_AVISO) -band (-bnot $EXTRAIBLE)
    if ($nuevo -eq $c) { continue }
    if (-not $ya.ContainsKey($k.Name)) { Add-Content -LiteralPath $originales -Value ($k.Name + '|' + $c) }   # solo el valor original
    Set-ItemProperty -LiteralPath $k.PSPath -Name Capabilities -Value ([int]$nuevo) -Type DWord
    $n++
  }
  return $n
}

if ($modo -eq 'restaurar') {
  $n = 0
  if (Test-Path -LiteralPath $originales) {
    $hechas = @{}
    foreach ($l in (Get-Content -LiteralPath $originales)) {
      $p = $l.Split('|')
      if ($p.Count -ne 2 -or $hechas.ContainsKey($p[0])) { continue }   # el primero anotado es el original
      $hechas[$p[0]] = $true
      Set-ItemProperty -LiteralPath ('Registry::' + $p[0]) -Name Capabilities -Value ([int]$p[1]) -Type DWord
      $n++
    }
    Remove-Item -LiteralPath $originales
  }
  & pnputil.exe /scan-devices | Out-Null
  Set-Content -LiteralPath $log -Value ((Get-Date).ToString('s') + " restaurar: $n")
  exit 0
}

# "ocultar-refrescar" (la primera vez cada que arranca Zmatrix): aunque la marca ya estuviera puesta,
# se avisa a Windows para que la bandeja revise el icono (si no, puede quedar el icono de USB vacio)
$refrescar = $modo -eq 'ocultar-refrescar'
$n = Aplicar
$n2 = 0
if ($n -gt 0 -or $refrescar) {
  & pnputil.exe /scan-devices | Out-Null
  Start-Sleep -Seconds 3
  $n2 = Aplicar   # por si el escaneo lo reescribio
  if ($n2 -gt 0) { & pnputil.exe /scan-devices | Out-Null }
}
# Para el diagnostico: dispositivos CONECTADOS que Windows sigue considerando "extraibles con aviso"
# (los que mantienen el icono de "Quitar hardware de forma segura")
$otros = @()
try {
  foreach ($d in (Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue)) {
    $ruta = 'HKLM:\SYSTEM\CurrentControlSet\Enum\' + $d.InstanceId
    $cap = (Get-ItemProperty -LiteralPath $ruta -Name Capabilities -ErrorAction SilentlyContinue).Capabilities
    if ($null -ne $cap -and ($cap -band $EXTRAIBLE) -and -not ($cap -band $SIN_AVISO)) { $otros += ($d.FriendlyName + ' [' + $d.InstanceId + '] = 0x' + ('{0:X}' -f $cap)) }
  }
} catch { $otros += ('no pude listar: ' + $_.Exception.Message) }
$extra = "`r`nextraibles conectados que mantienen el icono: " + $(if ($otros.Count) { ($otros -join ' | ') } else { 'ninguno' })
Set-Content -LiteralPath $log -Value ((Get-Date).ToString('s') + " ocultar: $n cambiadas" + $(if ($refrescar) { ' (con aviso a Windows)' } else { '' }) + "; despues del aviso: $n2; instancias: " + ((Instancias | ForEach-Object { $_.Name + ' = 0x' + ('{0:X}' -f (Get-ItemProperty -LiteralPath $_.PSPath -Name Capabilities).Capabilities) }) -join ', ') + $extra)

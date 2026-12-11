# Zmatrix: lee los sensores con LibreHardwareMonitorLib.dll (la misma libreria que usa la app
# LibreHardwareMonitor por dentro) SIN abrir la app: sin ventana y sin icono en la bandeja.
# Escribe cada segundo una linea JSON con el mismo formato que el data.json del servidor web de LHM,
# asi el resto de Zmatrix lo interpreta igual. Necesita administrador (como la app de LHM).
param([Parameter(Mandatory = $true)][string]$Dll, [int]$Intervalo = 1000)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Escribir([string]$t) { [Console]::Out.WriteLine($t); [Console]::Out.Flush() }
function Esc([string]$s) {
  if ($null -eq $s) { return '' }
  return $s.Replace('\', '\\').Replace('"', '\"').Replace("`r", ' ').Replace("`n", ' ').Replace("`t", ' ')
}
# La app de LHM trae un .config que le dice a .NET que versiones de sus librerias auxiliares usar
# (System.Memory, HidSharp...). PowerShell no lo lee: aqui se cargan desde la carpeta de LHM, sea cual sea
# la version que se pida. Sin esto, algunos sensores fallaban en silencio.
$script:dirLHM = Split-Path -Parent $Dll
[System.AppDomain]::CurrentDomain.add_AssemblyResolve([System.ResolveEventHandler] {
  param($origen, $e)
  $nombre = (New-Object System.Reflection.AssemblyName($e.Name)).Name
  $ruta = Join-Path $script:dirLHM ($nombre + '.dll')
  if (Test-Path -LiteralPath $ruta) { return [System.Reflection.Assembly]::LoadFrom($ruta) }
  return $null
})
try {
  Add-Type -Path $Dll
} catch {
  $m = $_.Exception.Message
  if ($_.Exception.LoaderExceptions) { $m += ' ' + (($_.Exception.LoaderExceptions | Select-Object -First 2 | ForEach-Object { $_.Message }) -join ' ') }
  Escribir ('{"error":"' + (Esc ('no pude cargar la libreria: ' + $m)) + '"}')
  exit 2
}
$pc = New-Object LibreHardwareMonitor.Hardware.Computer
foreach ($p in 'IsCpuEnabled', 'IsGpuEnabled', 'IsMemoryEnabled', 'IsMotherboardEnabled', 'IsControllerEnabled', 'IsNetworkEnabled', 'IsStorageEnabled', 'IsPsuEnabled', 'IsBatteryEnabled') {
  try { $pc.$p = $true } catch {}
}
try { $pc.Open() } catch { Escribir ('{"error":"' + (Esc ('no pude abrir los sensores: ' + $_.Exception.Message)) + '"}'); exit 3 }

# Iconos y nombres de grupo como en la app (el resto de Zmatrix los usa para reconocer CPU, GPU, etc.)
$ICONOS = @{ Cpu = 'cpu'; GpuNvidia = 'nvidia'; GpuAmd = 'ati'; GpuIntel = 'intel'; Memory = 'ram'; Motherboard = 'mainboard';
  SuperIO = 'chip'; Storage = 'hdd'; Network = 'nic'; Cooler = 'fan'; EmbeddedController = 'chip'; Psu = 'power'; Battery = 'battery' }
$GRUPOS = @{ Voltage = 'Voltages'; Current = 'Currents'; Power = 'Powers'; Clock = 'Clocks'; Temperature = 'Temperatures'; Load = 'Load';
  Frequency = 'Frequencies'; Fan = 'Fans'; Flow = 'Flows'; Control = 'Controls'; Level = 'Levels'; Factor = 'Factors'; Data = 'Data';
  SmallData = 'Data'; Throughput = 'Throughput'; TimeSpan = 'Times'; Energy = 'Capacities'; Noise = 'Noise'; Humidity = 'Humidity' }
$UNIDADES = @{ Voltage = ' V'; Current = ' A'; Power = ' W'; Clock = ' MHz'; Temperature = (' ' + [char]0x00B0 + 'C'); Load = ' %'; Frequency = ' Hz'; Fan = ' RPM';
  Flow = ' L/h'; Control = ' %'; Level = ' %'; Data = ' GB'; SmallData = ' MB'; Energy = ' mWh'; Noise = ' dBA'; Humidity = ' %'; TimeSpan = ' s' }
$inv = [System.Globalization.CultureInfo]::InvariantCulture

function Valor($s) {
  if ($null -eq $s.Value) { return '' }
  $v = [double]$s.Value
  $t = [string]$s.SensorType
  if ($t -eq 'Throughput') { return ($v / 1024).ToString('0.0', $inv) + ' KB/s' }
  return $v.ToString('0.###', $inv) + $UNIDADES[$t]
}

function Nodo($h, $sb) {
  $ico = $ICONOS[[string]$h.HardwareType]; if (-not $ico) { $ico = 'chip' }
  [void]$sb.Append('{"Text":"').Append((Esc $h.Name)).Append('","ImageURL":"images_icon/').Append($ico).Append('.png","Children":[')
  $primero = $true
  foreach ($sub in $h.SubHardware) {
    if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
    Nodo $sub $sb
  }
  foreach ($g in ($h.Sensors | Group-Object { [string]$_.SensorType })) {
    $nombre = $GRUPOS[$g.Name]; if (-not $nombre) { $nombre = $g.Name }
    if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
    [void]$sb.Append('{"Text":"').Append($nombre).Append('","Children":[')
    $p2 = $true
    foreach ($s in ($g.Group | Sort-Object Index)) {
      if (-not $p2) { [void]$sb.Append(',') }; $p2 = $false
      [void]$sb.Append('{"Text":"').Append((Esc $s.Name)).Append('","Value":"').Append((Esc (Valor $s))).Append('","Children":[]}')
    }
    [void]$sb.Append(']}')
  }
  [void]$sb.Append(']}')
}

function Actualizar($h) { $h.Update(); foreach ($sub in $h.SubHardware) { Actualizar $sub } }

# Una linea de informacion para el registro: que hardware encontro y si corre como administrador
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$lista = ($pc.Hardware | ForEach-Object { '"' + (Esc ([string]$_.HardwareType + ': ' + $_.Name)) + '"' }) -join ','
Escribir ('{"info":{"admin":' + $admin.ToString().ToLower() + ',"net":"' + (Esc ([Environment]::Version.ToString())) + '","hardware":[' + $lista + ']}}')

$equipo = Esc $env:COMPUTERNAME
while ($true) {
  try {
    foreach ($h in $pc.Hardware) { Actualizar $h }
    $sb = New-Object System.Text.StringBuilder 65536
    [void]$sb.Append('{"Text":"Sensor","Children":[{"Text":"').Append($equipo).Append('","Children":[')
    $primero = $true
    foreach ($h in $pc.Hardware) {
      if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
      Nodo $h $sb
    }
    [void]$sb.Append(']}]}')
    Escribir $sb.ToString()
  } catch {
    Escribir ('{"error":"' + (Esc $_.Exception.Message) + '","seguir":true}')
  }
  Start-Sleep -Milliseconds $Intervalo
}

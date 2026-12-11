# Zmatrix: oculta las ventanas de un proceso (LibreHardwareMonitor) para que corra sin ventana ni
# boton en la barra de tareas. Sigue funcionando igual (su servidor web da los sensores).
# Revisa durante unos segundos por si la ventana aparece tarde.
param([Parameter(Mandatory = $true)][int]$Proceso, [int]$Segundos = 20)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -Namespace Zm -Name Ventanas -MemberDefinition @'
public delegate bool EnumProc(System.IntPtr h, System.IntPtr l);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, System.IntPtr l);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint pid);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool IsWindowVisible(System.IntPtr h);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int cmd);
'@
$script:ocultas = 0
$fin = (Get-Date).AddSeconds($Segundos)
while ((Get-Date) -lt $fin) {
  if (-not (Get-Process -Id $Proceso -ErrorAction SilentlyContinue)) { break }
  $cb = [Zm.Ventanas+EnumProc] {
    param($h, $l)
    $p = [uint32]0
    [void][Zm.Ventanas]::GetWindowThreadProcessId($h, [ref]$p)
    if ($p -eq $Proceso -and [Zm.Ventanas]::IsWindowVisible($h)) { [void][Zm.Ventanas]::ShowWindow($h, 0); $script:ocultas++ }
    return $true
  }
  [void][Zm.Ventanas]::EnumWindows($cb, [System.IntPtr]::Zero)
  Start-Sleep -Milliseconds 400
}
[Console]::Out.WriteLine('ocultas: ' + $script:ocultas)

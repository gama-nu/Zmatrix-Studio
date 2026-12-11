# Zmatrix: pide a la bandeja de Windows que vuelva a revisar el icono "Quitar hardware de forma segura".
# Solo manda avisos de "revisa de nuevo". No toca dispositivos, drivers ni el LCD. Corre en la sesion del usuario.
$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot 'iconousb.log'
function Anotar($t) { try { Add-Content -Path $log -Value ((Get-Date -Format s) + ' bandeja: ' + $t) -Encoding ASCII } catch {} }
try {
  Add-Type -Namespace Zm -Name W -MemberDefinition @'
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string n);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr FindWindowEx(System.IntPtr p, System.IntPtr a, string c, string n);
[DllImport("user32.dll")] public static extern System.IntPtr SendMessageTimeout(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l, uint f, uint t, out System.IntPtr r);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint pid);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(System.IntPtr h, System.Text.StringBuilder s, int n);
'@
  $r = [IntPtr]::Zero
  $MSG = [IntPtr](-3)   # ventanas de solo mensajes (HWND_MESSAGE)
  # 1) Aviso general "cambiaron los dispositivos" (el mismo que Windows manda al conectar algo)
  [void][Zm.W]::SendMessageTimeout([IntPtr]0xffff, 0x219, [IntPtr]7, [IntPtr]::Zero, 2, 1000, [ref]$r)
  # 2) Ventana de servicios de la bandeja (normal o de solo mensajes)
  $h = [Zm.W]::FindWindow('SystemTray_Main', $null)
  if ($h -eq [IntPtr]::Zero) { $h = [Zm.W]::FindWindowEx($MSG, [IntPtr]::Zero, 'SystemTray_Main', $null) }
  # Lista de ventanas de solo mensajes del Explorador (para el diagnostico) y aviso a cada una
  $exp = @(Get-Process explorer -ErrorAction SilentlyContinue | ForEach-Object { [uint32]$_.Id })
  $clases = @(); $w = [IntPtr]::Zero; $n = 0
  do {
    $w = [Zm.W]::FindWindowEx($MSG, $w, $null, $null); $n++
    if ($w -ne [IntPtr]::Zero) {
      $p = [uint32]0; [void][Zm.W]::GetWindowThreadProcessId($w, [ref]$p)
      if ($exp -contains $p) {
        $sb = New-Object System.Text.StringBuilder 128; [void][Zm.W]::GetClassName($w, $sb, 128)
        $clases += $sb.ToString()
        [void][Zm.W]::SendMessageTimeout($w, 0x219, [IntPtr]7, [IntPtr]::Zero, 2, 500, [ref]$r)
      }
    }
  } while ($w -ne [IntPtr]::Zero -and $n -lt 2000)
  Anotar ('ventanas de mensajes del Explorador: ' + (($clases | Select-Object -Unique) -join ', '))
  if ($h -eq [IntPtr]::Zero) { Anotar 'no encontre SystemTray_Main (solo se mando el aviso general)'; exit 0 }
  $WM_USER = 0x400; $HOTPLUG = [IntPtr]2
  [void][Zm.W]::SendMessageTimeout($h, 0x219, [IntPtr]7, [IntPtr]::Zero, 2, 2000, [ref]$r)
  [void][Zm.W]::SendMessageTimeout($h, $WM_USER + 202, [IntPtr]::Zero, [IntPtr]::Zero, 2, 2000, [ref]$r)
  [void][Zm.W]::SendMessageTimeout($h, $WM_USER + 221, $HOTPLUG, [IntPtr]::Zero, 2, 2000, [ref]$r)
  $activo = ($r -ne [IntPtr]::Zero)
  if ($activo) {
    [void][Zm.W]::SendMessageTimeout($h, $WM_USER + 220, $HOTPLUG, [IntPtr]0, 2, 2000, [ref]$r)
    Start-Sleep -Milliseconds 300
    [void][Zm.W]::SendMessageTimeout($h, $WM_USER + 220, $HOTPLUG, [IntPtr]1, 2, 2000, [ref]$r)
  }
  Anotar ('SystemTray_Main revisada (hotplug activo: ' + $activo + ')')
} catch { Anotar ('error: ' + $_.Exception.Message) }

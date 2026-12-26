; Partes propias del instalador de Zmatrix Studio (electron-builder las incluye en su script NSIS).
; Al desinstalar de verdad (no al actualizar): devuelve el icono USB a como estaba y borra las tareas
; programadas "Zmatrix" (iniciar con Windows) y "Zmatrix USB". Los diseños del usuario
; (%APPDATA%\zmatrix-studio) no se borran.

; Al instalar (y al actualizar): si falta el .NET Desktop Runtime 10 de Microsoft, se instala.
; LibreHardwareMonitor (temperaturas) lo necesita: sin el no abre y el LCD sale sin temperaturas.
; El instalador oficial de Microsoft va dentro del setup (build/redist, lo baja dev/dotnet/descargar.ps1).
; Si no se puede instalar, Zmatrix se instala igual y solo se avisa.
!if /FileExists "${BUILD_RESOURCES_DIR}\redist\windowsdesktop-runtime-win-x64.exe"
!else
  !error "Falta build\redist\windowsdesktop-runtime-win-x64.exe: corre dev\dotnet\descargar.ps1 (npm run instalador lo hace solo)"
!endif

!macro customInstall
  Push $R0
  Push $R1
  Push $R2
  StrCpy $R0 "falta"
  FindFirst $R1 $R2 "$PROGRAMFILES64\dotnet\shared\Microsoft.WindowsDesktop.App\10.*"
  ${if} $R2 != ""
    StrCpy $R0 "ya"
  ${endIf}
  FindClose $R1
  ${if} $R0 == "falta"
    SetDetailsPrint both
    DetailPrint "Instalando .NET Desktop Runtime 10 de Microsoft (para las temperaturas). Puede tardar un minuto..."
    InitPluginsDir
    File "/oname=$PLUGINSDIR\dotnet-desktop-10.exe" "${BUILD_RESOURCES_DIR}\redist\windowsdesktop-runtime-win-x64.exe"
    ExecWait '"$PLUGINSDIR\dotnet-desktop-10.exe" /install /quiet /norestart' $R1
    Delete "$PLUGINSDIR\dotnet-desktop-10.exe"
    ; 0 = listo, 3010/1641 = listo pero pide reiniciar Windows
    ${if} $R1 == 0
    ${orIf} $R1 == 3010
    ${orIf} $R1 == 1641
      DetailPrint ".NET Desktop Runtime 10 instalado."
    ${else}
      DetailPrint "No se pudo instalar .NET Desktop Runtime 10 (codigo $R1)."
      MessageBox MB_OK|MB_ICONEXCLAMATION "Zmatrix Studio quedo instalado, pero no se pudo instalar el .NET Desktop Runtime 10 de Microsoft (codigo $R1).$\r$\n$\r$\nSin ese programa no se ven las temperaturas. Puedes instalarlo a mano desde:$\r$\nhttps://dotnet.microsoft.com/download/dotnet/10.0" /SD IDOK
    ${endIf}
  ${endIf}
  ; PawnIO (driver que LibreHardwareMonitor usa para leer temperaturas): si falta, se instala en silencio
  ; con el setup oficial que va dentro (se revisan huella y firma). Si no se puede, Zmatrix queda instalado
  ; igual y se avisa.
  SetDetailsPrint both
  DetailPrint "Revisando el driver PawnIO (temperaturas)..."
  ; sysnative: PowerShell de 64 bits aunque el instalador sea de 32
  nsExec::ExecToLog '"$WINDIR\sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\zmatrix-engine\herramientas\instalar-pawnio.ps1"'
  Pop $R1
  ${if} $R1 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Zmatrix Studio quedo instalado, pero no se pudo instalar el driver PawnIO (codigo $R1).$\r$\n$\r$\nSin el no se ven algunas temperaturas ni ventiladores. Puedes instalarlo a mano desde:$\r$\nhttps://pawnio.eu" /SD IDOK
  ${endIf}
  Pop $R2
  Pop $R1
  Pop $R0
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; 1) restaurar la marca del LCD en el registro: lo hace la tarea "Zmatrix USB" (cuenta SYSTEM)
    nsExec::Exec '"$SYSDIR\schtasks.exe" /Query /TN "Zmatrix USB"'
    Pop $0
    ${if} $0 == 0
      ReadEnvStr $2 PROGRAMDATA
      CreateDirectory "$2\Zmatrix"
      FileOpen $1 "$2\Zmatrix\iconousb-modo.txt" w
      FileWrite $1 "restaurar"
      FileClose $1
      nsExec::Exec '"$SYSDIR\schtasks.exe" /Run /TN "Zmatrix USB"'
      Pop $0
      Sleep 6000
      nsExec::Exec '"$SYSDIR\schtasks.exe" /Delete /TN "Zmatrix USB" /F'
      Pop $0
    ${endIf}
    ; 2) quitar el inicio con Windows
    nsExec::Exec '"$SYSDIR\schtasks.exe" /Delete /TN "Zmatrix" /F'
    Pop $0
    ; permiso del firewall de las pantallas web (lo crea la app al encenderlas, ver src/web/firewall.js)
    nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall delete rule name="Zmatrix Studio (pantallas web)"'
    Pop $0
    ; 3) los archivos de estado del icono USB en %ProgramData%\Zmatrix (la carpeta solo si queda vacia).
    ;    .NET 10 y PawnIO se quedan: son del sistema y otros programas pueden usarlos.
    ReadEnvStr $2 PROGRAMDATA
    Delete "$2\Zmatrix\iconousb-modo.txt"
    Delete "$2\Zmatrix\iconousb-originales.txt"
    Delete "$2\Zmatrix\iconousb.log"
    RMDir "$2\Zmatrix\herramientas"
    RMDir "$2\Zmatrix"
  ${endIf}
!macroend

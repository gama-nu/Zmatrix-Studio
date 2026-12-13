; Partes propias del instalador de Zmatrix Studio (electron-builder las incluye en su script NSIS).
; Al desinstalar de verdad (no al actualizar): devuelve el icono USB a como estaba y borra las tareas
; programadas "Zmatrix" (iniciar con Windows) y "Zmatrix USB". Los diseños del usuario
; (%APPDATA%\zmatrix-studio) no se borran.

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
  ${endIf}
!macroend

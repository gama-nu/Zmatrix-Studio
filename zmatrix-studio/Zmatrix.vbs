'' Zmatrix: el LCD desde la bandeja de Windows, sin abrir el editor (clic en el icono lo abre).
' Si Zmatrix ya esta abierto, muestra el editor.
Option Explicit
Dim fso, sh, dir, exe, r
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
exe = dir & "\node_modules\electron\dist\electron.exe"
If Not fso.FileExists(exe) Then
  MsgBox "Falta instalar Zmatrix Studio. Abre CMD en esta carpeta y ejecuta:" & vbCrLf & vbCrLf & "npm install", 48, "Zmatrix"
  WScript.Quit 1
End If

' Si existe la tarea "Zmatrix" (Iniciar con Windows), se arranca con ella: ya tiene permisos de
' administrador guardados y Windows no vuelve a preguntar.
If sh.Run("schtasks.exe /Query /TN Zmatrix", 0, True) = 0 Then
  r = sh.Run("schtasks.exe /Run /TN Zmatrix", 0, True)
  If r = 0 Then WScript.Quit 0
End If
' Sin la tarea: se pide permiso de administrador (los sensores y los FPS de juegos lo necesitan)
CreateObject("Shell.Application").ShellExecute exe, """" & dir & """ --bandeja", dir, "runas", 1

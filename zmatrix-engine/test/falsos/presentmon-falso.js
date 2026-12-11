// Imita la salida CSV de PresentMon 2.x (--output_stdout): cabecera + una fila por cuadro.
// Juego.exe (pid 4242) a 144 FPS, chrome.exe (pid 777) a 60 FPS. Algunos valores "NA".
const cab = 'Application,ProcessID,SwapChainAddress,PresentRuntime,SyncInterval,PresentFlags,AllowsTearing,PresentMode,FrameType,CPUStartTime,MsBetweenSimulationStart,MsBetweenPresents,MsBetweenDisplayChange,MsInPresentAPI,MsRenderPresentLatency,MsUntilDisplayed';
process.stdout.write(cab + '\r\n');
let t = 0;
const fila = (app, pid, ms) => `${app},${pid},0x000002A1B2C3D4E0,DXGI,0,0,1,Hardware: Independent Flip,Application,${t.toFixed(4)},NA,${ms.toFixed(4)},NA,0.1,1.2,NA\r\n`;
setInterval(() => { t += 1000 / 144; process.stdout.write(fila('Juego.exe', 4242, 1000 / 144)); }, 1000 / 144);
setInterval(() => { process.stdout.write(fila('chrome.exe', 777, 1000 / 60)); }, 1000 / 60);
setInterval(() => { process.stdout.write('Juego.exe,4242,0x0,DXGI,0,0,1,Composed: Flip,Application,0,NA,NA,NA,NA,NA,NA\r\n'); }, 300); // fila con NA

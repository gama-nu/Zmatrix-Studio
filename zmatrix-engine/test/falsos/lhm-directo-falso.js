// Imita herramientas\lhm-directo.ps1: una linea JSON (formato data.json de LHM) cada 200 ms
const arbol = (t) => ({ Text: 'Sensor', Children: [{ Text: 'PC', Children: [
  { Text: 'AMD Ryzen 7 5800X', ImageURL: 'images_icon/cpu.png', Children: [
    { Text: 'Temperatures', Children: [{ Text: 'Core (Tctl/Tdie)', Value: (60 + t).toFixed(1) + ' °C', Children: [] }] },
    { Text: 'Load', Children: [{ Text: 'CPU Total', Value: '23.5 %', Children: [] }] }] },
  { Text: 'NVIDIA GeForce RTX 3070', ImageURL: 'images_icon/nvidia.png', Children: [
    { Text: 'Temperatures', Children: [{ Text: 'GPU Core', Value: '51 °C', Children: [] }] }] }] }] });
let k = 0;
const sinTemp = process.argv[2] === 'sintemp';
console.log('\uFEFF{"info":{"admin":' + !sinTemp + ',"net":"4.0.30319","hardware":["Cpu: AMD Ryzen 7 5800X","GpuNvidia: NVIDIA GeForce RTX 3070"]}}');
if (process.argv[2] === 'falla') { console.log('{"error":"no pude cargar la libreria: prueba"}'); process.exit(2); }
setInterval(() => {
  const a = arbol(k++ % 3);
  if (sinTemp) a.Children[0].Children[0].Children.shift(); // sin "Temperatures" del CPU (p. ej. sin administrador)
  console.log(JSON.stringify(a));
}, 200);

// Imita a LibreHardwareMonitor: tarda en arrancar y luego sirve data.json en el puerto indicado
const http = require('http');
const puerto = Number(process.argv[2]);
setTimeout(() => {
  http.createServer((_, res) => res.end(JSON.stringify({ Text: 'Sensor', Children: [{ Text: 'PC', Children: [
    { Text: 'AMD Ryzen 9 5900XT', ImageURL: 'images_icon/cpu.png', Children: [{ Text: 'Temperatures', Children: [{ Text: 'Core (Tctl/Tdie)', Value: '61,0 °C', Children: [] }] }] },
  ] }] }))).listen(puerto, '127.0.0.1');
}, 600);

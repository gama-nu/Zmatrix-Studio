// Imita el ayudante de PowerShell: imprime el PID en primer plano leido de un archivo cada 100 ms
const fs = require('fs');
setInterval(() => { try { process.stdout.write(fs.readFileSync(process.argv[2], 'utf8').trim() + '\n'); } catch (_) {} }, 100);

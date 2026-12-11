'use strict';
// Ventana oculta de captura de audio: solo puede mandar datos y estado al proceso principal
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('zmAudio', {
  datos: (d) => ipcRenderer.send('audio:datos', d),
  estado: (e) => ipcRenderer.send('audio:estado', e),
});

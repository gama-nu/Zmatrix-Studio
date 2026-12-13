'use strict';
// Puente seguro: la ventana solo puede usar estas funciones (sin acceso directo a archivos ni USB)
const { contextBridge, ipcRenderer } = require('electron');

const EVENTOS = ['cuadro', 'estado', 'stats', 'modo', 'error', 'faltan', 'optimizar', 'bandeja:abrir', 'bandeja:lcd', 'audio', 'auto:estado', 'auto:config', 'motor:reiniciado', 'carrusel:estado', 'pantalla:estado', 'actualizacion:estado'];

contextBridge.exposeInMainWorld('zm', {
  listarDisenos: () => ipcRenderer.invoke('disenos:listar'),
  abrirDiseno: (nombre, opc) => ipcRenderer.invoke('disenos:abrir', nombre, opc || {}),
  guardarDiseno: (nombre, diseno) => ipcRenderer.invoke('disenos:guardar', nombre, diseno),
  existeDiseno: (nombre) => ipcRenderer.invoke('disenos:existe', nombre),
  nombreLibre: (base) => ipcRenderer.invoke('disenos:nombreLibre', base),
  borrarDiseno: (nombre) => ipcRenderer.invoke('disenos:borrar', nombre),
  importarDiseno: () => ipcRenderer.invoke('disenos:importar'),
  exportarDiseno: (nombre, diseno) => ipcRenderer.invoke('disenos:exportar', nombre, diseno),
  abrirCarpeta: () => ipcRenderer.invoke('disenos:carpeta'),
  optimizar: (diseno) => ipcRenderer.invoke('motor:optimizar', diseno),
  sprite: (indice) => ipcRenderer.invoke('motor:sprite', indice),
  copiarDiseno: (nombre) => ipcRenderer.invoke('disenos:copiar', nombre),
  renombrarDiseno: (viejo, nuevo) => ipcRenderer.invoke('disenos:renombrar', viejo, nuevo),
  iconos: () => ipcRenderer.invoke('motor:iconos'),
  miniatura: (nombre) => ipcRenderer.invoke('disenos:miniatura', nombre),
  leerGaleria: () => ipcRenderer.invoke('galeria:leer'),
  listarProcesos: () => ipcRenderer.invoke('procesos:listar'),
  guardarGaleria: (orden) => ipcRenderer.invoke('galeria:guardar', orden),
  leerAjustes: () => ipcRenderer.invoke('ajustes:leer'),
  guardarAjustes: (a) => ipcRenderer.invoke('ajustes:guardar', a),
  guardarAuto: (a) => ipcRenderer.invoke('auto:guardar', a),
  inicioWindows: (activo) => ipcRenderer.invoke('ajustes:inicioWindows', activo),
  diagnostico: () => ipcRenderer.invoke('app:diagnostico'),
  leerCarruseles: () => ipcRenderer.invoke('carruseles:leer'),
  guardarCarruseles: (lista) => ipcRenderer.invoke('carruseles:guardar', lista),
  activarCarrusel: (id) => ipcRenderer.invoke('carruseles:activar', id),
  probarTransicion: (tr, candidatos) => ipcRenderer.invoke('transicion:probar', tr, candidatos),
  buscarCiudad: (texto) => ipcRenderer.invoke('clima:buscar', texto),
  exportarPaquete: (nombre) => ipcRenderer.invoke('paquete:exportar', nombre),
  importarPaquete: (ruta) => ipcRenderer.invoke('paquete:importar', ruta),
  urlMedio: (ruta) => ipcRenderer.invoke('media:url', ruta),
  abrirRegistro: () => ipcRenderer.invoke('app:abrirRegistro'),
  estadoActualizacion: () => ipcRenderer.invoke('actualizacion:estado'),
  buscarActualizacion: () => ipcRenderer.invoke('actualizacion:buscar'),
  instalarActualizacion: () => ipcRenderer.invoke('actualizacion:instalar'),
  vista: (v) => ipcRenderer.send('app:vista', v),
  avisarSucio: (v) => ipcRenderer.send('app:sucio', !!v),
  ocultarPrevia: (indice) => ipcRenderer.send('motor:ocultarPrevia', indice),
  enviarDiseno: (diseno) => ipcRenderer.send('motor:diseno', diseno),
  limites: () => ipcRenderer.invoke('motor:limites'),
  fuentes: () => ipcRenderer.invoke('motor:fuentes'),
  listaSensores: () => ipcRenderer.invoke('motor:listaSensores'),
  sensores: () => ipcRenderer.invoke('motor:sensores'),
  lcd: (activo) => ipcRenderer.invoke('motor:lcd', activo),
  info: () => ipcRenderer.invoke('app:info'),
  elegirMedio: (tipo) => ipcRenderer.invoke('media:elegir', tipo),
  on: (canal, cb) => {
    if (!EVENTOS.includes(canal)) throw new Error('evento no permitido: ' + canal);
    ipcRenderer.on(canal, (_e, ...args) => cb(...args));
  },
});

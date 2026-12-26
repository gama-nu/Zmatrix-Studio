'use strict';
/*
 * Orden y grupos de la galeria de Inicio (como los grupos del menu Inicio de Windows 10).
 *
 * Se guarda en disenos/galeria.json, aparte de los disenos (los .json de cada diseno no cambian):
 *   { "version": 1,
 *     "grupos": [ { "id": "g1", "nombre": "Relojes", "plegado": false, "disenos": ["hora", "reloj-oro"] } ],
 *     "sueltos": ["panel-gris", ...] }            <- "Sin grupo", en este orden
 *
 * normalizar() siempre devuelve un orden valido para la lista real de disenos:
 * quita los que ya no existen o estan repetidos y agrega los nuevos al final de "Sin grupo".
 * Un archivo danado o ausente no rompe nada: se empieza con todo en "Sin grupo" (orden alfabetico).
 */
const fs = require('fs');
const path = require('path');

const MAX_GRUPOS = 100;
const MAX_NOMBRE = 40;

function limpiarNombreGrupo(n) {
  const s = String(n == null ? '' : n).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE);
  return s || 'Grupo';
}

function normalizar(orden, nombres) {
  const existen = new Set(nombres);
  const usados = new Set();
  const tomar = (lista) => (Array.isArray(lista) ? lista : []).filter((n) => {
    if (typeof n !== 'string' || !existen.has(n) || usados.has(n)) return false;
    usados.add(n);
    return true;
  });
  const o = orden && typeof orden === 'object' ? orden : {};
  const ids = new Set();
  const grupos = [];
  for (const g of (Array.isArray(o.grupos) ? o.grupos : []).slice(0, MAX_GRUPOS)) {
    if (!g || typeof g !== 'object') continue;
    let id = typeof g.id === 'string' && /^[\w-]{1,40}$/.test(g.id) ? g.id : '';
    if (!id || ids.has(id)) id = nuevoId(ids);
    ids.add(id);
    grupos.push({ id, nombre: limpiarNombreGrupo(g.nombre), plegado: !!g.plegado, disenos: tomar(g.disenos) });
  }
  const sueltos = tomar(o.sueltos);
  for (const n of nombres) if (!usados.has(n)) { usados.add(n); sueltos.push(n); } // nuevos: al final
  return { version: 1, grupos, sueltos };
}

function nuevoId(ids) {
  let i = ids.size + 1;
  while (ids.has('g' + i)) i++;
  return 'g' + i;
}

function leer(archivo, nombres) {
  let o = null;
  try { o = JSON.parse(fs.readFileSync(archivo, 'utf8').replace(/^﻿/, '')); } catch (_) { /* sin archivo: orden por defecto */ }
  return normalizar(o, nombres);
}

// Escribe a .tmp y renombra: un corte de luz nunca deja el archivo a medias
function guardar(archivo, orden, nombres) {
  const o = normalizar(orden, nombres);
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const tmp = archivo + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(o, null, 2) + '\n');
  fs.renameSync(tmp, archivo);
  return o;
}

// Un diseno nuevo que nace de otro (duplicar) queda justo despues de el, en su mismo grupo
function insertarDespues(orden, original, nuevo) {
  const o = JSON.parse(JSON.stringify(orden));
  for (const lista of [...o.grupos.map((g) => g.disenos), o.sueltos]) {
    const i = lista.indexOf(original);
    if (i >= 0) {
      for (const l of [...o.grupos.map((g) => g.disenos), o.sueltos]) { const j = l.indexOf(nuevo); if (j >= 0) l.splice(j, 1); }
      lista.splice(lista.indexOf(original) + 1, 0, nuevo);
      return o;
    }
  }
  return o;
}

// Cambiar el nombre de un diseno: queda en el mismo lugar y grupo de la galeria
function renombrar(orden, viejo, nuevo) {
  const o = JSON.parse(JSON.stringify(orden));
  for (const lista of [...o.grupos.map((g) => g.disenos), o.sueltos]) {
    const i = lista.indexOf(viejo);
    if (i >= 0) lista[i] = nuevo;
  }
  return o;
}

/*
 * Todo lo de la configuracion que apunta a un diseno por su nombre: el ultimo usado, el cambio
 * automatico (normal y reglas), los carruseles y los disenos de alerta y de resumen.
 * Cambia config en su lugar; devuelve cuantas referencias cambio.
 */
function renombrarReferencias(config, viejo, nuevo) {
  let n = 0;
  const cambiar = (obj, k) => { if (obj && obj[k] === viejo) { obj[k] = nuevo; n++; } };
  const enCambio = ({ auto, carruseles }) => {
    if (auto) {
      cambiar(auto, 'predeterminado');
      for (const r of auto.reglas || []) cambiar(r, 'diseno');
    }
    for (const c of carruseles || []) c.disenos = (c.disenos || []).map((d) => (d === viejo ? (n++, nuevo) : d));
  };
  const enAjustes = (a) => { cambiar(a.alertas, 'diseno'); cambiar(a.resumen, 'diseno'); };
  cambiar(config, 'ultimoDiseno');
  enCambio(config);
  enAjustes(config.ajustes || {});
  for (const d of config.dispositivos || []) { enCambio(d.cambio || {}); enAjustes(d.ajustes || {}); }
  return n;
}

module.exports = { normalizar, leer, guardar, insertarDespues, limpiarNombreGrupo, renombrar, renombrarReferencias };

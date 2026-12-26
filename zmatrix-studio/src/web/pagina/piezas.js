/* Generado por dev/web/generar.js a partir de zmatrix-engine (iconos, reloj-analogico, particulas, musica, icono-clima, escena-clima). No editar a mano.
 * origen: f0b2a8c74ec14611209bad4677f53b1f9982d7d2 */
var PIEZAS = {};
// lo unico que esos modulos piden: un lienzo aparte, o algo de otro de ellos
PIEZAS.pedir = function (m) {
  return m.charAt(0) === '.' ? PIEZAS : { createCanvas: function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; } };
};
(function (require) {
var module = { exports: {} };
'use strict';
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var ROTOR = new Set(['ventilador', 'bomba', 'cargando', 'disco-giro']);
var NIVEL = new Set(['termometro', 'bateria', 'senal', 'gota']);
var LISTA = [
    ['ventilador', 'Ventilador'], ['bomba', 'Bomba'], ['cpu', 'Procesador'], ['gpu', 'Tarjeta de video'], ['ram', 'Memoria RAM'],
    ['disco', 'Disco'], ['termometro', 'Termómetro'], ['gota', 'Gota (líquido)'], ['rayo', 'Energía'], ['red', 'Red'],
    ['senal', 'Señal'], ['bateria', 'Batería'], ['reloj', 'Reloj'], ['monitor', 'Monitor'], ['mando', 'Control de juego'],
    ['musica', 'Música'], ['corazon', 'Corazón'], ['llama', 'Llama'], ['cargando', 'Cargando'], ['estrella', 'Estrella'],
];
function trazo(c, ancho) { c.lineWidth = ancho; c.lineCap = 'round'; c.lineJoin = 'round'; }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
var DIBUJOS = {
    ventilador: function (c, o) {
        trazo(c, o.g);
        rrect(c, 8, 8, 84, 84, 16);
        c.stroke();
        c.save();
        c.translate(50, 50);
        c.rotate(o.angulo);
        c.fillStyle = o.color;
        for (var k = 0; k < 5; k++) {
            c.rotate((Math.PI * 2) / 5);
            c.beginPath();
            c.moveTo(4, -4);
            c.bezierCurveTo(14, -30, 34, -28, 34, -14);
            c.bezierCurveTo(30, -4, 16, 0, 4, 2);
            c.closePath();
            c.fill();
        }
        c.restore();
        c.fillStyle = o.color2;
        c.beginPath();
        c.arc(50, 50, 9, 0, Math.PI * 2);
        c.fill();
    },
    bomba: function (c, o) {
        trazo(c, o.g);
        c.beginPath();
        c.arc(50, 50, 40, 0, Math.PI * 2);
        c.stroke();
        c.save();
        c.translate(50, 50);
        c.rotate(o.angulo);
        trazo(c, o.g * 0.8);
        for (var k = 0; k < 6; k++) {
            c.rotate(Math.PI / 3);
            c.beginPath();
            c.moveTo(0, -10);
            c.quadraticCurveTo(18, -18, 22, -31);
            c.stroke();
        }
        c.restore();
        c.fillStyle = o.color2;
        c.beginPath();
        c.arc(50, 50, 10, 0, Math.PI * 2);
        c.fill();
    },
    cargando: function (c, o) {
        trazo(c, o.g * 1.3);
        c.globalAlpha *= 0.25;
        c.beginPath();
        c.arc(50, 50, 36, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha /= 0.25;
        c.strokeStyle = o.color2;
        c.beginPath();
        c.arc(50, 50, 36, o.angulo, o.angulo + Math.PI * 1.2);
        c.stroke();
    },
    cpu: function (c, o) {
        var e_1, _a;
        trazo(c, o.g);
        rrect(c, 24, 24, 52, 52, 8);
        c.stroke();
        c.fillStyle = o.color2;
        rrect(c, 37, 37, 26, 26, 4);
        c.fill();
        try {
            for (var _b = __values([36, 50, 64]), _c = _b.next(); !_c.done; _c = _b.next()) {
                var p = _c.value;
                c.beginPath();
                c.moveTo(p, 8);
                c.lineTo(p, 24);
                c.moveTo(p, 76);
                c.lineTo(p, 92);
                c.moveTo(8, p);
                c.lineTo(24, p);
                c.moveTo(76, p);
                c.lineTo(92, p);
                c.stroke();
            }
        }
        catch (e_1_1) { e_1 = { error: e_1_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_1) throw e_1.error; }
        }
    },
    gpu: function (c, o) {
        trazo(c, o.g);
        rrect(c, 8, 24, 84, 48, 8);
        c.stroke();
        c.beginPath();
        c.moveTo(16, 72);
        c.lineTo(16, 84);
        c.moveTo(30, 72);
        c.lineTo(30, 80);
        c.moveTo(44, 72);
        c.lineTo(44, 80);
        c.stroke();
        c.save();
        c.translate(36, 48);
        c.rotate(o.angulo);
        c.fillStyle = o.color2;
        for (var k = 0; k < 4; k++) {
            c.rotate(Math.PI / 2);
            c.beginPath();
            c.ellipse(0, -8, 4.5, 9, 0.5, 0, Math.PI * 2);
            c.fill();
        }
        c.restore();
        c.beginPath();
        c.arc(36, 48, 17, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(66, 38);
        c.lineTo(82, 38);
        c.moveTo(66, 48);
        c.lineTo(82, 48);
        c.moveTo(66, 58);
        c.lineTo(82, 58);
        c.stroke();
    },
    ram: function (c, o) {
        var e_2, _a;
        trazo(c, o.g);
        rrect(c, 6, 28, 88, 38, 5);
        c.stroke();
        c.fillStyle = o.color2;
        try {
            for (var _b = __values([14, 34, 54, 74]), _c = _b.next(); !_c.done; _c = _b.next()) {
                var x = _c.value;
                rrect(c, x, 35, 13, 20, 2);
                c.fill();
            }
        }
        catch (e_2_1) { e_2 = { error: e_2_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_2) throw e_2.error; }
        }
        c.beginPath();
        for (var x = 12; x <= 88; x += 8) {
            c.moveTo(x, 66);
            c.lineTo(x, 76);
        }
        c.stroke();
    },
    disco: function (c, o) {
        trazo(c, o.g);
        rrect(c, 14, 10, 72, 80, 10);
        c.stroke();
        c.beginPath();
        c.arc(50, 44, 22, 0, Math.PI * 2);
        c.stroke();
        c.save();
        c.translate(50, 44);
        c.rotate(o.angulo);
        c.fillStyle = o.color2;
        c.beginPath();
        c.arc(0, 0, 6, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(18, -10);
        c.stroke();
        c.restore();
        c.beginPath();
        c.moveTo(28, 78);
        c.lineTo(46, 78);
        c.stroke();
        c.fillStyle = o.color2;
        c.beginPath();
        c.arc(72, 78, 4, 0, Math.PI * 2);
        c.fill();
    },
    termometro: function (c, o) {
        var e_3, _a;
        trazo(c, o.g);
        var n = o.nivel != null ? o.nivel : 0.55;
        c.fillStyle = o.color2;
        var alto = 54 * Math.max(0, Math.min(1, n));
        rrect(c, 44, 70 - alto, 12, alto + 6, 6);
        c.fill();
        c.beginPath();
        c.arc(50, 76, 12, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(40, 66);
        c.lineTo(40, 16);
        c.arc(50, 16, 10, Math.PI, 0);
        c.lineTo(60, 66);
        c.arc(50, 76, 16, -0.9, Math.PI + 0.9);
        c.closePath();
        c.stroke();
        c.beginPath();
        try {
            for (var _b = __values([24, 36, 48]), _c = _b.next(); !_c.done; _c = _b.next()) {
                var y = _c.value;
                c.moveTo(66, y);
                c.lineTo(76, y);
            }
        }
        catch (e_3_1) { e_3 = { error: e_3_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_3) throw e_3.error; }
        }
        c.stroke();
    },
    gota: function (c, o) {
        trazo(c, o.g);
        var forma = function () { c.beginPath(); c.moveTo(50, 8); c.bezierCurveTo(50, 8, 82, 44, 82, 62); c.arc(50, 62, 32, 0, Math.PI); c.bezierCurveTo(18, 44, 50, 8, 50, 8); c.closePath(); };
        if (o.nivel != null) {
            c.save();
            forma();
            c.clip();
            c.fillStyle = o.color2;
            var y = 94 - 86 * Math.max(0, Math.min(1, o.nivel));
            c.beginPath();
            c.moveTo(0, y);
            for (var x = 0; x <= 100; x += 10)
                c.lineTo(x, y + Math.sin(x * 0.12 + o.t * 3) * 3);
            c.lineTo(100, 100);
            c.lineTo(0, 100);
            c.fill();
            c.restore();
        }
        else {
            c.fillStyle = o.color2;
            c.beginPath();
            c.arc(40, 64, 7, 0, Math.PI * 2);
            c.fill();
        }
        forma();
        c.stroke();
    },
    rayo: function (c, o) {
        trazo(c, o.g);
        c.fillStyle = o.color2;
        c.beginPath();
        c.moveTo(58, 6);
        c.lineTo(22, 56);
        c.lineTo(46, 56);
        c.lineTo(40, 94);
        c.lineTo(78, 40);
        c.lineTo(54, 40);
        c.closePath();
        c.fill();
        c.stroke();
    },
    red: function (c, o) {
        trazo(c, o.g);
        c.beginPath();
        c.moveTo(32, 86);
        c.lineTo(32, 18);
        c.moveTo(16, 34);
        c.lineTo(32, 18);
        c.lineTo(48, 34);
        c.stroke();
        c.strokeStyle = o.color2;
        c.beginPath();
        c.moveTo(68, 14);
        c.lineTo(68, 82);
        c.moveTo(52, 66);
        c.lineTo(68, 82);
        c.lineTo(84, 66);
        c.stroke();
    },
    senal: function (c, o) {
        trazo(c, o.g);
        var n = o.nivel != null ? o.nivel : 0.75;
        [[12, 70, 18], [34, 52, 36], [56, 34, 54], [78, 14, 74]].forEach(function (_a, k) {
            var _b = __read(_a, 3), x = _b[0], y = _b[1], h = _b[2];
            var on = (k + 1) / 4 <= n + 0.001;
            rrect(c, x, y, 14, 88 - y, 4);
            if (on) {
                c.fillStyle = o.color2;
                c.fill();
            }
            else
                c.stroke();
        });
    },
    bateria: function (c, o) {
        trazo(c, o.g);
        var n = o.nivel != null ? o.nivel : 0.7;
        rrect(c, 8, 28, 76, 44, 8);
        c.stroke();
        c.fillStyle = o.color;
        rrect(c, 86, 40, 8, 20, 3);
        c.fill();
        c.fillStyle = o.color2;
        rrect(c, 16, 36, 60 * Math.max(0.02, Math.min(1, n)), 28, 4);
        c.fill();
    },
    reloj: function (c, o) {
        trazo(c, o.g);
        c.beginPath();
        c.arc(50, 50, 40, 0, Math.PI * 2);
        c.stroke();
        var f = new Date(), h = (f.getHours() % 12 + f.getMinutes() / 60) / 12, m = f.getMinutes() / 60;
        c.beginPath();
        c.moveTo(50, 50);
        c.lineTo(50 + Math.sin(h * Math.PI * 2) * 20, 50 - Math.cos(h * Math.PI * 2) * 20);
        c.stroke();
        c.strokeStyle = o.color2;
        c.beginPath();
        c.moveTo(50, 50);
        c.lineTo(50 + Math.sin(m * Math.PI * 2) * 30, 50 - Math.cos(m * Math.PI * 2) * 30);
        c.stroke();
        c.fillStyle = o.color2;
        c.beginPath();
        c.arc(50, 50, 5, 0, Math.PI * 2);
        c.fill();
    },
    monitor: function (c, o) {
        trazo(c, o.g);
        rrect(c, 8, 14, 84, 54, 7);
        c.stroke();
        c.fillStyle = o.color2;
        c.globalAlpha *= 0.35;
        rrect(c, 16, 22, 68, 38, 3);
        c.fill();
        c.globalAlpha /= 0.35;
        c.beginPath();
        c.moveTo(50, 68);
        c.lineTo(50, 82);
        c.moveTo(32, 86);
        c.lineTo(68, 86);
        c.stroke();
    },
    mando: function (c, o) {
        var e_4, _a;
        trazo(c, o.g);
        c.beginPath();
        c.moveTo(30, 30);
        c.lineTo(70, 30);
        c.bezierCurveTo(90, 30, 96, 72, 84, 76);
        c.bezierCurveTo(74, 80, 68, 62, 60, 60);
        c.lineTo(40, 60);
        c.bezierCurveTo(32, 62, 26, 80, 16, 76);
        c.bezierCurveTo(4, 72, 10, 30, 30, 30);
        c.closePath();
        c.stroke();
        c.beginPath();
        c.moveTo(30, 38);
        c.lineTo(30, 52);
        c.moveTo(23, 45);
        c.lineTo(37, 45);
        c.stroke();
        c.fillStyle = o.color2;
        try {
            for (var _b = __values([[66, 40], [74, 48]]), _c = _b.next(); !_c.done; _c = _b.next()) {
                var _d = __read(_c.value, 2), x = _d[0], y = _d[1];
                c.beginPath();
                c.arc(x, y, 4.5, 0, Math.PI * 2);
                c.fill();
            }
        }
        catch (e_4_1) { e_4 = { error: e_4_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_4) throw e_4.error; }
        }
    },
    musica: function (c, o) {
        trazo(c, o.g);
        c.beginPath();
        c.moveTo(38, 72);
        c.lineTo(38, 20);
        c.lineTo(80, 12);
        c.lineTo(80, 64);
        c.stroke();
        c.fillStyle = o.color2;
        c.beginPath();
        c.ellipse(28, 74, 12, 9, -0.4, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.ellipse(70, 66, 12, 9, -0.4, 0, Math.PI * 2);
        c.fill();
    },
    corazon: function (c, o) {
        trazo(c, o.g);
        c.fillStyle = o.color2;
        c.beginPath();
        c.moveTo(50, 86);
        c.bezierCurveTo(10, 60, 6, 38, 16, 26);
        c.bezierCurveTo(28, 12, 46, 18, 50, 32);
        c.bezierCurveTo(54, 18, 72, 12, 84, 26);
        c.bezierCurveTo(94, 38, 90, 60, 50, 86);
        c.closePath();
        c.fill();
        c.stroke();
    },
    llama: function (c, o) {
        trazo(c, o.g);
        var s = Math.sin(o.t * 9) * 2 + Math.sin(o.t * 13.7) * 1.5;
        c.fillStyle = o.color2;
        c.beginPath();
        c.moveTo(50, 8 + s);
        c.bezierCurveTo(70, 30, 84, 46, 80, 64);
        c.bezierCurveTo(76, 84, 60, 92, 50, 92);
        c.bezierCurveTo(40, 92, 24, 84, 20, 64);
        c.bezierCurveTo(18, 48, 30, 40, 34, 26);
        c.bezierCurveTo(40, 36, 44, 38, 46, 42);
        c.bezierCurveTo(44, 28, 46, 18, 50, 8 + s);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = o.color;
        c.globalAlpha *= 0.55;
        c.beginPath();
        c.moveTo(50, 50 - s);
        c.bezierCurveTo(62, 62, 64, 72, 60, 80);
        c.bezierCurveTo(56, 86, 44, 86, 40, 80);
        c.bezierCurveTo(36, 72, 40, 62, 50, 50 - s);
        c.fill();
        c.globalAlpha /= 0.55;
    },
    estrella: function (c, o) {
        trazo(c, o.g);
        c.fillStyle = o.color2;
        c.beginPath();
        for (var k = 0; k < 10; k++) {
            var r = k % 2 ? 18 : 42, a = -Math.PI / 2 + (k * Math.PI) / 5;
            c.lineTo(50 + Math.cos(a) * r, 52 + Math.sin(a) * r);
        }
        c.closePath();
        c.fill();
        c.stroke();
    },
};
function dibujarIcono(c, e, estado) {
    var nombre = DIBUJOS[e.icono] ? e.icono : 'ventilador';
    var tam = e.tam || 64;
    var anim = e.animacion || 'ninguna';
    c.save();
    c.translate(e.x != null ? e.x : 240, e.y != null ? e.y : 240);
    var esc = tam / 100;
    if (anim === 'latir')
        esc *= 1 + (estado.pulso || 0) * 0.16;
    c.scale(esc, esc);
    if (anim === 'girar' && !ROTOR.has(nombre) && nombre !== 'gpu' && nombre !== 'disco')
        c.rotate(estado.angulo || 0);
    if (anim === 'parpadear')
        c.globalAlpha *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((estado.t || 0) * Math.PI * 2 * (e.velocidad || 1)));
    c.translate(-50, -50);
    var color = e.color || '#E8EAED', color2 = e.color2 || '#C6FF3D';
    c.strokeStyle = color;
    c.fillStyle = color;
    if (e.brillo && e.brillo.color) {
        c.shadowColor = e.brillo.color;
        c.shadowBlur = (e.brillo.radio || 10) / esc;
    }
    var o = { g: e.grosor || 6, color: color, color2: color2, angulo: anim === 'girar' ? estado.angulo || 0 : 0, t: estado.t || 0,
        nivel: anim === 'llenar' ? estado.nivel : null };
    if (anim === 'llenar' && !NIVEL.has(nombre)) {
        c.save();
        c.globalAlpha *= 0.3;
        DIBUJOS[nombre](c, __assign(__assign({}, o), { nivel: null }));
        c.restore();
        c.save();
        c.beginPath();
        c.rect(-20, 100 - 100 * Math.max(0, Math.min(1, estado.nivel || 0)), 140, 140);
        c.clip();
        c.strokeStyle = color2;
        c.fillStyle = color2;
        DIBUJOS[nombre](c, __assign(__assign({}, o), { color: color2 }));
        c.restore();
    }
    else
        DIBUJOS[nombre](c, o);
    c.restore();
}
module.exports = { dibujarIcono: dibujarIcono, LISTA_ICONOS: LISTA, ICONOS_ROTOR: ROTOR, ICONOS_NIVEL: NIVEL };

for (var k in module.exports) PIEZAS[k] = module.exports[k];
})(PIEZAS.pedir);
(function (require) {
var module = { exports: {} };
'use strict';
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var ROMANOS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
var DIAS = { es: ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'], en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] };
function angulos(fecha, barrido) {
    var ms = fecha.getMilliseconds();
    var s = fecha.getSeconds() + (barrido ? ms / 1000 : 0);
    var m = fecha.getMinutes() + fecha.getSeconds() / 60;
    var h = (fecha.getHours() % 12) + m / 60;
    var a = function (v, total) { return (v / total) * Math.PI * 2 - Math.PI / 2; };
    return { h: a(h, 12), m: a(m, 60), s: a(s, 60), seg: s };
}
function manecilla(c, ang, largo, ancho, color, forma, cola) {
    if (forma === void 0) { forma = 'hoja'; }
    if (cola === void 0) { cola = 0; }
    c.save();
    c.rotate(ang);
    c.fillStyle = color;
    c.strokeStyle = color;
    if (forma === 'barra') {
        c.lineCap = 'round';
        c.lineWidth = ancho;
        c.beginPath();
        c.moveTo(-cola, 0);
        c.lineTo(largo, 0);
        c.stroke();
    }
    else if (forma === 'linea') {
        c.lineCap = 'round';
        c.lineWidth = ancho;
        c.beginPath();
        c.moveTo(-cola, 0);
        c.lineTo(largo, 0);
        c.stroke();
    }
    else {
        c.beginPath();
        c.moveTo(-cola, -ancho * 0.35);
        c.lineTo(largo * 0.18, -ancho / 2);
        c.lineTo(largo, 0);
        c.lineTo(largo * 0.18, ancho / 2);
        c.lineTo(-cola, ancho * 0.35);
        c.closePath();
        c.fill();
    }
    c.restore();
}
function marcas(c, R, n, largo, grosor, color, saltar) {
    c.strokeStyle = color;
    c.lineWidth = grosor;
    c.lineCap = 'butt';
    c.beginPath();
    for (var k = 0; k < n; k++) {
        if (saltar && saltar(k))
            continue;
        var a = (k / n) * Math.PI * 2;
        var x = Math.cos(a), y = Math.sin(a);
        c.moveTo(x * R, y * R);
        c.lineTo(x * (R - largo), y * (R - largo));
    }
    c.stroke();
}
function numeros(c, R, lista, tam, color, fuente) {
    var e_1, _a;
    c.fillStyle = color;
    c.font = "".concat(Math.round(tam), "px \"").concat(fuente, "\"");
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    try {
        for (var lista_1 = __values(lista), lista_1_1 = lista_1.next(); !lista_1_1.done; lista_1_1 = lista_1.next()) {
            var _b = __read(lista_1_1.value, 2), k = _b[0], txt = _b[1];
            var a = (k / 12) * Math.PI * 2 - Math.PI / 2;
            c.fillText(txt, Math.cos(a) * R, Math.sin(a) * R + tam * 0.04);
        }
    }
    catch (e_1_1) { e_1 = { error: e_1_1 }; }
    finally {
        try {
            if (lista_1_1 && !lista_1_1.done && (_a = lista_1.return)) _a.call(lista_1);
        }
        finally { if (e_1) throw e_1.error; }
    }
}
function dibujarAnalogico(c, e, fecha, fuenteDef) {
    var e_2, _a;
    if (fecha === void 0) { fecha = new Date(); }
    if (fuenteDef === void 0) { fuenteDef = 'Saira-Bold'; }
    var D = e.tam || 300, R = D / 2;
    var cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
    var col = e.color || '#FFFFFF', acento = e.color2 || '#FF3D3D';
    var estilo = e.estilo || 'clasico';
    var fuente = e.fuente || fuenteDef;
    var segundero = e.segundero !== false;
    var _b = angulos(fecha, !!e.barrido), h = _b.h, m = _b.m, s = _b.s, seg = _b.seg;
    var nums = e.numeros && e.numeros !== 'auto' ? e.numeros : { clasico: 'cuatro', deportivo: 'todos', minimal: 'ninguno', neon: 'cuatro', cronografo: 'todos', lujo: 'todos' }[estilo] || 'cuatro';
    var lista = nums === 'todos' ? Array.from({ length: 12 }, function (_, k) { return [k, String(k || 12)]; }) : nums === 'cuatro' ? [[0, '12'], [3, '3'], [6, '6'], [9, '9']] : [];
    c.save();
    c.translate(cx, cy);
    if (e.colorFondo) {
        c.fillStyle = e.colorFondo;
        c.beginPath();
        c.arc(0, 0, R, 0, Math.PI * 2);
        c.fill();
    }
    var dia = DIAS[e.idioma === 'en' ? 'en' : 'es'][fecha.getDay()];
    if (estilo === 'clasico') {
        c.strokeStyle = col;
        c.globalAlpha = 0.9;
        c.lineWidth = Math.max(1.5, D * 0.012);
        c.beginPath();
        c.arc(0, 0, R - D * 0.01, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
        marcas(c, R * 0.93, 60, D * 0.025, Math.max(1, D * 0.004), alfa(col, 0.60), function (k) { return k % 5 === 0; });
        marcas(c, R * 0.93, 12, D * 0.075, D * 0.018, col, lista.length ? function (k) { return lista.some(function (_a) {
            var _b = __read(_a, 1), n = _b[0];
            return (n + 9) % 12 === k;
        }); } : null);
        numeros(c, R * 0.74, lista, D * 0.13, col, fuente);
        if (e.fecha)
            fecha_(c, 0, R * 0.4, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente);
        manecilla(c, h, R * 0.52, D * 0.05, col, 'hoja', R * 0.08);
        manecilla(c, m, R * 0.8, D * 0.035, col, 'hoja', R * 0.08);
        if (segundero)
            manecilla(c, s, R * 0.86, Math.max(1.2, D * 0.008), acento, 'linea', R * 0.2);
        tapa(c, D * 0.03, segundero ? acento : col, '#000');
    }
    else if (estilo === 'deportivo') {
        var anillo = D * 0.06;
        c.strokeStyle = alfa(col, 0.13);
        c.lineWidth = anillo;
        c.beginPath();
        c.arc(0, 0, R - anillo / 2, 0, Math.PI * 2);
        c.stroke();
        if (segundero) {
            c.strokeStyle = acento;
            c.lineCap = 'round';
            c.beginPath();
            c.arc(0, 0, R - anillo / 2, -Math.PI / 2, -Math.PI / 2 + (seg / 60) * Math.PI * 2);
            c.stroke();
        }
        marcas(c, R - anillo - D * 0.02, 60, D * 0.02, Math.max(1, D * 0.005), alfa(col, 0.40));
        numeros(c, R - anillo - D * 0.12, lista, D * 0.11, col, fuente);
        if (e.fecha)
            fecha_(c, 0, R * 0.3, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente);
        manecilla(c, h, R * 0.48, D * 0.045, col, 'barra');
        manecilla(c, m, R * 0.7, D * 0.032, col, 'barra');
        c.save();
        c.rotate(m);
        c.strokeStyle = acento;
        c.lineWidth = D * 0.032;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(R * 0.5, 0);
        c.lineTo(R * 0.7, 0);
        c.stroke();
        c.restore();
        if (segundero)
            manecilla(c, s, R * 0.74, Math.max(1.2, D * 0.007), acento, 'linea', R * 0.12);
        tapa(c, D * 0.035, acento, '#000');
    }
    else if (estilo === 'minimal') {
        c.fillStyle = col;
        for (var k = 0; k < 12; k++) {
            var a = (k / 12) * Math.PI * 2, big = k % 3 === 0;
            c.globalAlpha = big ? 1 : 0.45;
            c.beginPath();
            c.arc(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, big ? D * 0.018 : D * 0.008, 0, Math.PI * 2);
            c.fill();
        }
        c.globalAlpha = 1;
        numeros(c, R * 0.72, lista, D * 0.1, col, fuente);
        if (e.fecha)
            fecha_(c, 0, R * 0.45, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente, true);
        manecilla(c, h, R * 0.5, D * 0.022, col, 'barra');
        manecilla(c, m, R * 0.82, D * 0.014, col, 'barra');
        if (segundero)
            manecilla(c, s, R * 0.88, Math.max(1, D * 0.005), acento, 'linea', R * 0.14);
        tapa(c, D * 0.02, segundero ? acento : col, null);
    }
    else if (estilo === 'neon') {
        var brillo_1 = function (fn, ancho, color) {
            c.globalAlpha = 0.18;
            fn(ancho * 4, color);
            c.globalAlpha = 0.35;
            fn(ancho * 2, color);
            c.globalAlpha = 1;
            fn(ancho, color);
        };
        brillo_1(function (w, colr) { c.strokeStyle = colr; c.lineWidth = w; c.beginPath(); c.arc(0, 0, R * 0.94, 0, Math.PI * 2); c.stroke(); }, Math.max(1.5, D * 0.008), acento);
        marcas(c, R * 0.86, 12, D * 0.05, D * 0.012, col, lista.length ? function (k) { return lista.some(function (_a) {
            var _b = __read(_a, 1), n = _b[0];
            return (n + 9) % 12 === k;
        }); } : null);
        numeros(c, R * 0.7, lista, D * 0.11, col, fuente);
        if (e.fecha)
            fecha_(c, 0, R * 0.42, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente, true);
        var mano = function (ang, largo, ancho, colr) { return brillo_1(function (w, k) { return manecilla(c, ang, largo, w, k, 'barra'); }, ancho, colr); };
        mano(h, R * 0.5, D * 0.02, col);
        mano(m, R * 0.76, D * 0.014, col);
        if (segundero)
            mano(s, R * 0.84, Math.max(1, D * 0.006), acento);
        tapa(c, D * 0.022, acento, null);
    }
    else if (estilo === 'cronografo') {
        c.strokeStyle = alfa(col, 0.33);
        c.lineWidth = Math.max(1, D * 0.004);
        c.beginPath();
        c.arc(0, 0, R * 0.97, 0, Math.PI * 2);
        c.stroke();
        marcas(c, R * 0.97, 120, D * 0.018, Math.max(0.8, D * 0.003), alfa(col, 0.53));
        marcas(c, R * 0.97, 12, D * 0.06, D * 0.014, col);
        numeros(c, R * 0.77, lista, D * 0.085, col, fuente);
        var sub = R * 0.26, sx = R * 0.4;
        try {
            for (var _c = __values([-sx, sx]), _d = _c.next(); !_d.done; _d = _c.next()) {
                var dx = _d.value;
                c.fillStyle = 'rgba(0,0,0,0.33)';
                c.beginPath();
                c.arc(dx, 0, sub, 0, Math.PI * 2);
                c.fill();
                c.strokeStyle = alfa(col, 0.53);
                c.lineWidth = Math.max(1, D * 0.004);
                c.beginPath();
                c.arc(dx, 0, sub, 0, Math.PI * 2);
                c.stroke();
                c.save();
                c.translate(dx, 0);
                marcas(c, sub, 12, D * 0.014, Math.max(0.8, D * 0.003), alfa(col, 0.67));
                c.restore();
            }
        }
        catch (e_2_1) { e_2 = { error: e_2_1 }; }
        finally {
            try {
                if (_d && !_d.done && (_a = _c.return)) _a.call(_c);
            }
            finally { if (e_2) throw e_2.error; }
        }
        c.save();
        c.translate(-sx, 0);
        manecilla(c, s, sub * 0.85, Math.max(1, D * 0.008), acento, 'linea', sub * 0.15);
        tapa(c, D * 0.012, acento, null);
        c.restore();
        c.save();
        c.translate(sx, 0);
        c.fillStyle = col;
        c.font = "".concat(Math.round(D * 0.06), "px \"").concat(fuente, "\"");
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(dia, 0, sub * 0.45);
        c.fillText(String(fecha.getDate()), 0, -sub * 0.35);
        c.restore();
        manecilla(c, h, R * 0.5, D * 0.045, col, 'hoja', R * 0.06);
        manecilla(c, m, R * 0.82, D * 0.032, col, 'hoja', R * 0.06);
        if (segundero && e.barrido)
            manecilla(c, s, R * 0.9, Math.max(1, D * 0.006), acento, 'linea', R * 0.18);
        tapa(c, D * 0.03, acento, '#000');
    }
    else {
        c.strokeStyle = acento;
        c.lineWidth = Math.max(1.5, D * 0.012);
        c.beginPath();
        c.arc(0, 0, R * 0.97, 0, Math.PI * 2);
        c.stroke();
        c.lineWidth = Math.max(1, D * 0.004);
        c.beginPath();
        c.arc(0, 0, R * 0.9, 0, Math.PI * 2);
        c.stroke();
        marcas(c, R * 0.9, 60, D * 0.02, Math.max(0.8, D * 0.003), alfa(acento, 0.67));
        var romanos = nums === 'ninguno' ? [] : (nums === 'cuatro' ? [0, 3, 6, 9] : Array.from({ length: 12 }, function (_, k) { return k; })).map(function (k) { return [k, ROMANOS[k]]; });
        numeros(c, R * 0.74, romanos, D * 0.085, col, fuente);
        if (e.fecha)
            fecha_(c, 0, R * 0.42, dia + ' ' + fecha.getDate(), D * 0.055, col, acento, fuente);
        manecilla(c, h, R * 0.5, D * 0.06, acento, 'hoja', R * 0.1);
        manecilla(c, m, R * 0.78, D * 0.042, acento, 'hoja', R * 0.1);
        if (segundero)
            manecilla(c, s, R * 0.84, Math.max(1, D * 0.006), col, 'linea', R * 0.18);
        tapa(c, D * 0.032, acento, '#000');
    }
    c.restore();
}
function alfa(col, a) {
    var m = /^#([0-9a-f]{6})$/i.exec(col);
    if (!m) {
        var k = /^#([0-9a-f]{3})$/i.exec(col);
        if (k)
            m = [0, k[1].split('').map(function (x) { return x + x; }).join('')];
    }
    if (!m)
        return col;
    var n = parseInt(m[1], 16);
    return "rgba(".concat(n >> 16, ",").concat((n >> 8) & 255, ",").concat(n & 255, ",").concat(a, ")");
}
function tapa(c, r, color, centro) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    if (centro) {
        c.fillStyle = centro;
        c.beginPath();
        c.arc(0, 0, r * 0.35, 0, Math.PI * 2);
        c.fill();
    }
}
function fecha_(c, x, y, txt, tam, color, acento, fuente, sinCaja) {
    if (sinCaja === void 0) { sinCaja = false; }
    c.save();
    c.font = "".concat(Math.round(tam), "px \"").concat(fuente, "\"");
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    var w = c.measureText(txt).width + tam * 0.8, hh = tam * 1.35;
    if (!sinCaja) {
        c.strokeStyle = acento;
        c.lineWidth = Math.max(1, tam * 0.06);
        c.beginPath();
        c.rect(x - w / 2, y - hh / 2, w, hh);
        c.stroke();
    }
    c.fillStyle = color;
    c.fillText(txt, x, y + tam * 0.05);
    c.restore();
}
module.exports = { dibujarAnalogico: dibujarAnalogico, angulos: angulos };

for (var k in module.exports) PIEZAS[k] = module.exports[k];
})(PIEZAS.pedir);
(function (require) {
var module = { exports: {} };
'use strict';
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var createCanvas = require('@napi-rs/canvas').createCanvas;
function aleatorio(semilla) {
    var a = semilla >>> 0 || 1;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
var LETRAS_MATRIX = '0123456789ABCDEFZMXRTKΣΦΨΩ<>*+=#@$%&';
var LARGOS = [6, 9, 12, 15, 18, 21];
var Sistema = (function () {
    function Sistema(e, W, H) {
        var _this = this;
        this.estilo = e.estilo || 'constelacion';
        this.r = aleatorio(e.semilla != null ? e.semilla : 7);
        this.x = e.x || 0;
        this.y = e.y || 0;
        this.w = e.ancho || W;
        this.h = e.alto || H;
        this.vel = e.velocidad != null ? e.velocidad : 1;
        this.colores = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#C6FF3D', '#3DE8FF'];
        this.t = 0;
        var r = this.r;
        var n = e.cantidad;
        var col = function () { return _this.colores[Math.floor(r() * _this.colores.length)]; };
        if (this.estilo === 'constelacion') {
            this.distancia = e.distancia || 90;
            this.p = Array.from({ length: n || 45 }, function () {
                var ang = r() * Math.PI * 2, v = 8 + r() * 22;
                return { x: r() * _this.w, y: r() * _this.h, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, c: col(), s: 1.2 + r() * 1.8 };
            });
        }
        else if (this.estilo === 'brasas') {
            this.p = Array.from({ length: n || 70 }, function () { return _this.nuevaBrasa(true); });
        }
        else if (this.estilo === 'geometria') {
            this.p = Array.from({ length: n || 7 }, function () { return ({
                x: r() * _this.w, y: r() * _this.h, lados: 3 + Math.floor(r() * 4), radio: 22 + r() * 70,
                giro: (r() - 0.5) * 0.8, ang: r() * Math.PI * 2, vx: (r() - 0.5) * 12, vy: (r() - 0.5) * 12,
                fase: r() * Math.PI * 2, c: col(), a: 0.25 + r() * 0.4,
            }); });
        }
        else if (this.estilo === 'estrellas') {
            this.p = Array.from({ length: n || 140 }, function () { return _this.nuevaEstrella(true); });
        }
        else if (this.estilo === 'matrix') {
            this.tam = e.tamLetra || 14;
            var cols = Math.ceil(this.w / this.tam);
            this.p = Array.from({ length: cols }, function (_, i) { return _this.nuevaColumna(i, true); });
        }
        else if (this.estilo === 'burbujas') {
            this.p = Array.from({ length: n || 26 }, function () { return _this.nuevaBurbuja(true); });
        }
        else if (this.estilo === 'nieve') {
            this.p = Array.from({ length: n || 120 }, function () { return _this.nuevoCopo(true); });
        }
        else if (this.estilo === 'lluvia') {
            this.p = Array.from({ length: n || 90 }, function () { return _this.nuevaGota(true); });
            this.salpicaduras = [];
        }
        else if (this.estilo === 'luciernagas') {
            this.p = Array.from({ length: n || 30 }, function () { return ({ x: r() * _this.w, y: r() * _this.h, a: r() * Math.PI * 2, v: 6 + r() * 14, fase: r() * Math.PI * 2, f: 0.3 + r() * 0.6, s: 1.5 + r() * 2, c: col() }); });
        }
        else if (this.estilo === 'humo') {
            this.p = Array.from({ length: n || 14 }, function () { return _this.nuevoHumo(true); });
        }
        else if (this.estilo === 'galaxia') {
            var brazos_1 = e.brazos || 3;
            this.p = Array.from({ length: n || 420 }, function () {
                var d = Math.pow(r(), 0.7), b = Math.floor(r() * brazos_1);
                return { d: d, a: (b / brazos_1) * Math.PI * 2 + d * 5 + (r() - 0.5) * 0.7 * (1 - d * 0.5), s: 0.6 + r() * 1.6 * (1 - d * 0.6), c: col(), br: 0.4 + r() * 0.6 };
            });
        }
        else if (this.estilo === 'circuito') {
            this.pistas = this.crearPistas(n || 16);
            this.p = Array.from({ length: Math.round((n || 16) * 1.3) }, function () { return ({ pista: Math.floor(r() * _this.pistas.length), pos: r(), v: 0.15 + r() * 0.35 }); });
        }
        else if (this.estilo === 'hexagonos') {
            this.lado = e.tamLetra || 26;
            var L = this.lado, dx = L * Math.sqrt(3), dy = L * 1.5;
            this.p = [];
            for (var fy = -1; fy * dy < this.h + L; fy++)
                for (var fx = -1; fx * dx < this.w + dx; fx++) {
                    this.p.push({ x: fx * dx + (fy % 2 ? dx / 2 : 0), y: fy * dy, luz: 0, c: col() });
                }
            this.olas = [];
        }
        else {
            this.p = Array.from({ length: n || 5 }, function (_, i) { return ({
                base: _this.h * (0.25 + 0.5 * r()), amp: 12 + r() * 40, k1: 0.008 + r() * 0.02, k2: 0.02 + r() * 0.03,
                v1: 0.4 + r() * 1.1, v2: -(0.3 + r() * 0.9), c: _this.colores[i % _this.colores.length], a: 0.35 + r() * 0.4,
            }); });
        }
    }
    Sistema.prototype.nuevaBrasa = function (inicial) {
        var r = this.r;
        return {
            x: r() * this.w, y: inicial ? r() * this.h : this.h + 5, vy: -(18 + r() * 45), fase: r() * Math.PI * 2,
            vida: 0, dura: 2.5 + r() * 4, s: 0.8 + r() * 2.6, c: this.colores[Math.floor(r() * this.colores.length)],
        };
    };
    Sistema.prototype.nuevaEstrella = function (inicial) {
        var r = this.r, a = r() * Math.PI * 2;
        return { a: a, d: inicial ? r() * Math.max(this.w, this.h) * 0.6 : r() * 8, v: 30 + r() * 60, c: this.colores[Math.floor(r() * this.colores.length)] };
    };
    Sistema.prototype.nuevaColumna = function (i, inicial) {
        var r = this.r;
        return { x: i * this.tam, y: inicial ? r() * this.h * 1.3 - this.h * 0.3 : -r() * this.h * 0.5, v: 60 + r() * 120, largo: 6 + Math.floor(r() * 18), sem: Math.floor(r() * 1e6) };
    };
    Sistema.prototype.columnasMatrix = function (escala) {
        var e_1, _a;
        var N = LETRAS_MATRIX.length, px = Math.max(1, Math.min(48, Math.round(this.tam * escala)));
        if (this.hoja && this.hoja.px === px)
            return this.hoja;
        var an = N * px, al = Math.ceil(px * 1.3);
        var alfabeto = function (color) {
            var l = createCanvas(an, al), c = l.getContext('2d');
            c.font = "bold ".concat(px, "px monospace");
            c.textAlign = 'center';
            c.textBaseline = 'alphabetic';
            c.fillStyle = color;
            for (var i = 0; i < N; i++)
                c.fillText(LETRAS_MATRIX[i], (i + 0.5) * px, px);
            return l;
        };
        var verde = alfabeto(this.colores[0]), cuerpos = createCanvas(an, LARGOS.reduce(function (a, b) { return a + b; }, 0) * px), c = cuerpos.getContext('2d'), arriba = {};
        var y = 0;
        try {
            for (var LARGOS_1 = __values(LARGOS), LARGOS_1_1 = LARGOS_1.next(); !LARGOS_1_1.done; LARGOS_1_1 = LARGOS_1.next()) {
                var n = LARGOS_1_1.value;
                arriba[n] = y;
                for (var k = n - 1; k > 0; k--) {
                    var corre = (k * 7) % N * px, ry = y + (n - 1 - k) * px;
                    c.globalAlpha = (1 - k / n) * 0.85;
                    c.drawImage(verde, -corre, ry);
                    if (corre)
                        c.drawImage(verde, an - corre, ry);
                }
                y += n * px;
            }
        }
        catch (e_1_1) { e_1 = { error: e_1_1 }; }
        finally {
            try {
                if (LARGOS_1_1 && !LARGOS_1_1.done && (_a = LARGOS_1.return)) _a.call(LARGOS_1);
            }
            finally { if (e_1) throw e_1.error; }
        }
        this.hoja = { px: px, al: al, puntas: alfabeto('#E8FFE8'), cuerpos: cuerpos, arriba: arriba };
        return this.hoja;
    };
    Sistema.prototype.nuevaBurbuja = function (inicial) {
        var r = this.r, s = 4 + r() * 18;
        return { x: r() * this.w, y: inicial ? r() * this.h : this.h + s, s: s, v: 14 + r() * 26 + (22 - s), fase: r() * Math.PI * 2, c: this.colores[Math.floor(r() * this.colores.length)] };
    };
    Sistema.prototype.nuevoCopo = function (inicial) {
        var r = this.r, capa = Math.floor(r() * 3);
        return { x: r() * this.w, y: inicial ? r() * this.h : -4, capa: capa, s: 0.8 + capa * 0.9 + r() * 0.6, v: 14 + capa * 16 + r() * 10, fase: r() * Math.PI * 2 };
    };
    Sistema.prototype.nuevaGota = function (inicial) {
        var r = this.r;
        return { x: r() * (this.w + 60), y: inicial ? r() * this.h : -20 - r() * 40, v: 260 + r() * 200, l: 8 + r() * 14, c: this.colores[Math.floor(r() * this.colores.length)] };
    };
    Sistema.prototype.nuevoHumo = function (inicial) {
        var r = this.r;
        return { x: r() * this.w, y: inicial ? r() * this.h : this.h + 40, r: 30 + r() * 50, v: 8 + r() * 14, vida: inicial ? r() * 10 : 0, dura: 8 + r() * 8, deriva: (r() - 0.5) * 10, c: this.colores[Math.floor(r() * this.colores.length)] };
    };
    Sistema.prototype.crearPistas = function (n) {
        var r = this.r, paso = 20, pistas = [];
        for (var k = 0; k < n; k++) {
            var x = Math.round((r() * this.w) / paso) * paso, y = Math.round((r() * this.h) / paso) * paso;
            var pts = [[x, y]];
            var dir = Math.floor(r() * 4);
            var tramos = 3 + Math.floor(r() * 4);
            for (var t = 0; t < tramos; t++) {
                var largo = (2 + Math.floor(r() * 5)) * paso;
                var _a = __read([[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]][t % 2 ? 4 + Math.floor(r() * 4) : dir], 2), ddx = _a[0], ddy = _a[1];
                var f = t % 2 ? 0.5 : 1;
                x += ddx * largo * f;
                y += ddy * largo * f;
                pts.push([x, y]);
                dir = (dir + (r() < 0.5 ? 1 : 3)) % 4;
            }
            var total = 0;
            var tramosL = [];
            for (var i = 1; i < pts.length; i++) {
                var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
                tramosL.push(l);
                total += l;
            }
            pistas.push({ pts: pts, tramosL: tramosL, total: total, c: this.colores[k % this.colores.length] });
        }
        return pistas;
    };
    Sistema.prototype.puntoEnPista = function (p, f) {
        var d = f * p.total;
        for (var i = 0; i < p.tramosL.length; i++) {
            if (d <= p.tramosL[i] || i === p.tramosL.length - 1) {
                var t = p.tramosL[i] ? Math.min(1, d / p.tramosL[i]) : 0, a = p.pts[i], b = p.pts[i + 1];
                return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            }
            d -= p.tramosL[i];
        }
        return p.pts[0];
    };
    Sistema.prototype.avanzar = function (dt) {
        var e_2, _a, e_3, _b, e_4, _c, e_5, _d, e_6, _e, e_7, _f, e_8, _g;
        var _this = this;
        dt = Math.min(dt, 0.25) * this.vel;
        this.t += dt;
        if (this.estilo === 'constelacion') {
            try {
                for (var _h = __values(this.p), _j = _h.next(); !_j.done; _j = _h.next()) {
                    var p = _j.value;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    if (p.x < 0 || p.x > this.w) {
                        p.vx = -p.vx;
                        p.x = Math.min(this.w, Math.max(0, p.x));
                    }
                    if (p.y < 0 || p.y > this.h) {
                        p.vy = -p.vy;
                        p.y = Math.min(this.h, Math.max(0, p.y));
                    }
                }
            }
            catch (e_2_1) { e_2 = { error: e_2_1 }; }
            finally {
                try {
                    if (_j && !_j.done && (_a = _h.return)) _a.call(_h);
                }
                finally { if (e_2) throw e_2.error; }
            }
        }
        else if (this.estilo === 'brasas') {
            this.p = this.p.map(function (p) {
                p.vida += dt;
                p.y += p.vy * dt;
                p.x += Math.sin(_this.t * 1.7 + p.fase) * 12 * dt;
                return p.vida > p.dura || p.y < -5 ? _this.nuevaBrasa(false) : p;
            });
        }
        else if (this.estilo === 'estrellas') {
            var lim_1 = Math.hypot(this.w, this.h) / 2 + 20;
            this.p = this.p.map(function (p) {
                p.dAnt = p.d;
                p.v *= 1 + dt * 1.6;
                p.d += p.v * dt;
                return p.d > lim_1 ? _this.nuevaEstrella(false) : p;
            });
        }
        else if (this.estilo === 'matrix') {
            this.p = this.p.map(function (p) {
                p.y += p.v * dt;
                return p.y - p.largo * _this.tam > _this.h ? _this.nuevaColumna(p.x / _this.tam, false) : p;
            });
        }
        else if (this.estilo === 'burbujas') {
            this.p = this.p.map(function (p) {
                p.y -= p.v * dt;
                p.x += Math.sin(_this.t * 1.4 + p.fase) * 10 * dt;
                return p.y < -p.s * 2 ? _this.nuevaBurbuja(false) : p;
            });
        }
        else if (this.estilo === 'lluvia') {
            this.p = this.p.map(function (p) {
                p.y += p.v * dt;
                p.x -= p.v * 0.18 * dt;
                if (p.y > _this.h - 2) {
                    if (_this.salpicaduras.length < 60)
                        _this.salpicaduras.push({ x: p.x, y: _this.h - 3, t: 0, c: p.c });
                    return _this.nuevaGota(false);
                }
                return p;
            });
            this.salpicaduras = this.salpicaduras.filter(function (s) { return (s.t += dt) < 0.35; });
        }
        else if (this.estilo === 'luciernagas') {
            try {
                for (var _k = __values(this.p), _l = _k.next(); !_l.done; _l = _k.next()) {
                    var p = _l.value;
                    p.a += (Math.sin(this.t * 0.7 + p.fase) * 1.2) * dt;
                    p.x += Math.cos(p.a) * p.v * dt;
                    p.y += Math.sin(p.a) * p.v * dt;
                    if (p.x < 0 || p.x > this.w) {
                        p.a = Math.PI - p.a;
                        p.x = Math.max(0, Math.min(this.w, p.x));
                    }
                    if (p.y < 0 || p.y > this.h) {
                        p.a = -p.a;
                        p.y = Math.max(0, Math.min(this.h, p.y));
                    }
                }
            }
            catch (e_3_1) { e_3 = { error: e_3_1 }; }
            finally {
                try {
                    if (_l && !_l.done && (_b = _k.return)) _b.call(_k);
                }
                finally { if (e_3) throw e_3.error; }
            }
        }
        else if (this.estilo === 'humo') {
            this.p = this.p.map(function (p) {
                p.vida += dt;
                p.y -= p.v * dt;
                p.x += (p.deriva + Math.sin(_this.t * 0.4 + p.r) * 6) * dt;
                p.r += dt * 4;
                return p.vida > p.dura ? _this.nuevoHumo(false) : p;
            });
        }
        else if (this.estilo === 'galaxia') {
            try {
                for (var _m = __values(this.p), _o = _m.next(); !_o.done; _o = _m.next()) {
                    var p = _o.value;
                    p.a += dt * (0.12 + 0.5 * (1 - p.d));
                }
            }
            catch (e_4_1) { e_4 = { error: e_4_1 }; }
            finally {
                try {
                    if (_o && !_o.done && (_c = _m.return)) _c.call(_m);
                }
                finally { if (e_4) throw e_4.error; }
            }
        }
        else if (this.estilo === 'circuito') {
            try {
                for (var _p = __values(this.p), _q = _p.next(); !_q.done; _q = _p.next()) {
                    var p = _q.value;
                    p.pos += p.v * dt * 180 / (this.pistas[p.pista].total || 1);
                    if (p.pos > 1) {
                        p.pos = 0;
                        p.pista = Math.floor(this.r() * this.pistas.length);
                    }
                }
            }
            catch (e_5_1) { e_5 = { error: e_5_1 }; }
            finally {
                try {
                    if (_q && !_q.done && (_d = _p.return)) _d.call(_p);
                }
                finally { if (e_5) throw e_5.error; }
            }
        }
        else if (this.estilo === 'hexagonos') {
            if (this.olas.length < 4 && this.r() < dt * 0.9)
                this.olas.push({ x: this.r() * this.w, y: this.r() * this.h, rad: 0 });
            this.olas = this.olas.filter(function (o) { return (o.rad += dt * 120) < Math.hypot(_this.w, _this.h); });
            try {
                for (var _r = __values(this.p), _s = _r.next(); !_s.done; _s = _r.next()) {
                    var p = _s.value;
                    var luz = 0;
                    try {
                        for (var _t = (e_7 = void 0, __values(this.olas)), _u = _t.next(); !_u.done; _u = _t.next()) {
                            var o = _u.value;
                            var d = Math.abs(Math.hypot(p.x - o.x, p.y - o.y) - o.rad);
                            if (d < 30)
                                luz = Math.max(luz, 1 - d / 30);
                        }
                    }
                    catch (e_7_1) { e_7 = { error: e_7_1 }; }
                    finally {
                        try {
                            if (_u && !_u.done && (_f = _t.return)) _f.call(_t);
                        }
                        finally { if (e_7) throw e_7.error; }
                    }
                    p.luz = Math.max(luz, p.luz - dt * 1.8);
                }
            }
            catch (e_6_1) { e_6 = { error: e_6_1 }; }
            finally {
                try {
                    if (_s && !_s.done && (_e = _r.return)) _e.call(_r);
                }
                finally { if (e_6) throw e_6.error; }
            }
        }
        else if (this.estilo === 'nieve') {
            var viento_1 = Math.sin(this.t * 0.3) * 14;
            this.p = this.p.map(function (p) {
                p.y += p.v * dt;
                p.x += (viento_1 * (0.5 + p.capa * 0.4) + Math.sin(_this.t * 1.1 + p.fase) * 6) * dt;
                if (p.x < -4)
                    p.x += _this.w + 8;
                if (p.x > _this.w + 4)
                    p.x -= _this.w + 8;
                return p.y > _this.h + 4 ? _this.nuevoCopo(false) : p;
            });
        }
        else if (this.estilo === 'geometria') {
            try {
                for (var _v = __values(this.p), _w = _v.next(); !_w.done; _w = _v.next()) {
                    var p = _w.value;
                    p.ang += p.giro * dt;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    if (p.x < -p.radio)
                        p.x = this.w + p.radio;
                    if (p.x > this.w + p.radio)
                        p.x = -p.radio;
                    if (p.y < -p.radio)
                        p.y = this.h + p.radio;
                    if (p.y > this.h + p.radio)
                        p.y = -p.radio;
                }
            }
            catch (e_8_1) { e_8 = { error: e_8_1 }; }
            finally {
                try {
                    if (_w && !_w.done && (_g = _v.return)) _g.call(_v);
                }
                finally { if (e_8) throw e_8.error; }
            }
        }
    };
    Sistema.prototype.dibujar = function (c, copias) {
        var e_9, _a, e_10, _b, e_11, _c, e_12, _d, e_13, _e, e_14, _f, e_15, _g, e_16, _h, e_17, _j, e_18, _k, e_19, _l, e_20, _m, e_21, _o, e_22, _p, e_23, _q, e_24, _r;
        if (copias === void 0) { copias = 0; }
        c.save();
        c.beginPath();
        c.rect(this.x, this.y, this.w, this.h);
        c.clip();
        c.translate(this.x, this.y);
        var alfa = c.globalAlpha;
        if (this.estilo === 'constelacion') {
            var d2 = this.distancia * this.distancia;
            c.lineWidth = 1;
            for (var i = 0; i < this.p.length; i++) {
                var a = this.p[i];
                for (var j = i + 1; j < this.p.length; j++) {
                    var b = this.p[j], dx = a.x - b.x, dy = a.y - b.y, dd = dx * dx + dy * dy;
                    if (dd < d2) {
                        c.globalAlpha = alfa * (1 - Math.sqrt(dd) / this.distancia) * 0.55;
                        c.strokeStyle = a.c;
                        c.beginPath();
                        c.moveTo(a.x, a.y);
                        c.lineTo(b.x, b.y);
                        c.stroke();
                    }
                }
            }
            try {
                for (var _s = __values(this.p), _t = _s.next(); !_t.done; _t = _s.next()) {
                    var p = _t.value;
                    c.globalAlpha = alfa * 0.9;
                    c.fillStyle = p.c;
                    c.beginPath();
                    c.arc(p.x, p.y, p.s, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_9_1) { e_9 = { error: e_9_1 }; }
            finally {
                try {
                    if (_t && !_t.done && (_a = _s.return)) _a.call(_s);
                }
                finally { if (e_9) throw e_9.error; }
            }
        }
        else if (this.estilo === 'brasas') {
            try {
                for (var _u = __values(this.p), _v = _u.next(); !_v.done; _v = _u.next()) {
                    var p = _v.value;
                    var f = p.vida / p.dura;
                    c.globalAlpha = alfa * Math.min(1, f * 4) * (1 - f) * 0.9;
                    c.fillStyle = p.c;
                    c.beginPath();
                    c.arc(p.x, p.y, p.s, 0, Math.PI * 2);
                    c.fill();
                    c.globalAlpha *= 0.25;
                    c.beginPath();
                    c.arc(p.x, p.y, p.s * 3, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_10_1) { e_10 = { error: e_10_1 }; }
            finally {
                try {
                    if (_v && !_v.done && (_b = _u.return)) _b.call(_u);
                }
                finally { if (e_10) throw e_10.error; }
            }
        }
        else if (this.estilo === 'geometria') {
            c.lineWidth = 1.6;
            try {
                for (var _w = __values(this.p), _x = _w.next(); !_x.done; _x = _w.next()) {
                    var p = _x.value;
                    var esc = 1 + Math.sin(this.t * 0.9 + p.fase) * 0.12;
                    c.globalAlpha = alfa * p.a;
                    c.strokeStyle = p.c;
                    c.beginPath();
                    for (var k = 0; k <= p.lados; k++) {
                        var an = p.ang + (k / p.lados) * Math.PI * 2;
                        var px = p.x + Math.cos(an) * p.radio * esc, py = p.y + Math.sin(an) * p.radio * esc;
                        if (k === 0)
                            c.moveTo(px, py);
                        else
                            c.lineTo(px, py);
                    }
                    c.stroke();
                }
            }
            catch (e_11_1) { e_11 = { error: e_11_1 }; }
            finally {
                try {
                    if (_x && !_x.done && (_c = _w.return)) _c.call(_w);
                }
                finally { if (e_11) throw e_11.error; }
            }
        }
        else if (this.estilo === 'estrellas') {
            var cx = this.w / 2, cy = this.h / 2, lim = Math.hypot(this.w, this.h) / 2;
            c.lineCap = 'round';
            try {
                for (var _y = __values(this.p), _z = _y.next(); !_z.done; _z = _y.next()) {
                    var p = _z.value;
                    var d0 = Math.max(0, (p.dAnt != null ? p.dAnt : p.d) - p.v * 0.04);
                    var f = Math.min(1, p.d / lim);
                    c.globalAlpha = alfa * Math.min(1, f * 2.5);
                    c.strokeStyle = p.c;
                    c.lineWidth = 0.6 + f * 2.4;
                    var ca = Math.cos(p.a), sa = Math.sin(p.a);
                    c.beginPath();
                    c.moveTo(cx + ca * d0, cy + sa * d0);
                    c.lineTo(cx + ca * p.d, cy + sa * p.d);
                    c.stroke();
                }
            }
            catch (e_12_1) { e_12 = { error: e_12_1 }; }
            finally {
                try {
                    if (_z && !_z.done && (_d = _y.return)) _d.call(_y);
                }
                finally { if (e_12) throw e_12.error; }
            }
        }
        else if (this.estilo === 'matrix') {
            var T = this.tam;
            var hoja = copias ? this.columnasMatrix(copias) : null, chars = LETRAS_MATRIX;
            c.font = "bold ".concat(T, "px monospace");
            c.textAlign = 'center';
            c.textBaseline = 'alphabetic';
            var paso = Math.floor(this.t * 8);
            var _loop_1 = function (p) {
                if (hoja) {
                    var px = hoja.px, al = hoja.al, n = LARGOS.filter(function (x) { return x <= p.largo; }).pop();
                    if (p.y - n * T < this_1.h && p.y > 0)
                        c.drawImage(hoja.cuerpos, (p.sem + Math.floor(paso / 3)) % chars.length * px, hoja.arriba[n], px, n * px, p.x, p.y - n * T, T, n * T);
                    if (p.y - T < this_1.h && p.y > -T)
                        c.drawImage(hoja.puntas, (p.sem + paso) % chars.length * px, 0, px, al, p.x, p.y - T, T, T * al / px);
                    return "continue";
                }
                for (var k = 0; k < p.largo; k++) {
                    var y = p.y - k * T;
                    if (y < -T || y > this_1.h + T)
                        continue;
                    var ch = (p.sem + k * 7 + (k === 0 ? paso : Math.floor(paso / 3))) % chars.length;
                    c.globalAlpha = alfa * (k === 0 ? 1 : (1 - k / p.largo) * 0.85);
                    c.fillStyle = k === 0 ? '#E8FFE8' : this_1.colores[0];
                    c.fillText(chars[ch], p.x + T / 2, y);
                }
            };
            var this_1 = this;
            try {
                for (var _0 = __values(this.p), _1 = _0.next(); !_1.done; _1 = _0.next()) {
                    var p = _1.value;
                    _loop_1(p);
                }
            }
            catch (e_13_1) { e_13 = { error: e_13_1 }; }
            finally {
                try {
                    if (_1 && !_1.done && (_e = _0.return)) _e.call(_0);
                }
                finally { if (e_13) throw e_13.error; }
            }
        }
        else if (this.estilo === 'burbujas') {
            try {
                for (var _2 = __values(this.p), _3 = _2.next(); !_3.done; _3 = _2.next()) {
                    var p = _3.value;
                    c.globalAlpha = alfa * 0.18;
                    c.fillStyle = p.c;
                    c.beginPath();
                    c.arc(p.x, p.y, p.s, 0, Math.PI * 2);
                    c.fill();
                    c.globalAlpha = alfa * 0.75;
                    c.strokeStyle = p.c;
                    c.lineWidth = 1.2;
                    c.stroke();
                    c.globalAlpha = alfa * 0.8;
                    c.fillStyle = '#ffffff';
                    c.beginPath();
                    c.arc(p.x - p.s * 0.35, p.y - p.s * 0.35, Math.max(0.8, p.s * 0.18), 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_14_1) { e_14 = { error: e_14_1 }; }
            finally {
                try {
                    if (_3 && !_3.done && (_f = _2.return)) _f.call(_2);
                }
                finally { if (e_14) throw e_14.error; }
            }
        }
        else if (this.estilo === 'lluvia') {
            c.lineCap = 'round';
            try {
                for (var _4 = __values(this.p), _5 = _4.next(); !_5.done; _5 = _4.next()) {
                    var p = _5.value;
                    c.globalAlpha = alfa * 0.55;
                    c.strokeStyle = p.c;
                    c.lineWidth = 1.2;
                    c.beginPath();
                    c.moveTo(p.x, p.y);
                    c.lineTo(p.x + p.l * 0.18, p.y - p.l);
                    c.stroke();
                }
            }
            catch (e_15_1) { e_15 = { error: e_15_1 }; }
            finally {
                try {
                    if (_5 && !_5.done && (_g = _4.return)) _g.call(_4);
                }
                finally { if (e_15) throw e_15.error; }
            }
            try {
                for (var _6 = __values(this.salpicaduras), _7 = _6.next(); !_7.done; _7 = _6.next()) {
                    var s = _7.value;
                    var f = s.t / 0.35;
                    c.globalAlpha = alfa * (1 - f) * 0.7;
                    c.strokeStyle = s.c;
                    c.lineWidth = 1;
                    c.beginPath();
                    c.ellipse(s.x, s.y, 2 + f * 9, 1 + f * 2.5, 0, Math.PI, Math.PI * 2);
                    c.stroke();
                }
            }
            catch (e_16_1) { e_16 = { error: e_16_1 }; }
            finally {
                try {
                    if (_7 && !_7.done && (_h = _6.return)) _h.call(_6);
                }
                finally { if (e_16) throw e_16.error; }
            }
        }
        else if (this.estilo === 'luciernagas') {
            try {
                for (var _8 = __values(this.p), _9 = _8.next(); !_9.done; _9 = _8.next()) {
                    var p = _9.value;
                    var b = Math.max(0, Math.sin(this.t * p.f * Math.PI * 2 + p.fase));
                    if (b < 0.02)
                        continue;
                    var g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 6);
                    g.addColorStop(0, p.c);
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    c.globalAlpha = alfa * b * 0.55;
                    c.fillStyle = g;
                    c.beginPath();
                    c.arc(p.x, p.y, p.s * 6, 0, Math.PI * 2);
                    c.fill();
                    c.globalAlpha = alfa * b;
                    c.fillStyle = '#ffffff';
                    c.beginPath();
                    c.arc(p.x, p.y, p.s * 0.7, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_17_1) { e_17 = { error: e_17_1 }; }
            finally {
                try {
                    if (_9 && !_9.done && (_j = _8.return)) _j.call(_8);
                }
                finally { if (e_17) throw e_17.error; }
            }
        }
        else if (this.estilo === 'humo') {
            try {
                for (var _10 = __values(this.p), _11 = _10.next(); !_11.done; _11 = _10.next()) {
                    var p = _11.value;
                    var f = p.vida / p.dura;
                    var g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
                    g.addColorStop(0, p.c);
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    c.globalAlpha = alfa * Math.min(1, f * 4) * (1 - f) * 0.6;
                    c.fillStyle = g;
                    c.beginPath();
                    c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_18_1) { e_18 = { error: e_18_1 }; }
            finally {
                try {
                    if (_11 && !_11.done && (_k = _10.return)) _k.call(_10);
                }
                finally { if (e_18) throw e_18.error; }
            }
        }
        else if (this.estilo === 'galaxia') {
            var cx = this.w / 2, cy = this.h / 2, R = Math.min(this.w, this.h) * 0.46;
            var g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.35);
            g.addColorStop(0, this.colores[0]);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            c.globalAlpha = alfa * 0.35;
            c.fillStyle = g;
            c.beginPath();
            c.arc(cx, cy, R * 0.35, 0, Math.PI * 2);
            c.fill();
            try {
                for (var _12 = __values(this.p), _13 = _12.next(); !_13.done; _13 = _12.next()) {
                    var p = _13.value;
                    c.globalAlpha = alfa * p.br;
                    c.fillStyle = p.c;
                    c.beginPath();
                    c.arc(cx + Math.cos(p.a) * p.d * R, cy + Math.sin(p.a) * p.d * R * 0.62, p.s, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_19_1) { e_19 = { error: e_19_1 }; }
            finally {
                try {
                    if (_13 && !_13.done && (_l = _12.return)) _l.call(_12);
                }
                finally { if (e_19) throw e_19.error; }
            }
        }
        else if (this.estilo === 'circuito') {
            c.lineWidth = 1.6;
            c.lineJoin = 'round';
            c.lineCap = 'round';
            try {
                for (var _14 = __values(this.pistas), _15 = _14.next(); !_15.done; _15 = _14.next()) {
                    var pi = _15.value;
                    c.globalAlpha = alfa * 0.22;
                    c.strokeStyle = pi.c;
                    c.beginPath();
                    pi.pts.forEach(function (_a, k) {
                        var _b = __read(_a, 2), x = _b[0], y = _b[1];
                        return (k ? c.lineTo(x, y) : c.moveTo(x, y));
                    });
                    c.stroke();
                    var _16 = __read(pi.pts[pi.pts.length - 1], 2), ex = _16[0], ey = _16[1];
                    c.globalAlpha = alfa * 0.45;
                    c.beginPath();
                    c.arc(ex, ey, 3, 0, Math.PI * 2);
                    c.stroke();
                }
            }
            catch (e_20_1) { e_20 = { error: e_20_1 }; }
            finally {
                try {
                    if (_15 && !_15.done && (_m = _14.return)) _m.call(_14);
                }
                finally { if (e_20) throw e_20.error; }
            }
            try {
                for (var _17 = __values(this.p), _18 = _17.next(); !_18.done; _18 = _17.next()) {
                    var p = _18.value;
                    var pi = this.pistas[p.pista];
                    for (var k = 0; k < 6; k++) {
                        var _19 = __read(this.puntoEnPista(pi, Math.max(0, p.pos - k * 0.012)), 2), x = _19[0], y = _19[1];
                        c.globalAlpha = alfa * (1 - k / 6);
                        c.fillStyle = k ? pi.c : '#ffffff';
                        c.beginPath();
                        c.arc(x, y, k ? 2 : 2.4, 0, Math.PI * 2);
                        c.fill();
                    }
                }
            }
            catch (e_21_1) { e_21 = { error: e_21_1 }; }
            finally {
                try {
                    if (_18 && !_18.done && (_o = _17.return)) _o.call(_17);
                }
                finally { if (e_21) throw e_21.error; }
            }
        }
        else if (this.estilo === 'hexagonos') {
            var L = this.lado * 0.94;
            c.lineWidth = 1.2;
            try {
                for (var _20 = __values(this.p), _21 = _20.next(); !_21.done; _21 = _20.next()) {
                    var p = _21.value;
                    c.beginPath();
                    for (var k = 0; k < 6; k++) {
                        var a = Math.PI / 6 + (k * Math.PI) / 3;
                        c.lineTo(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L);
                    }
                    c.closePath();
                    if (p.luz > 0.02) {
                        c.globalAlpha = alfa * p.luz * 0.45;
                        c.fillStyle = p.c;
                        c.fill();
                    }
                    c.globalAlpha = alfa * (0.12 + p.luz * 0.7);
                    c.strokeStyle = p.c;
                    c.stroke();
                }
            }
            catch (e_22_1) { e_22 = { error: e_22_1 }; }
            finally {
                try {
                    if (_21 && !_21.done && (_p = _20.return)) _p.call(_20);
                }
                finally { if (e_22) throw e_22.error; }
            }
        }
        else if (this.estilo === 'nieve') {
            try {
                for (var _22 = __values(this.p), _23 = _22.next(); !_23.done; _23 = _22.next()) {
                    var p = _23.value;
                    c.globalAlpha = alfa * (0.35 + p.capa * 0.3);
                    c.fillStyle = this.colores[p.capa % this.colores.length];
                    c.beginPath();
                    c.arc(p.x, p.y, p.s, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_23_1) { e_23 = { error: e_23_1 }; }
            finally {
                try {
                    if (_23 && !_23.done && (_q = _22.return)) _q.call(_22);
                }
                finally { if (e_23) throw e_23.error; }
            }
        }
        else {
            c.lineWidth = 2;
            try {
                for (var _24 = __values(this.p), _25 = _24.next(); !_25.done; _25 = _24.next()) {
                    var o = _25.value;
                    c.globalAlpha = alfa * o.a;
                    c.strokeStyle = o.c;
                    c.beginPath();
                    for (var x = 0; x <= this.w; x += 6) {
                        var y = o.base + Math.sin(x * o.k1 + this.t * o.v1) * o.amp + Math.sin(x * o.k2 + this.t * o.v2) * o.amp * 0.4;
                        if (x === 0)
                            c.moveTo(x, y);
                        else
                            c.lineTo(x, y);
                    }
                    c.stroke();
                }
            }
            catch (e_24_1) { e_24 = { error: e_24_1 }; }
            finally {
                try {
                    if (_25 && !_25.done && (_r = _24.return)) _r.call(_24);
                }
                finally { if (e_24) throw e_24.error; }
            }
        }
        c.restore();
    };
    return Sistema;
}());
module.exports = { Sistema: Sistema, aleatorio: aleatorio };

for (var k in module.exports) PIEZAS[k] = module.exports[k];
})(PIEZAS.pedir);
(function (require) {
var module = { exports: {} };
'use strict';
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var createCanvas = require('@napi-rs/canvas').createCanvas;
var N_BANDAS = 64;
var N_ONDA = 256;
function hsl(h, s, l, a) {
    if (a === void 0) { a = 1; }
    return "hsla(".concat(((h % 360) + 360) % 360, ", ").concat(s, "%, ").concat(l, "%, ").concat(a, ")");
}
function hex(c) {
    var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(c || '');
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
}
function colorEn(colores, t, alfa) {
    if (alfa === void 0) { alfa = 1; }
    if (!colores.length)
        colores = ['#ffffff'];
    var rgb;
    if (colores.length === 1)
        rgb = hex(colores[0]);
    else {
        var p = Math.max(0, Math.min(1, t)) * (colores.length - 1);
        var i = Math.min(colores.length - 2, Math.floor(p)), f_1 = p - i;
        var a_1 = hex(colores[i]), b_1 = hex(colores[i + 1]);
        rgb = [0, 1, 2].map(function (k) { return Math.round(a_1[k] + (b_1[k] - a_1[k]) * f_1); });
    }
    return "rgba(".concat(rgb[0], ", ").concat(rgb[1], ", ").concat(rgb[2], ", ").concat(alfa, ")");
}
var Visualizador = (function () {
    function Visualizador() {
        this.bandas = new Float32Array(N_BANDAS);
        this.picos = new Float32Array(N_BANDAS);
        this.velPico = new Float32Array(N_BANDAS);
        this.onda = new Float32Array(N_ONDA);
        this.graves = 0;
        this.t = 0;
        this.giro = 0;
        this.lienzos = null;
        this.anillos = [];
        this.historia = [];
        this.tHist = 0;
        this.avance = 0;
        this.ultGolpe = -1;
        this.gravesLento = 0;
    }
    Visualizador.prototype.avanzar = function (dt, audio, e) {
        this.t += dt;
        this.dtUltimo = dt;
        var sens = e.sensibilidad != null ? Number(e.sensibilidad) : 1;
        var hay = audio && !audio.silencio && audio.bandas;
        var ataque = Math.min(1, dt * 28), caida = Math.min(1, dt * (e.caida != null ? e.caida : 5));
        for (var k = 0; k < N_BANDAS; k++) {
            var reposo = 0.04 + 0.03 * Math.sin(this.t * 1.3 + k * 0.35);
            var obj = hay ? Math.min(1.2, (audio.bandas[k] || 0) * sens) : reposo;
            var v = this.bandas[k];
            this.bandas[k] = v + (obj - v) * (obj > v ? ataque : caida);
            if (this.bandas[k] >= this.picos[k]) {
                this.picos[k] = this.bandas[k];
                this.velPico[k] = 0;
            }
            else {
                this.velPico[k] += 1.8 * dt;
                this.picos[k] = Math.max(this.bandas[k], this.picos[k] - this.velPico[k] * dt);
            }
        }
        for (var k = 0; k < N_ONDA; k++) {
            var obj = hay && audio.onda ? (audio.onda[k] || 0) * sens : 0.03 * Math.sin(this.t * 2 + k * 0.08);
            this.onda[k] += (obj - this.onda[k]) * Math.min(1, dt * 30);
        }
        var g = 0;
        for (var k = 0; k < 6; k++)
            g += this.bandas[k];
        this.graves += (g / 6 - this.graves) * Math.min(1, dt * 12);
        this.golpe = hay && this.graves > this.gravesLento * 1.35 + 0.08 && this.t - this.ultGolpe > 0.18;
        if (this.golpe)
            this.ultGolpe = this.t;
        this.gravesLento += (this.graves - this.gravesLento) * Math.min(1, dt * 2.5);
        this.giro += dt * (e.velocidad != null ? e.velocidad : 1) * (0.25 + this.graves * 0.8);
    };
    Visualizador.prototype.muestrear = function (n, fuente) {
        var r = new Float32Array(n), len = fuente.length;
        for (var i = 0; i < n; i++) {
            var a = Math.floor((i * len) / n), b = Math.max(a + 1, Math.floor(((i + 1) * len) / n));
            var s = 0;
            for (var k = a; k < b; k++)
                s += fuente[k];
            r[i] = s / (b - a);
        }
        return r;
    };
    Visualizador.prototype.dibujar = function (c, e, W, H) {
        c.save();
        if (e.opacidad != null)
            c.globalAlpha *= Math.max(0, Math.min(1, e.opacidad));
        var estilo = e.estilo || 'barras';
        if (estilo === 'onda')
            this.dibujarOnda(c, e);
        else if (estilo === 'circular')
            this.dibujarCircular(c, e);
        else if (estilo === 'tunel')
            this.dibujarTunel(c, e, W, H);
        else if (estilo === 'led')
            this.dibujarLed(c, e);
        else if (estilo === 'fuego')
            this.dibujarFuego(c, e);
        else if (estilo === 'anillos')
            this.dibujarAnillos(c, e);
        else if (estilo === 'espiral')
            this.dibujarEspiral(c, e);
        else if (estilo === 'montanas')
            this.dibujarMontanas(c, e);
        else if (estilo === 'synthwave')
            this.dibujarSynthwave(c, e);
        else if (estilo === 'puntos')
            this.dibujarPuntos(c, e);
        else if (estilo === 'plasma')
            this.dibujarPlasma(c, e);
        else if (estilo === 'aurora')
            this.dibujarAurora(c, e);
        else
            this.dibujarBarras(c, e);
        c.restore();
    };
    Visualizador.prototype.colores = function (e) {
        return Array.isArray(e.colores) && e.colores.length ? e.colores : typeof e.color === 'string' ? [e.color] : ['#C6FF3D', '#00E5FF'];
    };
    Visualizador.prototype.brillo = function (c, e, color) {
        var b = e.brillo != null ? Number(e.brillo) : 8;
        if (b > 0) {
            c.shadowColor = color;
            c.shadowBlur = b;
        }
    };
    Visualizador.prototype.dibujarBarras = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 140;
        var n = Math.max(2, Math.min(128, e.barras || 32));
        var sep = e.separacion != null ? e.separacion : 2;
        var bw = Math.max(1, (w - sep * (n - 1)) / n);
        var v = this.muestrear(n, this.bandas), p = this.muestrear(n, this.picos);
        var cols = this.colores(e);
        var espejo = !!e.espejo;
        var base = espejo ? y + h / 2 : y + h;
        var maxH = espejo ? h / 2 : h;
        var g = c.createLinearGradient(0, base, 0, base - maxH);
        cols.forEach(function (col, k) { return g.addColorStop(cols.length === 1 ? 0 : k / (cols.length - 1), col); });
        if (cols.length === 1)
            g.addColorStop(1, cols[0]);
        c.fillStyle = g;
        this.brillo(c, e, cols[cols.length - 1]);
        var rr = e.redondeo ? Math.min(bw / 2, 6) : 0;
        for (var i = 0; i < n; i++) {
            var bh = Math.max(1.5, Math.min(1, v[i]) * maxH);
            var bx = x + i * (bw + sep);
            c.beginPath();
            if (espejo)
                c.roundRect(bx, base - bh, bw, bh * 2, rr);
            else
                c.roundRect(bx, base - bh, bw, bh, rr);
            c.fill();
        }
        if (e.picos !== false) {
            c.shadowBlur = 0;
            c.fillStyle = e.colorPicos || '#ffffff';
            for (var i = 0; i < n; i++) {
                var ph = Math.min(1, p[i]) * maxH;
                var bx = x + i * (bw + sep);
                c.fillRect(bx, base - ph - 3, bw, 2);
                if (espejo)
                    c.fillRect(bx, base + ph + 1, bw, 2);
            }
        }
    };
    Visualizador.prototype.dibujarOnda = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 120;
        var cols = this.colores(e);
        var cy = y + h / 2;
        var g = c.createLinearGradient(x, 0, x + w, 0);
        cols.forEach(function (col, k) { return g.addColorStop(cols.length === 1 ? 0 : k / (cols.length - 1), col); });
        if (cols.length === 1)
            g.addColorStop(1, cols[0]);
        c.strokeStyle = g;
        c.lineWidth = e.grosor || 2.5;
        c.lineJoin = 'round';
        this.brillo(c, e, cols[0]);
        c.beginPath();
        for (var k = 0; k < N_ONDA; k++) {
            var px = x + (k / (N_ONDA - 1)) * w;
            var py = cy - Math.max(-1, Math.min(1, this.onda[k])) * (h / 2);
            if (k)
                c.lineTo(px, py);
            else
                c.moveTo(px, py);
        }
        c.stroke();
    };
    Visualizador.prototype.dibujarCircular = function (c, e) {
        var cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
        var r0 = (e.radio || 70) * (1 + this.graves * 0.15);
        var largo = e.largo || 80;
        var n = Math.max(8, Math.min(180, e.barras || 64));
        var v = this.muestrear(n / 2, this.bandas);
        var cols = this.colores(e);
        c.lineCap = 'round';
        c.lineWidth = e.grosor || Math.max(2, (2 * Math.PI * r0) / n * 0.55);
        var arco = !!e.arcoiris;
        for (var i = 0; i < n; i++) {
            var j = i < n / 2 ? i : n - 1 - i;
            var a = this.giro + (i / n) * Math.PI * 2 - Math.PI / 2;
            var l = 2 + Math.min(1, v[j]) * largo;
            var col = arco ? hsl(this.t * 40 + (i / n) * 360, 95, 60) : colorEn(cols, Math.min(1, v[j] * 1.2));
            c.strokeStyle = col;
            if (i % 4 === 0)
                this.brillo(c, e, col);
            c.beginPath();
            c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
            c.lineTo(cx + Math.cos(a) * (r0 + l), cy + Math.sin(a) * (r0 + l));
            c.stroke();
        }
        if (e.centro !== false) {
            c.shadowBlur = 0;
            var g = c.createRadialGradient(cx, cy, 0, cx, cy, r0 * 0.9);
            g.addColorStop(0, colorEn(cols, 1, Math.min(0.85, 0.2 + this.graves * 0.6)));
            g.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = g;
            c.beginPath();
            c.arc(cx, cy, r0 * 0.9, 0, Math.PI * 2);
            c.fill();
        }
    };
    Visualizador.prototype.dibujarLed = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 160;
        var n = Math.max(4, Math.min(64, e.barras || 16));
        var filas = Math.max(4, Math.min(40, e.segmentos || 14));
        var sep = e.separacion != null ? e.separacion : 4;
        var bw = (w - sep * (n - 1)) / n, sh = (h - 2 * (filas - 1)) / filas;
        var v = this.muestrear(n, this.bandas), pk = this.muestrear(n, this.picos);
        var cols = Array.isArray(e.colores) && e.colores.length >= 2 ? e.colores : ['#3DFF6E', '#FFE23D', '#FF3D3D'];
        for (var i = 0; i < n; i++) {
            var encendidos = Math.round(Math.min(1, v[i]) * filas);
            var pico = Math.min(filas - 1, Math.round(Math.min(1, pk[i]) * filas) - 1);
            for (var f = 0; f < filas; f++) {
                var col = colorEn(cols, f / (filas - 1));
                var on = f < encendidos || f === pico;
                c.fillStyle = on ? col : colorEn(cols, f / (filas - 1), 0.08);
                if (on && (e.brillo == null || e.brillo > 0)) {
                    c.shadowColor = col;
                    c.shadowBlur = e.brillo != null ? e.brillo : 6;
                }
                else
                    c.shadowBlur = 0;
                c.fillRect(x + i * (bw + sep), y + h - (f + 1) * sh - f * 2, bw, sh);
            }
        }
        c.shadowBlur = 0;
    };
    Visualizador.prototype.dibujarFuego = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = Math.round(e.ancho || 400), h = Math.round(e.alto || 200);
        if (!this.lienzos || this.lienzos[0].width !== w || this.lienzos[0].height !== h)
            this.lienzos = [createCanvas(w, h), createCanvas(w, h)];
        var _a = __read(this.lienzos, 2), ant = _a[0], nue = _a[1];
        var k = nue.getContext('2d');
        k.globalCompositeOperation = 'source-over';
        k.globalAlpha = 1;
        k.clearRect(0, 0, w, h);
        k.globalAlpha = e.estela != null ? e.estela : 0.88;
        var sube = 3 + this.graves * 4;
        k.drawImage(ant, -1.5, -sube, w + 3, h);
        k.globalAlpha = 1;
        k.globalCompositeOperation = 'destination-out';
        k.fillStyle = 'rgba(0,0,0,0.10)';
        k.fillRect(0, 0, w, h);
        var d = k.getImageData(0, 0, w, h), px = d.data;
        for (var i = 3; i < px.length; i += 4)
            if (px[i] < 14)
                px[i] = 0;
        k.putImageData(d, 0, 0);
        k.globalCompositeOperation = 'source-atop';
        k.fillStyle = 'rgba(200, 20, 0, 0.16)';
        k.fillRect(0, 0, w, h);
        k.globalCompositeOperation = 'source-over';
        k.globalCompositeOperation = 'lighter';
        var n = Math.max(8, Math.min(96, e.barras || 48));
        var v = this.muestrear(n, this.bandas);
        var cols = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#FF2A00', '#FF8A00', '#FFE066'];
        var bw = w / n;
        for (var i = 0; i < n; i++) {
            var a = Math.min(1, v[i]);
            if (a < 0.05)
                continue;
            var bh = a * h * 0.35;
            var g = k.createLinearGradient(0, h, 0, h - bh);
            g.addColorStop(0, colorEn(cols, Math.min(1, a + 0.3), 0.9));
            g.addColorStop(1, colorEn(cols, 0, 0));
            k.fillStyle = g;
            k.fillRect(i * bw, h - bh, bw + 0.5, bh);
        }
        k.globalCompositeOperation = 'source-over';
        this.lienzos = [nue, ant];
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.drawImage(nue, x, y);
        c.restore();
    };
    Visualizador.prototype.dibujarAnillos = function (c, e) {
        var e_1, _a;
        var cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
        var rmax = e.radio || 220;
        var cols = this.colores(e);
        var dt = this.dtUltimo || 0.033;
        if (this.golpe)
            this.anillos.push({ r: 12 + this.graves * 20, v: 120 + this.graves * 260, vida: 1, col: e.arcoiris ? hsl(this.t * 60, 100, 60) : colorEn(cols, Math.random()) });
        this.anillos = this.anillos.filter(function (a) {
            a.r += a.v * dt;
            a.v *= 1 - dt * 0.8;
            a.vida -= dt * 0.9;
            return a.vida > 0 && a.r < rmax;
        });
        c.lineWidth = e.grosor || 3;
        try {
            for (var _b = __values(this.anillos), _c = _b.next(); !_c.done; _c = _b.next()) {
                var a = _c.value;
                c.globalAlpha = Math.max(0, a.vida) * (1 - a.r / rmax);
                c.strokeStyle = a.col;
                this.brillo(c, e, a.col);
                c.beginPath();
                c.arc(cx, cy, a.r, 0, Math.PI * 2);
                c.stroke();
            }
        }
        catch (e_1_1) { e_1 = { error: e_1_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_1) throw e_1.error; }
        }
        c.globalAlpha = 1;
        var r0 = 10 + this.graves * 40;
        var g = c.createRadialGradient(cx, cy, 0, cx, cy, r0 * 1.6);
        g.addColorStop(0, colorEn(cols, 0, 0.9));
        g.addColorStop(1, colorEn(cols, 0, 0));
        c.shadowBlur = 0;
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, r0 * 1.6, 0, Math.PI * 2);
        c.fill();
    };
    Visualizador.prototype.dibujarEspiral = function (c, e) {
        var cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
        var rmax = e.radio || 200;
        var brazos = Math.max(1, Math.min(8, e.brazos || 3));
        var cols = this.colores(e);
        var n = 64;
        c.shadowBlur = 0;
        for (var b = 0; b < brazos; b++) {
            for (var k = 0; k < n; k++) {
                var f = k / n, v = Math.min(1, this.bandas[k]);
                var ang = this.giro * 1.5 + f * Math.PI * 4 + (b / brazos) * Math.PI * 2;
                var r = 8 + f * rmax * (0.55 + v * 0.45);
                var s = 1 + v * 4.5;
                c.globalAlpha = 0.35 + v * 0.65;
                c.fillStyle = e.arcoiris !== false ? hsl(this.t * 30 + f * 300 + b * 40, 95, 60) : colorEn(cols, f);
                c.beginPath();
                c.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, s, 0, Math.PI * 2);
                c.fill();
            }
        }
        c.globalAlpha = 1;
    };
    Visualizador.prototype.dibujarMontanas = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 300;
        var filas = Math.max(6, Math.min(48, e.filas || 22));
        var dt = this.dtUltimo || 0.033;
        this.tHist += dt;
        if (this.tHist > 0.07 || !this.historia.length) {
            this.tHist = 0;
            this.historia.unshift(Float32Array.from(this.muestrear(48, this.bandas)));
        }
        if (this.historia.length > filas)
            this.historia.length = filas;
        var cols = this.colores(e);
        var sep = h / (filas + 3);
        c.lineWidth = e.grosor || 1.6;
        c.lineJoin = 'round';
        for (var f = this.historia.length - 1; f >= 0; f--) {
            var fila = this.historia[f];
            var base = y + h - f * sep - sep;
            var amp = sep * 5 * (1 - f / (filas * 1.6));
            c.beginPath();
            c.moveTo(x, base);
            for (var k = 0; k < fila.length; k++) {
                var px = x + (k / (fila.length - 1)) * w;
                var centro = 1 - Math.abs(k / (fila.length - 1) - 0.5) * 1.2;
                c.lineTo(px, base - Math.min(1, fila[k]) * amp * centro);
            }
            c.lineTo(x + w, base);
            c.fillStyle = e.relleno || '#000000';
            c.fill();
            c.strokeStyle = colorEn(cols, 1 - f / filas, 0.35 + 0.65 * (1 - f / filas));
            c.stroke();
        }
    };
    Visualizador.prototype.dibujarSynthwave = function (c, e) {
        var e_2, _a;
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 480;
        var cols = Array.isArray(e.colores) && e.colores.length >= 2 ? e.colores : ['#FF3D9A', '#FFD23D', '#7A5CFF'];
        var hor = y + h * 0.55;
        var dt = this.dtUltimo || 0.033;
        this.avance = (this.avance + dt * (0.6 + this.graves * 2.4) * (e.velocidad != null ? e.velocidad : 1)) % 1;
        c.save();
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
        var rs = w * (0.2 + this.graves * 0.03), cx = x + w / 2, cy = hor - rs * 0.25;
        var g = c.createLinearGradient(0, cy - rs, 0, cy + rs);
        g.addColorStop(0, cols[1]);
        g.addColorStop(1, cols[0]);
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, rs, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = e.fondo || '#05010d';
        for (var k = 0; k < 6; k++) {
            var yy = cy - rs * (0.2 - k * 0.15), alto = 1.5 + k * 1.8;
            c.fillRect(cx - rs, yy, rs * 2, alto);
        }
        var v = this.muestrear(40, this.bandas);
        c.beginPath();
        c.moveTo(x, hor);
        for (var k = 0; k < 40; k++) {
            var t = k / 39, m = Math.abs(t - 0.5) * 2;
            c.lineTo(x + t * w, hor - (0.25 + m) * Math.min(1, v[k]) * h * 0.22);
        }
        c.lineTo(x + w, hor);
        c.closePath();
        c.fillStyle = e.fondo || '#05010d';
        c.fill();
        c.strokeStyle = cols[2];
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = e.fondo || '#05010d';
        c.fillRect(x, hor, w, y + h - hor);
        c.strokeStyle = cols[0];
        var prof = y + h - hor;
        try {
            for (var _b = __values([[4, 0.18], [1.3, 1]]), _c = _b.next(); !_c.done; _c = _b.next()) {
                var _d = __read(_c.value, 2), ancho = _d[0], alfa = _d[1];
                c.lineWidth = ancho;
                c.beginPath();
                for (var k = 0; k < 14; k++) {
                    var z = (k + this.avance) / 14;
                    var yy = hor + prof * z * z;
                    c.moveTo(x, yy);
                    c.lineTo(x + w, yy);
                }
                for (var k = -10; k <= 10; k++) {
                    c.moveTo(cx + k * w * 0.04, hor);
                    c.lineTo(cx + k * w * 0.32, y + h);
                }
                c.globalAlpha = alfa * 0.85;
                c.stroke();
            }
        }
        catch (e_2_1) { e_2 = { error: e_2_1 }; }
        finally {
            try {
                if (_c && !_c.done && (_a = _b.return)) _a.call(_b);
            }
            finally { if (e_2) throw e_2.error; }
        }
        var niebla = c.createLinearGradient(0, hor, 0, hor + prof * 0.35);
        niebla.addColorStop(0, e.fondo || '#05010d');
        niebla.addColorStop(1, 'rgba(5,1,13,0)');
        c.globalAlpha = 1;
        c.fillStyle = niebla;
        c.fillRect(x, hor, w, prof * 0.35);
        c.restore();
    };
    Visualizador.prototype.dibujarPuntos = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 200;
        var n = Math.max(4, Math.min(64, e.barras || 24));
        var filas = Math.max(4, Math.min(40, e.segmentos || 12));
        var v = this.muestrear(n, this.bandas);
        var cols = this.colores(e);
        var dx = w / n, dy = h / filas, r = Math.min(dx, dy) * 0.36;
        for (var i = 0; i < n; i++) {
            var enc = Math.min(1, v[i]) * filas;
            for (var f = 0; f < filas; f++) {
                var on = f < enc;
                var parcial = on ? Math.min(1, enc - f) : 0;
                c.fillStyle = colorEn(cols, f / (filas - 1), on ? 0.35 + 0.65 * parcial : 0.07);
                c.beginPath();
                c.arc(x + dx * (i + 0.5), y + h - dy * (f + 0.5), r * (on ? 1 : 0.8), 0, Math.PI * 2);
                c.fill();
            }
        }
    };
    Visualizador.prototype.dibujarPlasma = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 480;
        var cols = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#7A5CFF', '#FF3D9A', '#3DE8FF', '#C6FF3D'];
        var vel = e.velocidad != null ? e.velocidad : 1;
        var grupos = this.muestrear(6, this.bandas);
        c.save();
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
        c.globalCompositeOperation = 'lighter';
        for (var k = 0; k < 6; k++) {
            var t = this.t * 0.35 * vel + k * 1.7;
            var px = x + w * (0.5 + 0.33 * Math.sin(t * (1 + k * 0.13)) * Math.cos(t * 0.6 + k));
            var py = y + h * (0.5 + 0.33 * Math.cos(t * (0.8 + k * 0.11)));
            var r = Math.min(w, h) * (0.16 + Math.min(1, grupos[k]) * 0.26);
            var g = c.createRadialGradient(px, py, 0, px, py, r);
            g.addColorStop(0, colorEn([cols[k % cols.length]], 0, 0.55 + Math.min(1, grupos[k]) * 0.4));
            g.addColorStop(1, colorEn([cols[k % cols.length]], 0, 0));
            c.fillStyle = g;
            c.beginPath();
            c.arc(px, py, r, 0, Math.PI * 2);
            c.fill();
        }
        c.restore();
    };
    Visualizador.prototype.dibujarAurora = function (c, e) {
        var x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 320;
        var cols = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#3DFFB0', '#3DE8FF', '#B05CFF'];
        var vel = e.velocidad != null ? e.velocidad : 1;
        var v = this.muestrear(3, this.bandas);
        c.save();
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
        c.globalCompositeOperation = 'lighter';
        for (var cint = 0; cint < 3; cint++) {
            var nivel = Math.min(1, v[cint]);
            var col = cols[cint % cols.length];
            var paso = 4;
            for (var px = 0; px <= w; px += paso) {
                var t = this.t * 0.6 * vel;
                var onda = Math.sin(px * 0.012 + t + cint * 2) * 0.5 + Math.sin(px * 0.031 - t * 1.3 + cint) * 0.3;
                var top = y + h * (0.18 + cint * 0.1) + onda * h * 0.12;
                var largo = h * (0.25 + nivel * 0.45) * (0.7 + 0.3 * Math.sin(px * 0.05 + t * 2 + cint));
                var g = c.createLinearGradient(0, top, 0, top + largo);
                g.addColorStop(0, colorEn([col], 0, 0));
                g.addColorStop(0.25, colorEn([col], 0, 0.16 + nivel * 0.32));
                g.addColorStop(1, colorEn([col], 0, 0));
                c.fillStyle = g;
                c.fillRect(x + px, top, paso + 0.5, largo);
            }
        }
        c.restore();
    };
    Visualizador.prototype.dibujarTunel = function (c, e, W, H) {
        var x = e.x || 0, y = e.y || 0, w = Math.round(e.ancho || W), h = Math.round(e.alto || H);
        if (!this.lienzos || this.lienzos[0].width !== w || this.lienzos[0].height !== h) {
            this.lienzos = [createCanvas(w, h), createCanvas(w, h)];
        }
        var _a = __read(this.lienzos, 2), ant = _a[0], nue = _a[1];
        var k = nue.getContext('2d');
        var vel = e.velocidad != null ? e.velocidad : 1;
        k.globalCompositeOperation = 'source-over';
        k.globalAlpha = 1;
        if (e.transparente)
            k.clearRect(0, 0, w, h);
        else {
            k.fillStyle = 'rgba(0,0,0,1)';
            k.fillRect(0, 0, w, h);
        }
        k.save();
        k.translate(w / 2, h / 2);
        k.rotate((0.012 + this.graves * 0.03) * vel * Math.sin(this.t * 0.21 + 1));
        var z = 1 + (0.025 + this.graves * 0.05) * vel;
        k.scale(z, z);
        k.globalAlpha = e.estela != null ? e.estela : 0.84;
        k.drawImage(ant, -w / 2, -h / 2);
        k.restore();
        var hue = this.t * 45 * vel;
        var cols = this.colores(e);
        var arco = e.arcoiris !== false;
        var r0 = Math.min(w, h) * (0.16 + this.graves * 0.1);
        k.globalAlpha = 0.85;
        k.globalCompositeOperation = 'lighter';
        k.lineWidth = e.grosor || 2;
        for (var capa = 0; capa < 2; capa++) {
            k.strokeStyle = arco ? hsl(hue + capa * 140, 100, 55) : colorEn(cols, capa);
            k.beginPath();
            for (var i = 0; i <= N_ONDA; i++) {
                var s = this.onda[i % N_ONDA];
                var a = (i / N_ONDA) * Math.PI * 2 + this.giro * (capa ? -1 : 1);
                var r = r0 * (1 + capa * 0.35) + s * r0 * 0.9;
                var px = w / 2 + Math.cos(a) * r, py = h / 2 + Math.sin(a) * r;
                if (i)
                    k.lineTo(px, py);
                else
                    k.moveTo(px, py);
            }
            k.closePath();
            k.stroke();
        }
        for (var b = 0; b < N_BANDAS; b += 4) {
            var v = this.bandas[b];
            if (v < 0.35)
                continue;
            var a = (b / N_BANDAS) * Math.PI * 2 + this.t;
            var r = r0 * 1.6 + v * r0;
            k.fillStyle = arco ? hsl(hue + b * 5, 100, 70) : colorEn(cols, b / N_BANDAS);
            k.beginPath();
            k.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1.5 + v * 3, 0, Math.PI * 2);
            k.fill();
        }
        k.globalCompositeOperation = 'source-over';
        this.lienzos = [nue, ant];
        c.save();
        c.globalCompositeOperation = e.mezcla || 'lighter';
        c.drawImage(nue, x, y);
        c.restore();
    };
    return Visualizador;
}());
module.exports = { Visualizador: Visualizador, N_BANDAS: N_BANDAS, N_ONDA: N_ONDA };

for (var k in module.exports) PIEZAS[k] = module.exports[k];
})(PIEZAS.pedir);
(function (require) {
var module = { exports: {} };
'use strict';
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
function describirClima(codigo, dia) {
    if (dia === void 0) { dia = 1; }
    var c = Number(codigo);
    var t = function (texto, icono) { return ({ texto: texto, icono: icono }); };
    if (c === 0)
        return t(dia ? 'Despejado' : 'Noche despejada', 'sol');
    if (c === 1 || c === 2)
        return t('Parcialmente nublado', 'parcial');
    if (c === 3)
        return t('Nublado', 'nube');
    if (c === 45 || c === 48)
        return t('Niebla', 'niebla');
    if (c >= 51 && c <= 57)
        return t('Llovizna', 'llovizna');
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82))
        return t(c >= 65 || c === 82 ? 'Lluvia fuerte' : 'Lluvia', 'lluvia');
    if ((c >= 71 && c <= 77) || c === 85 || c === 86)
        return t('Nieve', 'nieve');
    if (c >= 95)
        return t('Tormenta', 'tormenta');
    return t('—', 'nube');
}
function dibujarIconoClima(c, tipo, x, y, t, _a) {
    var e_1, _b, e_2, _c;
    var _d = _a === void 0 ? {} : _a, _e = _d.color, color = _e === void 0 ? '#FFFFFF' : _e, _f = _d.acento, acento = _f === void 0 ? '#FFC23D' : _f, _g = _d.dia, dia = _g === void 0 ? 1 : _g, _h = _d.grosor, grosor = _h === void 0 ? 1 : _h;
    var u = t / 100;
    c.save();
    c.translate(x - t / 2, y - t / 2);
    c.scale(u, u);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    var sol = function (cx, cy, r, rayos) {
        if (rayos === void 0) { rayos = true; }
        if (!dia) {
            c.save();
            c.beginPath();
            c.arc(cx, cy, r, 0, Math.PI * 2);
            c.clip();
            c.fillStyle = acento;
            c.beginPath();
            c.rect(cx - r * 2, cy - r * 2, r * 4, r * 4);
            c.arc(cx + r * 0.45, cy - r * 0.35, r * 0.85, 0, Math.PI * 2, true);
            c.fill();
            c.restore();
            return;
        }
        c.fillStyle = acento;
        c.strokeStyle = acento;
        c.lineWidth = 5 * grosor;
        c.beginPath();
        c.arc(cx, cy, r, 0, Math.PI * 2);
        c.fill();
        if (rayos)
            for (var k = 0; k < 8; k++) {
                var a = (k * Math.PI) / 4;
                c.beginPath();
                c.moveTo(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35);
                c.lineTo(cx + Math.cos(a) * r * 1.75, cy + Math.sin(a) * r * 1.75);
                c.stroke();
            }
    };
    var nube = function (dy, col) {
        if (dy === void 0) { dy = 0; }
        if (col === void 0) { col = color; }
        c.fillStyle = col;
        c.beginPath();
        c.arc(34, 58 + dy, 16, Math.PI * 0.5, Math.PI * 1.5);
        c.arc(50, 42 + dy, 22, Math.PI, Math.PI * 1.85);
        c.arc(70, 52 + dy, 15, Math.PI * 1.3, Math.PI * 0.5);
        c.closePath();
        c.fill();
    };
    var gotas = function (n, col, largo) {
        c.strokeStyle = col;
        c.lineWidth = 5 * grosor;
        for (var k = 0; k < n; k++) {
            var gx = 34 + k * (36 / Math.max(1, n - 1));
            c.beginPath();
            c.moveTo(gx, 80);
            c.lineTo(gx - 4, 80 + largo);
            c.stroke();
        }
    };
    switch (tipo) {
        case 'sol':
            sol(50, 50, 20);
            break;
        case 'parcial':
            sol(64, 36, 15);
            nube(8);
            break;
        case 'nube':
            nube(4);
            break;
        case 'niebla':
            nube(-6);
            c.strokeStyle = color;
            c.lineWidth = 5 * grosor;
            try {
                for (var _j = __values([72, 84]), _k = _j.next(); !_k.done; _k = _j.next()) {
                    var yy = _k.value;
                    c.beginPath();
                    c.moveTo(22, yy);
                    c.lineTo(78, yy);
                    c.stroke();
                }
            }
            catch (e_1_1) { e_1 = { error: e_1_1 }; }
            finally {
                try {
                    if (_k && !_k.done && (_b = _j.return)) _b.call(_j);
                }
                finally { if (e_1) throw e_1.error; }
            }
            break;
        case 'llovizna':
            nube(-4);
            gotas(3, '#7CC8FF', 8);
            break;
        case 'lluvia':
            nube(-4);
            gotas(4, '#4DA6FF', 14);
            break;
        case 'nieve':
            nube(-4);
            c.fillStyle = '#FFFFFF';
            try {
                for (var _l = __values([[34, 84], [50, 90], [66, 84]]), _m = _l.next(); !_m.done; _m = _l.next()) {
                    var _o = __read(_m.value, 2), sx = _o[0], sy = _o[1];
                    c.beginPath();
                    c.arc(sx, sy, 4.5, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_2_1) { e_2 = { error: e_2_1 }; }
            finally {
                try {
                    if (_m && !_m.done && (_c = _l.return)) _c.call(_l);
                }
                finally { if (e_2) throw e_2.error; }
            }
            break;
        case 'tormenta':
            nube(-6, '#B8BEC8');
            c.fillStyle = acento;
            c.beginPath();
            c.moveTo(54, 62);
            c.lineTo(40, 84);
            c.lineTo(50, 84);
            c.lineTo(44, 100);
            c.lineTo(64, 76);
            c.lineTo(54, 76);
            c.lineTo(60, 62);
            c.closePath();
            c.fill();
            break;
        default: nube();
    }
    c.restore();
}
module.exports = { describirClima: describirClima, dibujarIconoClima: dibujarIconoClima };

for (var k in module.exports) PIEZAS[k] = module.exports[k];
})(PIEZAS.pedir);
(function (require) {
var module = { exports: {} };
'use strict';
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
var createCanvas = require('@napi-rs/canvas').createCanvas;
var describirClima = require('./icono-clima').describirClima;
var CONDICIONES = ['sol', 'parcial', 'nube', 'niebla', 'llovizna', 'lluvia', 'nieve', 'tormenta'];
function aleatorio(semilla) {
    var a = semilla >>> 0 || 1;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
var CIELO = {
    dia: {
        sol: ['#1569C7', '#79C2F2'], parcial: ['#2A75C4', '#9CCBEB'], nube: ['#5F7891', '#A9B9C8'], niebla: ['#8D99A5', '#C8CFD5'],
        llovizna: ['#4F6275', '#8C9BA9'], lluvia: ['#364657', '#6E7E8E'], nieve: ['#8AA2BA', '#DCE5EE'], tormenta: ['#1B2230', '#465163'],
    },
    noche: {
        sol: ['#03081A', '#152552'], parcial: ['#050C1E', '#1C2A4D'], nube: ['#0C121D', '#283243'], niebla: ['#1A2029', '#3A424C'],
        llovizna: ['#0B111B', '#252F3D'], lluvia: ['#080D16', '#1E2733'], nieve: ['#121B2B', '#3A4A60'], tormenta: ['#05070C', '#1B212B'],
    },
};
var RECETA = {
    sol: { nubes: 0, oscuras: 0, astro: 1, gotas: 0, copos: 0, niebla: 0, rayos: false },
    parcial: { nubes: 4, oscuras: 0, astro: 1, gotas: 0, copos: 0, niebla: 0, rayos: false },
    nube: { nubes: 8, oscuras: 0.25, astro: 0.15, gotas: 0, copos: 0, niebla: 0, rayos: false },
    niebla: { nubes: 3, oscuras: 0, astro: 0.25, gotas: 0, copos: 0, niebla: 1, rayos: false },
    llovizna: { nubes: 8, oscuras: 0.45, astro: 0, gotas: 70, copos: 0, niebla: 0.25, rayos: false, fina: true },
    lluvia: { nubes: 9, oscuras: 0.7, astro: 0, gotas: 150, copos: 0, niebla: 0.2, rayos: false },
    nieve: { nubes: 7, oscuras: 0.15, astro: 0, gotas: 0, copos: 110, niebla: 0.2, rayos: false },
    tormenta: { nubes: 10, oscuras: 1, astro: 0, gotas: 190, copos: 0, niebla: 0.15, rayos: true },
};
function spriteNube(r, w, oscura, noche) {
    var e_1, _a, e_2, _b;
    var h = Math.round(w * 0.72);
    var cv = createCanvas(w, h);
    var c = cv.getContext('2d');
    var base = noche ? (oscura ? [58, 64, 76] : [92, 102, 120]) : (oscura ? [110, 118, 130] : [255, 255, 255]);
    var sombra = noche ? (oscura ? [30, 34, 42] : [52, 60, 76]) : (oscura ? [70, 78, 90] : [196, 208, 222]);
    var n = 6 + Math.floor(r() * 4);
    var bolas = [];
    for (var k = 0; k < n; k++) {
        var t = k / (n - 1);
        var rad = w * (0.13 + r() * 0.11) * (1 - Math.abs(t - 0.5) * 0.7);
        bolas.push({ x: w * (0.14 + t * 0.72) + (r() - 0.5) * w * 0.06, y: h * 0.6 - rad * (0.2 + r() * 0.4), rad: rad });
    }
    var rgba = function (col, a) { return "rgba(".concat(col[0], ",").concat(col[1], ",").concat(col[2], ",").concat(a, ")"); };
    try {
        for (var bolas_1 = __values(bolas), bolas_1_1 = bolas_1.next(); !bolas_1_1.done; bolas_1_1 = bolas_1.next()) {
            var b = bolas_1_1.value;
            var g = c.createRadialGradient(b.x, b.y + b.rad * 0.25, 0, b.x, b.y + b.rad * 0.25, b.rad * 1.08);
            g.addColorStop(0, rgba(sombra, 0.95));
            g.addColorStop(0.75, rgba(sombra, 0.85));
            g.addColorStop(1, rgba(sombra, 0));
            c.fillStyle = g;
            c.beginPath();
            c.arc(b.x, b.y + b.rad * 0.25, b.rad * 1.08, 0, Math.PI * 2);
            c.fill();
        }
    }
    catch (e_1_1) { e_1 = { error: e_1_1 }; }
    finally {
        try {
            if (bolas_1_1 && !bolas_1_1.done && (_a = bolas_1.return)) _a.call(bolas_1);
        }
        finally { if (e_1) throw e_1.error; }
    }
    try {
        for (var bolas_2 = __values(bolas), bolas_2_1 = bolas_2.next(); !bolas_2_1.done; bolas_2_1 = bolas_2.next()) {
            var b = bolas_2_1.value;
            var g = c.createRadialGradient(b.x - b.rad * 0.2, b.y - b.rad * 0.35, b.rad * 0.1, b.x, b.y, b.rad);
            g.addColorStop(0, rgba(base, 1));
            g.addColorStop(0.7, rgba(base, 0.92));
            g.addColorStop(1, rgba(base, 0));
            c.fillStyle = g;
            c.beginPath();
            c.arc(b.x, b.y, b.rad, 0, Math.PI * 2);
            c.fill();
        }
    }
    catch (e_2_1) { e_2 = { error: e_2_1 }; }
    finally {
        try {
            if (bolas_2_1 && !bolas_2_1.done && (_b = bolas_2.return)) _b.call(bolas_2);
        }
        finally { if (e_2) throw e_2.error; }
    }
    return cv;
}
function spriteNiebla(w, h, noche) {
    var cv = createCanvas(w, h);
    var c = cv.getContext('2d');
    var col = noche ? '150,160,175' : '235,240,245';
    c.save();
    c.scale(1, h / w);
    var g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(".concat(col, ",0.75)"));
    g.addColorStop(0.55, "rgba(".concat(col, ",0.35)"));
    g.addColorStop(1, "rgba(".concat(col, ",0)"));
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
    c.restore();
    return cv;
}
var EscenaClima = (function () {
    function EscenaClima(e, W, H) {
        this.semilla = e.semilla != null ? e.semilla : 11;
        this.w = e.ancho || W;
        this.h = e.alto || H;
        this.t = 0;
        this.clave = '';
    }
    EscenaClima.prototype.preparar = function (cond, noche) {
        var clave = cond + (noche ? 'n' : 'd') + this.w + 'x' + this.h;
        if (clave === this.clave)
            return;
        this.clave = clave;
        var r = aleatorio(this.semilla);
        var R = RECETA[cond] || RECETA.parcial;
        var _a = this, w = _a.w, h = _a.h;
        this.receta = R;
        this.nubes = [];
        for (var k = 0; k < R.nubes; k++) {
            var capa = k / Math.max(1, R.nubes - 1);
            var oscura = r() < R.oscuras;
            var ancho = Math.round(w * (0.38 + r() * 0.3) * (0.75 + capa * 0.5));
            this.nubes.push({
                img: spriteNube(r, ancho, oscura, noche), x: r() * (w + ancho) - ancho,
                y: h * (R.nubes > 6 ? -0.08 + r() * 0.42 : 0.04 + r() * 0.34) * (1 - capa * 0.2),
                vel: (5 + capa * 14) * (0.8 + r() * 0.4), alfa: 0.55 + capa * 0.45,
            });
        }
        this.gotas = Array.from({ length: R.gotas }, function () { return ({ x: r() * w * 1.3 - w * 0.15, y: r() * h, v: 0.75 + r() * 0.5, l: 0.6 + r() * 0.6 }); });
        this.salpicas = [];
        this.copos = Array.from({ length: R.copos }, function () { return ({ x: r() * w, y: r() * h, z: 0.4 + r() * 0.9, fase: r() * Math.PI * 2 }); });
        this.estrellas = noche ? Array.from({ length: 70 }, function () { return ({ x: r() * w, y: r() * h * 0.65, s: 0.4 + r() * 1.3, fase: r() * Math.PI * 2 }); }) : [];
        this.niebla = R.niebla ? Array.from({ length: 4 }, function (_, k) { return ({ img: spriteNiebla(Math.round(w * 1.4), Math.round(h * 0.32), noche), x: r() * w - w * 0.7, y: h * (0.3 + k * 0.17), vel: (k % 2 ? -1 : 1) * (6 + r() * 8) }); }) : [];
        this.relampago = { espera: 2 + r() * 4, brillo: 0, rayo: null };
        this.r = r;
        this.cielo = null;
    };
    EscenaClima.prototype.avanzar = function (dt, vel) {
        var e_3, _a, e_4, _b, e_5, _c, e_6, _d, e_7, _e;
        if (vel === void 0) { vel = 1; }
        if (!this.receta)
            return;
        dt = Math.min(0.25, Math.max(0, dt)) * vel;
        this.t += dt;
        var _f = this, w = _f.w, h = _f.h, r = _f.r;
        try {
            for (var _g = __values(this.nubes), _h = _g.next(); !_h.done; _h = _g.next()) {
                var n = _h.value;
                n.x += n.vel * dt;
                if (n.x > w + 10)
                    n.x = -n.img.width - 10 - r() * 40;
            }
        }
        catch (e_3_1) { e_3 = { error: e_3_1 }; }
        finally {
            try {
                if (_h && !_h.done && (_a = _g.return)) _a.call(_g);
            }
            finally { if (e_3) throw e_3.error; }
        }
        var fina = this.receta.fina;
        try {
            for (var _j = __values(this.gotas), _k = _j.next(); !_k.done; _k = _j.next()) {
                var g = _k.value;
                g.y += (fina ? 520 : 880) * g.v * dt;
                g.x += (fina ? 40 : 110) * g.v * dt;
                if (g.y > h) {
                    if (!fina && this.salpicas.length < 60 && r() < 0.5)
                        this.salpicas.push({ x: g.x, y: h - 2 - r() * 10, t: 0 });
                    g.y -= h + 30;
                    g.x = r() * w * 1.3 - w * 0.15;
                }
            }
        }
        catch (e_4_1) { e_4 = { error: e_4_1 }; }
        finally {
            try {
                if (_k && !_k.done && (_b = _j.return)) _b.call(_j);
            }
            finally { if (e_4) throw e_4.error; }
        }
        try {
            for (var _l = __values(this.salpicas), _m = _l.next(); !_m.done; _m = _l.next()) {
                var s = _m.value;
                s.t += dt;
            }
        }
        catch (e_5_1) { e_5 = { error: e_5_1 }; }
        finally {
            try {
                if (_m && !_m.done && (_c = _l.return)) _c.call(_l);
            }
            finally { if (e_5) throw e_5.error; }
        }
        this.salpicas = this.salpicas.filter(function (s) { return s.t < 0.25; });
        try {
            for (var _o = __values(this.copos), _p = _o.next(); !_p.done; _p = _o.next()) {
                var c = _p.value;
                c.y += 32 * c.z * dt;
                c.x += Math.sin(this.t * 0.9 + c.fase) * 14 * c.z * dt;
                if (c.y > h + 4) {
                    c.y = -4;
                    c.x = r() * w;
                }
                if (c.x < -4)
                    c.x += w + 8;
                else if (c.x > w + 4)
                    c.x -= w + 8;
            }
        }
        catch (e_6_1) { e_6 = { error: e_6_1 }; }
        finally {
            try {
                if (_p && !_p.done && (_d = _o.return)) _d.call(_o);
            }
            finally { if (e_6) throw e_6.error; }
        }
        try {
            for (var _q = __values(this.niebla), _r = _q.next(); !_r.done; _r = _q.next()) {
                var f = _r.value;
                f.x += f.vel * dt;
                var iw = f.img.width;
                if (f.vel > 0 && f.x > w)
                    f.x = -iw;
                else if (f.vel < 0 && f.x < -iw)
                    f.x = w;
            }
        }
        catch (e_7_1) { e_7 = { error: e_7_1 }; }
        finally {
            try {
                if (_r && !_r.done && (_e = _q.return)) _e.call(_q);
            }
            finally { if (e_7) throw e_7.error; }
        }
        if (this.receta.rayos) {
            var rel = this.relampago;
            rel.brillo = Math.max(0, rel.brillo - dt * 2.6);
            rel.espera -= dt;
            if (rel.espera <= 0) {
                rel.brillo = 0.55 + r() * 0.35;
                rel.espera = 3 + r() * 6;
                rel.rayo = r() < 0.7 ? this.nuevoRayo() : null;
            }
            if (rel.brillo <= 0.05)
                rel.rayo = null;
        }
    };
    EscenaClima.prototype.nuevoRayo = function () {
        var _a = this, w = _a.w, h = _a.h, r = _a.r;
        var pts = [[w * (0.2 + r() * 0.6), h * 0.12]];
        while (pts[pts.length - 1][1] < h * (0.55 + r() * 0.3)) {
            var _b = __read(pts[pts.length - 1], 2), x = _b[0], y = _b[1];
            pts.push([x + (r() - 0.5) * 46, y + 18 + r() * 26]);
        }
        return pts;
    };
    EscenaClima.prototype.dibujar = function (c, x, y, cond, noche, conCielo) {
        var e_8, _a, e_9, _b, e_10, _c, e_11, _d, e_12, _e, e_13, _f, e_14, _g;
        if (conCielo === void 0) { conCielo = true; }
        this.preparar(cond, noche);
        var _h = this, w = _h.w, h = _h.h, R = _h.receta;
        c.save();
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
        c.translate(x, y);
        if (conCielo) {
            if (!this.cielo) {
                var _j = __read(CIELO[noche ? 'noche' : 'dia'][cond] || CIELO.dia.parcial, 2), a = _j[0], b = _j[1];
                this.cielo = c.createLinearGradient(0, 0, 0, h);
                this.cielo.addColorStop(0, a);
                this.cielo.addColorStop(1, b);
            }
            c.fillStyle = this.cielo;
            c.fillRect(0, 0, w, h);
        }
        if (this.estrellas.length && R.astro > 0.1) {
            c.fillStyle = '#FFFFFF';
            try {
                for (var _k = __values(this.estrellas), _l = _k.next(); !_l.done; _l = _k.next()) {
                    var s = _l.value;
                    c.globalAlpha = R.astro * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.t * 1.7 + s.fase)));
                    c.fillRect(s.x, s.y, s.s, s.s);
                }
            }
            catch (e_8_1) { e_8 = { error: e_8_1 }; }
            finally {
                try {
                    if (_l && !_l.done && (_a = _k.return)) _a.call(_k);
                }
                finally { if (e_8) throw e_8.error; }
            }
            c.globalAlpha = 1;
        }
        if (R.astro > 0)
            this.dibujarAstro(c, noche, R.astro);
        try {
            for (var _m = __values(this.nubes), _o = _m.next(); !_o.done; _o = _m.next()) {
                var n = _o.value;
                c.globalAlpha = n.alfa;
                c.drawImage(n.img, n.x, n.y);
            }
        }
        catch (e_9_1) { e_9 = { error: e_9_1 }; }
        finally {
            try {
                if (_o && !_o.done && (_b = _m.return)) _b.call(_m);
            }
            finally { if (e_9) throw e_9.error; }
        }
        c.globalAlpha = 1;
        var rel = this.relampago;
        if (R.rayos && rel.brillo > 0) {
            c.fillStyle = "rgba(220,230,255,".concat(rel.brillo * 0.45, ")");
            c.fillRect(0, 0, w, h);
            if (rel.rayo) {
                c.strokeStyle = "rgba(255,255,255,".concat(Math.min(1, rel.brillo * 1.6), ")");
                c.lineWidth = 2.4;
                c.lineJoin = 'round';
                c.beginPath();
                rel.rayo.forEach(function (_a, k) {
                    var _b = __read(_a, 2), px = _b[0], py = _b[1];
                    return (k ? c.lineTo(px, py) : c.moveTo(px, py));
                });
                c.stroke();
                c.strokeStyle = "rgba(170,190,255,".concat(rel.brillo * 0.5, ")");
                c.lineWidth = 7;
                c.stroke();
            }
        }
        if (this.gotas.length) {
            var fina = R.fina;
            c.strokeStyle = noche ? 'rgba(170,190,215,0.55)' : 'rgba(225,235,250,0.6)';
            c.lineWidth = fina ? 1 : 1.4;
            c.lineCap = 'round';
            c.beginPath();
            var largo = fina ? 9 : 22;
            try {
                for (var _p = __values(this.gotas), _q = _p.next(); !_q.done; _q = _p.next()) {
                    var g = _q.value;
                    var l = largo * g.l;
                    c.moveTo(g.x, g.y);
                    c.lineTo(g.x - l * (fina ? 0.08 : 0.12), g.y - l);
                }
            }
            catch (e_10_1) { e_10 = { error: e_10_1 }; }
            finally {
                try {
                    if (_q && !_q.done && (_c = _p.return)) _c.call(_p);
                }
                finally { if (e_10) throw e_10.error; }
            }
            c.stroke();
            if (this.salpicas.length) {
                c.beginPath();
                try {
                    for (var _r = __values(this.salpicas), _s = _r.next(); !_s.done; _s = _r.next()) {
                        var s = _s.value;
                        var k = s.t / 0.25, rr = 2 + k * 6;
                        c.moveTo(s.x + rr, s.y);
                        c.ellipse(s.x, s.y, rr, rr * 0.35, 0, 0, Math.PI * 2);
                    }
                }
                catch (e_11_1) { e_11 = { error: e_11_1 }; }
                finally {
                    try {
                        if (_s && !_s.done && (_d = _r.return)) _d.call(_r);
                    }
                    finally { if (e_11) throw e_11.error; }
                }
                c.lineWidth = 0.8;
                c.stroke();
            }
        }
        if (this.copos.length) {
            c.fillStyle = '#FFFFFF';
            try {
                for (var _t = __values([[0, 0.75], [0.75, 1.05], [1.05, 9]]), _u = _t.next(); !_u.done; _u = _t.next()) {
                    var _v = __read(_u.value, 2), z0 = _v[0], z1 = _v[1];
                    c.globalAlpha = 0.45 + (z0 + 0.2) * 0.45;
                    c.beginPath();
                    try {
                        for (var _w = (e_13 = void 0, __values(this.copos)), _x = _w.next(); !_x.done; _x = _w.next()) {
                            var p = _x.value;
                            if (p.z < z0 || p.z >= z1)
                                continue;
                            var rr = 0.8 + p.z * 2;
                            c.moveTo(p.x + rr, p.y);
                            c.arc(p.x, p.y, rr, 0, Math.PI * 2);
                        }
                    }
                    catch (e_13_1) { e_13 = { error: e_13_1 }; }
                    finally {
                        try {
                            if (_x && !_x.done && (_f = _w.return)) _f.call(_w);
                        }
                        finally { if (e_13) throw e_13.error; }
                    }
                    c.fill();
                }
            }
            catch (e_12_1) { e_12 = { error: e_12_1 }; }
            finally {
                try {
                    if (_u && !_u.done && (_e = _t.return)) _e.call(_t);
                }
                finally { if (e_12) throw e_12.error; }
            }
            c.globalAlpha = 1;
        }
        if (this.niebla.length) {
            try {
                for (var _y = __values(this.niebla), _z = _y.next(); !_z.done; _z = _y.next()) {
                    var f = _z.value;
                    c.globalAlpha = R.niebla * 0.85;
                    c.drawImage(f.img, f.x, f.y - f.img.height / 2);
                }
            }
            catch (e_14_1) { e_14 = { error: e_14_1 }; }
            finally {
                try {
                    if (_z && !_z.done && (_g = _y.return)) _g.call(_y);
                }
                finally { if (e_14) throw e_14.error; }
            }
            c.globalAlpha = 1;
        }
        c.restore();
    };
    EscenaClima.prototype.dibujarAstro = function (c, noche, fuerza) {
        var e_15, _a;
        var _b = this, w = _b.w, h = _b.h;
        var ax = w * 0.74, ay = h * 0.2, rad = Math.min(w, h) * 0.085;
        c.save();
        c.globalAlpha = fuerza;
        if (!noche) {
            var g = c.createRadialGradient(ax, ay, rad * 0.5, ax, ay, rad * 5);
            g.addColorStop(0, 'rgba(255,236,170,0.75)');
            g.addColorStop(0.3, 'rgba(255,214,120,0.22)');
            g.addColorStop(1, 'rgba(255,214,120,0)');
            c.fillStyle = g;
            c.fillRect(ax - rad * 5, ay - rad * 5, rad * 10, rad * 10);
            c.save();
            c.translate(ax, ay);
            c.rotate(this.t * 0.08);
            c.fillStyle = 'rgba(255,240,190,0.16)';
            for (var k = 0; k < 12; k++) {
                c.rotate(Math.PI / 6);
                c.beginPath();
                c.moveTo(rad * 1.2, -rad * 0.16);
                c.lineTo(rad * (3.2 + (k % 2) * 1.2), 0);
                c.lineTo(rad * 1.2, rad * 0.16);
                c.fill();
            }
            c.restore();
            var d = c.createRadialGradient(ax - rad * 0.3, ay - rad * 0.3, rad * 0.1, ax, ay, rad);
            d.addColorStop(0, '#FFFBE8');
            d.addColorStop(0.6, '#FFE27A');
            d.addColorStop(1, '#FFC23D');
            c.fillStyle = d;
            c.beginPath();
            c.arc(ax, ay, rad, 0, Math.PI * 2);
            c.fill();
        }
        else {
            var g = c.createRadialGradient(ax, ay, rad * 0.6, ax, ay, rad * 3.5);
            g.addColorStop(0, 'rgba(200,215,255,0.35)');
            g.addColorStop(1, 'rgba(200,215,255,0)');
            c.fillStyle = g;
            c.fillRect(ax - rad * 4, ay - rad * 4, rad * 8, rad * 8);
            c.fillStyle = '#E9EEF8';
            c.beginPath();
            c.arc(ax, ay, rad * 0.85, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = 'rgba(160,170,190,0.35)';
            try {
                for (var _c = __values([[-0.3, -0.2, 0.18], [0.25, 0.15, 0.13], [-0.05, 0.38, 0.1]]), _d = _c.next(); !_d.done; _d = _c.next()) {
                    var _e = __read(_d.value, 3), dx = _e[0], dy = _e[1], s = _e[2];
                    c.beginPath();
                    c.arc(ax + dx * rad, ay + dy * rad, s * rad, 0, Math.PI * 2);
                    c.fill();
                }
            }
            catch (e_15_1) { e_15 = { error: e_15_1 }; }
            finally {
                try {
                    if (_d && !_d.done && (_a = _c.return)) _a.call(_c);
                }
                finally { if (e_15) throw e_15.error; }
            }
        }
        c.restore();
    };
    return EscenaClima;
}());
function condicionEscena(e, datos, ahora) {
    if (ahora === void 0) { ahora = new Date(); }
    var cond = e.condicion && e.condicion !== 'auto' && CONDICIONES.includes(e.condicion) ? e.condicion : null;
    if (!cond)
        cond = datos && datos.climaCodigo != null ? describirClima(datos.climaCodigo, datos.climaDia).icono : 'parcial';
    var noche;
    if (e.dia === 'dia')
        noche = false;
    else if (e.dia === 'noche')
        noche = true;
    else if (datos && datos.climaDia != null)
        noche = !Number(datos.climaDia);
    else {
        var hh = ahora.getHours();
        noche = hh < 7 || hh >= 19;
    }
    return { cond: cond, noche: noche };
}
module.exports = { EscenaClima: EscenaClima, condicionEscena: condicionEscena, CONDICIONES: CONDICIONES };

for (var k in module.exports) PIEZAS[k] = module.exports[k];
})(PIEZAS.pedir);

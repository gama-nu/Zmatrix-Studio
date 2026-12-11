#!/bin/bash
# Corre Zmatrix Studio con la prueba automatica (USB y sensores simulados) sin pantalla
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ/zmatrix-studio"
rm -rf /tmp/zmprueba /tmp/zmud $RAIZ/zmatrix-engine/cache
export ZM_PRUEBA="{\"guion\":true,\"sim\":true,\"usbFalso\":\"$RAIZ/zmatrix-engine/test/falsos/usb-falso.js\",\"diseno\":\"${1:-panel-cristal}\",\"salida\":\"/tmp/zmprueba\",\"disenosDir\":\"$RAIZ/zmatrix-engine/disenos\",\"userData\":\"/tmp/zmud\",\"audioArchivo\":\"/tmp/musica-prueba.wav\"}"
env -u NODE_OPTIONS timeout 480 xvfb-run -a -s "-screen 0 1600x1000x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu . 2>&1 | grep -E "^(OK|FALLO)|PRUEBA|DEPURA|Error|error|\[js\]|\[ventana\]" | grep -v -E "dbus|viz|gpu|gl_" | head -50
echo "salida=${PIPESTATUS[0]}"

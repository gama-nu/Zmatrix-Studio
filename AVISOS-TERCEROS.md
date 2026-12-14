# Avisos de terceros

Zmatrix Studio (licencia MIT) incluye o usa estos componentes, cada uno con su propia licencia.

## Incluidos en el instalador

| Componente | Licencia | Notas |
|---|---|---|
| [Electron](https://www.electronjs.org/) (incluye Chromium y Node.js) | MIT y otras (ver `LICENSES.chromium.html` en la carpeta instalada) | Base de la app |
| [FFmpeg](https://ffmpeg.org/) 9.1 | **LGPL 2.1 o posterior** | Compilado sin partes GPL ni «nonfree» con `dev/ffmpeg/compilar.sh`, sin cambios en su código. Va como programa aparte (`ffmpeg.exe`) junto con `LICENCIA-FFMPEG.txt` y `FUENTE-FFMPEG.txt` (versión y opciones exactas). Código fuente: https://github.com/FFmpeg/FFmpeg |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (usa Skia) | MIT (Skia: BSD-3-Clause) | Dibujo de los cuadros |
| [usb](https://github.com/node-usb/node-usb) (usa libusb) | MIT (libusb: LGPL 2.1) | Comunicación con el LCD |
| [electron-updater](https://github.com/electron-userland/electron-builder) | MIT | Actualizaciones automáticas |
| Fuentes Audiowide, Bebas Neue, Chakra Petch, Orbitron, Oxanium, Rajdhani, Russo One, Saira, Teko | SIL Open Font License 1.1 | Textos completos en `zmatrix-engine/fuentes/FUENTES-OFL.txt` y `Saira-OFL-LICENSE.txt` |
| [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) 0.9.6 | MPL-2.0 | Sensores (temperaturas, ventiladores, watts) |
| [PresentMon](https://github.com/GameTechDev/PresentMon) 2.6.1 | MIT | FPS de los juegos |
| [PawnIO](https://pawnio.eu/) 2.1.0 | Instalador oficial, redistribuido sin cambios según su licencia | Driver que usa LibreHardwareMonitor para leer los sensores |
| .NET Desktop Runtime 10 (Microsoft) | Licencia de .NET (redistribuible) | Lo necesita LibreHardwareMonitor |
| Videos de muestra (`zmatrix-engine/media/`) | [Licencia de Pexels](https://www.pexels.com/license/) (uso libre); `loop-universo` y `loop-suave` creados por el autor con Google Flow | Reducidos a 480×480 |

## Servicios en línea

- Clima: [Open-Meteo](https://open-meteo.com/) (datos bajo CC BY 4.0), consultado cada 15 minutos solo si eliges una ciudad.
- Actualizaciones: GitHub Releases de este repositorio.

## Marcas

Cooler Master, MasterLiquid y MasterCenter son marcas de Cooler Master Technology Inc. Este proyecto no está
afiliado ni aprobado por Cooler Master.

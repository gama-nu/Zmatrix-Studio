#!/bin/bash
# FFmpeg propio para Zmatrix: licencia LGPL 2.1, solo lo que Zmatrix usa.
#   - Sin --enable-gpl ni --enable-nonfree: no lleva libx264/x265 ni nada GPL.
#   - Decodifica los videos de fondo (h264, hevc, vp8/vp9, mpeg4, gif, png, mjpeg...).
#   - Codifica la cache de video con h264_mf (Media Foundation de Windows) o mjpeg.
#
#   dev/ffmpeg/compilar.sh windows   ffmpeg.exe para Windows x64 (compilacion cruzada con mingw-w64)
#   dev/ffmpeg/compilar.sh linux     el mismo ffmpeg para Linux (pruebas automaticas; sin h264_mf)
#
# Necesita: git, make, nasm, pkg-config y (para windows) mingw-w64. En Ubuntu:
#   sudo apt-get install -y build-essential nasm pkg-config mingw-w64
# Resultado: dev/ffmpeg/salida/<destino>/ffmpeg(.exe) + LICENCIA-FFMPEG.txt + FUENTE-FFMPEG.txt
set -euo pipefail
VERSION="${FFMPEG_VERSION:-n9.1}"
DESTINO="${1:-windows}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
TRABAJO="${FFMPEG_TRABAJO:-$AQUI/trabajo}"
SALIDA="$AQUI/salida/$DESTINO"
FUENTE="$TRABAJO/ffmpeg-$VERSION"

mkdir -p "$TRABAJO" "$SALIDA"
if [ ! -d "$FUENTE" ]; then
  git clone --depth 1 --branch "$VERSION" https://github.com/FFmpeg/FFmpeg.git "$FUENTE"
fi

lista() { tr -s ' \n' ',' <<<"$*" | sed 's/^,//; s/,$//'; }
DECODERS=$(lista h264 hevc vp8 vp9 mpeg4 mpeg2video mpeg1video msmpeg4v3 mjpeg gif png apng webp prores theora wmv3 vc1 ffv1 rawvideo)
DEMUXERS=$(lista mov matroska avi gif image2 apng mpegts mpegps flv asf ogg webp_pipe png_pipe jpeg_pipe gif_pipe)
PARSERS=$(lista h264 hevc vp8 vp9 mpeg4video mpegvideo mjpeg png gif vc1 webp)
ENCODERS=$(lista mjpeg rawvideo wrapped_avframe)
MUXERS=$(lista matroska rawvideo null)
FILTERS=$(lista scale crop pad fps format trim setpts null copy)
BSFS=$(lista h264_mp4toannexb hevc_mp4toannexb extract_extradata vp9_superframe)

OPCIONES=(
  --disable-everything --disable-autodetect --disable-network --disable-doc --disable-debug
  --disable-ffplay --disable-ffprobe --disable-avdevice --disable-swresample
  --enable-small --enable-pthreads
  --enable-protocol=file,pipe
  --enable-decoder="$DECODERS" --enable-demuxer="$DEMUXERS" --enable-parser="$PARSERS"
  --enable-encoder="$ENCODERS" --enable-muxer="$MUXERS" --enable-filter="$FILTERS" --enable-bsf="$BSFS"
  --enable-zlib
)
if [ "$DESTINO" = windows ]; then
  OPCIONES+=(--arch=x86_64 --target-os=mingw32 --cross-prefix=x86_64-w64-mingw32- --enable-w32threads --disable-pthreads
    --enable-mediafoundation --enable-encoder=h264_mf --extra-ldflags=-static --pkg-config=pkg-config)
  EXE=ffmpeg.exe
else
  EXE=ffmpeg
fi
# zlib (png): en Windows no hay zlib del sistema; sin ella se quita png/apng
if [ "$DESTINO" = windows ] && ! echo 'int main(void){return 0;}' | x86_64-w64-mingw32-gcc -x c - -o /tmp/zlibprueba.exe -lz 2>/dev/null; then
  echo "Aviso: no hay zlib para mingw; compilo sin png/apng (sudo apt-get install libz-mingw-w64-dev para tenerlos)"
  OPCIONES=("${OPCIONES[@]/--enable-zlib/--disable-zlib}")
fi

CONSTRUIR="$TRABAJO/build-$DESTINO"
rm -rf "$CONSTRUIR"; mkdir -p "$CONSTRUIR"; cd "$CONSTRUIR"
"$FUENTE/configure" "${OPCIONES[@]}"
grep -q 'CONFIG_GPL 1' config.h && { echo 'ERROR: la configuracion salio GPL'; exit 1; }
make -j"$(nproc)" "$EXE" >/dev/null
cp "$EXE" "$SALIDA/"
[ "$DESTINO" = windows ] && x86_64-w64-mingw32-strip "$SALIDA/$EXE" || strip "$SALIDA/$EXE"
cp "$FUENTE/COPYING.LGPLv2.1" "$SALIDA/LICENCIA-FFMPEG.txt"
{
  echo "FFmpeg $VERSION (https://ffmpeg.org), licencia LGPL 2.1 o posterior."
  echo "Fuente: https://github.com/FFmpeg/FFmpeg/tree/$VERSION (sin cambios)."
  echo "Compilado con dev/ffmpeg/compilar.sh de Zmatrix Studio, con estas opciones:"
  printf '  %s\n' "${OPCIONES[@]}"
} > "$SALIDA/FUENTE-FFMPEG.txt"
ls -la "$SALIDA"

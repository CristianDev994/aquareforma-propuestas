#!/bin/bash
# Codifica un vídeo de Diego para la web, en H.264 con sonido AAC (se ve en cualquier navegador). Deja dos archivos:
#  video-<nombre>-completo.mp4  MP4 normal con arranque rápido: el iPhone lo descarga entero y lo reproduce
#  video-<nombre>-flujo.mp4     el mismo vídeo troceado (MP4 fragmentado): los demás navegadores lo ven mientras llega
# Uso: bash tools/videos/codificar.sh <vídeo original> <nombre> [segundo final] [carpeta de salida]
# Usa el ffmpeg del PATH, o el que diga la variable FFMPEG. Con SONIDO=no sale sin sonido.
set -e
FF="${FFMPEG:-ffmpeg}"
ORIG="$1"; NOMBRE="$2"; FIN="$3"; D="${4:-05-tu-primer-chapuzon/img/obras}"
if [ ! -f "$ORIG" ] || [ -z "$NOMBRE" ]; then echo "uso: $0 <vídeo original> <nombre> [segundo final] [carpeta]"; exit 1; fi
extra=(); [ -n "$FIN" ] && extra=(-t "$FIN")

# Sonido. Diego graba en obras tranquilas y el sonido llega muy bajo (unos −40 LUFS): se le quita el retumbar del
# viento y de la mano (por debajo de 80 Hz), se sube con una ganancia fija hasta unos −27 LUFS (el nivel de un sonido
# de ambiente; como mucho +18 dB, para no levantar el ruido de fondo) y un limitador deja los golpes en −3 dB.
OBJETIVO=-27; TOPE=18
sonido=(-an)
if [ "$SONIDO" != "no" ] && "$FF" -hide_banner -i "$ORIG" 2>&1 | grep -q "Audio:"; then
  medido=$("$FF" -hide_banner -nostats -i "$ORIG" "${extra[@]}" -vn -af "highpass=f=80,ebur128" -f null - 2>&1 | awk '/Integrated loudness:/{f=1} f && $1=="I:"{print $2; exit}')
  ganancia=$(awk -v m="$medido" -v o="$OBJETIVO" -v t="$TOPE" 'BEGIN{g=o-m; if(g>t)g=t; if(g<0)g=0; printf "%.1f", g}')
  echo "sonido: $medido LUFS, ganancia +$ganancia dB"
  sonido=(-af "highpass=f=80,volume=${ganancia}dB,alimiter=limit=0.708:level=false:attack=5:release=80" -c:a aac -b:a 96k -ar 44100 -ac 2)
else
  echo "sin sonido"
fi

# CRF 30 y preset veryslow: el mejor peso para esta calidad en las pruebas (HEVC y AV1 pesaban más o no van en todos)
"$FF" -hide_banner -loglevel error -y -i "$ORIG" "${extra[@]}" -sn -dn -map_metadata -1 -map_chapters -1 \
  -c:v libx264 -preset veryslow -crf 30 -profile:v high -level:v 3.1 -pix_fmt yuv420p -fps_mode passthrough \
  -g 60 -keyint_min 15 -x264-params "aq-mode=3" "${sonido[@]}" -movflags +faststart "$D/video-$NOMBRE-completo.mp4"
# negative_cts_offsets: el primer fotograma empieza en el segundo 0 (sin hueco al principio en MediaSource)
"$FF" -hide_banner -loglevel error -y -i "$D/video-$NOMBRE-completo.mp4" -c copy -map_metadata -1 \
  -movflags frag_keyframe+empty_moov+default_base_moof+negative_cts_offsets "$D/video-$NOMBRE-flujo.mp4"
for f in completo flujo; do echo "video-$NOMBRE-$f.mp4: $(( $(wc -c < "$D/video-$NOMBRE-$f.mp4") / 1024 )) KB"; done

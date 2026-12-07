#!/usr/bin/env bash
# secuencia.sh <nombre> <params extra> <ancho> <recorte x0,y0,x1,y1> <edades...>
# Captura la portada con una gota de varias edades y monta un mosaico 2x2 (o 3x2) con el recorte.
cd /home/user/aquareforma-propuestas
NOMBRE=$1; EXTRA=$2; ANCHO=$3; REC=$4; shift 4
SAL=/tmp/aqf-bloc/p01/e2/$NOMBRE
mkdir -p $SAL
for e in "$@"; do
  tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&t=7.3&limpio&gota=$e&$EXTRA" $SAL/g$e --widths=$ANCHO --no-scroll --wait=500 --eval-file=tools/nube/esperar-3d.js 2>&1 | grep -E 'ISSUES' | grep -v none
done
python3 - "$SAL" "$ANCHO" "$REC" "$@" <<'PY'
import sys
from PIL import Image, ImageDraw
sal, ancho, rec = sys.argv[1], sys.argv[2], [int(v) for v in sys.argv[3].split(',')]
edades = sys.argv[4:]
ims = [Image.open(f'{sal}/g{e}/{ancho}-eval.jpg').crop(rec) for e in edades]
w, h = ims[0].size
cols = 2 if len(ims) <= 4 else 3
filas = (len(ims) + cols - 1) // cols
out = Image.new('RGB', (w * cols, h * filas))
for i, (im, e) in enumerate(zip(ims, edades)):
    d = ImageDraw.Draw(im); d.text((8, 8), e.split(',')[0] + ' s', fill=(255, 255, 0))
    out.paste(im, ((i % cols) * w, (i // cols) * h))
out.save(f'{sal}/mosaico.jpg', quality=88)
print(f'{sal}/mosaico.jpg', out.size)
PY

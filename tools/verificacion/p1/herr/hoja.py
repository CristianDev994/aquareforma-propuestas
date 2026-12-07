# Hoja de contactos: python3 hoja.py <carpeta> <prefijo-ancho> <salida> [escala]
import sys, glob
from PIL import Image
carpeta, ancho, salida = sys.argv[1:4]
esc = float(sys.argv[4]) if len(sys.argv) > 4 else 0.25
fs = sorted(glob.glob(f'{carpeta}/{ancho}-0[0-9].jpg'))
ims = [Image.open(f) for f in fs]
ims = [i.resize((int(i.width * esc), int(i.height * esc)), Image.LANCZOS) for i in ims]
col = 4 if int(ancho) > 700 else 8
filas = (len(ims) + col - 1) // col
w = max(i.width for i in ims); h = max(i.height for i in ims)
hoja = Image.new('RGB', (col * (w + 6), filas * (h + 6)), 'white')
for k, i in enumerate(ims):
    hoja.paste(i, ((k % col) * (w + 6), (k // col) * (h + 6)))
hoja.save(salida, quality=88)
print(salida, hoja.size)

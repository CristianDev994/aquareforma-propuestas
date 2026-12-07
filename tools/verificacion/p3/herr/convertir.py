# convertir.py — AVISO: ESCRIBE en 03-del-plano-a-tu-casa/img/ (pisa los seis respaldo-*). Úsalo solo para regenerar
# el respaldo a propósito, después de mirar las capturas de herr/respaldo.sh. Lee /tmp/aqf-bloc/p03/final4/resp/esc/1600-eval.jpg
# y mov/390-eval.jpg y guarda JPG y WebP a 1600 × 900, 800 × 450 y 780 × 1688, cada uno con la calidad más alta que no
# pase de su peso objetivo (el de la primera versión, f8e3999) + 5 %. Necesita Pillow. Uso: python3 -I tools/verificacion/p3/herr/convertir.py
import io, sys
from PIL import Image
R='/tmp/aqf-bloc/p03/final4/resp'
D='/home/user/aquareforma-propuestas/03-del-plano-a-tu-casa/img'
objetivo={'respaldo-1600.jpg':161131,'respaldo-1600.webp':113662,'respaldo-800.jpg':53779,'respaldo-800.webp':33760,'respaldo-movil.jpg':93012,'respaldo-movil.webp':49334}
def guarda(im, nombre):
    obj=objetivo[nombre]; mejor=None
    for q in range(95,55,-1):
        b=io.BytesIO()
        if nombre.endswith('.jpg'): im.save(b,'JPEG',quality=q,optimize=True,progressive=True,subsampling='4:2:0')
        else: im.save(b,'WEBP',quality=q,method=6)
        if b.tell()<=obj*1.05: mejor=(q,b.getvalue()); break
    q,data=mejor
    open(f'{D}/{nombre}','wb').write(data); print(nombre,'q',q,len(data),'(antes',obj,')')
esc=Image.open(f'{R}/esc/1600-eval.jpg').convert('RGB'); assert esc.size==(1600,900), esc.size
guarda(esc,'respaldo-1600.jpg'); guarda(esc,'respaldo-1600.webp')
e8=esc.resize((800,450),Image.LANCZOS); guarda(e8,'respaldo-800.jpg'); guarda(e8,'respaldo-800.webp')
mov=Image.open(f'{R}/mov/390-eval.jpg').convert('RGB'); print('movil', mov.size)
if mov.size!=(780,1688): mov=mov.resize((780,1688),Image.LANCZOS)
guarda(mov,'respaldo-movil.jpg'); guarda(mov,'respaldo-movil.webp')

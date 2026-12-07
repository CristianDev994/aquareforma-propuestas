import sys
from PIL import Image, ImageDraw
# lado.py salida x0,y0,x1,y1 escala img1:etiqueta img2:etiqueta ...
out = sys.argv[1]; x0, y0, x1, y1 = map(int, sys.argv[2].split(',')); esc = float(sys.argv[3])
ims = []
for a in sys.argv[4:]:
    p, et = a.rsplit(':', 1)
    im = Image.open(p).convert('RGB').crop((x0, y0, x1, y1))
    im = im.resize((int(im.width*esc), int(im.height*esc)), Image.LANCZOS)
    d = ImageDraw.Draw(im); d.rectangle((0, 0, 8*len(et)+10, 18), fill=(0, 0, 0)); d.text((5, 3), et, fill=(255, 255, 0))
    ims.append(im)
W = sum(i.width for i in ims) + 6*(len(ims)-1); H = max(i.height for i in ims)
c = Image.new('RGB', (W, H), (255, 0, 255)); x = 0
for i in ims: c.paste(i, (x, 0)); x += i.width + 6
c.save(out); print(out, c.size)

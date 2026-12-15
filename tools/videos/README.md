# Vídeos de obra: girar con el móvil sin que se note

Diego a veces empieza a grabar en vertical y gira el móvil a horizontal a mitad de vídeo (o al revés). El archivo guarda una sola orientación, así que una parte del vídeo sale tumbada.

La web no toca la imagen: cada vídeo lleva una **pista de giro** (`data-giros`) y el visor (`05-tu-primer-chapuzon/js/visor.js`) gira el `<video>` fotograma a fotograma según esa pista. El marco pasa de vertical a apaisado y crece para llenar la pantalla. Con «reducir movimiento», el cambio es de golpe, en múltiplos de 90°.

- **Pista:** lista de `[segundo, grados]`. Los grados son el giro CSS que endereza la imagen (positivo, en el sentido del reloj) y entre dos puntos se interpola en línea recta. Ejemplo: `[[0,90],[34.9,90],[36.3,0]]` empieza girado 90° y se endereza entre los segundos 34,9 y 36,3.
- **Archivos:** el vídeo va entero, en H.264 y con el sonido de la obra (AAC), en dos copias:
  - `-flujo.mp4`: MP4 fragmentado. Lo usan los navegadores con MediaSource, que lo reproducen mientras llega.
  - `-completo.mp4`: MP4 normal. Lo usa el iPhone, que lo descarga entero con una barra de progreso.
- **Tira de miniaturas** (`-tira.webp`): un fotograma por segundo, ya derecho, en celdas cuadradas. Es lo que enseña la barra del reproductor al pasar por encima o arrastrar.
- **Sonido:** Diego graba en obras tranquilas y el sonido llega muy bajo. `codificar.sh` le quita el retumbar (por debajo de 80 Hz), lo sube hasta unos −27 LUFS (como mucho +18 dB) y limita los golpes. **Escúchalo antes de publicar:** si no aporta (voces, viento, un pitido), codifica con `SONIDO=no` y pon `data-sonido="no"` en el botón.

## El reproductor

Está en `05-tu-primer-chapuzon/js/visor.js` y `css/visor.css`, sin librerías. El mando flota sobre el vídeo y se esconde solo mientras se reproduce.

- **Barra:** lo descargado, lo visto y el punto por el que pasa el ratón; un globo con la hora y la miniatura de ese momento; se arrastra con ratón o dedo y, con el teclado, ←/→ ±5 s, Re Pág/Av Pág ±10 s, Inicio y Fin.
- **Botones:** reproducir, pausar o «Ver otra vez»; −5 s y +5 s; silenciar y volumen; reloj; velocidad (de 0,5x a 2x); pantalla completa.
- **Teclado:** Espacio o K, J y L (∓10 s), Mayús+←/→ (∓5 s), ↑/↓ (volumen), M, `<` y `>` (velocidad) y F. ←/→ pasan a la foto o al vídeo de al lado.
- **Táctil:** un toque enseña o esconde el mando; dos toques a un lado saltan 5 s (se suman); dos en el centro acercan.
- **Si el navegador no deja empezar con sonido,** el vídeo arranca en silencio y sale el aviso «Activar el sonido».
- **En iPhone** el volumen se cambia con los botones del teléfono (la página solo puede silenciar): allí no sale la raya de volumen.
- **No guarda nada en el navegador** (la página de cookies lo promete): volumen, silencio y velocidad duran mientras la página está abierta.

## Herramientas

Necesitan Python 3 con numpy y Pillow, y ffmpeg (la ruta se pasa como primer argumento o, en `codificar.sh`, en la variable `FFMPEG`). Conviene trabajar en una carpeta aparte, fuera del repositorio: `pista.py` lee y escribe allí.

| Archivo | Para qué |
|---|---|
| `cuatro.py` | Unos fotogramas en sus cuatro giros (0, 90, 180 y 270°), para ver cuál está derecho |
| `hoja.py` | Hoja de fotogramas con su tiempo y el giro medido. Con una pista y `--enderezar`, cada fotograma va girado según ella: así se comprueba la pista |
| `medir_giro.py` | Mide cuánto gira la imagen entre fotograma y fotograma (espectro log-polar y correlación de fase). Escribe `giro-<nombre>.json` |
| `pista.py` | Convierte las notas de cada vídeo (`ANOTACION`: giro inicial y cada cambio, `(desde, hasta, destino)`) en la pista. Si en ese tramo se midió el giro del móvil, la corrección sigue su forma y la imagen queda quieta; si no, usa una curva suave. Escribe `pista-<nombre>.json` y `pistas.json` |
| `pistas.json` | Las pistas de los 4 vídeos publicados el 14 de diciembre de 2026 (escalera, verde, ladrillo y pared) |
| `codificar.sh` | Codifica el vídeo: H.264 High 3.1, CRF 30, y el sonido en AAC a 96 kb/s; el MP4 normal y el fragmentado. Con `SONIDO=no`, sin sonido |
| `miniaturas.py` | La tira de miniaturas de la barra: un fotograma por segundo, derecho según la pista, en celdas de 160 px. Dice qué `data-tira*` poner |
| `cartel.py` | El cartel (póster): un fotograma derecho, en WebP a 288 px y al doble |
| `../comprimir-fotos.py` | Para las fotos: rehace las variantes pequeñas de cada foto desde la grande |

## Añadir un vídeo nuevo

```bash
FF=/ruta/a/ffmpeg; V="WhatsApp Video ….mp4"
python tools/videos/hoja.py "$FF" "$V" hoja.jpg 1                 # un fotograma por segundo: ¿cuándo gira?
python tools/videos/cuatro.py "$FF" "$V" cuatro.jpg 5,30,50       # ¿qué giro está derecho en cada momento?
python tools/videos/medir_giro.py "$FF" "$V" giro-<nombre>.json   # giro medido entre fotogramas
# añade el vídeo a ANOTACION en pista.py: giro inicial y cada cambio (desde, hasta, destino) y luego:
python tools/videos/pista.py                                      # escribe pista-<nombre>.json y pistas.json
python tools/videos/hoja.py "$FF" "$V" comprobar.jpg 0.25 30 40 pista-<nombre>.json --enderezar   # todo derecho
FFMPEG="$FF" bash tools/videos/codificar.sh "$V" <nombre> [segundo final]
python tools/videos/cartel.py "$FF" 05-tu-primer-chapuzon/img/obras/video-<nombre>-completo.mp4 <nombre> <segundo> pista-<nombre>.json
python tools/videos/miniaturas.py "$FF" 05-tu-primer-chapuzon/img/obras/video-<nombre>-completo.mp4 <nombre> pista-<nombre>.json
```

Después, en la página, copia un botón de vídeo (`<button class="reel-marco" data-video=…>` de `index.html` u `obras.html`) y cambia:

- `data-video`, `data-flujo` y los carteles del `<img>`.
- `data-duracion` en segundos, y `data-ancho` y `data-alto` del vídeo (los da `ffmpeg -i`).
- `data-giros`, con la pista.
- `data-tira` y `data-tira-n` (cuántas miniaturas hay): los dice `miniaturas.py`.
- `data-pie` y la etiqueta: la duración se escribe en minutos y segundos enteros, hacia abajo, como el reloj del visor.
- `data-codec` se queda igual (`avc1.64001F, mp4a.40.2`: H.264 High 3.1 y AAC) mientras se use `codificar.sh`. Un vídeo sin sonido lleva solo `avc1.64001F` y, además, `data-sonido="no"`: el reproductor esconde el volumen y lo dice en el pie.

Los MP4 se guardan una semana en la caché del navegador (`max-age=604800`): si cambia un vídeo, cámbiale el nombre.

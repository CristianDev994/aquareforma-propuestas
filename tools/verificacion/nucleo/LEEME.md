# Verificación del núcleo 3D común (`assets/3d/nucleo3d.js`)

El núcleo (especificador `aqf3d` del mapa de `assets/3d/importmap.js`) lo usan las propuestas 1, 3 y 5:
niveles de calidad y gobernador, reloj, curvas y `Linea`, cielo HDRI y PMREM, posproceso, `glsl()` y
`senalarListo`. **Tocarlo afecta a las tres.** Pasa estas pruebas antes y después de cambiarlo, y que lo toque un
solo agente (`docs/relevo-3d.md` §4 a, punto 1).

| Archivo | Qué es |
|---|---|
| `index.html` y `banco.js` | Banco de pruebas en el navegador: cielo HDRI con el sol medido, sombras, esferas y cajas con materiales PBR del registro, posproceso del núcleo y tres pruebas aparte (color, GLSL y relieve). Es la copia del que hizo la base en `_prueba/nucleo/` (no se sube: `_prueba/` está en `.gitignore`), con la ruta del mapa ajustada |
| `unidad.mjs` | 10 pruebas en Node de las partes puras: curvas (2), tramo y mezcla, `amortiguar`, `MuelleCritico`, `Linea`, `Reloj`, `Gobernador`, `glsl()` y `param()` |
| `depura.mjs` | Traza del `Gobernador` en Node: cuándo recorta un escalón y cuándo vuelve a subirlo |
| `contexto.mjs` | Pérdida y restauración del contexto WebGL en cualquier página que use el núcleo (Playwright) |

Todo se lanza desde la raíz del repositorio, con el servidor del 8000 levantado (`python3 -m http.server 8000`
en la raíz). En la nube, cualquier Chrome va con el cerrojo común:
`flock -w 3600 /tmp/aqf-chrome.lock timeout 900 …` (`docs/relevo-3d.md` §5).

## Pruebas en Node (`unidad.mjs` y `depura.mjs`)

No necesitan navegador. Hace falta una carpeta fuera del repositorio con las mismas versiones que `vendor/`:

```bash
mkdir -p /tmp/aqf-bloc/npm && (cd /tmp/aqf-bloc/npm && npm i three@0.187.0 postprocessing@6.39.6 n8ao@2.1.1)
AQF_NPM=/tmp/aqf-bloc/npm node tools/verificacion/nucleo/unidad.mjs    # 10 líneas con ✓ y «10 pruebas superadas»
AQF_NPM=/tmp/aqf-bloc/npm node tools/verificacion/nucleo/depura.mjs    # traza: «cambio a … recortes 1», «cambio b … recortes 2»…
```

- El script copia `assets/3d/nucleo3d.js` a `$AQF_NPM/nucleo3d.copia.mjs` (para que sus `import … from 'three'`
  se resuelvan allí) y escribe `three-puente.mjs`, para que el núcleo y las pruebas compartan la misma instancia
  de three. Si falta three, sale con código 2 y el comando de instalación.
- El 7 de diciembre, con el núcleo de `4eb8d70`, pasaban las 10.
- Si cambias una API del núcleo, cambia la prueba en el mismo commit y explícalo en el mensaje.

## Banco de pruebas (navegador)

`http://127.0.0.1:8000/tools/verificacion/nucleo/?calidad=alta&debug`. Avisa de «listo» por
`AQF3D.listoPromesa` (nombre `banco`), así que se captura como cualquier página del núcleo:

```bash
flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/qa-shot.mjs "http://127.0.0.1:8000/tools/verificacion/nucleo/?calidad=alta&debug" /tmp/aqf-bloc/nucleo/banco --widths=1440 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js
```

Qué mirar: el círculo magenta (sol medido del HDRI) tiene que caer sobre el sol del fondo, y el cian
(`assets/3d/hdri/soles.json`) cerca; las sombras de las piezas y del poste van hacia la cámara, al lado
contrario del sol; con `?debug`, el texto de arriba a la izquierda dice nivel, cielo, sol medido y la cadena de
posproceso. Consola sin errores. Comprobado en esta carpeta el 7 de diciembre: nivel 3, sol medido a 48,0° de
elevación y 34,3° de azimut (47,9° y 34,3° en `soles.json`), los dos círculos sobre el sol e `ISSUES: none`.

| Parámetro | Qué hace |
|---|---|
| `calidad=alta` | Nivel 3 (sin él, SwiftShader da el 1) |
| `cielo=kloofendal\|kloppenheim\|dusk\|noon\|<id>` | Cielo del registro (`assets/3d/recursos.json`) |
| `tm=agx\|neutral\|aces\|lineal` | Mapeo de tonos (`lineal` con `prueba=color`) |
| `rot=<grados>` | Gira el cielo |
| `ao=0`, `bloom=0`, `smaa=0` | Apaga ese efecto; `aomodo=1` muestra solo la oclusión ambiental (N8AO) |
| `fondo=2k\|4k\|0` | Fondo JPG del cielo (solo `kloofendal`, `kloppenheim` y `dusk` lo traen) |
| `prueba=color` | Ocho texturas de color sin luz y un gris `#808080` de control: el color tiene que salir igual que el del archivo |
| `prueba=glsl` | Mosaico de 16 fragmentos GLSL del núcleo (ruidos, celular, triplanar, GGX, Beer) y suma de control del ruido azul leído en la GPU, que tiene que coincidir con `tools/ruido_azul.py` |
| `prueba=relieve` | Mapas de normales con luz rasante desde arriba a la izquierda: lo que sobresale tiene claros los bordes de arriba y de la izquierda |
| `mats=a,b,c` | Materiales de `prueba=relieve` (por defecto `gresite-mosaico,caliza-pavimento,ladrillo-ceramico,madera-tecnica`) |
| `soldifuso=<n>` | Intensidad del sol en los cielos de sol velado (3 por defecto) |
| `vista=cerca` | Cámara cerca, para texturas, relieve y AO (el sol queda detrás) |
| `desvio=<grados>` | Giro de la cámara respecto a la dirección del sol (12 por defecto) |
| `exp=<n>` | Exposición del posproceso |
| `alternar` | Apaga y enciende bloom, AO, SMAA, tono y exposición en caliente, como hará el gobernador |
| `liberar` | Libera todo al final: `renderer.info.memory` tiene que bajar y no debe haber errores |
| `anim` | Bucle continuo (por defecto pinta unos pocos fotogramas y para) |
| `marca=0` | Sin los círculos del sol |
| `debug` | Datos en pantalla y en la consola (`[banco] …`) |

## Pérdida del contexto WebGL (`contexto.mjs`)

Pierde el contexto del lienzo 3D con `WEBGL_lose_context`, lo restaura y compara la luminancia media del lienzo
antes y unos segundos después; cuenta además las llamadas de dibujo y de `requestAnimationFrame`. No depende de
ningún objeto propio de la página (el caso `contexto` de `tools/verificacion/p1/pw/extra.mjs`, sí: solo vale
para la 1).

```bash
U=http://127.0.0.1:8000
L="flock -w 3600 /tmp/aqf-chrome.lock timeout 900"
$L node tools/verificacion/nucleo/contexto.mjs "$U/01-bajo-el-agua/?calidad=alta&t=7.3&limpio" "#agua-lienzo-3d" > p1.json
$L node tools/verificacion/nucleo/contexto.mjs "$U/03-del-plano-a-tu-casa/?calidad=alta&t=8&modo=terminado&limpio" "#maqueta" > p3.json
$L node tools/verificacion/nucleo/contexto.mjs "$U/05-tu-primer-chapuzon/?calidad=alta&limpio" "[data-escenario] canvas.escenario-lienzo" > p5.json
ETIQUETA=05-reloj-fijo $L node tools/verificacion/nucleo/contexto.mjs "$U/05-tu-primer-chapuzon/?calidad=alta&t=5&limpio" "[data-escenario] canvas.escenario-lienzo" > p5-fijo.json
```

- Argumentos: `<url> [selector] [ancho]`. Sin selector, coge el lienzo visible más grande con contexto WebGL;
  ancho 1440 por defecto (menos de 768 es móvil con táctil y 844 de alto).
- Variables: `SAL` (carpeta de las capturas; por defecto `/tmp/aqf-bloc/nucleo/contexto`), `ETIQUETA` (prefijo
  de las capturas; por defecto, la carpeta de la página) y `AQF_PLAYWRIGHT` (por defecto `/opt/node-tools`).
- Deja tres capturas por página: `<etiqueta>-<ancho>-1-antes.jpg`, `-2-perdido.jpg` y `-3-despues.jpg`.
- **Cómo leerlo:** `cambioLuma` cerca de 0 (la diferencia relativa entre `antes.luma` y `despues.luma`);
  `restaurar.dibujos` mayor que 0 (volvió a pintar); `errores`, `excepciones` y `avisos` vacíos (los avisos de
  WebGL, como `INVALID_OPERATION`, salen en `avisos`); y las capturas 1 y 3 iguales a ojo.
- Con el reloj fijo (`?t=`) la 3 y la 5 solo pintan cuando algo cambia: antes de perder el contexto
  `antes.dibujos` sale 0 y es normal.

**Resultado del 7 de diciembre** (SwiftShader, 1440, `?calidad=alta`; núcleo de `4eb8d70`):

| Página | Luma antes → después | Vuelve a pintar | Qué se ve |
|---|---|---|---|
| P1, `t=7.3` | 103,3 → 81,8 (−20,8 %) | Sí, a los 5 s | La parte de arriba de la portada queda casi negra (hallazgo 2 de `estado-p1.md`), con 4 avisos «WebGL: INVALID_OPERATION: delete: object does not belong to this context». Mientras falta el contexto, la página pasa a `sin-webgl` y se ve el respaldo |
| P3, `t=8&modo=terminado` | 143,5 → 143,5 (0 %) | Sí, a los 11,5-12,2 s | Igual que antes: la 3 rehace su PMREM (`js/maqueta.js:1727-1741`). Mientras falta, el respaldo. Deja unos 40 avisos `INVALID_OPERATION` (al liberar objetos del contexto perdido), que no cambian la imagen |
| P5, tiempo real | 131,9 → 115,1 (−12,7 %) | Sí, a los 9,6-10,9 s | El mar pierde el reflejo del cielo (verde azulado liso), el pretil del fondo de la terraza sale negro y el vaso, más oscuro. Sin avisos |
| P5, `t=5` (reloj fijo) | 131,3 → 196,2 (+49 %) | No, en 60 s | El lienzo se queda vacío y se ve el degradado CSS de detrás. Sin avisos |

Sin errores de consola ni excepciones en ninguna. Se pasó dos veces (la segunda ya recogía los avisos), con las
mismas cifras. Lo que falla es del núcleo (`nucleo3d.js:338`: el PMREM del cielo se genera una vez y se pierde
con el contexto) y de la 5, que no atiende el evento: arreglo pendiente en `docs/relevo-3d.md` §4 a, punto 1.

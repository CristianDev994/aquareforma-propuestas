# Antes y después de la mejora 3D

Composiciones para el PR de `mejora-3d` a `main`. En cada una, arriba (o a la izquierda) va **«Antes · v1 entregada»**, la versión que se envió a Diego (etiqueta `v1-entregada`), y debajo (o a la derecha), **«Después · mejora 3D»**, la rama `mejora-3d` tras la ronda 5 de la propuesta 5 (10 de diciembre de 2026). Las escenas 3D son recreaciones ilustrativas, no obras de Aquareforma.

> **Solo hay composiciones de la propuesta 5.** La 1 y la 3 no tienen: el 9 de diciembre de 2026, por decisión del usuario, se publicaron en `main` tal como estaban, «incluidos los fallos» (`3ff4b8e`), y su parte de la entrega (antes y después, capturas y textos del índice, peso) se quedó sin hacer. La 2 y la 4 no han cambiado desde la v1.

## Cómo se reproducen

- **Servidores:** `http://127.0.0.1:8000/` sirve la rama y `http://127.0.0.1:8001/`, una copia de `v1-entregada` (`docs/relevo-3d.md` §1). La v1 carga three.js de jsDelivr: sin red, su 3D no sale y esa captura no vale.
- **Capturas:** `tools/nube/captura.sh <URL> <carpeta> …`, que admite los argumentos de `tools/qa-shot.mjs` y espera su turno de Chrome. Todas se hicieron en un PC con GPU (`--gpu`). La versión de ahora se congela con `?t=5` y los parámetros de «Cómo capturar cada estado» de `docs/analisis-3d/progreso-05.md`, con `?calidad=alta` a 1440 y `?calidad=media` a 390, y se espera al 3D con `--eval-file=tools/nube/esperar-3d.js`. La v1 no tiene niveles ni parámetros de estado: su portada se captura sin `--eval-file` y con `--wait=8000`, para que acabe la entrada, y los demás momentos se alcanzan con `tools/relevo/clic-v1.js` (`?clic=` pulsa botones y `?ir=` baja a un elemento).
- **Imagen que se usa:** `<ancho>-00.jpg` de la carpeta de salida sin `--eval-file` y `<ancho>-eval.jpg` con él.
- **Composición:** `tools/relevo/componer.py vertical ANTES DESPUES SALIDA --titulo "…"` para escritorio (una encima de otra), `lado` para el móvil (una al lado de otra) y `tira` para los fotogramas de una animación (ayuda con `--help`; necesita Pillow).
- **Fechas:** las seis capturas de «antes» de la portada (1440 y 390), «A ras de agua», la obra, la desbordante y la noche son del 8 de diciembre de 2026; las del chapuzón se rehicieron el 10 para que coincida el instante. Todas las de «después» son del 10 de diciembre.

## Propuesta 5 · Tu primer chapuzón

| Archivo | Momento | Ancho | Peso |
|---|---|---|---|
| [`p5-portada-1440.jpg`](p5-portada-1440.jpg) | Portada | 1440 | 282,7 KB |
| [`p5-portada-390.jpg`](p5-portada-390.jpg) | Portada | 390 | 159,6 KB |
| [`p5-agua-1440.jpg`](p5-agua-1440.jpg) | Configurador, vista «A ras de agua» | 1440 | 296,1 KB |
| [`p5-obra-1440.jpg`](p5-obra-1440.jpg) | La obra, paso 3: ferralla | 1440 | 298,2 KB |
| [`p5-desbordante-1440.jpg`](p5-desbordante-1440.jpg) | Desbordante, vista «Desde el mar» | 1440 | 300,0 KB |
| [`p5-noche-1440.jpg`](p5-noche-1440.jpg) | De noche, con las luces LED | 1440 | 289,7 KB |
| [`p5-chapuzon-1440.jpg`](p5-chapuzon-1440.jpg) | Paso 8: el chapuzón del flotador | 1440 | 263,1 KB |
| [`p5-chapuzon-390.jpg`](p5-chapuzon-390.jpg) | Paso 8: el chapuzón del flotador | 390 | 137,0 KB |
| [`p5-animacion.jpg`](p5-animacion.jpg) | El chapuzón, instante a instante (solo después) | 1440 | 155,0 KB |

En total, unos 2,1 MB.

### Portada · escritorio 1440 px

![Propuesta 5 · Portada · escritorio 1440 px](p5-portada-1440.jpg)

Antes se veía una piscina pequeña y lejana sobre un césped liso. Ahora la portada mira la piscina a la altura de los ojos: el agua deja ver el fondo con los dibujos que hace la luz del sol, con el flotador, la sombrilla, las tumbonas, las palmeras y el muro, y el mar y la sierra detrás del titular.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio`, con `--widths=1440 --no-scroll --wait=8000 --gpu` y sin `--eval-file` (`1440-00.jpg`).
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`.

### Portada · móvil 390 px

![Propuesta 5 · Portada · móvil 390 px](p5-portada-390.jpg)

En el móvil, la piscina ya no es una franja lejana al pie de la pantalla: se ve de cerca y ocupa la mitad de abajo, con el agua transparente y el flotador. El texto de arriba lleva un velo claro para que se siga leyendo bien.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio`, con `--widths=390 --no-scroll --wait=8000 --gpu` y sin `--eval-file` (`390-00.jpg`).
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=media&t=5`, con `--widths=390 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`.

### Configurador, vista «A ras de agua» · escritorio 1440 px

![Propuesta 5 · Configurador, vista «A ras de agua» · escritorio 1440 px](p5-agua-1440.jpg)

Es la misma vista con el mismo diseño y el mismo precio orientativo. Antes el agua era un cristal azul liso sobre el gresite. Ahora tiene superficie: se mueve, refleja la palmera y el cielo, deja ver el fondo algo deformado y la luz del sol dibuja reflejos sobre las teselas.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio&clic=data-vista=agua&ir=disena`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/relevo/clic-v1.js --gpu`.
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5&vista=agua`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`.

### La obra, paso 3: ferralla · escritorio 1440 px

![Propuesta 5 · La obra, paso 3: ferralla · escritorio 1440 px](p5-obra-1440.jpg)

Es la misma tarjeta del paso 3. Antes, la ferralla eran unas rayas rojas sobre un rectángulo de tierra lisa. Ahora se ve el hoyo excavado con su talud y la doble parrilla de acero montada en el fondo y las paredes, con la carretilla, el cono y el pico de la obra alrededor.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio&ir=data-fase=2:-100`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/relevo/clic-v1.js --gpu`.
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5&fase=2.7`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`. Comparada con las fases 2.2, 2.4, 2.5, 2.8 y 2.9, la 2.7 es la que enseña la parrilla entera.

### Desbordante, vista «Desde el mar» · escritorio 1440 px

![Propuesta 5 · Desbordante, vista «Desde el mar» · escritorio 1440 px](p5-desbordante-1440.jpg)

Con la desbordante elegida y el mismo precio. La v1 la enseñaba de lejos, con una cortina de rayas blancas cayendo al canal. Ahora la cámara se coloca de lado junto al borde: se ve el agua que rebosa y cae en lámina hasta el canal, el muro con sus mechinales y la ladera de monte seco que baja hacia el mar.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio&clic=input[name=tipo][value=desbordante]&ir=disena`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/relevo/clic-v1.js --gpu`. La v1 pasa sola a «Desde el mar».
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5&vista=mar&tipo=desbordante`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`.

### De noche, con las luces LED · escritorio 1440 px

![Propuesta 5 · De noche, con las luces LED · escritorio 1440 px](p5-noche-1440.jpg)

Es el mismo diseño con el extra de luces LED y el mismo precio. Antes todo el vaso brillaba con un turquesa uniforme. Ahora la luz sale de cada foco y se va apagando con la distancia, el agua proyecta reflejos sobre el muro del lado del mar y los faroles dejan su charco de luz en el pavimento.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio&clic=input[name=extra][value=led]&ir=disena&espera=12000`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/relevo/clic-v1.js --gpu`. En la v1 la noche llega al marcar el extra de luces LED.
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5&vista=jardin&noche&extras=led`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`.

### Paso 8: tu primer chapuzón, justo tras caer el flotador · escritorio 1440 px

![Propuesta 5 · Paso 8: tu primer chapuzón, justo tras caer el flotador · escritorio 1440 px](p5-chapuzon-1440.jpg)

Las dos imágenes recogen el mismo instante, dos décimas de segundo después de que caiga el flotador. En la v1 se veía de lejos, con unos anillos en el agua. Ahora la cámara baja a ras de agua y se ve la salpicadura: la corona de agua, las gotas en el aire y el flotador entrando en el agua, con la sierra al fondo.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio&tras=150`, con `--widths=1440 --no-scroll --wait=3000 --gpu` y `--eval-file` con el guion `v1-chapuzon.js` de abajo; imagen `1440-eval.jpg`, con la página en y = 8906. En la v1 el flotador solo cae al pasar de la tarjeta 7 a la 8 bajando: el guion baja a la tarjeta 7 (`[data-fase="6"]`, −100 px), espera 2,5 s, baja a la 8 (`[data-fase="7"]`, −100 px), espera al evento `aqf:chapuzon` (el impacto, a unos 1025 ms) y 150 ms más. La receta de la tabla de `docs/relevo/estado-entrega.md` (`?limpio&ir=data-fase=7:-100` con `clic-v1.js`) baja a la misma altura, pero lo captaba 8 s después, con el flotador ya quieto.
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5&fase=7.6&chapuzon=0.18`, con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`. 0,18 s es el instante que usaron las rondas 4 y 5 del diario; la fase 7.6 y no la 7.9, porque en la 7.9 entra por abajo la caja «¿Y si esta es la tuya?».

El guion no está en `tools/`; es este (guárdalo como `v1-chapuzon.js` y pásalo con `--eval-file`):

```js
// v1-chapuzon.js — para qa-shot.mjs --eval-file: en la v1 (sin parámetros de estado) el flotador solo cae al pasar
// de la tarjeta 7 a la 8 bajando; se baja a la 7, luego a la 8 y se espera al impacto (evento aqf:chapuzon) + ?tras= ms.
const q = new URLSearchParams(location.search);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
await document.fonts.ready;
const ir = (sel, desp) => { const el = document.querySelector(sel); scrollTo(0, el.getBoundingClientRect().top + scrollY + desp); return !!el; };
ir('[data-fase="6"]', -100);
await espera(2500);
const t0 = performance.now();
const impacto = new Promise((r) => { document.addEventListener('aqf:chapuzon', () => r(Math.round(performance.now() - t0)), { once: true }); setTimeout(() => r(-1), 5000); });
ir('[data-fase="7"]', -100);
const ms = await impacto;
await espera(+(q.get('tras') || 180));
return { impacto: ms, tras: +(q.get('tras') || 180), y: Math.round(scrollY) };
```

### Paso 8: el chapuzón, justo tras caer el flotador · móvil 390 px

![Propuesta 5 · Paso 8: el chapuzón, justo tras caer el flotador · móvil 390 px](p5-chapuzon-390.jpg)

El mismo instante en el móvil, con la tarjeta del paso 8 abajo. Arriba, donde antes se veía la piscina de lejos con unos anillos en el agua, ahora aparece el chapuzón a ras de agua, con las gotas saltando y la sierra al fondo.

- **Antes:** `http://127.0.0.1:8001/05-tu-primer-chapuzon/?limpio&tras=150`, como la de 1440 pero con `--widths=390`; impacto a unos 1045 ms; imagen `390-eval.jpg`, con la página en y = 9049, la misma posición que la receta de la tabla.
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=media&t=5&fase=7.6&chapuzon=0.18`, con `--widths=390 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`.

### El chapuzón del flotador, instante a instante (solo después; detalle de la escena, escritorio)

![Propuesta 5 · El chapuzón del flotador, instante a instante](p5-animacion.jpg)

Cinco momentos del chapuzón del paso 8, entre 0,12 y 0,9 segundos después de caer el flotador: la corona de agua se abre y se rompe en gotas, el flotador sale a flote y el agua se calma con sus ondas. Es un recorte de la escena a 1440 px, sin la tarjeta de texto. No tiene par en la v1.

- **Antes:** no hay (tira sin par).
- **Después:** `http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5&fase=7.6&chapuzon=<s>` con s = 0.12, 0.18, 0.25, 0.45 y 0.9 (los tiempos del diario: 0.12, 0.25, 0.45 y 0.9 de la etapa 3 y 0.18 de las rondas 4 y 5), con `--widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu`. Cada fotograma se recorta con Pillow a la zona del chapuzón (x 560-1440, y 250-800: 880 × 550 px) y la tira se monta con `componer.py tira` y los rótulos «0,12 s», «0,18 s», «0,25 s», «0,45 s» y «0,9 s».

## Lo que aún no convence, visto al componer

Para el PR y para la próxima ronda (también en «Pendiente» de `docs/relevo/estado-p5.md`):

- **El chapuzón, entre 0,12 y 0,18 s:** la corona se ve como un cuenco de vidrio transparente, con poco blanco de espuma en el borde. A 390 es una banda vidriosa ancha que tapa casi todo el flotador (`p5-chapuzon-390.jpg` y los dos primeros fotogramas de `p5-animacion.jpg`).
- **«Desde el mar» con desbordante:** las matas de la ladera parecen manchas oscuras con hojas sueltas recortadas alrededor, y alguna hoja parece flotar junto al muro, abajo a la derecha; los pinos de la costa, a la izquierda, son troncos negros con copas planas.
- **Portada en el móvil:** el tronco de una palmera cae justo detrás del titular y la tela de la sombrilla asoma cortada detrás del botón «Reforma tu casa». El texto se lee gracias al velo, pero la composición queda recargada.
- **Noche con LED (vista «Jardín»):** el vaso queda en penumbra salvo dos focos muy brillantes en la pared del fondo. Es más natural que el neón de la v1, pero en pequeño luce menos.
- **Obra, paso 3 (fase 2.7):** el plano es casi todo tierra en sombra y el fondo del hoyo queda muy oscuro; la carretilla y el cono salen cortados por el borde de abajo.
- **«A ras de agua»:** la tela de la sombrilla queda cortada por la cabecera y se intuye a través de su fondo translúcido.
- **Paso 8 al final de la historia (fase 7.9):** la caja «¿Y si esta es la tuya?» entra por abajo y tapa la parte de abajo a la izquierda del plano a ras de agua; por eso los pares y la tira se han hecho en la 7.6.

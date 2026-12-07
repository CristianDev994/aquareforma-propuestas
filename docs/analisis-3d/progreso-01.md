# Diario · Propuesta 1 · «Bajo el agua»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`). Lo escriben y lo leen los agentes que trabajan en
`01-bajo-el-agua/`. Antes de tocar nada: este diario, `docs/traspaso-3d.md` (§4, §5, §6 · Propuesta 1, §8),
`docs/analisis-3d/01-bajo-el-agua.md` y `docs/conceptos/01-bajo-el-agua.md`.

## Estado y siguiente paso

- **Etapa 1 de 4 (base, piscina trazada y óptica): terminada.** El motor nuevo `js/agua3d.js` (three 0.187 +
  núcleo `aqf3d`) toma el relevo del nivel 1 en los equipos de nivel ≥ 2 y pinta una piscina trazada por
  píxel con perspectiva real, paredes, fondo en pendiente, gresite de vidrio, cáusticas analíticas, sombra
  de los bordes, cielo HDR y destellos del sol. El nivel 1 (`js/agua.js`) ya no lleva código no comercial.
- **Siguiente paso (etapa 2, materiales y agua):** superficie viva (simulación de altura en GPU con estela
  del puntero y chapoteo del scroll) que alimente también las cáusticas; logo por SDF desde los `path` del
  SVG (hoy es el puerto del logo en teselas del nivel 1 y la refracción lo deforma); orillas con quiebro de
  refracción, menisco y espuma. Ver «Pendiente».

## Hecho por etapa

### Etapa 1 · Base, piscina trazada y óptica

- **Licencias del nivel 1 (`js/agua.js`).** Fuera la cáustica derivada de Shadertoy («Tileable Water
  Caustic», CC BY-NC-SA) y el hash `fract(p*vec2(..)); p += dot(p, p+..)`. En su lugar, código propio:
  - Azar: tabla de 256 × 256 × 4 bytes calculada en JS con el hash entero lowbias32 (dominio público) y
    leída como textura (WebGL1 no tiene enteros). También da el tramado (`uRuido` cambia cada fotograma).
  - Cáusticas por óptica: suma de 10 senos finos (λ de 60 a 270 px, amplitud ∝ λ^1,6, fases calculadas en
    la CPU con el tiempo y el scroll, así el shader solo ve coordenadas pequeñas) + las ondas de los toques
    con su hessiana analítica. Intensidad = 1/|det(I − D'·H)| evaluada en el punto de la superficie que
    alumbra cada punto del fondo (una iteración de punto fijo x = p + D'·∇h). Mezcla de una versión nítida
    y otra difuminada (halo). Dispersión RGB en escritorio. Se comparó con la proyección «hacia delante»
    (malla de rayos) en un prototipo numpy: la red de filamentos coincide.
  - `?t=7.3` / `?congelar` congelan también el nivel 1 (y main.js congela las orillas); `Agua.gota()` acepta
    un cuarto parámetro `t0` para capturar ondas a una edad fija. `?nivel=0` enseña la alternativa sin WebGL.
  - Ganchos para el motor nuevo: `Agua._nivel1` (lienzo, `estado()` con gotas y logo, `soltar()` que pierde
    el contexto sin dar error), `Agua.mundo(secciones, extra)` (no hace nada en el nivel 1) y
    `Agua.pedirMedida()` en main.js.
- **Motor `js/agua3d.js` (carga, relevo y respaldo).** Script clásico `defer` (index.html carga antes
  `../assets/3d/importmap.js` en el `<head>`). Tras `load` + `requestIdleCallback` (1,2 s como mucho):
  - Precomprobación sin importar nada: nivel 1 vivo, no file://, nivel pedido ≥ 2, sin Save-Data ni
    `prefers-reduced-data`, WebGL2 y renderizador no software (salvo nivel forzado). Si no, se queda el nivel 1.
  - `import('aqf3d')` → `detectarCalidad()`; con nivel < 2 se queda el nivel 1; si no, `import('three')`.
  - Segundo lienzo `#agua-lienzo-3d` en `.agua`, `compileAsync` del material, cielo con `cargarCielo`
    (HDR de 1k en escritorio y 512 en móvil) y `crearPosproceso` del núcleo.
  - Relevo: sustituye los métodos del MISMO `window.Agua` (`frame, gota, ondaEn, logo, mundo, redimensionar,
    reiniciarMedida, captura`), funde en 1,1 s (al instante con `?t=` o movimiento reducido), oculta el lienzo
    viejo y llama a `nivel1.soltar()`. Luego `senalarListo('p1', {nivel, dpr, tono, cielo, motivos})`.
  - Cualquier fallo (red, sombreador, contexto) antes o durante el relevo deja el nivel 1 tal cual, sin
    errores en consola (solo `console.warn` con `?debug`) y con `senalarListo` del nivel 1. Pérdida de
    contexto: se pausa y se recupera.
- **Piscina trazada por píxel** (un pase a pantalla completa, un triángulo):
  - Cámara vertical que nunca se inclina: ojo en (ancho/2, alto/2, H) sobre la ventana; cada píxel lanza un
    rayo analítico al plano del agua z = 0, que coincide con la página a 1 px CSS (las orillas del DOM cuadran
    a cualquier altura de scroll: comprobado a tres alturas con zoom). El paralaje sale de la geometría: el
    fondo se mueve más despacio que la página, las paredes asoman y las teselas menguan donde es más hondo.
  - Vasos: los tramos de agua entre orillas (`Agua.mundo` desde `medir()` de main.js). La pared de arriba de
    la portada es la albardilla de la cabecera; las demás, 9 px por debajo del borde ondulado del DOM. Fondo
    plano en pendiente por vaso, con la profundidad de `data-prof` (0 → 1,0 m; máximo → 3,0 m).
  - Snell con n = 1,333, choque analítico con el fondo y las dos paredes, cenefa oscura en las 6 primeras
    filas de la pared y AO en las esquinas.
  - Superficie: 3 olas de fondo (λ 1,7 / 0,95 / 0,58 m) + 10 ondas finas (λ 5,4-24 cm) con las fases en la
    CPU + las gotas del nivel 1 (mismo modelo, escalado a metros). El scroll rápido agita el oleaje.
- **Óptica.** Absorción por canal σ = (0,42; 0,13; 0,115) m⁻¹ en el camino de la luz y en el de la vista,
  luz dispersada hacia Abismo #05304A, Fresnel de Schlick (F0 0,02) con el cielo HDR (PMREM), sol con el
  color y la intensidad medidos en el HDR (`soles.json`) y dirección propia, cáusticas por el jacobiano
  analítico (hessiana de las ondas + matriz de enfoque anisótropa para el sol oblicuo, dispersión ±4,5 % por
  canal en nivel 3, más suaves con la profundidad), sombra de las paredes con borde ondulado, destellos del sol
  en puntos redondos que centellean.
- **Gresite de vidrio** procedural: teselas de 2,5 cm, junta de 2,2 mm hundida con AO, bisel, inclinación y
  rugosidad por tesela (GGX), tres azules + alguna clara, logo en teselas en el fondo de la portada.
- **Tono y color:** Neutral (Khronos PBR Neutral) frente a AgX con capturas; exposición en el shader, bloom
  del núcleo (umbral 1,15), espacio de color de three.
- **Respaldo y movimiento:** movimiento reducido = fotograma fijo con el ojo centrado en cada vaso (sin
  paralaje); sin WebGL = la imagen de siempre; file:// = nivel 1 sin intentar el 3D; `?t=` congela.
- **QA de cierre** (SwiftShader, sin GPU): consola limpia y sin peticiones fallidas en todos los estados
  (portada 1440 y 390, piscinas, método, contacto, movimiento reducido 1440 y 390, `?nivel=1`, `?nivel=0` y
  file://). Contraste del texto blanco con la mediana de luminancia del fondo: portada 8,3:1 (v1 9,9:1),
  piscinas 7,2:1, método 8,4:1, movimiento reducido 9,2:1.

## Decisiones

- **Escala del mundo:** S = clamp(0,75 × ancho, 700, 1100) px por metro en el plano del agua; ojo a H = 2,2 m
  (2,2 × S px). Así una tesela mide unos 17 px en móvil y 27 px en escritorio, y la portada de escritorio es
  un trozo de piscina de 1,3 m de ancho. La intro «ahonda» la piscina con un dolly: H × (1 + 1,2 (1 − luz)²).
- **Profundidades** 1,0-3,0 m (no 0-3): lo menos hondo de una piscina ronda el metro y, con 0 m en la portada,
  no habría perspectiva ni paredes. Fondo en pendiente por vaso, no escalones: la profundidad cambia de forma
  continua como en el profundímetro.
- **Sol a 70° de altura, desde arriba y algo a la derecha** (dirección de la luz (0,34; −0,94) en pantalla).
  El destello especular cae arriba a la derecha, sobre el logo y lejos del texto alineado a la izquierda. Con el
  sol abajo a la derecha salían manchas blancas grandes en esa esquina, y desde arriba a la izquierda los
  destellos caían sobre el texto. La sombra de la albardilla de la cabecera cae en el fondo junto a la pared:
  da escala sin tapar nada.
- **Ondas finas al 42 % en la vista** (`?vista=`) y al 100 % en las cáusticas: con todas en la vista el fondo
  se revolvía demasiado (logo ilegible y ruido detrás del texto).
- **Legibilidad por profundidad:** `uGrado` (luz que llega al fondo, baja hasta un 68 % al bajar) y
  `uContraste` (contraste de las cáusticas, de 0,9 a 0,45) salen del `prof` de main.js. La portada queda clara
  como en la v1 y las secciones hondas mantienen el texto blanco por encima de 7:1 en la mediana.
- **Neutral y no AgX:** AgX lavaba los azules de la marca (turquesa grisáceo); Neutral conserva el turquesa y
  el Abismo. Exposición 1,25 dentro del shader para que el umbral del bloom (1,15) esté en unidades expuestas.
- **Destellos:** cada celda de 5 px de agua es una faceta con su inclinación, que gira con el tiempo; el
  destello es una gaussiana de 0,8 px en un sitio al azar de la celda. Con celdas cuadradas parecían píxeles rotos.
- **Cáusticas analíticas por píxel, no malla proyectada a un RT** (por ahora): filamentos nítidos a cualquier
  resolución y sin pases extra, y el mismo modelo que el nivel 1. Cuando llegue la simulación de altura en
  GPU (etapa 2) habrá que leer gradiente y hessiana de la textura (5-9 lecturas) o pasar a la malla de Evan
  Wallace en un RT de 512²/1024²; decidir midiendo.
- **Sin SMAA ni MSAA:** no hay aristas de geometría (un triángulo a pantalla completa); las juntas llevan su
  propio antialias con `fwidth` y se apagan a lo lejos. SMAA solo emborronaba las cáusticas.
- **PMREM de three r187:** ya es un cubo con mipmaps (no existe el fragmento `cube_uv`): `samplerCube` +
  `textureLod(env, dir, LODS · r (2 − r))` con `LODS = mipmaps − 1`.
- **Tiempo continuo para las fases:** `Agua.ahora()` da la vuelta cada hora (nivel 1); el motor acumula el
  desfase para que las ondas no salten (las orillas siguen usando el tiempo de main.js, que manda en el DOM).
- **Sin GSAP ni librerías nuevas;** el gobernador recorta bloom → 85 % → 70 % → 55 % de resolución.

## Cómo capturar cada estado

Servidor en la raíz (`python3 -m http.server 8000`). Todas las URL con `&limpio` para quitar el selector.

| Estado | URL / opciones |
|---|---|
| Portada, nivel 3 | `/01-bajo-el-agua/?calidad=alta&t=7.3&limpio` + `--eval-file=tools/nube/esperar-3d.js` |
| Una sección | lo mismo + `&ir=piscinas:-150` (o `metodo:-300`, `contacto:-200`) con el script `ir.js` de abajo y `--wait=3000` (con menos, las transiciones CSS del profundímetro salen a medias con SwiftShader) |
| Movimiento reducido | `--reduced-motion` (fotograma fijo con el ojo en el centro de cada vaso) |
| Nivel 1 / sin WebGL | `?nivel=1&t=7.3` / `?nivel=0` |
| file:// | `file:///…/01-bajo-el-agua/index.html?t=7.3` (se queda en nivel 1, motivo «file://») |
| Ajustes | `?debug` (panel: nivel, tono, tamaño, DPR, fps, S, altura del ojo, vasos, gotas, prof, scroll, cielo), `?tono=agx\|neutral\|aces`, `?expo=1.25`, `?vista=0.42` |

Ejemplo: `tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&t=7.3&limpio" /tmp/…/p01 --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js`

`ir.js` (guardarlo fuera del repositorio; espera al 3D, va a la sección y espera dos fotogramas nuevos):

```js
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 90000));
const listo = (window.AQF3D && window.AQF3D.listoPromesa) || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true }));
await Promise.race([listo, limite]);
const destino = new URLSearchParams(location.search).get('ir') || '0';
let y = parseFloat(destino);
if (!Number.isFinite(y)) { const [id, off] = destino.split(':'); const el = document.getElementById(id); y = el ? el.getBoundingClientRect().top + scrollY + (parseFloat(off) || 0) : 0; }
window.scrollTo(0, y);
const n3 = () => (window.Agua && Agua._nivel3 ? Agua._nivel3.info().fotogramas : -1);
const n0 = n3(), t0 = performance.now();
while (n3() >= 0 && n3() < n0 + 2 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100));
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
return { y: scrollY, estado: window.AQF3D && window.AQF3D.estado };
```

`Agua._nivel3.info()` da fotogramas, scroll, S, H y los vasos (yT, yB, metros) para comprobar la geometría.

## Coste y peso por nivel

- **Nivel 0** (sin WebGL): la imagen `img/agua-estatica.jpg` (229 KB, ya estaba). **Nivel 1:** `agua.js` en
  WebGL1, sin red.
- **Niveles 2-3** (móvil / escritorio), por fotograma:
  - 1 pase a pantalla completa (1 triángulo) a DPR ≤ 1,5 en móvil y ≤ 2 en escritorio (× escala del
    gobernador), en un búfer HalfFloat; luego bloom con mipmap blur del núcleo (luminancia + ~15 pases a media
    resolución y menos) y un EffectPass con el tono. Unas 18 llamadas de dibujo, 1 triángulo cada una.
    Sin sombras, sin AO, sin SMAA, sin RT propios. 1 muestra por píxel.
  - Por píxel, en el peor caso: ~36 senos/cosenos (13 en la vista, 23 en las cáusticas) + 2 × gotas vivas
    (≤ 16) con exp/sin, 2 lecturas del cielo (reflejo e irradiancia), 2 GGX (tesela y destello), hash entero
    por tesela y por celda de destello, logo SDF solo en la portada. Nivel 2 sin dispersión.
  - Sin GPU no se puede medir: en SwiftShader, ~1-2 s por fotograma a 1440 × 900. Con GPU real hay que mirar
    `?debug` en el PC y en un móvil; el gobernador recorta bloom y resolución si no llega a 60/30 fps.
- **Peso extra del 3D** (se descarga después de `load`, no toca el LCP), gzip:
  three.module.min + three.core.min 197 KB, postprocessing 116 KB, nucleo3d 16 KB, agua3d.js 16 KB
  (43 KB sin comprimir), HDRLoader 2 KB y el HDR del cielo (`kloofendal_48d_partly_cloudy_puresky`):
  1,44 MB en escritorio (1k) y 0,38 MB en móvil (512). **Total ≈ 1,8 MB en escritorio y ≈ 0,7 MB en móvil.**

## Pendiente

- **Fluidez con GPU real:** no se puede medir en la nube. Comprobar con `?debug` en el PC (1440, DPR 2) y en un
  móvil de gama media. Si no llega, la primera palanca es bajar el DPR del nivel 3 o fijar la escala inicial.
- **30 fps en reposo** (plan §6): el bucle de main.js pinta a la velocidad del rAF mientras el agua está a la
  vista. Limitarlo cuando no hay scroll ni puntero (etapa de acabado).
- **Etapa 2:** simulación de altura en GPU (estela del puntero, chapoteo del scroll) y cáusticas que la usen;
  logo por SDF desde el SVG con teselas cortadas en el contorno; orillas con pared, quiebro de refracción,
  menisco y espuma; anillo de cáustica real en la intro.
- **Más adelante:** rayos de luz y partículas, sombras de lo que flota (`Agua.sombras`), pase de nitidez tipo CAS
  al bajar la resolución, respaldos (JPG/AVIF y versión vertical) y capturas del índice regenerados con el motor.
- **Detalles vistos en la QA:** en móvil la parte de arriba de la portada es algo más oscura que en la v1 (la
  pared y la sombra de la albardilla; la mediana de luminancia es la misma); la irradiancia del cielo se lee
  por píxel en una dirección fija y podría pasar a uniforme.

## Créditos de código

Todo el código de `agua.js` y `agua3d.js` es propio. Técnicas publicadas que se reimplementan, sin copiar código:

- Cáusticas por el inverso del jacobiano de la proyección de la luz refractada (óptica geométrica; misma idea
  que la razón de áreas de «WebGL Water», Evan Wallace, MIT), aquí analítica con la hessiana de las ondas y
  una matriz de enfoque anisótropa para el sol oblicuo.
- Fresnel de Schlick (1994); GGX/Trowbridge-Reitz con Smith correlado (Walter et al. 2007; Heitz 2014);
  Beer-Lambert. Los fragmentos GLSL vienen del núcleo (`assets/3d/nucleo3d.js`).
- Hash entero «lowbias32» de Chris Wellons (dominio público), en el núcleo y en JS en los dos niveles.
- Tono Khronos PBR Neutral: la función `NeutralToneMapping` de three.js (MIT) en el efecto de tono del núcleo,
  sobre `postprocessing` (pmndrs, Zlib).
- El logo en teselas (SDF `enGota/trazosCasa/olaLogo`) es código del propio proyecto (v1).
- Cielo: HDRI «Kloofendal 48d Partly Cloudy (Pure Sky)» de Poly Haven, CC0 (`assets/3d/CREDITOS.md`).

## Peticiones al coordinador

- Añadir a `tools/nube/` un script de captura «ir a una sección y esperar N fotogramas nuevos» como el `ir.js`
  de arriba (sirve para las tres propuestas); de momento vive en este diario.
- En la nube, las transiciones CSS de 0,3 s salen a medias en las capturas con 3D por software si `--wait` es
  corto: quizá `esperar-3d.js` podría esperar también a que terminen las transiciones (`document.getAnimations()`).

**Respuesta del coordinador (tras la etapa 1, commit 33e08ff):** hechas las dos. `tools/nube/ir.js` es el `ir.js` de
arriba generalizado (`?ir=1200`, `?ir=piscinas` o `?ir=piscinas:-150`; usa `Agua._nivel3.info().fotogramas` si existe) y
`esperar-3d.js` espera ahora a las fuentes y a las transiciones y animaciones CSS finitas (tope de 4 s). Revisión de las
capturas de la etapa 1: la piscina trazada funciona (perspectiva, pared, corchera y cáusticas creíbles). Lo que más se
nota ahora es el logo en teselas grandes y deformado por la refracción en la portada: es lo primero que ve Diego, que la
etapa 2 lo deje nítido y reconocible.

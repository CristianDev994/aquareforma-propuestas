# Análisis 3D · Propuesta 1 · Bajo el agua

> Lectura técnica del código de la versión `v1-entregada` (7 de diciembre de 2026), hecha para preparar la mejora 3D. Los números de línea se refieren a esa versión. Las capturas citadas están en `capturas/` (WebGL por software, por eso algunas se ven más pobres que con GPU). El resumen en español está en `docs/traspaso-3d.md`; aquí va el detalle completo (en inglés).
>
> Ojo: se escribió cuando el doble clic (file://) era obligatorio y la herramienta de QA solo existía para Windows. Ya no es así: ver la sección 6 de `docs/traspaso-3d.md`.

## Resumen del lector

Keep the concept, the DOM and the page logic in main.js. Replace the rendering core with a progressive two-tier water engine.
(1) Keep the current WebGL1 single-pass shader (js/agua.js) as tier 1. It starts instantly, needs no network, covers weak GPUs and still renders the reduced-motion still frame.
(2) Add js/agua3d.js, a three.js WebGL2 engine. Pin the same version as P3/P5 (three@0.170.0, via importmap; verify current). Load it after load/idle with dynamic import() from a classic script, so file:// keeps working. Precompile it with compileAsync, render to a second canvas, then swap in its methods on the SAME window.Agua object: main.js keeps a reference to that object at L49, so it must not be replaced. Crossfade, then free the old context.
The new core is a per-pixel ray-traced pool in one full-screen pass:
- Camera: vertical perspective camera. Its frustum keeps the water plane z=0 locked 1:1 to CSS pixels, so the DOM/SVG waterlines still line up. Depth parallax comes only from shear/off-axis frustum and dolly-zoom; never tilt the camera.
- Surface: Snell refraction through a GPGPU heightfield (wave equation plus analytic swell).
- Pool geometry: exact intersections with floor and walls, with floor depth taken from data-prof.
- Caustics: computed physically (forward-projected surface mesh, Evan Wallace technique), so touches produce rings of light.
- Tiles: glass-mosaic gresite with per-tile normals. The logo mosaic is driven by a runtime SDF with cut tiles: this fixes the coarse mobile logo and keeps the provisional logo swappable.
- Water optics: per-channel absorption, Fresnel reflection of a procedural Sky through PMREM, HDR sun glints.
- Post: Neutral/AgX tone mapping, mipmap bloom, SMAA.
The spectacle comes from consistent physics, not separate effects:
- one GSAP intro: drop, crown splash, real caustic ring, sun on, logo revealed by the wavefront;
- pool-wall reveals at every waterline, with refraction break, foam and spray driven by scroll speed;
- dolly reveals when the pool gets deeper;
- light shafts from in-scattering;
- bubbles and floating particles;
- floor shadows cast by floating DOM elements;
- optionally, a 'chapuzón' + LED finale at Contacto.
Everything is tiered: DPR caps, a fixed feature-drop order, 30 fps when idle, pause when offscreen or hidden. Reduced motion shows one static frame; no WebGL shows regenerated stills. The cloud is fine for building it; final feel and performance tuning need real GPUs/devices.

## Archivos

- 01-bajo-el-agua/js/agua.js — current WebGL1 engine: context L21-29 (alpha:false, antialias:false); single fragment shader FRAG L36-260 (gresite hash tiles, hand-coded logo SDF enGota/trazosCasa/olaLogo L115-139 + per-tile logo L168-192, surface gradient gradSuperficie with 3 sines + 16 ripple packets uGotas L85-112, screen-space refraction L148-152, fake caustics caustica() L61-75 used L207-223, 'rayos' L225-227, spec L231-234, depth fog L236-239, waterline glow uOrillas L241-254, vignette+dither L256-259); state/consts L300-317 (PARALAJE 0.6, ratioMax 1.25/1.5, envoltura); window.Agua facade (gota L341, ondaEn L352, logo L365, frame L382, captura L439); adaptive resolution L413-435; context loss L444-458 — 463 lines
- 01-bajo-el-agua/js/main.js — page glue: caches window.Agua at L49; sections/data-prof + SVG waterlines (orillas) + medir() L168-264; depth UI/profundímetro actualizarUI L286-320; render loop section 5 L322-488 (T_FIJO 7.3, ola() twin of the GLSL L339-343, dibujarOrilla L345-365, profAgua L369-373, luz intro ramp L375-381, H1 SVG refraction animarRefraccion L384-401, pintar L403-438, cuadro + pause rules L440-488); intro drop prepararIntro L491-509; pointer ripples + NO_AGUA L512-531; rest is non-3D UI (prices, menu, comparator, viewer, forms) — 1002 lines
- 01-bajo-el-agua/index.html — 3D hooks: SVG filter #refraccion/#refraccion-ruido/#refraccion-mapa L83-86; .agua > canvas#agua-lienzo L106-109; hero hooks .hero__mosaico L217, .hero__gota-caida L220, .hero__flota/.hero__titulo L221-222, .hero__pista L239; sections with data-prof (0…3) and .seco[data-orillas] at L216, 243, 364, 469, 610, 653, 708, 757, 808, 862, 936; corcheras L371-426 and L714-751; scripts agua.js → main.js → ../assets/propuesta-nav.js L1129-1131; no CDN libraries or importmap yet — 1133 lines
- 01-bajo-el-agua/css/styles.css — fixed water layer .agua + canvas fade .lista L109-117; .sin-webgl still fallback L119-123; stacking .seco z2 / transparent .agua-sec with text halos L239-243 and floating photo shadow L260; .orilla SVG styles L262-273; hero, .hero__contenido::before shade L286-290/L334-337, .hero__mosaico placement + --alfa L341-352, pista L354-365, intro keyframes caer/desaparecer/emerger L368-401; corchera L491-509; profundímetro L1013-1078; reduced-motion L1130-1138; print hides .agua L1140-1145 — 1145 lines
- 01-bajo-el-agua/img/agua-estatica.jpg — 1600×1000 JPEG (229 KB) used by .sin-webgl; captured from the shader, no logo, no portrait/AVIF variant
- assets/logo-aquareforma.svg — PROVISIONAL logo (drop + house + waves); its paths are hand-copied into the shader math, so swapping the logo currently means re-coding GLSL — 22 lines
- assets/propuesta-nav.js — presentation switcher injected at z-index 2147483000 (keep; ?limpio hides it for captures) — 86 lines
- assets/capturas/01-escritorio.jpg (1440×900) + 01-movil.jpg (390×844) — hub thumbnails used by root index.html L132-135; regenerate after visual changes
- _brief/concepto-01-bajo-el-agua.md (46 lines) + _brief/brief-comun.md (203 lines) — internal intent and constraints; gitignored, NOT in the public repo, so the handoff must carry their essentials

## Lo que más falla visualmente (por orden)

1. Reads as a flat 2D screensaver: an orthographic top-down plane where refraction is only a screen-space offset of the floor lookup (agua.js L148-152: pf = pv + vec2(0,uScrollFondo) + g*(30+26*prof)), with one global parallax constant (PARALAJE=0.6, L301). No perspective, no walls, no volume, and tile size never changes with depth. The fake 'rayos' sine band (L225-227) is practically invisible. Evidence: capturas/mapa-p1-gotas-1440-eval.jpg and capturas/live-p1-1440-00.jpg
2. Caustics are not tied to the water surface. They come from an iterative tileable noise, caustica() (L61-75), sampled at fixed scales (pf/440 and a rotated pf/320, L207-219), with the same sharpness at every depth. Touch ripples never produce rings of light; they only feed a weak 'cresta' term (L109, L228). The result looks like a generic screensaver pattern, not light focused by waves.
3. Touch ripples are barely visible. Three strong drops (force 1.5/1.2/1.0) fired 250 ms apart are hard to find in capturas/mapa-p1-gotas-1440-eval.jpg. The Gaussian wave packets (L95-111: front speed 190 px/s, k=0.0982 (about 64 px wavelength), decay exp(-1.15·age), 16 slots, 6 s life) only warp the grid. There is no specular ring on the surface, no interference and no lasting wake. pointermove is also throttled to 38 px / 150 ms (main.js L527).
4. The crossing from water to dry is a flat white SVG band. It comes from main.js dibujarOrilla() L345-365 plus styles.css L263-273 (gresite fill, 9 px 'mojado' stroke, dashed 'brillo'). The shader only adds a glow band below it (agua.js L241-254). There is no pool wall, no refraction break, no meniscus thickness, no foam or spray, and no reveal when the depth changes. Evidence: capturas/mapa-p1-orilla-1440-eval.jpg and capturas/mapa-p1-orilla-390-eval.jpg
5. The logo mosaic is coarse pixel-art with a dark outline ring. Cause: a tile-quantized SDF (agua.js L168-192, umbral = max(3, paso*0.74)) plus the 'vecinas' ring (L188-190). On mobile, uTesela is 16 px (L334) and .hero__mosaico is 50vw at the top-right, under the header and the H1 (styles.css L348-352). The drop is therefore about 11 tiles wide and the house is unreadable; .hero__contenido::before (L334-337) darkens it further. Evidence: capturas/live-p1-390-00.jpg, capturas/mapa-p1-gotas-390-eval.jpg, capturas/mapa-p1-reducido-390-00.jpg
6. The gresite looks like flat paint. Each tile gets a hashed colour from 3 blues plus a rare light tile (L159-166), edge darkening and one highlight blob (L194-201). There is no glass gloss or specular, no per-tile normals, no recessed grout or AO, and tile size is fixed in screen px (16/19/21 by viewport width, L334).
7. Output is LDR with no tone mapping, bloom or AA: clamp(col,0,1) (L259). Sun glints computed with pow(dot,900) (L233) alias and flicker. The adaptive scaler (L413-435, escalaMin 0.5) dropped the live canvas to 720×450 at 1440 px and 195×422 at 390 px ((carpeta de capturas del análisis: live-p1-report.json)), which means blurry, shimmering grout on weak GPUs.
8. Depth is a single fog mix toward abismo (L236-239), driven by one global uProf. There is no per-channel absorption or scattering, and caustics do not blur with depth. The deep sections look like a darker copy of the hero. Evidence: capturas/mapa-p1-hondo-1440-eval.jpg
9. Nothing moves inside the water: no bubbles, floating particles, foam or light shafts anywhere on the page.
10. The intro is weak. A CSS drop (styles.css L368-399) leads to one ripple and a 1.7 s light ramp (main.js L375-381, L491-509). There is no splash crown and no ring of light, and the logo is simply already there.
11. Minor: time wraps every 300 s on mediump devices (agua.js L317, envoltura), which makes waves and caustics visibly jump. The static fallback img/agua-estatica.jpg has no logo and no portrait or AVIF variant.

## Mejoras propuestas

### Two-tier progressive engine: three.js WebGL2 over the existing agua.js · Prioridad 1

Keep js/agua.js untouched as tier 1: WebGL1, zero network, instant first frame, and the renderer for the reduced-motion still. Add js/agua3d.js as a classic script.

Loading:
- Start it after window 'load' + requestIdleCallback (timeout about 1200 ms), and only when tier >= 2.
- Load with const THREE = await import('three'), plus 'three/addons/...' and 'postprocessing', resolved by an importmap in <head>.
- Copy the P3/P5 importmap: three@0.170.0 build/three.module.min.js and three/addons/ mapped to examples/jsm/. Add a preconnect to cdn.jsdelivr.net. Pin exact versions (verify current).
- Import maps also apply to import() called from classic scripts. Test on file:// and on https; if a browser fails, move the engine into an inline <script type=module>, which the brief allows.

Start-up and swap:
- Create a second canvas #agua-lienzo-3d inside .agua.
- Precompile with renderer.compileAsync, using KHR_parallel_shader_compile, to avoid ANGLE compile stalls.
- Render 2-3 frames, then replace the methods on the SAME window.Agua object (main.js keeps the reference from L49). Carry over the drop list, logo params and time base.
- Crossfade with the existing .lista opacity transition, then free the old context with WEBGL_lose_context.

If the import, compile or render-target check fails, stay on tier 1 silently, with a clean console.

**Coste:** Mobile: about 170 KB gzipped for three plus about 60 KB for postprocessing, only on tier >= 2 and loaded after LCP; nothing for tier 1. Effort: high (1-2 agent days including QA).

### Per-pixel ray-traced pool with a DOM-locked perspective camera · Prioridad 1

Replace the 2D lookup with a per-pixel ray tracer in one full-screen ShaderMaterial (quad + OrthographicCamera).

Camera:
- The virtual camera axis is vertical; never tilt it. A pitch would distort z=0 into a trapezoid and break alignment with the DOM .orilla seams.
- Choose h/FOV so the water plane z=0 maps 1 world unit = 1 CSS px: tan(fov/2) = (vh/2)/h, with scrollY as the camera translation.
- Create depth effects only by shearing the frustum (off-axis projection via camera.setViewOffset or a custom matrix) and by dolly-zoom (change h while keeping the z=0 scale). Both keep z=0 fixed while the floor and walls move.

Per pixel:
- Eye ray hits z=0 at the point aligned with the DOM.
- Surface normal comes from the simulation plus the swell.
- Refract with IOR 1.333.
- Intersect analytically with the pool box: floor depth per water segment from data-prof, with a gentle slope like real shallow-to-deep pools; walls at every .seco boundary; optional steps.
- Shade the hit point: tiles, caustics, absorption by path length.

Pass page-space segments once through a new Agua.mundo(secciones), called from medir() (agua.js ignores it). Real parallax (h/(h+d)) replaces PARALAJE=0.6 and grows with depth, and tiles look smaller where the pool is deeper. Keep e.prof/uProf for colour grading.

**Coste:** Mobile: about the same as today or cheaper; ray-plane math is cheap, and the logo and caustic loops move into textures. Effort: high.

### Interactive heightfield water + analytic swell · Prioridad 1

Use GPUComputationRenderer (three/addons/misc/GPUComputationRenderer.js) as a half-float RGBA ping-pong: R = height, G = velocity, B = foam. Solve the damped wave equation with 2 substeps per frame.

The domain is the viewport in surface coordinates. Each frame, shift it by the scroll delta (sample the previous state at uv + delta) so ripples stay attached to the content, as today: drops are stored at y + scroll.

Inputs:
- Agua.gota → Gaussian impulse.
- pointermove → continuous wake segment between successive positions. Remove the 38 px / 150 ms throttle (main.js L527) on tier >= 2.
- Scroll acceleration → small global slosh.
- Intro impact → big impulse.

Add 4-8 directional Gerstner or sine swell waves whose phases are wrapped on the CPU, which removes the envoltura time-wrap jump.

Keep Agua.ondaEn as the CPU ring model: the H1 SVG refraction only needs an approximation, so never use readPixels. If EXT_color_buffer_half_float is missing, pack into RGBA8 or stay on tier 1.

**Coste:** Mobile: 128² grid with 2 substeps, under 0.3 ms; desktop 256². Effort: medium.

### Physically computed caustics (replace caustica()) · Prioridad 1

Use Evan Wallace's webgl-water technique (MIT; verify, and keep the notice if code is ported).
- A grid mesh of the surface (128² vertices on mobile, 256² on desktop) displaced by the simulated normals.
- The vertex shader refracts the sun direction and projects each vertex onto the floor plane, and onto the wall planes for the wall bands.
- The fragment shader computes intensity = old area / new area using dFdx/dFdy.
- Draw additively into a caustics render target: R16F, 512² on mobile, 1024² on desktop.
- Tier 3 adds RGB dispersion with three IORs (about 1.331/1.334/1.338).

Floor and walls sample this texture with a depth-dependent LOD bias, so deeper means softer and larger. Touches then produce travelling rings of light.

Delete caustica() (L61-75). It is probably the Shadertoy 'Tileable Water Caustic', whose default licence is CC BY-NC-SA 3.0 (non-commercial).

**Coste:** Mobile: one 16k-vertex draw plus a 512² additive pass, about 0.3-0.8 ms; dispersion (3×) on desktop only. Effort: medium.

### Glass-mosaic gresite + SDF logo mosaic (fixes the coarse mobile logo) · Prioridad 1

Tiles:
- Per-tile values from a hash: colour from the 3 brand blues plus the rare light tile, a 1-2 degree normal tilt, roughness 0.08-0.2.
- A rounded-bevel normal from the distance to the tile edge.
- Recessed grout with analytic AO and fwidth-based AA.
- GGX specular from the refracted sun and caustic light, giving glints at caustic peaks.
- A slight glass tint.
- Physical tile size (2.5 cm), so apparent size shrinks with depth.

Logo:
- At init, build an SDF texture (256×320, R8 or RG8) from the provisional logo paths: Path2D from the SVG d-strings → canvas mask → 8SSEDT or JFA distance transform.
- Shade per tile from the SDF, with cut tiles along the contour (grout follows the zero line) and 2× finer tiles inside the logo bounding box.
- Drop the dark 'vecinas' ring.
- Swapping to Diego's real logo then only means replacing the path strings.
- Optional intro reveal: per-tile logo alpha = smoothstep(wavefront radius − distance to impact).

Mobile CSS: make .hero__mosaico about 80-86vw and move it to open water, for example the bottom of the hero partly cut by the waterline, instead of under the header and H1 (styles.css L348-352). Re-check that it does not hurt legibility.

**Coste:** Mobile: cheaper than today (one texture fetch instead of 9 SDF evaluations per pixel); the SDF build is about 5-20 ms once, run after the first frame. Effort: medium.

### Water optics and lighting · Prioridad 1

- Beer-Lambert absorption per channel along the refracted path. Start from pure-water values, about (0.35, 0.06, 0.015) per metre (verify), then art-direct so deep water tends to Abismo #05304A and shallow water to Turquesa #1EB8C9.
- Add a single-scattering in-scatter colour.
- Schlick Fresnel on the surface, reflecting a procedural sky: three/addons/objects/Sky.js → PMREMGenerator.fromScene once (no download needed). An optional CC0 HDRI can replace it.
- HDR GGX sun specular on the surface normal, replacing pow 900.
- Analytic AO in the wall-floor corners.
- Move the vignette to post-processing.

**Coste:** Mobile: a few ALU ops per pixel; PMREM is about 20-50 ms once, run after the first frame. Effort: low-medium.

### HDR post-processing and dynamic resolution · Prioridad 1

Render into a HalfFloat target. Use pmndrs postprocessing (Zlib licence; verify which version matches the pinned three) with one merged EffectPass:
- ToneMapping: try NeutralToneMapping first to keep the brand blues, compare with AgX; ACES tends to skew cyan.
- Bloom with mipmapBlur, luminance threshold about 1.0 in HDR, low intensity.
- SMAA on desktop; FXAA or nothing on phones with DPR >= 2.
- Film grain or dither.

Fallback: three/addons EffectComposer + UnrealBloomPass + SMAAPass + OutputPass.

No TAA: moving caustics leave ghost trails.

Dynamic resolution: render the scene at scale s in [0.5, 1], then upscale with a CAS/RCAS-style sharpening pass so grout lines stay crisp. This replaces today's blurry canvas downscale.

**Coste:** Mobile: one merged pass plus 3-4 bloom levels at half resolution, about 0.8-1.5 ms on mid-range Android; SMAA on desktop only. Effort: low-medium.

### One intro choreography (GSAP timeline) · Prioridad 1

Use GSAP 3.13 (verify) for the single entrance sequence:
- Keep .hero__gota-caida with the 'caer' animation as the trigger (main.js finds it by animationName), or draw a refractive droplet in WebGL.
- At impact: heightfield impulse, a crown splash (60-120 instanced droplets with ballistic motion and HDR specular), a foam ring in the simulation's B channel, and a small dolly-zoom where the depth opens up (h -15% → 0 over 1.2 s).
- Then the sun turns on (existing uLuz ramp) with a brief bloom peak, and the logo tiles appear behind the expanding wavefront.
- Leave the H1 'emerger' animation as it is.

Total at most 2.5 s, with the H1 readable within 1.5 s; the intro must never wait for the 3D tier. With prefers-reduced-motion, skip everything and show the static frame.

**Coste:** Mobile: negligible (particles for 2 s). Effort: medium.

### Quality tiers, adaptive degradation, pausing, test flags · Prioridad 1

Tiers:
- Tier 0: no WebGL or Save-Data → stills.
- Tier 1: agua.js.
- Tier 2 (phones / integrated GPUs): simulation 128², caustics 512², no dispersion, shafts 6 samples or off, at most 120 bubbles, bloom 3 levels, DPR <= 1.5, powerPreference 'default'.
- Tier 3 (desktop discrete GPU / Apple M-series): simulation 256², caustics 1024² with dispersion, 16 shaft samples, 400 particles plus 2000 motes, SMAA, DPR <= 2.

Detection: isWebGL2, EXT_color_buffer_half_float/float, OES_texture_float_linear, the renderer string where exposed, deviceMemory, hardwareConcurrency and saveData, plus a 60-frame benchmark during the intro.

At runtime, extend adaptarResolucion (median frame time with hysteresis). Drop features in this order: dispersion → shafts → particles → bloom → simulation resolution → render scale → back to tier 1.

Cap at 30 fps when idle (no scroll or pointer for 4 s). Keep the existing pauses on hidden tab and offscreen water (main.js L445, L475-488) and the single rAF owner, main.js cuadro().

Flags: keep ?calidad=alta|baja; add ?nivel=0-3, ?t=7.3 (frozen time for deterministic captures) and ?debug (FPS/tier HUD).

**Coste:** Overall a performance gain. Effort: medium.

### Spectacular waterlines: pool-wall reveal, refraction break, foam, spray · Prioridad 2

At each .seco boundary (uOrillas already provides the screen y and the side), render the pool wall under the line in true perspective. Its visible width grows as the seam moves away from the screen centre. It includes:
- a cenefa (waterline tile band);
- caustics projected on the wall;
- the refraction break where tiles cross the surface;
- a bright meniscus glint synced to ola();
- foam from the simulation's B channel.

Scroll speed (oleaje) makes water slosh against the wall and throw spray particles. When the next water segment is deeper (profAgua), play a short dolly-zoom where the pool gets deeper.

Keep the DOM SVG seam as the hard edge: mobile scrolls on the compositor thread, and a WebGL seam would tear for a frame.

Optional: a pointer-events:none overlay canvas (z-index 3, below the header at 50 and the profundímetro at 40, hidden when printing) only for spray crossing above the seam. Desktop tier 3 only, and never over text for more than 300 ms.

**Coste:** Mobile: the walls are part of the main pass, so cheap; spray particles on tier 3 only. Effort: medium-high.

### Volumetric light shafts via caustic in-scatter · Prioridad 2

Inside the main pass, march 6-16 samples along the in-water part of the refracted ray, with blue-noise jitter (CC0 64² texture inlined as a data URI). Sample the caustics texture projected along the sun direction and accumulate with absorption.

The result is soft shafts that move with the waves, strongest near walls and in deep sections. Desktop option: a half-resolution pass plus bilateral upsample.

A separate screen-space god-ray pass is not worth it with a top-down camera.

**Coste:** Mobile: 6 samples is about 0.5-1 ms, or off on tier 2; desktop uses 16. Effort: medium.

### Particles: bubbles, floating particles, splash, foam · Prioridad 2

Use InstancedMesh or Points with custom shaders:
- Bubbles: rise with a wobble, 1-6 px, refractive rim highlight; they pop with a tiny ripple when they reach z=0; emitted by pointer wakes and the intro.
- Suspended particles: fade with depth, lit by the shafts.
- Splash droplets and spray.

To fake refraction, offset each sprite by the surface normal at its screen position. Show none with reduced motion, and pause offscreen.

**Coste:** Mobile: up to 150 sprites, about 0.2 ms; desktop 400 plus 2000 motes. Effort: medium.

### Floor shadows from floating DOM elements + legibility mask · Prioridad 2

From medir(), pass page-space rects of the floating UI through a new Agua.sombras(rects): .agua-sec .foto, .corchera-env, .hero__contenido, .plan, .plazos and the forms in water sections.

In floor and wall shading, evaluate up to about 24 rounded-rect SDF shadows. Offset them by sun direction × depth, widen the soft edge with depth, and modulate it with the caustics, as on a real pool floor. Lane-rope floats cast dotted shadows.

Use the same rects as a legibility mask that lowers caustic contrast and bloom behind text.

Keep the CSS halos and .hero__contenido::before as fallback. Add html.agua-3d to soften the CSS drop-shadows while the WebGL shadows are active. Re-check AA contrast (at least 4.5:1) in screenshots at several scroll positions.

**Coste:** Mobile: cheap (the SDF loop runs only on water pixels; rects are measured on resize, not every frame). Effort: medium.

### Regenerated fallbacks and hub thumbnails · Prioridad 2

Render the fallbacks with the new engine at a fixed time (?t=7.3&nivel=3&limpio), supersampled 2× and averaged:
- img/agua-estatica.(avif|webp|jpg) at 1600×1000;
- a portrait agua-estatica-movil at 900×1600 that includes the logo mosaic.

Use CSS image-set() in .sin-webgl .agua, with a portrait media query. Refresh assets/capturas/01-escritorio.jpg and 01-movil.jpg.

three-gpu-pathtracer is not worth it here: caustics through a refractive surface are the worst case for path tracing.

**Coste:** No runtime cost. Effort: low.

### Finale at Contacto: 'chapuzón' + LED pool lights · Prioridad 3

When #contacto (data-prof 3) enters, play one splash with a bubble burst from the top seam. The deep end then settles into a dusk/night grade with 2-3 underwater LED pool lights (emissive discs on the walls plus light cones in the in-scatter).

It fits the copy 'Tu primer chapuzón empieza con una visita' and the listed 'Iluminación LED' extra. It must stay illustrative. Play once per visit; with reduced motion, show a static night still.

**Coste:** Mobile: moderate for about 2 s, then normal. Effort: medium.

### Optional cinematic underwater shot (desktop) · Prioridad 3

At the first waterline, a pinned shot (desktop only): the camera dips below the surface, looks up at Snell's window (critical angle 48.6 degrees, with total internal reflection mirroring the floor outside it), then rises and breaks the surface with droplets on the lens, revealing the white deck.

This breaks the rule that the camera stays vertical and locked to the DOM, so it must be a self-contained moment. Never delay the CTAs; off with reduced motion and on mobile.

**Coste:** Desktop only. Effort: high. Risks: motion sickness and scroll-jacking.

### Extras to evaluate only if they add value · Prioridad 3

- Lenis smooth scroll. To use it: remove CSS scroll-behavior:smooth, handle anchors with the header offset, make sure scrollend still fires for marcarAlLlegar, call stop() while .menu-movil or the visor dialog is open, and disable it with reduced motion.
- Depth of field only during transitions.
- Opt-in ambient audio (CC0).
- WebGPU/TSL: not now. WebGL2 covers all targets, and pmndrs postprocessing does not support WebGPURenderer.

**Coste:** Varies. Effort: low-medium each.

## Recursos necesarios

- No downloads are required. Floor, logo, sky, waves, particles and noise can all be procedural, and that is preferred: on file:// Chrome cannot feed local files to WebGL (loader fetches are blocked and local images count as cross-origin). Any binary must be inlined as a data URI or loaded from a CORS URL, such as https://cdn.jsdelivr.net/gh/CristianDev994/aquareforma-propuestas@<tag>/… or the absolute GitHub Pages URL, always with a procedural fallback.
- CDN libraries, pinned (verify current): three@0.170.0, the same as P3/P5 (build/three.module.min.js + examples/jsm/ for GPUComputationRenderer, Sky and postprocessing addons). pmndrs postprocessing via its build/index.js mapped in the importmap: it imports bare 'three', so never use jsDelivr +esm, which would load a second copy of three. gsap@3.13.0 core (ScrollTrigger optional). Add a preconnect to cdn.jsdelivr.net.
- Optional HDRI (reflections and Fresnel only; the procedural Sky is the default): a Poly Haven CC0 clear or partly-cloudy sky such as kloofendal_48d_partly_cloudy_puresky, 1k .hdr (about 1.5 MB), converted to UltraHDR/gain-map JPEG or a 512×256 RGBE PNG of at most 300 KB.
- Blue-noise texture: Christoph Peters' free blue-noise set (CC0), 64×64 or 128×128 single-channel PNG (5-17 KB), inlined as a base64 data URI. Used for raymarch and dither jitter.
- Optional surface detail: an ambientCG CC0 glass-mosaic/tiles normal + roughness set at 1K, converted to KTX2 (UASTC + zstd with toktx/basisu), at most 300 KB, via a CORS URL. Probably unnecessary given the procedural tiles.
- Regenerated stills, produced by the engine rather than downloaded: img/agua-estatica.jpg/.webp/.avif at 1600×1000 (JPEG at most 230 KB, AVIF at most 120 KB), plus agua-estatica-movil at 900×1600 (at most 120 KB) including the logo. Hub thumbnails: assets/capturas/01-escritorio.jpg (1440×900) and 01-movil.jpg (390×844).
- Logo: only the provisional SVG path strings from assets/logo-aquareforma.svg, fed to the runtime SDF generator. Diego's real logo is pending and must drop in without touching GLSL.
- Optional opt-in audio (P3): Freesound CC0 underwater ambience loop (Opus/WebM, at most 200 KB) and a drop 'plip' (at most 20 KB); never autoplay.
- Tooling for the cloud agent:
- headless Chromium/Chrome with --use-angle=swiftshader --enable-unsafe-swiftshader (WebGL2 works, slowly);
- Playwright, or a Linux port of qa-shot.mjs (the current tool lives in a Windows temp folder, not in the repo);
- ffmpeg for frame-stepped videos;
- basisu/toktx and gain-map tools only if KTX2 or HDRI are used.

## Lo que no se puede romper

- The window.Agua facade, as the SAME object. main.js keeps a reference to it at load (L49), so swap methods on it; never reassign window.Agua. Agua.ok gates every call in main.js.
- Agua.frame(e) input contract: {t, scrollY, scrollFondo (0 = no parallax for reduced motion), prof (0..1 from profAgua), luz (intro 0..1), orillas: up to 4 entries of [screen y, side (+1 water below / -1 water above), oleaje, semilla], medir, ahoraMs}. main.js stays the single rAF owner (cuadro()).
- Agua.gota(x, y, fuerza): x, y are viewport CSS px and are stored in surface coordinates (y + scroll); force ranges from 0.1 (brush) to 1.5 (impact); the strong (>= 0.6) and soft slot semantics must keep working.
- Agua.logo(cx, cyPagina, alto, opacidad), fed from the .hero__mosaico rect plus the CSS --alfa variable in medir(). With reduced motion, the logo fades out as you scroll (ponerLogo).
- Agua.ondaEn(x, y), used by the H1 SVG refraction (#refraccion, #refraccion-ruido, #refraccion-mapa; only with fine pointer, >= 1.5 dppx and no reduced motion); Agua.ahora (time base); Agua.reiniciarMedida; Agua.redimensionar; Agua.captura (render + toDataURL in the same frame); the ?calidad=alta|baja query.
- DOM and CSS hooks: .agua > #agua-lienzo (aria-hidden, pointer-events:none, 100lvh), canvas .lista fade, html.agua-lista and html.sin-webgl, .hero__mosaico, .hero__gota-caida with the animation named 'caer' (main.js finds it by name), .hero__flota 'emerger', .hero__pista (hidden without WebGL), .agua-sec (IntersectionObserver pause, rootMargin 160px), .seco[data-orillas='arriba abajo'], main > section[id][data-prof], NO_AGUA selector, profundímetro classes (data-sobre, .fuera, .en-marcha).
- Waterline SVGs (.orilla--arriba top:-79px / --abajo, ALTO_ORILLA 80, bases 46/34, paths relleno/mojado/menisco/brillo) stay as the hard DOM edge. ola() in main.js L339 and in GLSL must stay identical.
- Stacking order: canvas z 0 < main z 1 < .seco z 2 < profundímetro 40 < .gota-wa 45 < .albardilla header 50 < menu-movil 70 < dialog < propuesta-nav. Any overlay canvas goes below the header and is hidden in print.
- Fallbacks:
- Reduced motion: one static frame aligned with scroll, no parallax, no intro, no particles, no camera motion.
- No WebGL or context lost: html.sin-webgl + still image, no console errors.
- 3D tier fails: tier 1 (agua.js) keeps working.
- Works on both file:// (double-click) and https (GitHub Pages): classic local scripts only, CDN modules through the importmap with exact versions, no fetch of local files, shaders kept as JS strings, ../assets/propuesta-nav.js stays.
- Readability and accessibility: AA contrast of text over water (text-shadow halos, .hero__contenido::before), H1 and CTAs readable immediately (LCP not delayed by 3D), touch targets >= 44 px, keyboard paths, print hides the water.
- Performance rules from the brief: DPR <= 2 (<= 1.5 on mobile), render paused offscreen and on hidden tab, heavy work deferred after load.
- Honesty:
- The 3D is illustrative; never present a render as a work by Diego or Aquareforma.
- No invented numbers in 3D; depth labels 0-3 m are navigation only.
- The logo stays marked LOGO PROVISIONAL and easy to swap.
- 'Obra de ejemplo' labels, the PRECIOS object, contact data and all copy stay untouched.

## Riesgos

- Cloud has no GPU. Headless Chrome with SwiftShader runs WebGL2 but very slowly, and the adaptive scaler hides real quality (the live QA already dropped to 720×450 and 195×422). For reviews use ?calidad=alta&nivel=3&t=…, plus a frame-stepped capture mode (fixed dt per rendered frame → CDP screenshots → ffmpeg). Real FPS, thermals and feel can only be judged on real devices (iPhone Safari, mid-range Android, a laptop with integrated GPU) through GitHub Pages. Fine tuning is faster on a local machine with a GPU.
- Missing context in the cloud: _brief/ is gitignored, and qa-shot.mjs lives in a Windows temp folder with hard-coded Chrome paths. Both must be carried in the handoff, ported, or replaced with Playwright. The sandbox may also restrict outbound network for npm, CDN or HDRI downloads (verify).
- DOM/WebGL desync during fast scroll on mobile (compositor-thread scroll vs rAF). Never move the hard water/dry seam into WebGL, and keep WebGL effects at seams tolerant of one frame of lag.
- Tilting the camera would distort z=0 into a trapezoid and misalign the DOM waterlines. Use only frustum shear and dolly-zoom; the underwater cinematic shot must be a self-contained exception.
- Shader compile stalls on Windows/ANGLE (100-800 ms page freeze) → use compileAsync / KHR_parallel_shader_compile and few shader variants. Half-float render-target support on iOS and older Android → keep the RGBA8 fallback or tier 1. Two WebGL contexts during the crossfade → free the old one.
- Mobile heat and battery: multi-pass water + post can drop below 30 fps after a few minutes. Needs the feature-drop order, a 30 fps idle cap, powerPreference 'default' on tier 2, and pausing.
- Legibility: brighter HDR caustics and bloom can break 4.5:1 contrast for body text on water sections. Add the legibility mask, keep the CSS halos, and re-check screenshots at several scroll positions on desktop and mobile.
- Motion sickness and over-design: scroll-linked dolly, shear and slosh need small amplitudes, no scroll-jacking (except the optional P3 shot), and fully static reduced motion. The brief asks for ONE entrance choreography, so avoid a pile of separate effects.
- Licensing: the current caustica() looks like the Shadertoy 'Tileable Water Caustic' (Shadertoy's default licence is CC BY-NC-SA 3.0, non-commercial), so verify its origin and replace it. Credit any MIT code ported (Evan Wallace webgl-water; verify licences of any three.js caustics demos). Use only CC0 assets. GSAP's free standard licence allows this use.
- Honesty: any villa, terrace, LED-night or splash scene must read as an illustration, never as a project by Diego. No numbers in 3D. The provisional logo must stay data-driven so the real one can replace it.
- Runtime dependency on jsDelivr (tier 1 covers an outage). Importmap pitfalls: it must come before any module load, and +esm builds would pull a second copy of three.
- Lenis, if added, conflicts with anchors and scroll-padding-top, scrollend (marcarAlLlegar), sticky panels and overflow:hidden on menu/visor. Keep it optional.
- LCP/INP: three + postprocessing is about 230 KB gzipped. Load it after load/idle, never block the hero, and start the intro on tier 1 if the 3D is not ready within about 1.2 s, then crossfade at a calm moment.

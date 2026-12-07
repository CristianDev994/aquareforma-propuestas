# Análisis 3D · Propuesta 5 · Tu primer chapuzón

> Lectura técnica del código de la versión `v1-entregada` (7 de diciembre de 2026), hecha para preparar la mejora 3D. Los números de línea se refieren a esa versión. Las capturas citadas están en `capturas/` (WebGL por software, por eso algunas se ven más pobres que con GPU). El resumen en español está en `docs/traspaso-3d.md`; aquí va el detalle completo (en inglés).
>
> Ojo: se escribió cuando el doble clic (file://) era obligatorio y la herramienta de QA solo existía para Windows. Ya no es así: ver la sección 6 de `docs/traspaso-3d.md`.

## Resumen del lector

Propuesta 5 · Tu primer chapuzón (05-tu-primer-chapuzon/). A 3D pool configurator with a live orientative price, plus an 8-phase construction story driven by scroll. Both run in one sticky WebGL2 canvas (three.js 0.170.0 via importmap, custom shaders, no build step).

## Archivos

- 05-tu-primer-chapuzon/js/escena-piscina.js | Whole 3D scene, exposed as window.AQF_escena3D(THREE, extras). Main sections by line: profundidad() 45-56; GLSL caustica() 58-69; renderer/tone mapping/shadows/DPR 118-138; palettes, lights, fixed SOL_DIR 145-171; canvas/data textures 183-270; materials 273-309; sea/whitewash onBeforeCompile 311-372; matVaso 375 / matAgua 443 / crearMatCaida 499 / matCielo 527; dynamic pool geometry and frames 556-711; slope, pines, sea, sierras, house, vegetation, props 714-1043; halo/LED/drops/stars 1046-1083; config state and listeners 1086-1122; disponer(fase) choreography 1127-1316; colocarPiezas 1322 / construirFerralla 1356; camera encuadrar 1422, rigPortada 1439, rigConfig 1455, KF 1482, rigObra 1492, actualizarCamara 1515; views and drag 1532-1565; aplicarNoche 1570; splash 1606-1654; leerScroll 1658; bucle 1711 (dt cap 1714, first frame and aqf:3d-listo 1782-1790, adaptive DPR 1792-1798); IntersectionObserver/visibility pause 1805-1820 | 1826 lines
- 05-tu-primer-chapuzon/js/main.js | PRECIOS 11-37 and precioPiscina 105; duplicated profundidad/volumen 116-131; hayWebGL2 134; preparar3D 144 (9 s fallback to sin-3d); title wobble on aqf:chapuzon 157-171; configurador() 186-380 (AQF.config, tabs, WhatsApp/email text, SVG fallback, aria-live; emits aqf:piscina, aqf:vista and aqf:dianoche); reform chat assistant 416-715; gallery, comparator, zones, forms and navigation after that | 1006 lines
- 05-tu-primer-chapuzon/index.html | Markup: pre-paint classes js/rm/sin-3d 37-44; [data-viaje] > [data-escenario] holding [data-velo] and the Unsplash fallback img.escenario-foto 169-176; #inicio h1[data-titulo] 178-194; #disena configurator 196-339 ([data-ilustracion], [data-vista] x4, [data-dianoche], [data-config], [data-cfg-rango|m x2|plazo|anuncio|wa x2|email]); #obra ol[data-fases] with li.fase[data-fase=0..7] 341-430; footer image note 990; script order main.js, escena-piscina.js, importmap three 0.170.0, inline boot module 1011-1029; ../assets/propuesta-nav.js 1031 | 1033 lines
- 05-tu-primer-chapuzon/css/styles.css | Sticky .escenario (100lvh, canvas fades in on .listo, .interactivo sets touch-action pan-y) 171-187; hero legibility gradients for day/night 189-238; configurator layout and mobile bottom sheet 240-466; phases (112vh mobile, 100vh desktop), sticky cards, rm/sin-3d grid with photos 469-528; mobile bar 925-942; reduced-motion overrides 957-959 | 959 lines
- docs/traspaso-3d.md | Cloud handoff doc. Section 6 placeholder <!-- SECCIONES-POR-PROPUESTA --> receives this section. Defines 'terminado' criteria, weight budgets (about 3 MB mobile, 8-10 MB desktop), vendor/ recommendation and cloud notes | 169 lines
- docs/contexto.md | Single source of truth: allowed numbers, PRECIOS model, honesty rule (3D is illustrative), and line 175 allowing proposals 1/3/5 to require http | 199 lines
- docs/conceptos/05-tu-primer-chapuzon.md | Concept and acceptance criteria (fluid configurator, spectacular night mode, construction story that does not stall) | 38 lines
- CLAUDE.md | Repo rules for Claude: branch + PR, QA at 1440/390 and reduced motion, cloud notes (network Full, no GPU, gh api only) | 51 lines
- tools/qa-shot.mjs | Headless Chrome QA: screenshots, console/network errors, --eval-file, --frames, --fps, --gpu, --reduced-motion, --dpr | 345 lines
- tools/README.md | QA tool usage; notes P5 runs at about 2 fps under SwiftShader | 58 lines
- tools/nube-comprobar.mjs | SessionStart network check in the cloud (jsDelivr, Poly Haven, etc.) | 52 lines
- assets/propuesta-nav.js | Proposal switcher; ?limpio hides it for captures | 86 lines
- index.html (root) | Index with the P5 card (209-226) and comparison table; review the 'Peso en el móvil' row after the upgrade | 284 lines
- assets/capturas/05-escritorio.jpg + assets/capturas/05-movil.jpg | Index thumbnails to regenerate after the upgrade | binary

## Lo que más falla visualmente (por orden)

1. No image-based lighting. There is only a HemisphereLight (1.7), a DirectionalLight (2.9) and PointLights (escena-piscina.js l.151-171), with no scene.environment or PMREM. The steel material (metalness 0.7, l.273-309) has nothing to reflect, so every MeshStandard surface reads as flat plastic. Evidence: capturas/mapa-p5-cfg-dia-1440-eval.jpg and capturas/live-p5-1440-01.jpg
2. The water is a tinted alpha sheet. matAgua (l.443-496) reflects only a gradient (mix(uHor, uCielo), Schlick F0 0.02, alpha mix(0.34, 0.93, F)), so the coping, loungers, umbrella and palms never appear in it. Refraction is faked by a UV wobble ('ond', l.402) inside matVaso. Neither matVaso nor matAgua samples shadows (they are ShaderMaterials without shadow chunks), so umbrella and wall shadows stop at the coping. Evidence: capturas/mapa-p5-cfg-agua-1440-eval.jpg (crisp tiles under the surface, no reflections, umbrella shadow only on the paving)
3. The construction phases look like paint sweeps rather than building work. Excavation scales vertex depth by uExc (l.386); concrete, membrane and gresite are step() colour fronts (l.419-421). Rebar is 1-px LineSegments (construirFerralla l.1356-1376) that stay drawn on top of the shotcrete until tapa>=0.98 (l.1207-1208). The pump house and furniture pop in with easeOutBack scaling (l.1273, l.1288-1290), and filling has no hose or turbidity. Evidence: capturas/mapa-p5-fases-1440-_data_fase_3__-180.jpg (orange grid over grey gunite, perfectly flat vertical walls); fases 1-6 in the same folder
4. Vegetation and ground look like toys: ribbon-frond palms, icosahedron shrubs and 80 'pines' (l.746-758, l.834-900), capsule lavender, a flat lawn with canvas noise (l.73-93), a faceted flotador, and box-shaped coping with dark gaps (InstancedMesh l.697). Evidence: capturas/live-p5-1440-00.jpg, capturas/live-p5-390-01.jpg, p5-cfg-agua/1440-eval.jpg
5. The finale is weak: the 'primer chapuzón' is 170 PointsMaterial sprites plus 3 analytic rings (N_GOTAS l.1065, salpicar/actualizarGotas l.1606-1654). There is no crown splash, no foam ring, no droplets re-hitting the surface and no camera emphasis. Evidence: capturas/mapa-p5-fases-1440-_data_fase_7__-180.jpg
6. The background breaks at high camera angles. The low-poly slope (PlaneGeometry 6000x260, l.725) and the pine blobs show beyond the terrace wall in the mobile configurator (el0 0.62) and in high construction keyframes (KF l.1482, elevation up to 1.02). The sea at y=-42 fills half the frame as flat streaked blue, the sierras are flat ribbons (crearSierra l.764-792), and the house is made of boxes in the 'Desde el mar' view (l.795-817). Evidence: p5-fases/1440-_data_fase_3__-180.jpg, capturas/mapa-p5-noche-solo-390-eval.jpg, capturas/mapa-p5-cfg-desbordante-1440-eval.jpg
7. There is no post-processing. The night LED glow is faked by additive planes (matHalo l.1046-1059). There is no bloom, no AO or contact shadows under loungers and coping, and no DOF; antialiasing is MSAA only. Evidence: capturas/mapa-p5-noche-solo-1440-eval.jpg, capturas/mapa-p5-cfg-cascada-noche-1440-eval.jpg
8. Sky and time of day are flat. The sky sphere is a gradient with a halo but no sun disk, plus value-noise clouds (l.527-553). The sun direction is fixed (SOL_DIR l.148). Day to night is a binary lerp between two palettes with exposure 1 to 1.18 (l.1570-1595), with no dusk or golden hour. The sea has a moon path but no daytime sun glitter (l.311-372). Evidence: live 1440-00.jpg, capturas/mapa-p5-cfg-noche-1440-eval.jpg
9. The infinity edge and cascade are noise-alpha planes (crearMatCaida l.499-524) and the catch channel is a flat plane (l.640-658). They have no refraction, aeration or impact foam. Evidence: p5-cfg-desbordante/1440-eval.jpg, p5-cfg-cascada-noche/1440-eval.jpg
10. Motion quality depends on frame rate. dt is capped at 0.08 s (l.1714) and smoothing runs per frame, so below 12.5 fps the intro crane and transitions run in slow motion (seen in parallel SwiftShader captures with an unfinished crane). The hero is static after the crane, the camera keyframes are generic, and sections cross-fade through a white veil. Evidence: escena-piscina.js l.1711-1730; compare capturas/mapa-p5-cfg-noche-1440-eval.jpg (parallel run) with p5-noche-solo/1440-eval.jpg (solo run)

## Mejoras propuestas

### Foundation: quality tiers, adaptive governor, real-time animation and deterministic QA hooks · Prioridad 1

Compute a tier from 0 (low mobile) to 3 (discrete GPU) before building heavy parts. Inputs: renderer.capabilities (WebGL2, maxTextureSize, EXT_color_buffer_float/half_float, KHR_parallel_shader_compile), navigator.hardwareConcurrency, deviceMemory, connection.saveData, (pointer:coarse) and viewport size. Refine it with the median frame time during the existing 2.6 s intro crane. Turn the governor at escena-piscina.js l.1792-1798, which today only lowers DPR by 0.25, into a ladder with hysteresis: AO, then planar reflection, bloom resolution, heightfield/caustics resolution, particle count, and DPR last. Raise quality again only after about 5 s of headroom. On mobile, cap at 30 fps when idle, and keep the IntersectionObserver and visibilitychange pause (l.1805-1820). Replace the per-frame dt cap (l.1714): timelines use the clock, and simulations use a fixed-step accumulator, so slow phones and SwiftShader do not run in slow motion. Make the first frame the current cheap procedural scene so aqf:3d-listo still fires well before the 9 s fallback (main.js l.144-154). Upgrade progressively with renderer.compileAsync() and streamed KTX2/GLB. Add URL hooks for repeatable qa-shot captures: ?calidad=0-3, ?fase=0-8 (float), ?vista=jardin|arriba|agua|mar, ?noche, and ?congelar=<t>, which freezes uTime and calls actualizarCamara(dt, true) for instant convergence. Split the 1826-line file into several classic scripts on window.AQF, or ES modules if P5 moves to http.

**Coste:** GPU: none, and it saves frames on mobile. Effort: M, 1-2 days. Prerequisite for every other item.

### Dependency layout: vendored, pinned libraries with an importmap chosen by protocol · Prioridad 1

Install three and any add-on libraries (postprocessing, n8ao, gsap if used) with npm at exact versions and copy them into vendor/. Verify current versions; jsDelivr listed three 0.187.0 on 2026-12-07. A small classic inline script then writes the importmap before any module loads: ../vendor/... on http(s), the pinned jsDelivr URLs on file://. Test dynamic importmap insertion in Safari. This keeps double-click working and makes cloud QA independent of jsDelivr being reachable. Upgrade three past 0.170 only if a feature needs it (e.g. transmissionResolutionScale, confirmed in r187, not in r170), after reading the migration guide. r18x splits the build into three.core.js and three.module.js, and the onBeforeCompile injections must be re-checked against chunk names.

**Coste:** GPU: none. Repo +1-2 MB. Effort: S-M, half a day to 1 day.

### Physical sky, sun disk and IBL driven by a time-of-day parameter · Prioridad 1

Use Sky.js (three/addons/objects, present in r170) as the background or as a PMREM source: PMREMGenerator.fromScene(skyScene) into scene.environment, with scene.environmentIntensity. One sun direction drives the DirectionalLight, shadow camera, caustics projection, sea glitter and Sky uniforms. Replace the binary aplicarNoche lerp (l.1570-1595) with a 'hora' parameter keyed mediodía, hora dorada, hora azul and noche (LED). Keep html.es-noche semantics and the aqf:dianoche contract. Cache 3-4 PMREMs and crossfade on mobile; desktop may regenerate. Optionally use a Poly Haven 'puresky' CC0 HDRI (RGBELoader or UltraHDRLoader) as the daytime IBL for richer reflections. Add daytime sun glitter to the sea onBeforeCompile (l.311-372) with GGX on high-frequency normals. Re-check hero text contrast against the brighter sky (css l.189-238).

**Coste:** GPU: near zero at runtime; PMREM generation about 10-40 ms per regeneration (at load or idle). Effort: M, 1-2 days.

### Water rewrite: refraction, Beer-Lambert absorption, planar reflection, shadows in the pool · Prioridad 1

Replace matAgua (l.443-496) with MeshPhysicalMaterial {transmission 1, ior 1.333, roughness about 0.02-0.05, attenuationColor/attenuationDistance tuned per gresite} plus onBeforeCompile. The injection adds: vertex displacement from the heightfield texture; per-fragment thickness from the analytic depth profundidad(x, L, D, playa) (l.45-56, which must stay identical to main.js l.116) divided by the cosine of the refracted angle; foam terms (infinity lip, cascade foot, beach shoreline); and night LED glow. Reflection: a Reflector-style planar render target at 0.5 res, blended by Fresnel into the specular term (tier 2 and up); tier 1 and below use IBL only. In r170 the transmission pass re-renders opaque objects at full resolution; renderer.transmissionResolutionScale (r18x) at 0.5 helps mobile. Tiers 0-1 can instead keep an improved analytic shell shading. Convert matVaso (l.375-440) to MeshStandardMaterial plus onBeforeCompile so the pool interior gets sun shadows, IBL and fog. Keep the procedural tiles and the uExc/uHorm/uImp/uGres construction fronts, and add a recessed grout normal and per-tile colour/roughness jitter. Add a meniscus at the waterline and darken the coping where it is wet after splashes.

**Coste:** GPU: transmission plus a planar render target is about +40-70% frame cost on mobile at full resolution; with 0.5 scale and tiers it should hold 30 fps on mid phones (verify on a real device). Effort: L, 3-5 days.

### GPU heightfield ripples and physically placed caustics · Prioridad 1

Run the wave equation on ping-pong HalfFloat render targets (64² tier 1, 128² tier 2, 256² tier 3) over the current L×W. Impulse sources: flotador drop, cascade impact, infinity lip, splash, dimension changes (slosh), and optional pointer drag over the water in the configurator. Feed the normals to both the water and the caustics. Fallback for tier 0, or when float render targets are unsupported: the existing sum of sines plus 3 rings (uOndas l.448-463). Caustics, tier 2 and up: mesh-based, refracting the water grid onto the floor plane and accumulating the area ratio with dFdx/dFdy into a 256²/512² texture (Evan Wallace's WebGL Water technique; verify the licence before reusing code), sampled by matVaso. Caustics, tier 1: project the existing caustica() (l.58-69) along the refracted sun ray by depth, fade it with depth, and mask it by the shadow map so the shaded wall band stays dark.

**Coste:** GPU: simulation under 0.3 ms; caustics pass about 0.3-1 ms at 256² on mobile. Effort: M, 2-3 days.

### Tiered post-processing stack · Prioridad 1

Use the pmndrs postprocessing EffectComposer (HalfFloat buffers; multisampling 4 on desktop, SMAA on mobile) with merged effects:
- Mipmap bloom with a luminance threshold (LEDs, sun glints, splash).
- N8AO at half resolution (tier 3) or three's GTAOPass.
- Depth of field only during the splash and the hero dolly.
- ToneMappingEffect, A/B testing AgX against Neutral on the GRESITES swatches (l.15-27) and the brand palette.
- A subtle vignette, and very light grain at night.
With a composer, set renderer.toneMapping to NoToneMapping and move the night exposure lerp (l.1594) into the tone-mapping effect. The custom shaders already include tonemapping_fragment and colorspace_fragment (l.436-437, 492-493, 519-520, 546-547), and those chunks become no-ops on render targets. Retire the additive halo planes (l.1046-1059) on tier 1 and up. A dependency-free alternative is the three/examples passes at the same version (EffectComposer, UnrealBloomPass, SMAAPass, GTAOPass, OutputPass). Verify current versions and three compatibility of postprocessing and n8ao.

**Coste:** GPU mobile: bloom about 1-2 ms at half resolution; AO 2-4 ms (desktop tier only); DOF only for short moments. Effort: M, 1-2 days.

### PBR material set in KTX2 and better close-up props · Prioridad 1

Replace the CanvasTexture materials (l.183-309) with CC0 PBR sets (albedo, normal, ORM) loaded through KTX2Loader and the basis transcoder:
- Limestone or travertine coping with a rounded bullnose profile and per-piece variation in the InstancedMesh (l.697).
- Pavers, decking, lime render, lawn, soil, gravel, rough shotcrete and rusty rebar.
- Canvas with sheen (umbrella, loungers), brushed-steel ladder, and a higher-poly flotador with clearcoat.
Use world-space or triplanar UVs on the dynamic frames (crearMarco) so textures do not stretch when L or W change. Keep the canvas textures as instant first-frame placeholders and as the file:// fallback.

**Coste:** GPU memory about 10-25 MB at the 1K tier. Download must fit about 3 MB on mobile before interaction (progressive) and 8-10 MB on desktop. Effort: M, about 2 days.

### Construction choreography rework (phases 0-6) · Prioridad 1

Keep leerScroll (l.1658) as the master clock and rewrite disponer(fase) (l.1127-1316) phase by phase:
- 0 replanteo: stakes driven in sequence, string lines with catenary sag, spray-paint outline drawn progressively.
- 1 excavación: displaced, irregular walls and floor with over-dig, soil particles and dust puffs, a growing spoil heap (monton l.981); optionally a CC0 mini excavator on a spline, with no logos.
- 2 ferralla: instanced corrugated bars on spacers, placed in waves (replaces the LineSegments of construirFerralla l.1356-1376).
- 3 gunitado: nozzle and hose with a particle stream; a wet-dark to dry-grey front that actually occludes the rebar (depth or alpha mask) instead of hiding it at tapa>=0.98 (l.1207-1208).
- 4 impermeabilización and gresite: a membrane roll unrolling, then 30×30 cm gresite sheets placed as an instanced wave.
- 5 coronación and depuración: coping laid row by row with dust; pump-house walls rising instead of easeOutBack scaling (l.1288-1290); skimmers and LED niches.
- 6 llenado: hose inflow with a splash at the stream foot, a rising meniscus, and turbidity clearing to transparent.
Sun, sky and cloud shadows run as a time-lapse across phases with no day counters (only 'unas 6 semanas' is allowed). GSAP, pinned, only for self-contained sub-animations. Under reduced motion the phase list with photos stays.

**Coste:** GPU: instancing plus up to 2k particles, low to moderate. Effort: L, 4-6 days.

### The 'primer chapuzón' finale · Prioridad 1

Replace the 170 point drops and 3 rings (l.1062-1071, l.1606-1654) with:
- A camera push to water level with DOF.
- Flotador squash/stretch and bob.
- A crown splash of instanced, velocity-aligned stretched droplet sprites (3000 / 1000 / 300 by tier), with secondary drips that re-impact the heightfield.
- An expanding foam ring, a caustics pulse, a short bloom flare, and wet coping.
- Golden hour, with LEDs fading in.
Keep the aqf:chapuzon event and the h1 wobble. No people: the flotador does the plunge. Reduced motion shows one static post-splash frame.

**Coste:** GPU: up to 3k particles on desktop, 300 on low mobile; DOF for about 2 s only. Effort: M, about 2 days.

### Garden, vegetation and far landscape · Prioridad 2

Vegetation:
- CC0 GLB palm, olive, cypress and shrubs (Draco/Meshopt, with LODs and an impostor), or EZ-Tree (MIT, verify) for olive and pine.
- Alpha-card palm fronds with vertex-shader wind.
- Instanced grass blades with wind only in a band around the paving (tier 3); PBR lawn elsewhere; lavender as instanced cards.
Far field:
- Replace the low-poly slope and pines (l.714-758) and the flat sierras (l.764-792) with impostor billboards or a baked panorama, or keep cameras (KF l.1482, mobile el0 0.62) below the terrace-wall line.
- Sea with Gerstner swell, sun glitter and shoreline foam.
- House (l.795-817) with openings, frames and warm interior light at night.

**Coste:** GPU: moderate (alpha overdraw on mobile; grass blades tier 3 only). Effort: L, 3-4 days.

### Night spectacle · Prioridad 2

Turn each LED (uLeds[4], focos l.1062) into a SpotLight whose .map is an animated caustic texture (spot light maps exist in r170). They project moving light onto the umbrella underside, the walls and the palm trunks. LEDs power on in sequence when the extra is enabled. Add real bloom, a soft underwater glow, stars and the moon path. Tiers 0-1 keep the current emissive and halo.

**Coste:** GPU: 4 shadowless spot lights are cheap; shadows only on tier 3. Effort: M, 1-2 days.

### Configurator micro-animations · Prioridad 2

On aqf:piscina changes:
- Tile colour flips as a ripple wave (aplicarColoresGres).
- A slosh impulse when dimensions change.
- Coping pieces are re-laid in a cascade when L or W change.
- Choosing desbordante makes the water start overflowing and fills the catch channel.
- Choosing cascada raises the wall first, then the water starts.
Under reduced motion every state change is instant.

**Coste:** GPU: negligible. Effort: S-M, about 1 day.

### Infinity edge and cascade sheets · Prioridad 2

Replace the noise-alpha planes (crearMatCaida l.499-524) with thin curved ribbons that share the water material (refraction, Fresnel). Give them flow-mapped scrolling normals, an aerated white core, and impact foam and spray. Make the catch channel (l.640-658) real water using the same shader.

**Coste:** GPU: low. Effort: M, 1-2 days.

### Cinematic camera paths · Prioridad 2

Turn KF (l.1482) into Catmull-Rom curves per phase, expressed relative to the encuadrar() frame (keep the DOM 'hueco' measurement and the lens shift in actualizarCamara l.1515). Add subtle handheld noise and an idle hero dolly (not under reduced motion). Replace the white veil between hero, configurator and obra with a 'rewind' camera transition.

**Coste:** GPU: none. Effort: M, 1-2 days.

### Poster renders for first paint and the no-WebGL fallback · Prioridad 2

Render the upgraded scene (tier 3, ?congelar) at 1440×900 and 390×844 as WebP or AVIF. Use them as the first-paint background of [data-escenario] (so the LCP does not get worse) and as the no-WebGL image, instead of or next to the Unsplash example photo (index.html l.172-175). Label them 'Recreación 3D ilustrativa'. The live SVG configurator ([data-ilustracion]) stays for sin-3d.

**Coste:** Runtime: none; about 100-250 KB per image. Effort: S.

### Photo mode with path tracing · Prioridad 3

Desktop only and on demand ('Ver en calidad foto'): three-gpu-pathtracer (verify current version) renders the current configuration progressively. It needs Standard/Physical materials; custom ShaderMaterials cannot be path-traced, so the P1 material conversions come first. Label the result 'Recreación 3D ilustrativa' and optionally offer a download.

**Coste:** Heavy GPU, but opt-in; library about 200-400 KB. Effort: M-L.

### WebGPU/TSL and smooth scrolling (evaluate later) · Prioridad 3

WebGPURenderer with TSL only as a full rewrite: every onBeforeCompile and ShaderMaterial would need a TSL port, plus a tested WebGL2 fallback. Lenis is optional, and only if it does not conflict with leerScroll, anchor links, the mobile card threshold, the assistant's asegurarVisible() or reduced motion.

**Coste:** Effort: XL for WebGPU, S for Lenis. High risk, low payoff right now.

## Recursos necesarios

- Day sky HDRI for IBL: a Poly Haven 'puresky' (sky only). Example: kloofendal_48d_partly_cloudy_puresky (CC0; 1K .hdr is 1.4 MB, dl.polyhaven.org returned 200 with CORS open). Ship 1K-2K as .hdr or UltraHDR .jpg (about 0.3-1 MB) in assets/3d/ with CREDITOS.md.
- Golden-hour HDRI (Poly Haven, CC0), 1K. Alternatively generate the dusk environment from Sky.js with no download.
- PBR texture sets, CC0 (ambientCG or Poly Haven): limestone or travertine (coping), outdoor stone or porcelain pavers, wood decking, white lime render, lawn, soil, gravel, rough concrete or shotcrete, rusty metal (rebar), canvas fabric, brushed steel. 1K for mobile and 2K for desktop; albedo + normal + ORM, encoded to KTX2 (ETC1S for colour, UASTC for normals).
- Water normal maps: three.js examples textures/water/Water_1_M_Normal.jpg and Water_2_M_Normal.jpg (the jsDelivr GitHub mirror at r170 returns 200; verify the licence), or procedural; 512²-1K.
- Foam / whitewater mask: procedural noise, or a CC0 texture at 512² in KTX2.
- Vegetation GLB: Mediterranean palm (fan/date), olive, Italian cypress, stone-pine impostor, shrubs and lavender cards. Sources: CC0 libraries (Poly Haven models and others; check each licence) or EZ-Tree output (MIT, verify). Compress with Draco/Meshopt via gltf-transform; under 20k triangles each, with LODs/impostors; alpha frond atlas 1K.
- Optional construction props GLB (CC0, no brand logos): mini excavator, wheelbarrow, rebar bundle, gunite hose and nozzle, garden hose reel; under 30k triangles each.
- Decoders from the same three version: examples/jsm/libs/basis (basis_transcoder.js and .wasm; present in r170) and libs/draco (or the meshopt decoder).
- Tooling, usable in the cloud via npm/apt (verify current versions): @gltf-transform/cli, KTX-Software toktx or basisu, optional headless Blender (apt) for impostors or baked AO, ffmpeg for frame sequences.
- Budget (docs/traspaso-3d.md §4): about 3 MB of 3D assets on mobile before interaction and 8-10 MB on desktop, loaded progressively.

## Lo que no se puede romper

- Price model unchanged: PRECIOS (main.js l.11-37, keeping the 'PRECIOS ORIENTATIVOS PROVISIONALES' comment) and precioPiscina (l.105), including the ×1.55 desbordante factor, the ×1.08 factor when depth exceeds 1.6 m, and the note 'Orientativo, IVA no incluido. El precio final, gratis y por escrito tras la visita.'
- profundidad() identical in escena-piscina.js l.45-56 and main.js l.116, so the 3D depth and the m³ volume agree.
- Configurator hooks: [data-config] with keyboard-navigable tabs, [data-cfg-rango], [data-cfg-m] x2 (m² and m³), [data-cfg-plazo], [data-cfg-anuncio] (aria-live), [data-cfg-wa] x2 (WhatsApp text with the full configuration), [data-cfg-email], [data-vista] x4, [data-dianoche], and the [data-ilustracion] SVG.
- Event contract: aqf:escena-lista, aqf:3d-listo (first frame), aqf:piscina, aqf:vista (jardin/arriba/agua/mar), aqf:dianoche ({dia}), aqf:chapuzon (title wobble).
- Boot: classic defer main.js and escena-piscina.js, then the importmap and the inline module calling window.AQF_escena3D(THREE, extras). The WebGL2 check and the 9 s fallback to sin-3d (main.js l.134-154) must keep working, which means the first frame must still arrive quickly.
- Classes on html: js, rm, sin-3d, con-3d, es-noche, en-obra, cfg-activa, menu-abierto. Also .escenario.listo/.interactivo/.arrastrando, li.fase[data-fase=0..7].activa, and [data-velo] opacity.
- Couplings: the cascada type and the cascada extra stay in sync; desbordante jumps to the 'mar' view; the LED extra switches to night and shows the 'Ver de día' chip. If the obra ends at dusk, use a separate parameter and do not touch es-noche.
- Auto-framing from DOM 'hueco' measurements (panel, chips, cards); the mobile phase threshold (tarjetaAbajo/tarjetaAlto); drag only in the configurator with touch-action pan-y; view buttons as the keyboard alternative.
- Reduced motion: no automatic motion, render on demand, phases shown as a list with photos, controls still working.
- No WebGL or ?sin3d: fallback image plus the live SVG configurator with price and WhatsApp.
- Performance guards: DPR capped (≤2 desktop, about 1.5 mobile); pause offscreen (IntersectionObserver on [data-viaje]) and on hidden tabs; no console errors or failed requests; no horizontal scroll.
- Honesty: the 3D is illustrative. Add a 'Recreación 3D ilustrativa' label once it looks photoreal. No new numbers (no per-phase durations; only 'unas 6 semanas'), no people who could read as Diego or his team, no brand logos on machines, prices only from PRECIOS.
- P5 identity: warm, family, summer. Palette Abismo #05304A, Piscina #0A6E9E, Turquesa #1EB8C9, Espuma #DDF6F7, Gresite #F6FBFC, Junta #C9D6DA, flotador accent #FFC83D, rounded display type. It must not converge with P3's technical look.
- Hero text keeps AA contrast over the brighter 3D (gradients in css l.189-238); exactly one h1.
- Keep the propuesta-nav.js line and noindex; ?limpio for captures. Regenerate assets/capturas/05-escritorio.jpg and 05-movil.jpg and review the index 'Peso en el móvil' row.
- Moving P5 to http-only is allowed (docs/contexto.md l.175) but must be stated in the README. Under file://, or if an asset fails, degrade to the procedural scene and never leave a blank stage.

## Riesgos

- Cloud network: the page imports three from jsDelivr. With the default 'Limited' network the module never loads, main.js switches to sin-3d after 9 s, and every capture silently shows the fallback. Use 'Full' network or vendored libraries (npm works under Limited).
- No GPU in the cloud. SwiftShader measured 4.4-4.8 fps at 1440×900 and about 15 fps at 390×844 on the current scene on this PC; the repo docs report about 2 fps. After the upgrade, expect under 1 fps at 1440. Because dt is capped (l.1714), the camera and crane are caught mid-way in captures. Use the deterministic URL hooks and a long --wait, run one qa-shot at a time (parallel runs starve each other), judge visuals from frame sequences, and leave fps and thermals to the user's PC (--gpu) and a real phone.
- Mobile and iOS memory and heat: several HalfFloat render targets (transmission, planar reflection, heightfield, caustics, composer) add memory pressure and thermal throttling. Check EXT_color_buffer_float/half_float support and fall back to the analytic waves.
- Shader compile stalls: many material variants could push the first frame past the 9 s fallback on slow phones. Use compileAsync, KHR_parallel_shader_compile and progressive upgrade from the cheap scene.
- Colour pipeline: a composer can cause double tone mapping or a wrong colour space. Gresite swatches may shift under AgX versus Neutral. Transparent sheets and drops can sort wrongly against the transmission pass.
- Upgrading three from 0.170 to 0.18x changes the build (three.core.js + three.module.js), may rename chunks targeted by the onBeforeCompile string replacements, and may move addon paths. Pin exact versions and read the migration guide.
- Asset loading under file://: Chrome blocks fetch and WebGL use of local files, so the file:// path must stay procedural or load from a CORS CDN (the jsDelivr GitHub mirror of the repo has CORS open). Repo size grows, so keep assets lean and keep CREDITOS.md.
- GSAP or Lenis can conflict with the custom leerScroll mapping, anchor links, the mobile card threshold and the reform assistant's asegurarVisible(). Lenis also conflicts with reduced motion.
- Honesty: photoreal renders could be mistaken for Diego's real work, so label them. Avoid people, logos and invented durations. CC-BY assets need credit; prefer CC0.
- Licences: verify the WebGL Water code licence and the three.js example texture licences before copying. Confirm EZ-Tree's licence (MIT).
- Contrast: a brighter sky and bloom can drop the hero headline below AA. Re-test with the existing CSS gradients at 1440 and 390.

#!/usr/bin/env node
// vendor.mjs — copia a vendor/ las librerías 3D con versión fija, minificadas y con su licencia.
//
// Uso (desde la raíz del repositorio):
//   mkdir -p /tmp/vendor-npm && cd /tmp/vendor-npm && npm init -y
//   npm install three@0.187.0 postprocessing@6.39.6 n8ao@2.1.1 esbuild@0.25.10
//   cd - && node tools/vendor.mjs /tmp/vendor-npm/node_modules [addon/extra.js ...]
//
// Los addons de three (examples/jsm) se copian a partir de la lista ADDONS (más los que se pasen
// como argumentos) con todas sus importaciones relativas. Se descartan los que dependen de
// three/webgpu o three/tsl (aquí solo se usa WebGLRenderer).
// Licencias: three (MIT), postprocessing (Zlib), n8ao (ISC / CC0). Todas permiten uso comercial.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const nm = path.resolve(process.argv[2] || '');
if (!fs.existsSync(path.join(nm, 'three/package.json'))) {
  console.error('Uso: node tools/vendor.mjs <ruta a node_modules> [addon extra...]');
  process.exit(1);
}
const require = createRequire(path.join(nm, 'x.js'));
const esbuild = require('esbuild');
const OUT = path.resolve('vendor');

const ADDONS = [
  'controls/OrbitControls.js',
  'environments/RoomEnvironment.js',
  'geometries/RoundedBoxGeometry.js',
  'geometries/ConvexGeometry.js',
  'geometries/DecalGeometry.js',
  'lines/LineSegments2.js', 'lines/LineSegmentsGeometry.js', 'lines/LineMaterial.js',
  'lines/Line2.js', 'lines/LineGeometry.js',
  'loaders/GLTFLoader.js', 'loaders/HDRLoader.js', 'loaders/RGBELoader.js',
  'loaders/UltraHDRLoader.js', 'loaders/EXRLoader.js',
  'libs/meshopt_decoder.module.js',
  'math/SimplexNoise.js', 'math/ImprovedNoise.js',
  'misc/GPUComputationRenderer.js',
  'objects/Sky.js', 'objects/Reflector.js', 'objects/Refractor.js', 'objects/Lensflare.js',
  'objects/Water.js', 'objects/Water2.js', 'objects/GroundedSkybox.js',
  'postprocessing/EffectComposer.js', 'postprocessing/RenderPass.js', 'postprocessing/ShaderPass.js',
  'postprocessing/OutputPass.js', 'postprocessing/UnrealBloomPass.js', 'postprocessing/SMAAPass.js',
  'postprocessing/FXAAPass.js', 'postprocessing/GTAOPass.js', 'postprocessing/SAOPass.js',
  'postprocessing/SSAOPass.js', 'postprocessing/BokehPass.js', 'postprocessing/TAARenderPass.js',
  'postprocessing/SSAARenderPass.js', 'postprocessing/Pass.js', 'postprocessing/ClearPass.js',
  'postprocessing/TexturePass.js', 'postprocessing/SavePass.js', 'postprocessing/MaskPass.js',
  'shaders/FXAAShader.js', 'shaders/CopyShader.js', 'shaders/GammaCorrectionShader.js',
  'shaders/VignetteShader.js', 'shaders/HorizontalBlurShader.js', 'shaders/VerticalBlurShader.js',
  'utils/BufferGeometryUtils.js', 'utils/SceneUtils.js', 'utils/GeometryUtils.js',
  'utils/SkeletonUtils.js', 'utils/CameraUtils.js',
  'csm/CSM.js', 'csm/CSMShader.js', 'csm/CSMFrustum.js',
  'modifiers/SimplifyModifier.js', 'modifiers/TessellateModifier.js',
  'curves/NURBSCurve.js', 'curves/NURBSUtils.js',
  'math/MeshSurfaceSampler.js', 'modifiers/CurveModifier.js',
  'geometries/ParametricGeometry.js', 'geometries/ParametricFunctions.js',
  'objects/MarchingCubes.js', 'lights/RectAreaLightUniformsLib.js',
  'postprocessing/FilmPass.js', 'postprocessing/LUTPass.js', 'postprocessing/OutlinePass.js',
  'postprocessing/AfterimagePass.js', 'postprocessing/BloomPass.js',
  'loaders/SVGLoader.js', 'exporters/GLTFExporter.js',
  ...process.argv.slice(3)
];

const THREE_DIR = path.join(nm, 'three');
const JSM = path.join(THREE_DIR, 'examples/jsm');
const version = (p) => JSON.parse(fs.readFileSync(path.join(nm, p, 'package.json'), 'utf8')).version;

// esbuild (legalComments: 'inline') solo conserva los comentarios /*! … */ y los que llevan @license o @preserve.
// Algunas librerías de examples/jsm/libs (meshoptimizer, MIT) llevan su aviso de copyright en comentarios // normales
// y se perdía al minificar: se pasa a /*! … */, sin la dirección de correo del autor (como en su LICENSE.md).
function avisoLegal(code) {
  const m = code.match(/^(?:\/\/[^\n]*\n)+/);
  if (!m || !/licen[cs]e|copyright/i.test(m[0]) || /@license|@preserve/.test(m[0])) return '';
  const lineas = m[0].trim().split('\n').map((l) => l.replace(/^\/\/\s?/, '').replace(/\s*\([^()\s]+@[^()\s]+\)/g, '').trimEnd());
  return `/*!\n${lineas.join('\n')}\n*/`;
}
function minify(code, file) {
  return avisoLegal(code) + esbuild.transformSync(code, {
    loader: 'js', format: 'esm', minify: true, legalComments: 'inline', target: 'es2020',
    sourcefile: file
  }).code;
}
function write(dest, code) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, code);
}
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
let total = 0;
function put(dest, code) { write(dest, code); total += Buffer.byteLength(code); }

fs.rmSync(OUT + '/three', { recursive: true, force: true });
fs.rmSync(OUT + '/postprocessing', { recursive: true, force: true });
fs.rmSync(OUT + '/n8ao', { recursive: true, force: true });

// three: build partida en core + module (desde r17x)
const core = fs.readFileSync(path.join(THREE_DIR, 'build/three.core.js'), 'utf8');
const mod = fs.readFileSync(path.join(THREE_DIR, 'build/three.module.js'), 'utf8')
  .replaceAll("'./three.core.js'", "'./three.core.min.js'");
put(path.join(OUT, 'three/build/three.core.min.js'), minify(core, 'three.core.js'));
put(path.join(OUT, 'three/build/three.module.min.js'), minify(mod, 'three.module.js'));
fs.copyFileSync(path.join(THREE_DIR, 'LICENSE'), path.join(OUT, 'three/LICENSE'));

// addons con sus importaciones relativas
const seen = new Set();
const skipped = [];
const importRe = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;
function addAddon(rel) {
  rel = rel.replace(/\\/g, '/');
  if (seen.has(rel)) return true;
  const src = path.join(JSM, rel);
  if (!fs.existsSync(src)) { console.warn('  no existe:', rel); return false; }
  const code = fs.readFileSync(src, 'utf8');
  const deps = [];
  for (const m of code.matchAll(importRe)) {
    const spec = m[1] || m[2] || m[3];
    if (!spec) continue;
    if (/^three\/(webgpu|tsl)/.test(spec)) { skipped.push(rel); return false; }
    if (spec.startsWith('.')) deps.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)));
  }
  seen.add(rel);
  for (const d of deps) addAddon(d);
  put(path.join(OUT, 'three/examples/jsm', rel), minify(code, rel));
  return true;
}
for (const a of ADDONS) addAddon(a);

// postprocessing (pmndrs) y N8AO
const pp = fs.readFileSync(path.join(nm, 'postprocessing/build/index.js'), 'utf8');
put(path.join(OUT, 'postprocessing/postprocessing.min.js'), minify(pp, 'postprocessing.js'));
fs.copyFileSync(path.join(nm, 'postprocessing/LICENSE.md'), path.join(OUT, 'postprocessing/LICENSE.md'));
const n8 = fs.readFileSync(path.join(nm, 'n8ao/dist/N8AO.js'), 'utf8');
put(path.join(OUT, 'n8ao/N8AO.min.js'), minify(n8, 'N8AO.js'));
fs.copyFileSync(path.join(nm, 'n8ao/LICENSE'), path.join(OUT, 'n8ao/LICENSE'));

const v = { three: version('three'), postprocessing: version('postprocessing'), n8ao: version('n8ao') };
fs.writeFileSync(path.join(OUT, 'versiones.json'), JSON.stringify({
  ...v,
  addons: [...seen].sort(),
  generado: 'node tools/vendor.mjs (ver cabecera del script)'
}, null, 2) + '\n');

console.log(`vendor/ listo: three ${v.three}, postprocessing ${v.postprocessing}, n8ao ${v.n8ao}`);
console.log(`  ${seen.size} archivos de addons, ${kb(total)} en total (sin comprimir)`);
if (skipped.length) console.log('  descartados por depender de WebGPU/TSL:', [...new Set(skipped)].join(', '));

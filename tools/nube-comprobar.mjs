#!/usr/bin/env node
// Comprobación del entorno al empezar una sesión en la nube (Claude Code on the web).
// La lanza el hook SessionStart de .claude/settings.json. En local (sin CLAUDE_CODE_REMOTE) no hace nada.
// Lo que imprime entra en el contexto de Claude: dice qué dominios están bloqueados por la red del entorno.
import { execFileSync } from 'node:child_process';
import os from 'node:os';

if (process.env.CLAUDE_CODE_REMOTE !== 'true') process.exit(0);

const HOSTS = [
  ['registry.npmjs.org', 'https://registry.npmjs.org/three', 'npm'],
  ['cdn.jsdelivr.net', 'https://cdn.jsdelivr.net/npm/three@0.170.0/package.json', 'three.js (la v1 de la 3 y la 5, y las propuestas 1, 3 y 5 con doble clic) y Leaflet (propuesta 4) por CDN'],
  ['images.unsplash.com', 'https://images.unsplash.com/photo-1543489822-c49534f3271f?w=16', 'fotos de ejemplo de las propuestas'],
  ['api.fontshare.com', 'https://api.fontshare.com/v2/css?f[]=pally@400', 'tipografía de la propuesta 5'],
  ['tile.openstreetmap.org', 'https://tile.openstreetmap.org/0/0/0.png', 'mapa de la propuesta 4'],
  ['dl.polyhaven.org', 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr', 'HDRIs, texturas y modelos CC0 (Poly Haven)'],
  ['api.polyhaven.com', 'https://api.polyhaven.com/types', 'API de Poly Haven'],
  ['ambientcg.com', 'https://ambientcg.com/', 'texturas CC0 (ambientCG)'],
];

function read(out) {
  const status = Number((out.match(/^HTTP\/[\d.]+ (\d{3})/gm) || []).pop()?.split(' ')[1] || 0);
  const deny = (out.match(/^x-deny-reason:\s*(.+)$/im) || [])[1];
  if (deny) return { ok: false, text: `BLOQUEADO (${deny.trim()})` };
  if (status === 403 && /proxy|CONNECT/i.test(out)) return { ok: false, text: 'BLOQUEADO (403 del proxy)' };
  return { ok: status > 0 && status < 500, text: status ? `ok (HTTP ${status})` : 'sin respuesta' };
}
function probe(url) {
  try {
    return read(execFileSync('curl', ['-s', '-r', '0-1023', '-o', os.devNull, '-D', '-', '--max-time', '8', url], { encoding: 'utf8' }));
  } catch (e) {
    const out = String(e.stdout || '');
    return out ? read(out) : { ok: false, text: 'sin conexión' };
  }
}

const node = process.versions.node;
const lines = [`[Entorno en la nube] Node ${node}${Number(node.split('.')[0]) < 22 ? ' (usa Node 22+ para tools/qa-shot.mjs o `npm i ws`)' : ''} · Chrome: ${process.env.CHROME_PATH || 'busca /usr/bin/google-chrome'}`];
const blocked = [];
for (const [host, url, why] of HOSTS) {
  const r = probe(url);
  lines.push(`- ${host}: ${r.text} — ${why}`);
  if (!r.ok) blocked.push(host);
}
if (blocked.length) {
  lines.push(`AVISO: la red de este entorno no deja llegar a ${blocked.join(', ')}. Sin eso, las páginas no cargan three.js ni las fotos en las pruebas y no se pueden descargar HDRIs ni texturas. ` +
    'Pide al usuario que en claude.ai/code abra la configuración del entorno (icono del engranaje) y ponga el acceso a red en "Full", o que añada esos dominios en "Allowed domains". ' +
    'Mientras tanto, lo que venga de npm sí se puede instalar y servir desde el propio repositorio.');
} else {
  lines.push('Red: todos los dominios necesarios responden.');
}
console.log(lines.join('\n'));

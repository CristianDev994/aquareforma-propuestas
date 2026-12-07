// node linkcheck.mjs <baseUrl/> <page> [<page> ...]
// Fetches each page, collects every referenced resource (HTML attributes, srcset,
// inline/linked CSS url(), relative paths in local JS), resolves them against the
// page URL and checks the HTTP status. Same-origin and external refs are reported apart.
const [base, ...pages] = process.argv.slice(2);
if (!base || !pages.length) { console.error('usage: node linkcheck.mjs <baseUrl/> <page>...'); process.exit(2); }
const origin = new URL(base).origin;
const SKIP = /^(#|mailto:|tel:|sms:|javascript:|data:|blob:|about:)/i;
const cache = new Map();
const refs = new Map(); // url -> Set(of "page <- source")

async function check(u, method = 'HEAD') {
  const key = u;
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    try {
      let r = await fetch(u, { method, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 linkcheck' } });
      if (method === 'HEAD' && (r.status === 405 || r.status === 403 || r.status === 400)) {
        r = await fetch(u, { method: 'GET', redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 linkcheck' } });
      }
      try { await r.arrayBuffer(); } catch {}   // leer el cuerpo: si no, undici (Node 22) se cae con el HTTP/1.0 de python3 -m http.server
      return r.status;
    } catch (e) { return 'ERR ' + (e.cause?.code || e.message); }
  })();
  cache.set(key, p);
  return p;
}
async function text(u) { const r = await fetch(u); return { status: r.status, body: r.ok ? await r.text() : '' }; }
function add(raw, against, from) {
  if (!raw) return;
  raw = raw.trim().replace(/&amp;/g, '&');
  if (!raw || SKIP.test(raw) || raw.includes('${')) return;
  let u;
  try { u = new URL(raw, against); } catch { return; }
  if (!/^https?:$/.test(u.protocol)) return;
  if (u.hostname === 'wa.me' || u.hostname === 'api.whatsapp.com') return; // deep links, not resources
  u.hash = '';
  const k = u.href;
  if (!refs.has(k)) refs.set(k, new Set());
  refs.get(k).add(from);
}
const attrRe = /\b(?:href|src|poster|data-src|content)\s*=\s*"([^"]+)"|\b(?:href|src|poster|data-src)\s*=\s*'([^']+)'/gi;
const srcsetRe = /\b(?:srcset|imagesrcset)\s*=\s*["']([^"']+)["']/gi;
const cssUrlRe = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
const importRe = /@import\s+(?:url\()?["']([^"']+)["']/gi;
const jsPathRe = /["'`]((?:\.\.?\/|assets\/|img\/|css\/|js\/)[^"'`\s${}]+\.(?:js|mjs|css|jpe?g|png|webp|avif|svg|json|html|glb|gltf|mp4|webm|woff2?))["'`]/gi;
const importMapRe = /<script[^>]*type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi;

for (const page of pages) {
  const pageUrl = new URL(page, base).href;
  const { status, body } = await text(pageUrl);
  if (status !== 200) { console.log(`PAGE ${status}  ${pageUrl}`); continue; }
  const label = pageUrl.replace(base, '/');
  for (const m of body.matchAll(attrRe)) {
    const v = m[1] ?? m[2];
    // only treat content= as a URL when it looks like one (og:image etc.)
    if (/^content=/i.test(m[0]) && !/^(https?:)?\/\/|^\.\.?\//.test(v)) continue;
    add(v, pageUrl, `${label} <- html`);
  }
  for (const m of body.matchAll(srcsetRe)) m[1].split(',').forEach((s) => add(s.trim().split(/\s+/)[0], pageUrl, `${label} <- srcset`));
  for (const m of body.matchAll(cssUrlRe)) add(m[2], pageUrl, `${label} <- inline css`);
  for (const m of body.matchAll(importMapRe)) {
    try { Object.values(JSON.parse(m[1]).imports || {}).forEach((v) => add(v, pageUrl, `${label} <- importmap`)); } catch {}
  }
  // linked local CSS and JS: scan them too
  const local = [...refs.keys()].filter((k) => k.startsWith(origin) && /\.(css|m?js)$/.test(new URL(k).pathname));
  for (const asset of local) {
    if (cache.has('scan:' + asset)) continue;
    cache.set('scan:' + asset, true);
    const { status: s, body: src } = await text(asset);
    if (s !== 200) continue;
    const aLabel = asset.replace(base, '/');
    if (asset.endsWith('.css')) {
      for (const m of src.matchAll(cssUrlRe)) add(m[2], asset, `${aLabel} <- css url()`);
      for (const m of src.matchAll(importRe)) add(m[1], asset, `${aLabel} <- @import`);
    } else {
      // relative paths inside JS usually resolve against the page (DOM usage)
      for (const m of src.matchAll(jsPathRe)) add(m[1], pageUrl, `${aLabel} <- js string (resolved vs page)`);
      for (const m of src.matchAll(/["'`](https:\/\/[^"'`\s${}]+)["'`]/g)) add(m[1], asset, `${aLabel} <- js url`);
    }
  }
}

const all = [...refs.keys()];
const same = all.filter((u) => u.startsWith(origin));
const ext = all.filter((u) => !u.startsWith(origin));
const pool = async (list, n, fn) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const j = i++; out[j] = await fn(list[j]); } })); return out; };
const sameStatus = await pool(same, 8, (u) => check(u, 'GET'));
const extStatus = await pool(ext, 8, (u) => check(u, 'HEAD'));
const bad = [];
same.forEach((u, i) => { if (sameStatus[i] !== 200) bad.push(['SAME', sameStatus[i], u]); });
ext.forEach((u, i) => { if (!(extStatus[i] >= 200 && extStatus[i] < 400)) bad.push(['EXT', extStatus[i], u]); });
console.log(`pages: ${pages.length} | same-origin refs: ${same.length} | external refs: ${ext.length}`);
const hosts = {};
ext.forEach((u) => { const h = new URL(u).hostname; hosts[h] = (hosts[h] || 0) + 1; });
console.log('external hosts:', Object.entries(hosts).map(([h, c]) => `${h}(${c})`).join(', '));
if (!bad.length) console.log('BROKEN: none');
else for (const [kind, st, u] of bad) console.log(`BROKEN ${kind} ${st}  ${u}\n    from: ${[...refs.get(u)].slice(0, 3).join(' | ')}`);

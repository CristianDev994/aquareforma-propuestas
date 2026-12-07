/*
  Navegador entre propuestas — SOLO para presentar las propuestas a Diego.
  Quitar esta línea en la web definitiva:  <script src="../assets/propuesta-nav.js" defer></script>
  - Añade ?limpio a la URL para ocultarlo (capturas, presentaciones).
  - Una página puede subirlo con la variable CSS --propnav-bottom (p. ej. si tiene barra inferior en móvil).
*/
(() => {
  const P = [
    { n: 1, slug: '01-bajo-el-agua', name: 'Bajo el agua' },
    { n: 2, slug: '02-antes-y-despues', name: 'Antes y después' },
    { n: 3, slug: '03-del-plano-a-tu-casa', name: 'Del plano a tu casa' },
    { n: 4, slug: '04-costa-del-sol', name: 'Costa del Sol' },
    { n: 5, slug: '05-tu-primer-chapuzon', name: 'Tu primer chapuzón' },
  ];
  if (/[?&]limpio\b/.test(location.search)) return;
  const n = Number(document.documentElement.dataset.propuesta) ||
    (P.find((p) => decodeURIComponent(location.pathname).includes(p.slug)) || {}).n;
  if (!n) return;
  const cur = P[n - 1];
  const prev = P[(n + 3) % 5];
  const next = P[n % 5];
  const href = (p) => `../${p.slug}/index.html`;

  const host = document.createElement('div');
  host.setAttribute('data-propuesta-nav', '');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
  <style>
    :host { position: fixed; left: 12px; bottom: var(--propnav-bottom, 12px); z-index: 2147483000;
      font: 500 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #fff; }
    .wrap { background: rgba(5, 40, 62, .92); border: 1px solid rgba(255,255,255,.16); border-radius: 14px;
      box-shadow: 0 8px 28px rgba(0,0,0,.28); overflow: hidden; backdrop-filter: blur(6px); }
    button, a { font: inherit; color: inherit; }
    .toggle { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; background: none;
      border: 0; cursor: pointer; white-space: nowrap; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #2CC3D3; flex: none; }
    .panel { display: none; padding: 6px; border-top: 1px solid rgba(255,255,255,.12); min-width: 230px; }
    .open .panel { display: block; }
    .panel a { display: flex; gap: 10px; align-items: center; padding: 9px 10px; border-radius: 9px; text-decoration: none; }
    .panel a:hover, .panel a:focus-visible { background: rgba(255,255,255,.1); }
    .panel a[aria-current="page"] { background: rgba(44,195,211,.22); }
    .num { width: 20px; text-align: right; opacity: .7; font-variant-numeric: tabular-nums; }
    .row { display: flex; gap: 6px; padding: 6px 4px 2px; }
    .row a { flex: 1; justify-content: center; border: 1px solid rgba(255,255,255,.16); }
    :focus-visible { outline: 2px solid #2CC3D3; outline-offset: 2px; }
    .corto { display: none; font-variant-numeric: tabular-nums; }
    /* En móvil: solo un botón redondo "1/5" para no tapar el contenido */
    @media (max-width: 720px) {
      :host { left: 10px; }
      .wrap { border-radius: 22px; opacity: .9; }
      .open.wrap { opacity: 1; border-radius: 14px; }
      .toggle { width: 44px; height: 44px; min-height: 44px; padding: 0; justify-content: center; }
      .open .toggle { width: auto; padding: 0 12px; }
      .largo, .dot { display: none; }
      .corto { display: inline; font-size: 12px; font-weight: 700; }
      .open .largo { display: inline; }
      .open .corto { display: none; }
    }
  </style>
  <nav class="wrap" aria-label="Propuestas de diseño">
    <button class="toggle" type="button" aria-expanded="false" aria-label="Propuesta ${cur.n} de 5: ${cur.name}. Ver todas las propuestas">
      <span class="dot" aria-hidden="true"></span>
      <span class="largo" aria-hidden="true">Propuesta ${cur.n} de 5 · ${cur.name}</span>
      <span class="corto" aria-hidden="true">${cur.n}/5</span>
    </button>
    <div class="panel">
      ${P.map((p) => `<a href="${href(p)}"${p.n === n ? ' aria-current="page"' : ''}><span class="num">${p.n}</span>${p.name}</a>`).join('')}
      <div class="row">
        <a href="${href(prev)}" aria-label="Propuesta anterior: ${prev.name}">Anterior</a>
        <a href="../index.html">Índice</a>
        <a href="${href(next)}" aria-label="Siguiente propuesta: ${next.name}">Siguiente</a>
      </div>
    </div>
  </nav>`;
  const wrap = root.querySelector('.wrap');
  const btn = root.querySelector('.toggle');
  btn.addEventListener('click', () => {
    const open = !wrap.classList.contains('open');
    wrap.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrap.classList.contains('open')) { wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
  });
  (document.readyState === 'loading') ? document.addEventListener('DOMContentLoaded', () => document.body.appendChild(host)) : document.body.appendChild(host);
})();

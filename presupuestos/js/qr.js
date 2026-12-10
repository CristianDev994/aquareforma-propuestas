// Código QR en SVG, para conectar otro aparato al panel (qrcode-generator, MIT: vendor/qrcode-generator).
import qrcode from '../../vendor/qrcode-generator/qrcode.mjs';

const NS = 'http://www.w3.org/2000/svg';

export function qrSVG(texto, { etiqueta = 'Código QR', margen = 4 } = {}) {
  const q = qrcode(0, 'M');
  q.addData(texto);
  q.make();
  const n = q.getModuleCount();
  const lado = n + margen * 2;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${lado} ${lado}`);
  svg.setAttribute('class', 'qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', etiqueta);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const fondo = document.createElementNS(NS, 'rect');
  fondo.setAttribute('width', String(lado));
  fondo.setAttribute('height', String(lado));
  fondo.setAttribute('fill', '#ffffff');
  let d = '';
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c + margen} ${f + margen}h1v1h-1z`;
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  p.setAttribute('fill', '#05304A');
  svg.append(fondo, p);
  return svg;
}

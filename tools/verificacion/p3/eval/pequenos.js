// Lista los objetivos táctiles visibles de menos de 24 px (los que cuenta qa-shot) y de menos de 44 px
await new Promise((r) => setTimeout(r, 1500));
const desc = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' «' + (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '»';
const todos = [...document.querySelectorAll('a, button, input, select, textarea, [role=button]')].map((el) => {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  return { el, w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' };
}).filter((o) => o.vis);
return {
  menos24: todos.filter((o) => o.w < 24 || o.h < 24).map((o) => desc(o.el) + ' ' + o.w + '×' + o.h),
  menos44: todos.filter((o) => (o.w < 44 || o.h < 44) && !(o.w < 24 || o.h < 24)).map((o) => desc(o.el) + ' ' + o.w + '×' + o.h).slice(0, 40)
};

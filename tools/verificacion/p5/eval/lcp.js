// FCP y entradas de LCP (elemento, tamaño y archivo) de la carga: para ver si el póster es el LCP
const entries = await new Promise((r) => { const out = []; new PerformanceObserver((l) => { out.push(...l.getEntries()); }).observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => r(out), 2500); });
const fcp = performance.getEntriesByName('first-contentful-paint')[0];
return { fcp: fcp && Math.round(fcp.startTime), lcp: entries.map((e) => [Math.round(e.startTime), e.element ? e.element.tagName + '.' + (e.element.className || '') : '?', e.size, (e.url || '').split('/').pop().slice(0, 40)]) };

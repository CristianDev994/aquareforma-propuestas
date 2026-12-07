// Geometría del póster frente al escenario: cajas, tamaño natural, archivo elegido y object-position
const esc = document.querySelector('.escenario'), img = document.querySelector('.escenario-foto');
const r = (e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
return { esc: r(esc), img: r(img), nat: [img.naturalWidth, img.naturalHeight], src: img.currentSrc.split('/').pop(), vp: [innerWidth, innerHeight, devicePixelRatio], op: getComputedStyle(img).objectPosition };

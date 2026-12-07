// Ondas deterministas con ?t=7.3: dos impactos y un roce, con edades fijas
const t = window.Agua && Agua.ahora ? Agua.ahora() : 7.3;
const w = innerWidth, h = innerHeight;
Agua.gota(w * 0.62, h * 0.55, 1.5, t - 0.9);
Agua.gota(w * 0.82, h * 0.30, 1.1, t - 1.7);
Agua.gota(w * 0.35, h * 0.80, 0.4, t - 0.5);
if (window.AQF3D && AQF3D.listoPromesa) await Promise.race([AQF3D.listoPromesa, new Promise((r) => setTimeout(r, 60000))]);
await new Promise((r) => setTimeout(r, 1200));
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
return 'gotas';

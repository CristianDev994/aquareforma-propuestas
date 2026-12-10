// Dirección de la copia en la nube, sin barra al final. En Cloudflare, el mismo Worker sirve el panel y la nube
// (../src/index.js), así que es la dirección de la propia página. Vacía (''), el panel guarda solo en cada aparato.
export const NUBE = location.origin;

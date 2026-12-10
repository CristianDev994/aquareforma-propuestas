// Dirección de la copia en la nube, sin barra al final. En Cloudflare, el mismo Worker sirve el panel y la nube
// (../src/index.js), así que es la dirección de la propia página. Vacía (''), el panel guarda solo en cada aparato.
export const NUBE = location.origin;

// Parte pública de la llave maestra (P-256, en base64url). La llave maestra la guarda quien mantiene el panel, fuera
// del panel y de este repositorio. Con esta parte, el panel deja en la nube una copia cerrada de la llave de
// emergencia de Diego, para poder devolverle el acceso si un día olvida el PIN y pierde la llave. Vacía (''), no
// se deja ninguna copia: sin PIN ni llave no habría vuelta atrás. Ver ../LEEME.md («Si Diego lo olvida todo»).
export const RESCATE = 'BHMrARPImHIBU1DfeVWp2tuurm6lfIKflkMIwjVxv0JSNnxe2pH-Z3Y4ELNWvioG61LHd0LMOhv7SSbXt9-MkcY';

// La web de Aquareforma, la que enseña los precios que Diego cambia en Ajustes → Precios de la web.
export const WEB = 'https://aquareformaw.com';

// www.aquareformaw.com → aquareformaw.com, con la misma ruta y la misma búsqueda (301: Google se queda con una sola).
export default {
  fetch(peticion) {
    const url = new URL(peticion.url);
    url.protocol = 'https:';
    url.hostname = 'aquareformaw.com';
    url.port = '';
    return Response.redirect(url.href, 301);
  },
};
